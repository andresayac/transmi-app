import 'server-only';

import { cached, loaderList, UpstreamError } from '../upstream';
import { haversine, parseCoord } from '@/lib/geo';
import { plainText } from '@/lib/text';
import { openStations, stationPlace } from '../gtfs/catalog';
import type { Estacion, Parada, Troncal } from '@/types/explorar';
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

/** Their search takes "_" as any letter: every stop in one answer (~7,500) */
const ANY = '_';
const FEWEST_STOPS = 5000;
/** Should that stop working: "a" alone gives ~6,700, but some names don't have one ("Br. Muzú", "Cl 72") */
const LETTERS = ['a', 'e', 'i', 'o', 'u', 'l', 'r'];

async function fetchAllParadas(): Promise<{ paradas: Parada[]; complete: boolean }> {
    const all = await fetchParadas(ANY).catch(() => []);
    if (all.length >= FEWEST_STOPS) return { paradas: all, complete: true };
    const batches = await Promise.allSettled(LETTERS.map(fetchParadas));
    return { paradas: [...all, ...batches.flatMap((b) => (b.status === 'fulfilled' ? b.value : []))], complete: batches.every((b) => b.status === 'fulfilled') };
}

/** The stations of a troncal as TransMilenio lists them: closed ones too, in alphabetical order and without coordinates. */
export const listTroncalStations = (troncalId: string): Promise<Estacion[]> =>
    loaderList<Estacion>('estacionesByTroncal', 'lista_estaciones', { troncal: troncalId }, 3600);

export const getTroncales = (): Promise<Troncal[]> => loaderList<Troncal>('allTroncales', 'lista_troncales', {}, 3600);

const allTroncalStations = async (): Promise<Estacion[]> =>
    (await Promise.all((await getTroncales()).map((troncal) => listTroncalStations(troncal.id)))).flat();

/** Open stations that the search leaves out some days (Avenida Jiménez, Ricaurte), taken from the troncales. */
async function missingStations(known: Set<string>): Promise<StationMapEntry[]> {
    const missing = new Set(openStations().filter((id) => !known.has(id)));
    if (!missing.size) return [];
    const found = new Map((await allTroncalStations()).filter((station) => missing.has(station.id)).map((station) => [station.id, station]));
    return [...found.values()].map(({ id, codigo, nombre, direccion }) => ({ id, codigo, nombre, direccion, ...stationPlace(id)!, sistema: 'TransMilenio' }));
}

const round5 = (n: number) => Math.round(n * 1e5) / 1e5;

export interface StationCatalog {
    stations: StationMapEntry[];
    /** False when a search failed, so stops may be missing: fine to show, not to keep */
    complete: boolean;
}

export function getStationCatalog(): Promise<StationCatalog> {
    return cached<StationCatalog>('stations', (c) => (c.complete ? 2 * 60 * 60 * 1000 : 60 * 1000), async (previous) => {
        const { paradas, complete } = await fetchAllParadas();
        // The last complete catalog beats a new one with holes: failing here keeps it
        if (!complete && previous?.complete) throw new UpstreamError('Stations catalog came back incomplete', 502);

        const byId = new Map<string, StationMapEntry>();
        for (const p of paradas) {
            const c = parseCoord(p.coordenada);
            if (!c || byId.has(p.id)) continue;
            // 5 decimals ≈ 1 m: plenty for a stop, and ~150 KB lighter than the feed's 15 digits
            byId.set(p.id, { id: p.id, codigo: p.codigo, nombre: p.nombre, direccion: p.direccion, lat: round5(c.lat), lng: round5(c.lng), sistema: p.sistema });
        }
        if (!byId.size) throw new UpstreamError('No stations returned', 502);
        const missing = await missingStations(new Set(byId.keys())).catch(() => null);
        return { stations: [...byId.values(), ...(missing ?? [])], complete: complete && missing !== null };
    });
}

export async function getStations(): Promise<StationMapEntry[]> {
    return (await getStationCatalog()).stations;
}

/** A station or stop by its code, "TM0002" or "151A01". */
export async function getStation(code: string): Promise<StationMapEntry | null> {
    const wanted = code.trim().toUpperCase();
    const stations = await getStations();
    const station = stations.find((s) => s.codigo.toUpperCase() === wanted);
    if (station || !wanted.startsWith('TM')) return station ?? null;
    // Where two troncales meet, the station has a code in each: Avenida Jiménez is TM0013 in Caracas and TM0070 in Américas
    const id = (await allTroncalStations().catch(() => [])).find((s) => s.codigo.toUpperCase() === wanted)?.id;
    return stations.find((s) => s.id === id) ?? null;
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
