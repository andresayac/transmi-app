import { NextResponse } from 'next/server';
import { busAlertStatus, createBusAlert, createSchema } from '@/lib/server/busAlerts/store';
import { rateLimit, tooMany } from '@/lib/server/rateLimit';
import { WATCH_ID } from '@/lib/server/watchStore';
import { MAX_BUS_ALERTS } from '@/lib/busAlerts';

export const runtime = 'nodejs';

const noStore = { 'Cache-Control': 'no-store' };
const limit = rateLimit('avisos-bus', 40);

const refused = {
    no_route: { status: 404, error: 'No encontramos esa ruta en TransMilenio.' },
    too_many: { status: 409, error: `Ya tienes ${MAX_BUS_ALERTS} avisos de bus. Quita uno para pedir otro.` },
    full: { status: 503, error: 'Los avisos están llenos. Intenta más tarde.' },
};

// GET /api/avisos/bus?ids=a,b → { alerts: [{ id, next }] }: those still waiting for their bus
export async function GET(request: Request) {
    const ids = (new URL(request.url).searchParams.get('ids') ?? '').split(',').filter((id) => WATCH_ID.test(id)).slice(0, 10);
    return NextResponse.json({ alerts: await busAlertStatus(ids) }, { headers: noStore });
}

// POST /api/avisos/bus { subscription, stop, route, lead } → { id, key, next, tooClose }
export async function POST(request: Request) {
    const wait = limit(request);
    if (wait) return tooMany('Hubo muchos intentos seguidos.', wait);
    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });

    try {
        const created = await createBusAlert(parsed.data, request.headers.get('origin') ?? undefined);
        if (typeof created === 'string') return NextResponse.json({ error: refused[created].error }, { status: refused[created].status });
        return NextResponse.json(created, { headers: noStore });
    } catch (err) {
        console.error('[avisos] no se pudo crear el aviso de bus', err instanceof Error ? err.message : err);
        return NextResponse.json({ error: 'No pudimos activar el aviso. Intenta de nuevo en un momento.' }, { status: 502 });
    }
}
