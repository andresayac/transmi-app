import 'server-only';

import { bodega, cached, UpstreamError } from '../upstream';
import { haversine } from '@/lib/geo';
import type { ServicePoint } from '@/types/transit';

interface RawPoint {
    nombre: string;
    direccion: string;
    latitud: number;
    longitud: number;
    localidad: string;
    wks: string;
    exs: string;
    hds: string;
}

export function getServicePoints(kind: 'recarga' | 'personalizacion'): Promise<ServicePoint[]> {
    return cached(`points:${kind}`, 12 * 60 * 60 * 1000, async () => {
        const data = await bodega<RawPoint[]>(kind === 'recarga' ? 'puntos_recarga' : 'puntos_personalizacion');
        // Never empty when it works: keep the last good list instead of showing none for 12 hours
        if (!Array.isArray(data) || !data.length) throw new UpstreamError(`No ${kind} points returned`, 502);
        return data
            .filter((p) => Number.isFinite(p.latitud) && Number.isFinite(p.longitud) && p.latitud !== 0)
            .map((p) => ({
                name: (p.nombre || '').trim(),
                address: (p.direccion || '').trim(),
                lat: +p.latitud.toFixed(6),
                lng: +p.longitud.toFixed(6),
                locality: p.localidad || '',
                hours: { wk: p.wks || '', sat: p.exs || '', hol: p.hds || '' },
            }));
    });
}

export async function nearestServicePoints(kind: 'recarga' | 'personalizacion', lat: number, lng: number, limit = 5): Promise<ServicePoint[]> {
    const points = await getServicePoints(kind);
    return points
        .map((p) => ({ ...p, distanceM: haversine({ lat, lng }, p) }))
        .sort((a, b) => a.distanceM! - b.distanceM!)
        .slice(0, limit);
}
