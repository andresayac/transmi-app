import { NextResponse } from 'next/server';
import { rateLimit, tooMany } from '@/lib/server/rateLimit';
import { finishTransfer, getTransfer } from '@/lib/server/transfers';

export const runtime = 'nodejs';

type Context = { params: Promise<{ id: string }> };

const noStore = { 'Cache-Control': 'no-store' };
const limit = rateLimit('pasar-buscar', 60);
const gone = () => NextResponse.json({ error: 'No encontramos ese código. Revísalo, o crea otro en el teléfono de antes: cada uno sirve 15 minutos.' }, { status: 404, headers: noStore });

// GET /api/pasar/:id          → { box }: what the other phone left
// GET /api/pasar/:id?estado=1 → { taken }: whether it was picked up, for the phone that left it
export async function GET(request: Request, { params }: Context) {
    const { id } = await params;
    const one = getTransfer(id);
    if (new URL(request.url).searchParams.get('estado') === '1') return NextResponse.json({ taken: one ? one.box === null : null }, { headers: noStore });
    const wait = limit(request);
    if (wait) return tooMany('Hubo muchos intentos seguidos.', wait);
    return one?.box ? NextResponse.json({ box: one.box }, { headers: noStore }) : gone();
}

// DELETE /api/pasar/:id: the other phone already has it
export async function DELETE(_request: Request, { params }: Context) {
    return finishTransfer((await params).id) ? NextResponse.json({ ok: true }, { headers: noStore }) : gone();
}
