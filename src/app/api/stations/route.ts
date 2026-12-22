import { respond } from '@/lib/server/respond';
import { getStationCatalog } from '@/lib/server/transit';

// GET /api/stations — every station and zonal stop with coordinates (server cache: 2h).
// `complete: false` means some may be missing because TransMilenio's catalog failed: nobody keeps that one.
export async function GET() {
    return respond('las estaciones', async () => {
        const { stations, complete } = await getStationCatalog();
        return { stations, count: stations.length, complete };
    }, (data) => (data.complete ? 7200 : 0));
}
