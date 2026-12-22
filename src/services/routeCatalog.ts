import { getStopRoutes, getTroncales, getTroncalStations } from './transmilenio';
import type { CatalogProgress, RouteCatalog, RouteCatalogEntry } from '@/types/catalog';

const KEY = 'tm_route_catalog';
const MAX_AGE = 24 * 60 * 60 * 1000;

/** The catalog kept on the phone, while it's less than a day old. */
export function keptRouteCatalog(): RouteCatalog | null {
    if (typeof window === 'undefined') return null;
    try {
        const kept: RouteCatalog | null = JSON.parse(localStorage.getItem(KEY) ?? 'null');
        if (kept?.entries?.length && Date.now() - kept.timestamp < MAX_AGE) return kept;
        localStorage.removeItem(KEY);
    } catch { /* unreadable: the same as not having it */ }
    return null;
}

/** `run` over every item, at most `limit` at a time, keeping their order. */
async function mapLimit<T, R>(items: T[], limit: number, run: (item: T) => Promise<R>): Promise<R[]> {
    const results: R[] = [];
    let next = 0;
    const worker = async () => {
        while (next < items.length) {
            const i = next++;
            results[i] = await run(items[i]);
        }
    };
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
    return results;
}

/** Every troncal route, once each, by asking for the routes of every station. */
export async function loadRouteCatalog(onProgress: (progress: CatalogProgress) => void): Promise<RouteCatalog> {
    onProgress({ phase: 'troncales', loaded: 0, total: 1, label: 'Cargando troncales...' });
    const troncales = await getTroncales();

    let loaded = 0;
    const stops = (await mapLimit(troncales, 3, async (troncal) => {
        const stations = await getTroncalStations(troncal.id);
        onProgress({ phase: 'estaciones', loaded: ++loaded, total: troncales.length, label: `Estaciones: ${troncal.nombre}` });
        return stations.map((station) => ({ troncal, station }));
    })).flat();

    loaded = 0;
    let missing = 0;
    const entries = new Map<string, RouteCatalogEntry>();
    await mapLimit(stops, 5, async ({ troncal, station }) => {
        const routes = await getStopRoutes(station.id).catch(() => {
            missing++;
            return [];
        });
        for (const route of routes) {
            if (entries.has(route.id)) continue;
            entries.set(route.id, {
                id: route.id,
                codigo: route.codigo,
                nombre: route.nombre,
                tipoServicio: route.tipoServicio,
                color: route.color,
                troncalId: troncal.id,
                troncalNombre: troncal.nombre,
                troncalColor: troncal.color,
                troncalLetra: troncal.letra,
                estacionId: station.id,
                estacionNombre: station.nombre,
            });
        }
        onProgress({ phase: 'rutas', loaded: ++loaded, total: stops.length, label: `Rutas: ${station.nombre}` });
    });
    if (!entries.size) throw new Error('no routes');

    const catalog: RouteCatalog = {
        entries: [...entries.values()],
        timestamp: Date.now(),
        troncalCount: troncales.length,
        estacionCount: stops.length,
    };
    // With stations missing it's good for now, but not to keep all day
    if (!missing) {
        try {
            localStorage.setItem(KEY, JSON.stringify(catalog));
        } catch { /* no room: it will be loaded again next time */ }
    }
    return catalog;
}
