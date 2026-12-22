import { respond } from '@/lib/server/respond';
import { searchRoutes } from '@/lib/server/transit';

// GET /api/routes/search?search=B23 — routes by code or destination
export async function GET(request: Request) {
    const search = new URL(request.url).searchParams.get('search')?.trim() || '';
    return respond('las rutas', async () => ({ lista_rutas: await searchRoutes(search) }), 300);
}
