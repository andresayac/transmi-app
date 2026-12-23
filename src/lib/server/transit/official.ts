import 'server-only';

import { UpstreamError } from '../upstream';
import { officialRoutes, stationOf } from '../gtfs/catalog';
import { officialBuses, type OfficialBus } from '../gtfs/feed';
import { bearing, type LngLat, projectOnPath } from '@/lib/geo';
import { bogotaClock } from '@/lib/schedule';
import type { RouteSearchResult } from '@/types/route';
import type { LiveBus, RouteStopDetail, StopEta } from '@/types/transit';
import { findRoute, getRouteDetail, searchRoutes } from './routes';

/**
 * Live buses and arrival times from TransMilenio's open data, for when the
 * service its app uses doesn't answer. Same buses with the same numbers; what
 * it doesn't say is how full they are.
 */

/** TransMilenio's own arrival times are the distance left at this speed (35 km/h): short, but the same on every screen */
export const METERS_PER_MIN = 590;
/** Farther than this from the way to its next stop, the bus isn't on the route yet: parked, or in a detour */
const OFF_ROUTE_M = 600;

interface PlacedBus extends OfficialBus {
    /** Meters along the route */
    along: number;
    /** Where it's going, as the route goes there: the stop the feed names may be behind it already */
    heading: number;
}

/** The buses that run this way. The official routes of the SITP go both ways: the next stop tells which. */
export function placeOnRoute(buses: OfficialBus[], stops: RouteStopDetail[]): PlacedBus[] {
    if (stops.length < 2) return [];
    return buses.flatMap((bus) => {
        let best: PlacedBus | null = null, nearest = OFF_ROUTE_M;
        stops.forEach((stop, next) => {
            if (stationOf(stop.id) !== bus.nextStop) return;
            // Where it really is: the feed may already name the following stop, or still the previous one
            const from = Math.max(0, next - 2);
            const { index, offset } = projectOnPath(bus, stops.slice(from, next + 2));
            if (offset > nearest) return;
            nearest = offset;
            // The stretch it's in, and how far into it (the last stop is the end of the one before)
            const at = Math.min(from + Math.floor(index), stops.length - 2);
            const [a, b] = [stops[at], stops[at + 1]];
            best = { ...bus, along: a.position + (b.position - a.position) * (from + index - at), heading: bearing(a, b) };
        });
        return best ? [best] : [];
    });
}

const turn = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/**
 * The street's heading where the bus is. The stops only say roughly where it's
 * going, but that tells the way out from the way back when they share a street.
 */
export function headingOnStreet(bus: PlacedBus, geometry: LngLat[]): number {
    let heading = bus.heading, nearest = 60;
    for (let i = 0; i + 1 < geometry.length; i++) {
        const [a, b] = [geometry[i], geometry[i + 1]].map(([lng, lat]) => ({ lat, lng }));
        const { offset } = projectOnPath(bus, [a, b]);
        if (offset >= nearest) continue;
        const street = bearing(a, b);
        if (turn(street, bus.heading) > 100) continue;
        nearest = offset;
        heading = street;
    }
    return heading;
}

async function busesOf(code: string): Promise<OfficialBus[]> {
    const routes = officialRoutes(code);
    // Not the same as a route without buses
    if (!routes.length) throw new UpstreamError(`gtfs: no official route for ${code}`, 502);
    return officialBuses(routes);
}

const liveBus = (bus: OfficialBus, destination: string, heading: number): LiveBus => ({
    id: bus.id,
    label: bus.label,
    lat: bus.lat,
    lng: bus.lng,
    bearing: heading,
    destination,
    occupancy: 'DESCONOCIDO',
    accessibility: '',
    status: '',
    lastSeen: bogotaClock(bus.at),
    position: 0,
});

async function busesTo(buses: OfficialBus[], route: RouteSearchResult): Promise<LiveBus[]> {
    const { stops, geometry } = await getRouteDetail(route.id, route.nombre, route.codigo);
    return placeOnRoute(buses, stops).map((bus) => liveBus(bus, route.nombre, Math.round(headingOnStreet(bus, geometry))));
}

/** Without a destination, the buses of every way: that's how one is followed by its number. */
export async function officialLiveBuses(code: string, destination: string): Promise<LiveBus[]> {
    const buses = await busesOf(code);
    if (destination) {
        const route = await findRoute(code, destination);
        if (!route) throw new UpstreamError(`no route ${code} to ${destination}`, 502);
        return busesTo(buses, route);
    }
    const ways = (await searchRoutes(code).catch(() => [])).filter((r) => r.codigo === code);
    const placed = new Map((await Promise.all(ways.map((way) => busesTo(buses, way).catch(() => [])))).flat().map((bus) => [bus.label, bus]));
    // One that isn't on its way yet counts too: somebody may be on it
    return buses.map((bus) => placed.get(bus.label) ?? liveBus(bus, '', 0));
}

/** A bus this far past a stop may still be at it: stops are points, and buses are long */
const AT_STOP_M = 30;

/** The next buses of a route at one of its stops. */
export function etasAt(stopCode: string, buses: OfficialBus[], stops: RouteStopDetail[], destination: string): StopEta[] {
    return placeOnRoute(buses, stops)
        .flatMap((bus) => {
            // The first time it gets there: a route may go twice through the same place
            const target = stops.find((stop) => stop.code === stopCode && stop.position >= bus.along - AT_STOP_M);
            if (!target) return [];
            const distanceM = Math.max(0, Math.round(target.position - bus.along));
            return [{
                vehicleId: Number(bus.id) || 0,
                label: bus.label,
                minutes: Math.round(distanceM / METERS_PER_MIN),
                distanceM,
                occupancy: 'DESCONOCIDO' as const,
                accessibility: '',
                destination,
                lat: bus.lat,
                lng: bus.lng,
            }];
        })
        .sort((a, b) => a.distanceM - b.distanceM)
        .slice(0, 5);
}

export async function officialStopEtas(stopCode: string, code: string, routeId: string, name: string): Promise<StopEta[]> {
    const [buses, { stops }] = await Promise.all([busesOf(code), getRouteDetail(routeId, name, code)]);
    if (!stops.some((stop) => stop.code === stopCode)) throw new UpstreamError(`${code} doesn't stop at ${stopCode}`, 502);
    return etasAt(stopCode, buses, stops, name);
}
