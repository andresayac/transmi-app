import 'server-only';

import { cached, loader, loaderList, UpstreamError } from '../upstream';
import { type LngLat, parseCoord, simplify } from '@/lib/geo';
import { colorForRouteCode } from '@/lib/color';
import { sameDirection } from '@/lib/direction';
import { matchRoutes, routesWithCode } from '@/lib/routes';
import type { RouteDetailNormalized } from '@/types/transit';
import type { RouteSearchResult } from '@/types/route';

/** Every route of the system with its timetable, one for each way: ~1,200, and they barely change. */
export function getRoutes(): Promise<RouteSearchResult[]> {
    return cached('routes', 6 * 60 * 60 * 1000, async () => {
        const list = await loaderList<RouteSearchResult>('searchRutaByTipo', 'lista_rutas', { tipo_ruta: 'TIPORUTA', search: '' }, 3600);
        if (!list.length) throw new UpstreamError('No routes returned', 502);
        return list.map(({ id, codigo, nombre, tipoServicio, color, horarios }) => ({ id, codigo, nombre: nombre.trim(), tipoServicio, color, horarios }));
    });
}

/** Routes by code or by where they go, the best answers first. */
export const searchRoutes = async (search: string): Promise<RouteSearchResult[]> => matchRoutes(await getRoutes(), search);

/** Every way of a code, and its variants. */
export const getRoutesWithCode = async (code: string): Promise<RouteSearchResult[]> => routesWithCode(await getRoutes(), code);

/** The route with this code that goes there. Each source writes destinations its own way. */
export async function findRoute(code: string, destination: string): Promise<RouteSearchResult | null> {
    const routes = await getRoutesWithCode(code);
    return routes.find((r) => r.nombre === destination) ?? routes.find((r) => sameDirection(r.nombre, destination)) ?? null;
}

/** Every route that stops there, once each (the feed repeats them by platform). */
export async function routesAtStation(stationId: string): Promise<RouteSearchResult[]> {
    const list = await loaderList<RouteSearchResult>('searchRutasByEstacionTroncales', 'lista_rutas', { estacion: stationId });
    return list.filter((r, i, arr) => arr.findIndex((x) => x.id === r.id) === i);
}

interface RawRouteInfo {
    '0'?: {
        codigo: string;
        tipoServicio: string;
        horarios?: { data?: { convencion: string; hora_inicio: string; hora_fin: string }[] };
        color: string;
        sistema: string;
        id: string;
        nombre: string;
        trazado?: string;
    };
    recorrido?: {
        data?: {
            codigo: string;
            coordenada: string;
            direccion: string;
            estadoNodo: string;
            id: string;
            nombre: string;
            posicion: number;
            sistema: string;
            tipo_parada?: string;
            vagon?: string;
        }[];
    };
}

export async function getRouteDetail(idRuta: string, nombre: string, codigo: string): Promise<RouteDetailNormalized> {
    const raw = await loader<RawRouteInfo>('infoRuta', { idRuta, nombre, codigo }, 3600);
    const info = raw['0'];
    const stops = (raw.recorrido?.data || [])
        .map((s) => {
            const c = parseCoord(s.coordenada);
            if (!c) return null;
            return {
                id: s.id,
                code: s.codigo,
                name: s.nombre,
                address: s.direccion,
                lat: c.lat,
                lng: c.lng,
                position: Number(s.posicion) || 0,
                platform: s.vagon || undefined,
                active: (s.estadoNodo || 'ACTIVO').toUpperCase() === 'ACTIVO',
                isPortal: /portal/i.test(s.nombre) || s.tipo_parada === '3',
            };
        })
        .filter((s): s is NonNullable<typeof s> => s !== null);

    let geometry: LngLat[] = [];
    if (info?.trazado) {
        try {
            const parsed = JSON.parse(info.trazado) as { type: string; coordinates: LngLat[] | LngLat[][] };
            const coords = parsed.type === 'MultiLineString' ? (parsed.coordinates as LngLat[][]).flat() : (parsed.coordinates as LngLat[]);
            geometry = simplify(coords, 0.00002);
        } catch { /* fall back to stops */ }
    }
    if (geometry.length < 2) geometry = stops.map((s) => [s.lng, s.lat] as LngLat);

    return {
        id: info?.id || idRuta,
        code: info?.codigo || codigo,
        name: info?.nombre || nombre,
        color: colorForRouteCode(info?.codigo || codigo, info?.color),
        system: info?.sistema || '',
        serviceType: info?.tipoServicio || '',
        schedules: info?.horarios?.data || [],
        stops,
        geometry,
    };
}
