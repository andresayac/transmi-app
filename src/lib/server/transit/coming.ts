import 'server-only';

import { UpstreamError } from '../upstream';
import { within } from '../within';
import { officialName, officialRoutes } from '../gtfs/catalog';
import { measureTraffic } from '../gtfs/feed';
import { pace, type PlacedBus } from '../gtfs/pace';
import { pathOf } from '../gtfs/paths';
import { colorForRouteCode, readableOn } from '@/lib/color';
import { sameDirection } from '@/lib/direction';
import { formatDistance } from '@/lib/geo';
import type { RouteSearchResult } from '@/types/route';
import type { Arrival, StopEta } from '@/types/transit';
import { getRouteDetail, routesAtStation } from './routes';
import { getStation } from './stations';

/**
 * The minutes riders see. The live service says which buses are coming and how
 * far they are, but its minutes are that distance at 35 km/h. Here they become
 * what the bus will take with the traffic there is (see gtfs/pace.ts).
 *
 * They're rounded down: better at the stop a bit early than seeing it leave.
 */

/** A bus this far past a stop may still be at it: stops are points, and buses are long */
const AT_STOP_M = 30;
const MAX_AGE_MS = 5 * 60 * 1000;
/** Arrivals don't wait longer than this for the traffic: the last one known will do */
const PATIENCE_MS = 1500;
/** What the live service counts on */
const SERVICE_METERS_PER_MIN = 590;

export interface Coming {
    bus: PlacedBus;
    meters: number;
    minutes: number;
}

const traffic = () => within(PATIENCE_MS, measureTraffic(), false);

const stopIdOf = async (code: string): Promise<string | null> => (await getStation(code).catch(() => null))?.id ?? null;

/** The buses of these official routes on their way to a stop, the first one first. */
export function comingTo(stopId: string, routeIds: string[], now: number): Coming[] {
    return routeIds.flatMap((routeId) => {
        const stops = pathOf(routeId)?.stops.filter((stop) => stop.id === stopId) ?? [];
        if (!stops.length) return [];
        return pace.busesOf(routeId).flatMap((bus) => {
            const stop = stops.find((s) => s.along >= bus.along - AT_STOP_M);
            const minutes = stop && now - bus.at <= MAX_AGE_MS ? pace.minutesOf(bus, stop.along, now) : null;
            return stop && minutes !== null ? [{ bus, meters: Math.max(0, stop.along - bus.along), minutes }] : [];
        });
    }).sort((a, b) => a.minutes - b.minutes);
}

/** How long a bus of these routes takes over the last meters before a stop, for one we can't see. */
function lastMeters(stopId: string, routeIds: string[], meters: number, now: number): number | null {
    for (const routeId of routeIds) {
        const stop = pathOf(routeId)?.stops.find((s) => s.id === stopId);
        if (stop) return pace.minutes(routeId, Math.max(0, stop.along - meters), stop.along, now);
    }
    return null;
}

/** Real minutes for the buses of a route coming to a stop. */
export async function withRealMinutes(etas: StopEta[], stopCode: string, code: string): Promise<StopEta[]> {
    if (!etas.length) return etas;
    const [stopId] = await Promise.all([stopIdOf(stopCode), traffic()]);
    if (!stopId) return etas;
    const now = Date.now(), routeIds = officialRoutes(code);
    return etas.map((eta) => {
        const bus = pace.bus(eta.label);
        let minutes: number | null = null;
        if (bus && routeIds.includes(bus.routeId) && now - bus.at <= MAX_AGE_MS) {
            // Of the times it goes by that stop, the one that far away
            const target = bus.along + eta.distanceM;
            const away = (along: number) => Math.abs(along - target);
            const stop = pathOf(bus.routeId)!.stops
                .filter((s) => s.id === stopId && s.along >= bus.along - AT_STOP_M)
                .sort((a, b) => away(a.along) - away(b.along))[0];
            if (stop && away(stop.along) < 1500) minutes = pace.minutesOf(bus, stop.along, now);
        }
        minutes ??= lastMeters(stopId, routeIds, eta.distanceM, now);
        return minutes === null ? eta : { ...eta, minutes: Math.floor(minutes) };
    }).sort((a, b) => a.minutes - b.minutes);
}

/** A row of the board, with the buses it's about (their labels) when they're known: the next one and the one after it. */
export type BoardRow = Arrival & { buses?: [first: string | null, second: string | null] };

const labelOf = (minutes: number) => (minutes <= 0 ? 'Llegando' : `${minutes} min`);

/** "802 mts", "2 kms": how the live service writes a distance. */
function metersFrom(label: string): number | null {
    const [, amount, unit] = label.toLowerCase().match(/([\d.,]+)\s*(k?m)/) ?? [];
    if (!amount) return null;
    return Number(amount.replace(',', '.')) * (unit === 'km' ? 1000 : 1);
}

/** Real minutes for the arrivals board. Each of its rows is the next bus of a route, with the route's official id. */
export async function boardWithRealMinutes(arrivals: Arrival[], stopCode: string): Promise<BoardRow[]> {
    if (!arrivals.length) return arrivals;
    const [stopId] = await Promise.all([stopIdOf(stopCode), traffic()]);
    if (!stopId) return arrivals;
    const now = Date.now();
    return arrivals.map((arrival) => {
        const routeId = String(arrival.routeId);
        const said = arrival.minutes === null ? null : Math.max(metersFrom(arrival.distanceLabel) ?? 0, arrival.minutes * SERVICE_METERS_PER_MIN);
        const coming = comingTo(stopId, [routeId], now);
        if (coming.length && (said === null || coming[0].meters < said + 2000)) return withMinutes(arrival, coming);
        // The open data doesn't have the bus the service announces: it's where the service says
        const minutes = said === null ? null : lastMeters(stopId, [routeId], said, now);
        if (minutes === null) return arrival;
        return {
            ...arrival,
            minutes: Math.floor(minutes),
            label: labelOf(Math.floor(minutes)),
            ...(coming.length ? { following: Math.floor(coming[0].minutes), buses: [null, coming[0].bus.label] as [null, string] } : {}),
        };
    }).sort((a, b) => (a.minutes ?? 99) - (b.minutes ?? 99));
}

function withMinutes(arrival: Arrival, [first, second]: Coming[]): BoardRow {
    const minutes = Math.floor(first.minutes);
    return {
        ...arrival,
        minutes,
        label: labelOf(minutes),
        distanceLabel: formatDistance(first.meters),
        buses: [first.bus.label, second?.bus.label ?? null],
        ...(second ? { following: Math.floor(second.minutes) } : {}),
    };
}

/** Farther than this isn't news for a board */
const BOARD_MINUTES = 60;

/**
 * The routes that stop there. For the ones with the same code both ways ("143"
 * to Germania and to Las Acacias) the list has the two, even at a stop on one
 * side of the street: only the way that has it among its stops counts.
 */
async function routesStoppingAt(stopId: string): Promise<RouteSearchResult[]> {
    const routes = await routesAtStation(stopId);
    const kept = await Promise.all(routes.map(async (route) => {
        if (routes.filter((r) => r.codigo === route.codigo).length < 2) return true;
        return getRouteDetail(route.id, route.nombre, route.codigo).then(({ stops }) => stops.some((s) => s.id === stopId), () => true);
    }));
    return routes.filter((_, i) => kept[i]);
}

/** The arrivals board from the open data, for when the live service doesn't answer. */
export async function officialArrivals(stopCode: string): Promise<BoardRow[]> {
    const [stopId, measured] = await Promise.all([stopIdOf(stopCode), measureTraffic()]);
    if (!stopId || !measured) throw new UpstreamError(`gtfs: no arrivals for ${stopCode}`, 502);
    const now = Date.now();
    const routes = await routesStoppingAt(stopId);
    return routes.flatMap((route) => {
        const all = officialRoutes(route.codigo).filter((id) => pathOf(id)?.stops.some((stop) => stop.id === stopId));
        // "3" goes both ways through the same station, as two routes. The ones with both ways in one are told apart by the stop
        const mine = all.filter((id) => sameDirection(officialName(id), route.nombre));
        const coming = comingTo(stopId, mine.length ? mine : all, now).filter((c) => c.minutes < BOARD_MINUTES);
        if (!coming.length) return [];
        const color = colorForRouteCode(route.codigo, route.color);
        return [withMinutes({
            routeId: Number(coming[0].bus.routeId),
            code: route.codigo,
            destination: route.nombre,
            label: '',
            minutes: null,
            distanceLabel: '',
            color,
            textColor: readableOn(color),
        }, coming)];
    }).sort((a, b) => a.minutes! - b.minutes!);
}
