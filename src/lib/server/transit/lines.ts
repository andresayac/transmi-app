import 'server-only';

import { loaderList } from '../upstream';
import { orderAlongLine } from '@/lib/geo';
import { plainText } from '@/lib/text';
import { stationPlace } from '../gtfs/catalog';
import { getStations, getTroncales, listTroncalStations } from './stations';
import type { RouteSearchResult } from '@/types/route';
import type { Estacion, Troncal, ZonaOperacional } from '@/types/explorar';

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
 * The ones that aren't there are closed (the metro's works): only the official data knows where they are.
 */
export async function getTroncalStations(troncalId: string): Promise<Estacion[]> {
    const [listed, stations] = await Promise.all([listTroncalStations(troncalId), getStations().catch(() => null)]);
    const byId = new Map(stations?.map((s) => [s.id, s]));
    const placeOf = (e: Estacion) => byId.get(e.id) ?? stationPlace(e.id);
    const list = listed.map((e): Estacion => {
        const place = placeOf(e);
        return {
            ...e,
            // The code that the rest of the app knows it by: a station of two troncales has one in each
            codigo: byId.get(e.id)?.codigo ?? e.codigo,
            ...(place && { coordenada: `${place.lat},${place.lng}` }),
            ...(stations && !byId.has(e.id) && { closed: true }),
        };
    });
    return orderAlongLine(list, placeOf);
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
