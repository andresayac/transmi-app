import 'server-only';

import type { LatLng } from '@/lib/geo';
import { decodePolyline } from '@/lib/tripShare';
import { pathData } from './catalog';

/**
 * The streets each official route follows, to know how far along it something
 * is. Distances are measured on a flat Bogotá: it's small and next to the
 * equator, so a degree is about the same everywhere in it.
 */
const M_PER_LAT = 110600;
const M_PER_LNG = 110900;

export interface RoutePath {
    /** Meters east and north, and along the route, of each point */
    x: number[];
    y: number[];
    along: number[];
    length: number;
    /** In order. A route may stop twice at the same place */
    stops: { id: string; along: number }[];
}

export const flat = ({ lat, lng }: LatLng) => ({ x: lng * M_PER_LNG, y: lat * M_PER_LAT });

/** From the lists of the catalog: see scripts/update-gtfs.mjs */
export function buildPath(polyline: string, stopIds: string, meters: string): RoutePath {
    const path: RoutePath = { x: [], y: [], along: [], length: 0, stops: [] };
    for (const [lng, lat] of decodePolyline(polyline)) {
        const { x, y } = flat({ lat, lng });
        const last = path.x.length - 1;
        if (last >= 0) path.length += Math.hypot(x - path.x[last], y - path.y[last]);
        path.x.push(x);
        path.y.push(y);
        path.along.push(path.length);
    }
    let along = 0;
    const steps = meters.split(' ');
    path.stops = stopIds.split(' ').map((id, i) => ({ id, along: (along += parseInt(steps[i], 36) || 0) }));
    return path;
}

const built = new Map<string, RoutePath | null>();

export function pathOf(routeId: string): RoutePath | null {
    let path = built.get(routeId);
    if (path === undefined) {
        const data = pathData(routeId);
        path = data ? buildPath(data.polyline, data.stops, data.meters) : null;
        built.set(routeId, path);
    }
    return path;
}

/** The point of the route at that many meters from its start. */
export function pointAt(path: RoutePath, along: number): { x: number; y: number } {
    let low = 0, high = path.along.length - 1;
    while (high - low > 1) {
        const middle = (low + high) >> 1;
        if (path.along[middle] <= along) low = middle;
        else high = middle;
    }
    const span = path.along[high] - path.along[low];
    const t = span ? Math.max(0, Math.min(1, (along - path.along[low]) / span)) : 0;
    return { x: path.x[low] + (path.x[high] - path.x[low]) * t, y: path.y[low] + (path.y[high] - path.y[low]) * t };
}

/** The official positions fall on the route (2 m away as a rule, 47 at most), and paths are simplified by 10 m */
const ON_ROUTE_M = 60;

/** Every time the route goes by a place, in meters along it: many go twice along the same street. */
export function passesBy(path: RoutePath, place: LatLng): number[] {
    const { x, y } = flat(place);
    const found: { along: number; away: number }[] = [];
    for (let i = 0; i + 1 < path.x.length; i++) {
        const ax = path.x[i], ay = path.y[i], bx = path.x[i + 1], by = path.y[i + 1];
        if (x < Math.min(ax, bx) - ON_ROUTE_M || x > Math.max(ax, bx) + ON_ROUTE_M || y < Math.min(ay, by) - ON_ROUTE_M || y > Math.max(ay, by) + ON_ROUTE_M) continue;
        const dx = bx - ax, dy = by - ay, long = dx * dx + dy * dy;
        const t = long ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / long)) : 0;
        const away = Math.hypot(x - ax - t * dx, y - ay - t * dy);
        if (away > ON_ROUTE_M) continue;
        const along = path.along[i] + t * Math.sqrt(long);
        const last = found.at(-1);
        if (last && along - last.along < 80) { if (away < last.away) found[found.length - 1] = { along, away }; }
        else found.push({ along, away });
    }
    return found.map((place) => place.along);
}

/**
 * Where a bus is along its route. When it goes twice by there, the stop it's
 * heading to tells which time it is, among the ones it can have got to from
 * where it was before (`reach`, in meters along the route).
 */
export function placeBus(path: RoutePath, bus: LatLng & { nextStop: string }, reach?: [number, number]): number | null {
    const all = passesBy(path, bus);
    if (all.length < 2) return all[0] ?? null;
    const near = reach ? all.filter((along) => along >= reach[0] && along <= reach[1]) : [];
    const places = near.length ? near : all;
    const next = path.stops.filter((stop) => stop.id === bus.nextStop);
    let best = places[0], nearest = Infinity;
    for (const along of places) for (const stop of next) {
        // It may already be a bit past the stop the feed still names
        const ahead = stop.along - along;
        const away = ahead >= -150 ? Math.abs(ahead) : Math.abs(ahead) + 5000;
        if (away < nearest) [best, nearest] = [along, away];
    }
    return best;
}
