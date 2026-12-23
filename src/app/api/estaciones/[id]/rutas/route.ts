import { respond } from '@/lib/server/respond';
import { routesAtStation } from '@/lib/server/transit';

// GET /api/estaciones/:id/rutas — every route that stops at a station or zonal stop
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return respond('las rutas de la estación', async () => ({ lista_rutas: await routesAtStation(id) }), 300);
}
