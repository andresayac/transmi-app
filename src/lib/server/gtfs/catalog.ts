import 'server-only';

import catalog from './catalog.json';

/** Built by scripts/update-gtfs.mjs */
const routes = catalog.routes as Record<string, string[]>;
const stops = catalog.stops as Record<string, string>;
const platforms = catalog.platforms as Record<string, string>;

const codesByRoute = new Map<string, string[]>();
for (const [code, ids] of Object.entries(routes)) {
    for (const id of ids) codesByRoute.set(id, [...(codesByRoute.get(id) ?? []), code]);
}

/** The official routes that run a code: one per kind of day, and both ways together in the SITP. */
export const officialRoutes = (code: string): string[] => routes[code.trim().toUpperCase()] ?? [];

/** The codes riders see for an official route: "CA117" runs the A117 and the C117. */
export const codesOf = (routeId: string): string[] => codesByRoute.get(routeId) ?? [];

/** The official routes that stop at both places, first one and then the other. */
export function routesThrough(from: string, to: string): string[] {
    return Object.keys(stops).filter((routeId) => {
        const way = stops[routeId].split(' ');
        const start = way.indexOf(from);
        return start >= 0 && way.indexOf(to, start + 1) > start;
    });
}

/** Stations have an id, and each of their platforms another. TransMi's catalog has the station's. */
export const stationOf = (stopId: string): string => platforms[stopId] ?? stopId;
