import { respond } from '@/lib/server/respond';
import { getRoutes } from '@/lib/server/transit';

// GET /api/rutas — every route of the system with its timetable (~27 KB compressed). The phone keeps it and searches there.
export async function GET() {
    return respond('las rutas', async () => ({ routes: await getRoutes() }), 3600);
}
