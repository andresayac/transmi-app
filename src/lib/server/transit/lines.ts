import 'server-only';

import { loaderList } from '../upstream';
import { orderAlongLine } from '@/lib/geo';
import { plainText } from '@/lib/text';
import { getStations } from './stations';
import type { RouteSearchResult } from '@/types/route';
import type { Estacion, Troncal, ZonaOperacional } from '@/types/explorar';

export function getTroncales(): Promise<Troncal[]> {
    return loaderList<Troncal>('allTroncales', 'lista_troncales', {}, 3600);
}

/** "A", "Caracas", "troncal NQS" → that troncal, by letter or name. */
export async function findTroncal(query: string): Promise<Troncal | null> {
    const q = plainText(query.replace(/^troncal\s+/i, ''));
    if (!q) return null;
    const troncales = await getTroncales();
    return troncales.find((t) => t.letra.toLowerCase() === q) ?? troncales.find((t) => plainText(t.nombre).includes(q)) ?? null;
}

/**
 * Stations of a troncal in line order, with coordinates. The upstream list is
 * alphabetical and has no coordinates; we join them from the stations catalog.
 */
export async function getTroncalStations(troncalId: string): Promise<Estacion[]> {
    const [listed, stations] = await Promise.all([
        loaderList<Estacion>('estacionesByTroncal', 'lista_estaciones', { troncal: troncalId }, 3600),
        getStations().catch(() => []),
    ]);
    const byCode = new Map(stations.map((s) => [s.codigo, s]));
    const list = listed.map((e) => {
        const s = byCode.get(e.codigo);
        return s ? { ...e, coordenada: e.coordenada || `${s.lat},${s.lng}` } : e;
    });
    return orderAlongLine(list, (e) => {
        const s = byCode.get(e.codigo);
        return s ? { lat: s.lat, lng: s.lng } : null;
    });
}

export async function getZones(): Promise<ZonaOperacional[]> {
    const zones = await loaderList<ZonaOperacional>('zonaOperacional', 'lista_zonas', { tipo_ruta: '8' }, 3600);
    // The feed also names the person in charge of each zone and their e-mail: nobody needs that here
    return zones.map(({ id, nombre, cantiad }) => ({ id, nombre, cantiad }));
}

/** "Suba", "zona Usme" → that SITP zone. Names pair areas ("Ciudad Bolívar / Usme"): any part matches. */
export async function findZone(query: string): Promise<ZonaOperacional | null> {
    const q = plainText(query.replace(/^zona\s+/i, ''));
    if (!q) return null;
    const zones = await getZones();
    return zones.find((z) => z.nombre.split('/').some((part) => plainText(part) === q))
        ?? zones.find((z) => plainText(z.nombre).includes(q))
        ?? null;
}

export function routesInZone(zoneId: string): Promise<RouteSearchResult[]> {
    return loaderList<RouteSearchResult>('searchRutaByTipo', 'lista_rutas', { tipo_ruta: '8', zona: zoneId });
}
