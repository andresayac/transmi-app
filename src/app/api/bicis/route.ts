import { bikeFor, type BikeOption } from '@/lib/bikes';
import { parseCoord } from '@/lib/geo';
import { badRequest, respond } from '@/lib/server/respond';
import { getBikeStations } from '@/lib/server/transit';

// GET /api/bicis?desde=4.65,-74.06&hasta=4.66,-74.05 — doing that walk with a public bike, with what there is now
export async function GET(request: Request) {
    const { searchParams: q } = new URL(request.url);
    const from = parseCoord(q.get('desde')), to = parseCoord(q.get('hasta'));
    if (!from || !to) return badRequest('Faltan las coordenadas desde y hasta');
    return respond('las bicis', async (): Promise<{ bike: BikeOption | null }> => ({ bike: bikeFor(await getBikeStations(), from, to) }));
}
