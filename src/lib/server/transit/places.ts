import 'server-only';

import { cached } from '../upstream';
import { BOGOTA_BBOX, type LngLat } from '@/lib/geo';
import { findStations } from './stations';
import type { PlanPlace } from '@/types/transit';

interface PhotonFeature {
    geometry: { coordinates: LngLat };
    properties: {
        name?: string;
        street?: string;
        housenumber?: string;
        locality?: string;
        district?: string;
        city?: string;
        osm_value?: string;
    };
}

const PHOTON = 'https://photon.komoot.io';

function photonToPlace(f: PhotonFeature): PlanPlace | null {
    const p = f.properties;
    const [lng, lat] = f.geometry.coordinates;
    const street = [p.street, p.housenumber].filter(Boolean).join(' # ');
    const name = p.name || street;
    if (!name) return null;
    const detail = [p.name ? street : '', p.locality || p.district, p.city !== 'Bogotá' ? p.city : ''].filter(Boolean).join(', ');
    return { name, detail: detail || 'Bogotá', lat, lng, kind: 'place' };
}

export async function searchPlaces(query: string, near?: { lat: number; lng: number }): Promise<PlanPlace[]> {
    const q = query.trim();
    if (q.length < 2) return [];
    const [minLng, minLat, maxLng, maxLat] = BOGOTA_BBOX;
    const params = new URLSearchParams({ q, limit: '8', bbox: `${minLng},${minLat},${maxLng},${maxLat}` });
    params.set('lat', String(near?.lat ?? 4.65));
    params.set('lon', String(near?.lng ?? -74.1));

    const [stations, places] = await Promise.all([
        findStations(q, 4, true).catch(() => []),
        cached(`photon:${params.toString()}`, 10 * 60 * 1000, async () => {
            const res = await fetch(`${PHOTON}/api/?${params.toString()}`, {
                headers: { 'User-Agent': 'TransMi/3 (educational project)' },
                signal: AbortSignal.timeout(8000),
            });
            // A hiccup isn't "no results": don't remember it for ten minutes
            if (!res.ok) throw new Error(`photon ${res.status}`);
            const data = (await res.json()) as { features?: PhotonFeature[] };
            const seen = new Set<string>();
            return (data.features || [])
                .map(photonToPlace)
                .filter((p): p is PlanPlace => {
                    if (!p) return false;
                    const key = `${p.name}|${p.detail}`;
                    if (seen.has(key)) return false;
                    seen.add(key);
                    return true;
                });
        }).catch(() => [] as PlanPlace[]),
    ]);

    const stationPlaces: PlanPlace[] = stations.map((s) => ({
        name: s.nombre,
        detail: `Estación · ${s.direccion}`,
        lat: s.lat,
        lng: s.lng,
        kind: 'station',
    }));
    return [...stationPlaces, ...places].slice(0, 10);
}

export async function reverseGeocode(lat: number, lng: number): Promise<PlanPlace> {
    try {
        const res = await fetch(`${PHOTON}/reverse?lat=${lat}&lon=${lng}&limit=1`, {
            headers: { 'User-Agent': 'TransMi/3 (educational project)' },
            next: { revalidate: 3600 },
            signal: AbortSignal.timeout(6000),
        });
        const data = (await res.json()) as { features?: PhotonFeature[] };
        const place = data.features?.[0] ? photonToPlace(data.features[0]) : null;
        if (place) return { ...place, lat, lng };
    } catch { /* fall through */ }
    return { name: 'Punto en el mapa', detail: `${lat.toFixed(5)}, ${lng.toFixed(5)}`, lat, lng, kind: 'map' };
}
