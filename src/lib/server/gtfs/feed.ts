import 'server-only';

import { cached, UpstreamError } from '../upstream';
import { stationOf } from './catalog';
import { pace } from './pace';
import { type FieldValue, firstField, readFields, text } from './protobuf';

/**
 * TransMilenio's official open data in real time (GTFS Realtime, no key):
 * https://gtfs.transmilenio.gov.co/manifest.json. It's renewed every ~26 s with
 * the whole system in one file, so the server downloads it once for everybody.
 *
 * The numbers are the fields of the standard:
 * https://gtfs.org/documentation/realtime/proto/
 */
const FEED_BASE = 'https://gtfs.transmilenio.gov.co';

export interface OfficialBus {
    id: string;
    label: string;
    lat: number;
    lng: number;
    /** When the bus said it (epoch ms) */
    at: number;
    /** The station or stop it's heading to */
    nextStop: string;
    /** When its trip leaves, by the timetable (epoch ms) */
    startsAt: number | null;
}

export interface OfficialAlert {
    id: string;
    /** Not the id of the route, although it says so: see transit/detours.ts */
    line: string;
    /** The stops the buses leave their route at, and come back to it */
    fromStop: string;
    toStop: string;
    /** Reported (epoch ms) */
    since: number;
    /** Buses going to their depot or coming from it, with nobody on board */
    depot: boolean;
}

/** GTFS Realtime's Alert.Effect for "the buses take another way" */
const DETOUR = 4;

async function download(file: string): Promise<Uint8Array> {
    const response = await fetch(`${FEED_BASE}/${file}`, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new UpstreamError(`gtfs:${file} responded ${response.status}`, 502);
    return new Uint8Array(await response.arrayBuffer());
}

/** The entities of a feed, and when it was made (epoch ms). */
function entities(feed: Uint8Array): { madeAt: number; list: Uint8Array[] } {
    let madeAt = 0;
    const list: Uint8Array[] = [];
    readFields(feed, (field, value) => {
        if (field === 1) madeAt = Number(firstField(value, 3) ?? 0) * 1000;
        else if (field === 2 && typeof value !== 'number') list.push(value);
    });
    return { madeAt, list };
}

/** "20261223" and "08:29:00" (which may go past 24:00), Bogotá time. */
function tripStart(date: string, time: string): number | null {
    const [h, m, s] = time.split(':').map(Number);
    const midnight = Date.parse(`${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}T00:00:00-05:00`);
    const start = midnight + ((h * 60 + m) * 60 + s) * 1000;
    return Number.isFinite(start) ? start : null;
}

/** Every bus on the street, by official route. */
export function parsePositions(feed: Uint8Array): { madeAt: number; buses: Map<string, OfficialBus[]> } {
    const { madeAt, list } = entities(feed);
    const buses = new Map<string, OfficialBus[]>();
    for (const entity of list) {
        const vehicle = firstField(entity, 4);
        if (!vehicle || typeof vehicle === 'number') continue;
        let routeId = '';
        const bus: OfficialBus = { id: '', label: '', lat: 0, lng: 0, at: madeAt, nextStop: '', startsAt: null };
        readFields(vehicle, (field, value) => {
            if (field === 5) bus.at = Number(value) * 1000;
            else if (field === 7) bus.nextStop = stationOf(text(value));
            else if (typeof value === 'number') return;
            else if (field === 1) {
                routeId = text(firstField(value, 5) ?? 0);
                bus.startsAt = tripStart(text(firstField(value, 3) ?? 0), text(firstField(value, 2) ?? 0));
            } else if (field === 2) {
                bus.lat = Number(firstField(value, 1) ?? 0);
                bus.lng = Number(firstField(value, 2) ?? 0);
            } else if (field === 8) {
                bus.id = text(firstField(value, 1) ?? 0);
                bus.label = text(firstField(value, 2) ?? 0);
            }
        });
        if (!routeId || !bus.label || !bus.lat) continue;
        const same = buses.get(routeId);
        if (same) same.push(bus);
        else buses.set(routeId, [bus]);
    }
    return { madeAt, buses };
}

/** The detours. Everything else it may announce has no stops to tell riders about. */
export function parseAlerts(feed: Uint8Array): OfficialAlert[] {
    const alerts: OfficialAlert[] = [];
    for (const entity of entities(feed).list) {
        const alert = firstField(entity, 5);
        if (!alert || typeof alert === 'number') continue;
        let since = 0, effect = 0, title = '';
        const affected: { route: string; stop: string }[] = [];
        readFields(alert, (field, value) => {
            if (field === 1) since ||= Number(firstField(value, 1) ?? 0) * 1000;
            else if (field === 7) effect = Number(value);
            else if (field === 10) title = text(firstField(firstField(value, 1) ?? 0, 1) ?? 0);
            else if (field === 5) affected.push({ route: text(firstField(value, 2) ?? 0), stop: text(firstField(value, 5) ?? 0) });
        });
        const stops = affected.filter((a) => a.stop);
        if (effect !== DETOUR || stops.length < 2 || !stops[0].route) continue;
        alerts.push({
            id: text(firstField(entity, 1) as FieldValue),
            line: stops[0].route,
            fromStop: stationOf(stops[0].stop),
            toStop: stationOf(stops[stops.length - 1].stop),
            since,
            depot: /\bpatio\b/i.test(title),
        });
    }
    return alerts;
}

/** Older than this, a position no longer says where the bus is */
const MAX_AGE_MS = 5 * 60 * 1000;

/** Every bus of the city. Each new reading also says how traffic is going (see gtfs/pace.ts). */
async function positions() {
    const reading = await cached('gtfs:positions', 20000, async () => parsePositions(await download('positions.pb')), { staleOnError: false });
    // It happens: the file is there, but nobody has renewed it
    if (Date.now() - reading.madeAt > MAX_AGE_MS) throw new UpstreamError('gtfs:positions.pb is old', 502);
    pace.learn(reading.buses, reading.madeAt);
    return reading;
}

/** The buses of these official routes, right now. */
export async function officialBuses(routeIds: string[]): Promise<OfficialBus[]> {
    const { madeAt, buses } = await positions();
    return routeIds.flatMap((id) => buses.get(id) ?? []).filter((bus) => madeAt - bus.at <= MAX_AGE_MS);
}

/** While somebody looks at arrivals, traffic is measured every so often, and for a while after */
const MEASURE_EVERY_MS = 60 * 1000;
const MEASURE_FOR_MS = 15 * 60 * 1000;

// Once per process: see gtfs/pace.ts
const g = globalThis as typeof globalThis & { __measuring?: { until: number; timer?: ReturnType<typeof setInterval> } };

/** How traffic is going, up to date. False when the feed doesn't answer. */
export async function measureTraffic(): Promise<boolean> {
    const measuring = (g.__measuring ??= { until: 0 });
    measuring.until = Date.now() + MEASURE_FOR_MS;
    measuring.timer ??= setInterval(() => {
        if (Date.now() < measuring.until) return void positions().catch(() => undefined);
        clearInterval(measuring.timer);
        measuring.timer = undefined;
    }, MEASURE_EVERY_MS);
    measuring.timer.unref?.();
    return positions().then(() => true, () => false);
}

export function officialAlerts(): Promise<OfficialAlert[]> {
    return cached('gtfs:alerts', 60000, async () => parseAlerts(await download('alerts.pb')), { staleOnError: false });
}
