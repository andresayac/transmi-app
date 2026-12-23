import 'server-only';

import { cached } from '../upstream';
import { codesOf, routesThrough, stationOf } from '../gtfs/catalog';
import { officialAlerts, type OfficialAlert } from '../gtfs/feed';
import type { Detour, Itinerary, PlanLeg } from '@/types/transit';
import { getRouteDetail, searchRoutes } from './routes';
import { getStations } from './stations';

/**
 * TransMilenio's detours. Its alerts are notes between operators ("TP56 cll 38
 * sur"), but each has the two stops the buses leave their way between, and with
 * those riders can be told something they understand.
 *
 * The route is another matter: the alert names one that doesn't even go near
 * those stops (its number belongs to some other list of theirs). So the route
 * comes from the stops: the one that goes through both, in that order. When
 * several do, the other alerts with the same number help; if there's still more
 * than one, the detour isn't shown: better none than one on the wrong route.
 */

/** A detour, plus the official routes the planner knows it by */
export interface KnownDetour extends Detour {
    lineIds: string[];
}

/** "G712" and "H712" are the two ways of the same line; "F32" and "8-4" are their own. */
const lineOf = (code: string) => code.match(/^[A-Z]{1,2}(\d{3})$/)?.[1].padStart(4, '*') ?? code;

/** The official routes each alert is really about, for those where there's no doubt. */
export function resolveRoutes(alerts: OfficialAlert[]): Map<string, string[]> {
    const linesOf = (routeId: string) => codesOf(routeId).map(lineOf);
    const candidates = new Map(alerts.map((alert) => [alert.id, routesThrough(alert.fromStop, alert.toStop)]));
    const resolved = new Map<string, string[]>();
    for (const alert of alerts) {
        const same = alerts.filter((other) => other.line === alert.line)
            .map((other) => new Set((candidates.get(other.id) ?? []).flatMap(linesOf)));
        const lines = [...same[0]].filter((line) => same.every((set) => set.has(line)));
        if (lines.length !== 1) continue;
        resolved.set(alert.id, (candidates.get(alert.id) ?? []).filter((routeId) => linesOf(routeId).includes(lines[0])));
    }
    return resolved;
}

/** The stops from one to the other, both included: the shortest stretch, when a route goes twice through one. */
export function stretch(stops: string[], from: string, to: string): string[] | null {
    const places = stops.map(stationOf);
    let best: string[] | null = null;
    places.forEach((place, start) => {
        if (place !== from) return;
        const end = places.indexOf(to, start + 1);
        if (end > 0 && (!best || end - start + 1 < best.length)) best = stops.slice(start, end + 1);
    });
    return best;
}

/** TransMi's own routes that go through it. An official route may have two ways: only one passes there. */
async function affectedRoutes(alert: OfficialAlert, lineIds: string[]): Promise<Detour['routes']> {
    const byCode = await Promise.all([...new Set(lineIds.flatMap(codesOf))].map(async (code) => {
        const routes = (await searchRoutes(code)).filter((r) => r.codigo === code);
        return Promise.all(routes.map(async (r) => {
            const { stops } = await getRouteDetail(r.id, r.nombre, r.codigo);
            const between = stretch(stops.map((s) => s.id), alert.fromStop, alert.toStop);
            return between ? [{ id: r.id, code: r.codigo, name: r.nombre, stops: between }] : [];
        }));
    }));
    return byCode.flat(2);
}

async function describe(alert: OfficialAlert, lineIds: string[]): Promise<KnownDetour | null> {
    const stations = await getStations();
    const name = (id: string) => stations.find((s) => s.id === id)?.nombre;
    const from = name(alert.fromStop), to = name(alert.toStop);
    if (!from || !to || from === to) return null;
    const routes = await affectedRoutes(alert, lineIds);
    if (!routes.length) return null;
    return { id: alert.id, since: alert.since, from, to, codes: [...new Set(routes.map((r) => r.code))], routes, lineIds };
}

const HOUR = 60 * 60 * 1000;

function knownDetours(): Promise<KnownDetour[]> {
    return cached('detours', 60000, async () => {
        const alerts = await officialAlerts();
        const resolved = resolveRoutes(alerts);
        const detours = await Promise.all(alerts.map((alert) => {
            const lineIds = resolved.get(alert.id);
            if (!lineIds || alert.depot) return null;
            // One detour lasts hours: its routes are worked out once
            return cached(`detour:${alert.id}:${lineIds}`, 6 * HOUR, () => describe(alert, lineIds)).catch(() => null);
        }));
        return detours.filter((d): d is KnownDetour => d !== null).sort((a, b) => b.since - a.since);
    }, { staleOnError: false });
}

export async function getDetours(): Promise<Detour[]> {
    return (await knownDetours()).map(({ id, since, from, to, codes, routes }) => ({ id, since, from, to, codes, routes }));
}

/** What a detour means for this ride, or null when its bus doesn't go through it. */
export function detourOnLeg(leg: PlanLeg, detours: KnownDetour[]): PlanLeg['detour'] | null {
    const ride = [leg.from, ...(leg.stops ?? []), leg.to].map((stop) => stationOf(stop.id));
    for (const detour of detours) {
        if (!leg.line || !detour.lineIds.includes(leg.line.id)) continue;
        for (const route of detour.routes) {
            const stops = route.stops.map(stationOf);
            if (ride.filter((id) => stops.includes(id)).length < 2) continue;
            const skipped = stops.slice(1, -1);
            return {
                from: detour.from,
                to: detour.to,
                boarding: skipped.includes(ride[0]),
                alighting: skipped.includes(ride[ride.length - 1]),
            };
        }
    }
    return null;
}

/** The trip matters more than its detours: it doesn't wait longer than this for them */
const PATIENCE_MS = 2500;

export async function markDetours(itineraries: Itinerary[]): Promise<Itinerary[]> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<KnownDetour[]>((resolve) => { timer = setTimeout(() => resolve([]), PATIENCE_MS); });
    const detours = await Promise.race([knownDetours().catch(() => []), late]);
    clearTimeout(timer);
    if (!detours.length) return itineraries;
    return itineraries.map((itinerary) => ({
        ...itinerary,
        legs: itinerary.legs.map((leg) => {
            const detour = leg.mode === 'TRANSIT' ? detourOnLeg(leg, detours) : null;
            return detour ? { ...leg, detour } : leg;
        }),
    }));
}
