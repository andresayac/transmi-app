import { NextResponse } from 'next/server';
import { rateLimit, tooMany } from '@/lib/server/rateLimit';
import { keepTransfer, MAX_BOX, transferSchema } from '@/lib/server/transfers';

export const runtime = 'nodejs';

const limit = rateLimit('pasar', 20);

// POST /api/pasar { id, box }: data encrypted by a phone, for another one to pick up within 15 minutes
export async function POST(request: Request) {
    const wait = limit(request);
    if (wait) return tooMany('Creaste muchos códigos seguidos.', wait);
    const raw = await request.text();
    if (raw.length > MAX_BOX + 200) return NextResponse.json({ error: 'Tus datos ocupan demasiado para pasarlos así.' }, { status: 413 });
    let body: unknown = null;
    try { body = JSON.parse(raw); } catch { /* invalid JSON */ }
    const parsed = transferSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });

    const result = keepTransfer(parsed.data.id, parsed.data.box);
    if (result === 'taken') return NextResponse.json({ error: 'Ese código ya se usó. Crea otro.' }, { status: 409 });
    if (result === 'full') return NextResponse.json({ error: 'Hay muchos traspasos en este momento. Intenta en unos minutos.' }, { status: 503 });
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}
