import { respond } from '@/lib/server/respond';
import { getZones } from '@/lib/server/transit';

// GET /api/zonas — SITP zones, with how many routes each one has
export async function GET() {
    return respond('las zonas', async () => ({ lista_zonas: await getZones() }), 3600);
}
