import 'server-only';

import { cached, UpstreamError } from '../upstream';
import type { BikeStation } from '@/lib/bikes';

/** Bogotá's public bikes (Tembici), in the open GBFS format: no key needed. */
const FEED = 'https://bogota.publicbikesystem.net/customer/gbfs/v2/en';
/** Not for everybody: the ones for cargo and the ones pedaled by hand */
const SPECIAL = /cargo|hand/i;

interface RawInfo { station_id: string; name: string; lat: number; lon: number }
interface RawStatus {
    station_id: string;
    vehicle_types_available?: { vehicle_type_id: string; count: number }[];
    num_bikes_available: number;
    num_docks_available: number;
    is_installed: boolean;
    is_renting: boolean;
    is_returning: boolean;
}

async function feed<T>(name: string): Promise<T[]> {
    const response = await fetch(`${FEED}/${name}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    const stations = response.ok ? (await response.json())?.data?.stations : null;
    if (!Array.isArray(stations)) throw new UpstreamError(`bikes:${name} returned no stations`, 502);
    return stations;
}

const inBogota = ({ lat, lon }: RawInfo) => lat > 4.4 && lat < 4.9 && lon > -74.3 && lon < -73.9;

/** Every station with what it has now. Half a minute old at most: a bike lasts little. */
export function getBikeStations(): Promise<BikeStation[]> {
    return cached('bikes', 30 * 1000, async () => {
        const [info, status] = await Promise.all([
            cached('bikes:info', 12 * 60 * 60 * 1000, () => feed<RawInfo>('station_information')),
            feed<RawStatus>('station_status'),
        ]);
        const now = new Map(status.map((s) => [s.station_id, s]));
        // The feed has a test station on the other side of the continent
        return info.filter(inBogota).flatMap((station) => {
            const s = now.get(station.station_id);
            if (!s?.is_installed) return [];
            const kinds = s.vehicle_types_available?.filter((kind) => !SPECIAL.test(kind.vehicle_type_id));
            const count = (list: { count: number }[]) => list.reduce((sum, kind) => sum + kind.count, 0);
            return [{
                // "060 - CL 72 con KR 9": the number means nothing to riders
                name: station.name.replace(/^\d+\s*-\s*/, ''),
                lat: station.lat,
                lng: station.lon,
                bikes: kinds ? count(kinds) : s.num_bikes_available,
                electric: kinds ? count(kinds.filter((kind) => /^E/i.test(kind.vehicle_type_id))) : 0,
                docks: s.num_docks_available,
                renting: s.is_renting,
                returning: s.is_returning,
            }];
        });
    }, { staleOnError: false });
}
