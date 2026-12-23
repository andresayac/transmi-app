import { respond } from '@/lib/server/respond';
import { getDetours } from '@/lib/server/transit';

// GET /api/desvios — the detours TransMilenio is reporting now, with the routes and stops they touch
export async function GET() {
    return respond('los desvíos', async () => ({ detours: await getDetours(), updatedAt: new Date().toISOString() }), 60);
}
