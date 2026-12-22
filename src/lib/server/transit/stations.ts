import 'server-only';

import { cached, loaderList, UpstreamError } from '../upstream';
import { haversine, parseCoord } from '@/lib/geo';
import { plainText } from '@/lib/text';
import type { Parada } from '@/types/explorar';
import type { StationMapEntry } from '@/types/station';

/** Stations and stops whose name, code or address matches, as TransMilenio lists them. */
export function searchStops(search: string, revalidate = 300): Promise<Parada[]> {
    return loaderList<Parada>('getParaderosList', 'listParadas', { search }, revalidate);
}

/** One search of the catalog, asked again once if it fails. */
function fetchParadas(search: string): Promise<Parada[]> {
    const ask = () => searchStops(search, 7200);
    return ask().catch(ask);
}

const round5 = (n: number) => Math.round(n * 1e5) / 1e5;

export interface StationCatalog {
    stations: StationMapEntry[];
    /** False when a search failed, so stops may be missing: fine to show, not to keep */
    complete: boolean;
}

export function getStationCatalog(): Promise<StationCatalog> {
    return cached<StationCatalog>('stations', (c) => (c.complete ? 2 * 60 * 60 * 1000 : 60 * 1000), async (previous) => {
        // "a" alone returns ~6700 stops, but a few names don't contain it
        const terms = ['a', 'e', 'o', 'portal', 'calle', 'carrera', 'estacion'];
        const batches = await Promise.allSettled(terms.map(fetchParadas));
        const complete = batches.every((b) => b.status === 'fulfilled');
        // The last complete catalog beats a new one with holes: failing here keeps it
        if (!complete && previous?.complete) throw new UpstreamError('Stations catalog came back incomplete', 502);

        const byId = new Map<string, Parada>();
        for (const batch of batches) {
            if (batch.status !== 'fulfilled') continue;
            for (const p of batch.value) if (!byId.has(p.id)) byId.set(p.id, p);
        }

        const stations: StationMapEntry[] = [];
        for (const p of byId.values()) {
            const c = parseCoord(p.coordenada);
            if (!c) continue;
            // 5 decimals ≈ 1 m: plenty for a stop, and ~150 KB lighter than the feed's 15 digits
            stations.push({ id: p.id, codigo: p.codigo, nombre: p.nombre, direccion: p.direccion, lat: round5(c.lat), lng: round5(c.lng), sistema: p.sistema });
        }
        if (!stations.length) throw new UpstreamError('No stations returned', 502);
        return { stations, complete };
    });
}

export async function getStations(): Promise<StationMapEntry[]> {
    return (await getStationCatalog()).stations;
}

export async function findStations(query: string, limit = 6, onlyTroncal = false): Promise<StationMapEntry[]> {
    const q = plainText(query.replace(/^estaci[oó]n\s+/i, ''));
    if (q.length < 2) return [];
    const stations = await getStations();
    const scored: { s: StationMapEntry; score: number }[] = [];
    for (const s of stations) {
        if (onlyTroncal && s.sistema !== 'TransMilenio') continue;
        const name = plainText(s.nombre);
        const code = s.codigo.toLowerCase();
        let score = -1;
        if (name === q || code === q) score = 100;
        else if (name.startsWith(q)) score = 80;
        else if (name.includes(q)) score = 60;
        else if (code.startsWith(q)) score = 50;
        if (score < 0) continue;
        // Troncal stations first: they are what people usually mean
        if (s.sistema === 'TransMilenio') score += 15;
        scored.push({ s, score });
    }
    return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.s);
}

export async function nearestStations(lat: number, lng: number, limit = 5, sistema?: string): Promise<(StationMapEntry & { distanceM: number })[]> {
    const stations = await getStations();
    return stations
        .filter((s) => !sistema || s.sistema === sistema)
        .map((s) => ({ ...s, distanceM: haversine({ lat, lng }, s) }))
        .sort((a, b) => a.distanceM - b.distanceM)
        .slice(0, limit);
}
