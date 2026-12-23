import { badRequest, num, respond } from '@/lib/server/respond';
import { rateLimit, tooMany } from '@/lib/server/rateLimit';
import { reverseGeocode } from '@/lib/server/transit';

const limit = rateLimit('direccion', 200);

// GET /api/geocode/reverse?lat&lng
export async function GET(request: Request) {
    const { searchParams: q } = new URL(request.url);
    const lat = num(q.get('lat')), lng = num(q.get('lng'));
    if (lat === null || lng === null) return badRequest('Faltan coordenadas');
    const wait = limit(request);
    if (wait) return tooMany('Hiciste muchas búsquedas seguidas.', wait);
    return respond('la dirección', () => reverseGeocode(lat, lng), 3600);
}
