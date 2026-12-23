import 'server-only';

import { codesOf } from './catalog';
import type { OfficialBus } from './feed';
import { pathOf, placeBus, pointAt, type RoutePath } from './paths';

/**
 * How long buses really take. TransMilenio's own arrival times are the distance
 * left at 35 km/h, always, and buses go at about half of that. Here every bus
 * of the city measures the streets for the ones behind it: how far it got
 * between two readings of the official feed, and in how long. The minutes to a
 * stop are the ones the streets ahead are taking right now.
 *
 * Measured with 5,500 buses, 1.2 km before the stop: wrong by 0.7 min in the
 * troncales and 0.9 in the SITP, where 35 km/h was by 2.0 and 2.9 (medians).
 */

/** Streets are measured in stretches of this many meters, one for each direction */
const STEP_M = 100;
const CELL_M = 250;
/** What was measured this long ago counts about a third of what's measured now */
const MEMORY_MS = 10 * 60 * 1000;
/** A street needs about this many seconds of buses on it to be told apart from the rest */
const STREET_PRIOR_S = 180;
const ROUTE_PRIOR_S = 600;
/** Meters per second before anything is measured: 19 km/h where buses have their own lanes, 14 in the street */
const TYPICAL = { troncal: 5.3, zonal: 3.9 };
/** Buses don't go faster than this (m/s), nor do two readings this far apart (s) say how they got there */
const TOP_SPEED = 25;
const MAX_GAP_S = 240;
/** What a position can be off by, so a bus that's standing still may seem to go back */
const BACK_M = 60;
/** Standing at the start or the end of the route isn't traffic */
const TERMINAL_M = 150;
/** Buses that said nothing for this long aren't where they said */
const MAX_AGE_MS = 5 * 60 * 1000;

type Kind = keyof typeof TYPICAL;

/** Meters and seconds, or expected and real seconds, that fade with time */
interface Tally { a: number; b: number; at: number }

export interface PlacedBus {
    label: string;
    id: string;
    routeId: string;
    lat: number;
    lng: number;
    along: number;
    /** When it was there (epoch ms) */
    at: number;
    /** When it leaves the terminal, if it's still waiting there (epoch ms) */
    leavesAt: number | null;
}

const kindOf = (routeId: string): Kind => (codesOf(routeId).some((code) => /^([A-Z]\d{2}|\d)$/.test(code)) ? 'troncal' : 'zonal');

function read(tally: Tally | undefined, now: number): { a: number; b: number } {
    if (!tally) return { a: 0, b: 0 };
    const left = Math.exp(Math.min(0, tally.at - now) / MEMORY_MS);
    return { a: tally.a * left, b: tally.b * left };
}

function add<K>(tallies: Map<K, Tally>, key: K, a: number, b: number, now: number) {
    const before = read(tallies.get(key), now);
    tallies.set(key, { a: before.a + a, b: before.b + b, at: now });
}

export class Pace {
    private streets = new Map<string, Tally>();
    private routes = new Map<string, Tally>();
    private kinds = new Map<Kind, Tally>();
    private cells = new Map<string, string[]>();
    private placed = new Map<string, PlacedBus>();
    private byRoute = new Map<string, PlacedBus[]>();
    private readAt = 0;

    constructor(private path: (routeId: string) => RoutePath | null = pathOf) {}

    /** The stretch of street, and the direction, of every 100 m of a route. */
    private streetsOf(routeId: string, path: RoutePath): string[] {
        const known = this.cells.get(routeId);
        if (known) return known;
        const kind = kindOf(routeId), list: string[] = [];
        for (let along = 0; along < path.length; along += STEP_M) {
            const from = pointAt(path, along + 20), to = pointAt(path, along + 80);
            const side = Math.round(((Math.atan2(to.y - from.y, to.x - from.x) * 2) / Math.PI + 4) % 4) % 4;
            list.push(`${kind}|${Math.round(from.x / CELL_M)},${Math.round(from.y / CELL_M)}|${side}`);
        }
        this.cells.set(routeId, list);
        return list;
    }

    /** Meters per second of all the buses of a kind. */
    private usual(kind: Kind, now: number): number {
        const { a, b } = read(this.kinds.get(kind), now);
        return (a + TYPICAL[kind] * 600) / (b + 600);
    }

    /** Seconds per meter on a stretch of street. */
    private slowness(street: string, usual: number, now: number): number {
        const { a, b } = read(this.streets.get(street), now);
        return (b + STREET_PRIOR_S) / (a + usual * STREET_PRIOR_S);
    }

    /** Splits a stretch of the route by the street it's on. */
    private each(routeId: string, path: RoutePath, from: number, to: number, visit: (street: string, meters: number) => void) {
        const streets = this.streetsOf(routeId, path);
        for (let i = Math.max(0, Math.floor(from / STEP_M)); i < streets.length; i++) {
            const meters = Math.min(to, (i + 1) * STEP_M) - Math.max(from, i * STEP_M);
            if (meters < 0) break;
            visit(streets[i], meters);
        }
    }

    /** A new reading of the feed. The same one again teaches nothing. */
    learn(buses: Map<string, OfficialBus[]>, madeAt: number) {
        if (madeAt <= this.readAt) return;
        this.readAt = madeAt;
        const placed = new Map<string, PlacedBus>(), byRoute = new Map<string, PlacedBus[]>();
        const moves: { bus: PlacedBus; path: RoutePath; from: number; to: number; seconds: number }[] = [];
        for (const [routeId, list] of buses) {
            const path = this.path(routeId);
            if (!path) continue;
            for (const bus of list) {
                if (madeAt - bus.at > MAX_AGE_MS) continue;
                const last = this.placed.get(bus.label), before = last?.routeId === routeId ? last : undefined;
                const seconds = before ? (bus.at - before.at) / 1000 : 0;
                const along = placeBus(path, bus, before && [before.along - BACK_M, before.along + BACK_M + seconds * TOP_SPEED]);
                if (along === null) continue;
                const waiting = along < TERMINAL_M && bus.startsAt !== null && bus.startsAt > bus.at;
                const now: PlacedBus = { label: bus.label, id: bus.id, routeId, lat: bus.lat, lng: bus.lng, along, at: bus.at, leavesAt: waiting ? bus.startsAt : null };
                placed.set(bus.label, now);
                const same = byRoute.get(routeId);
                if (same) same.push(now);
                else byRoute.set(routeId, [now]);

                if (!before || along < TERMINAL_M || along > path.length - TERMINAL_M) continue;
                const advance = along - before.along;
                if (seconds <= 0 || seconds > MAX_GAP_S || advance < -BACK_M || advance > seconds * TOP_SPEED) continue;
                moves.push({ bus: now, path, from: before.along, to: Math.max(before.along, along), seconds });
            }
        }
        this.placed = placed;
        this.byRoute = byRoute;

        for (const { bus, path, from, to, seconds } of moves) {
            const kind = kindOf(bus.routeId), usual = this.usual(kind, madeAt);
            let expected = 0;
            this.each(bus.routeId, path, from, to, (street, meters) => {
                expected += meters * this.slowness(street, usual, madeAt);
                // Stopped for the whole reading: it all goes to the street it's on
                add(this.streets, street, meters, to > from ? (seconds * meters) / (to - from) : seconds, madeAt);
            });
            add(this.kinds, kind, to - from, seconds, madeAt);
            add(this.routes, bus.routeId, expected, seconds, madeAt);
        }
        // Streets no bus has gone by in an hour
        for (const [street, tally] of this.streets) if (madeAt - tally.at > 6 * MEMORY_MS) this.streets.delete(street);
    }

    /** Minutes a bus of this route needs from one point of it to another, as traffic is now. */
    minutes(routeId: string, from: number, to: number, now: number): number | null {
        const path = this.path(routeId);
        if (!path) return null;
        const usual = this.usual(kindOf(routeId), now);
        let seconds = 0;
        this.each(routeId, path, from, to, (street, meters) => { seconds += meters * this.slowness(street, usual, now); });
        // Some routes stop everywhere and others hardly ever, on the same street
        const { a, b } = read(this.routes.get(routeId), now);
        return (seconds * (b + ROUTE_PRIOR_S)) / (a + ROUTE_PRIOR_S) / 60;
    }

    bus(label: string): PlacedBus | null {
        return this.placed.get(label) ?? null;
    }

    busesOf(routeId: string): PlacedBus[] {
        return this.byRoute.get(routeId) ?? [];
    }

    /** Minutes for a bus to get to a point of its route, from this moment on. */
    minutesOf(bus: PlacedBus, to: number, now: number): number | null {
        const total = this.minutes(bus.routeId, bus.along, to, now);
        if (total === null) return null;
        // It has kept going since it said where it was, unless it's still waiting to leave
        const since = bus.leavesAt !== null ? Math.min(0, now - bus.leavesAt) : Math.min(now - bus.at, 2 * 60 * 1000);
        return Math.max(0, total - since / 60000);
    }
}

// Shared through globalThis: the loops and the API routes are bundled apart, and learn from the same city
const g = globalThis as typeof globalThis & { __pace?: Pace };
export const pace: Pace = (g.__pace ??= new Pace());
