import { badRequest, num, respond } from '@/lib/server/respond';
import { rateLimit, tooMany } from '@/lib/server/rateLimit';
import { searchPlaces } from '@/lib/server/transit';

const limit = rateLimit('lugares', 400);

// GET /api/geocode?q=movistar arena[&lat&lng]
export async function GET(request: Request) {
    const { searchParams: q } = new URL(request.url);
    const query = (q.get('q') || '').trim();
    if (query.length < 2) return badRequest('Escribe al menos 2 letras');
    const wait = limit(request);
    if (wait) return tooMany('Hiciste muchas búsquedas seguidas.', wait);
    const lat = num(q.get('lat')), lng = num(q.get('lng'));
    return respond('los lugares', async () => ({
        places: await searchPlaces(query, lat !== null && lng !== null ? { lat, lng } : undefined),
    }), 300);
}
