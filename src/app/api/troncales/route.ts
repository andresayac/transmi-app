import { respond } from '@/lib/server/respond';
import { getTroncales } from '@/lib/server/transit';

// GET /api/troncales — every troncal, with its letter and color
export async function GET() {
    return respond('las troncales', async () => ({ lista_troncales: await getTroncales() }), 3600);
}
