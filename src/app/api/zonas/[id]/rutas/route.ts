import { respond } from '@/lib/server/respond';
import { routesInZone } from '@/lib/server/transit';

// GET /api/zonas/:id/rutas — zonal routes of a SITP zone
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return respond('las rutas de la zona', async () => ({ lista_rutas: await routesInZone(id) }), 300);
}
