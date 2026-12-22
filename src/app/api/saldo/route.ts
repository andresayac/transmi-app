import { NextResponse } from 'next/server';
import { bodega } from '@/lib/server/upstream';
import { respond } from '@/lib/server/respond';
import { rateLimit, tooMany } from '@/lib/server/rateLimit';

// Few enough that card numbers can't be tried one after another
const limit = rateLimit('saldo', 20);

// POST /api/saldo { numero_tarjeta } — TuLlave card balance
export async function POST(request: Request) {
    const { numero_tarjeta } = await request.json().catch(() => ({ numero_tarjeta: '' }));
    if (!numero_tarjeta || !/^\d{8,20}$/.test(String(numero_tarjeta))) {
        return NextResponse.json({ error: 'Número de tarjeta requerido' }, { status: 400 });
    }
    const wait = limit(request);
    if (wait) return tooMany('Consultaste el saldo muchas veces seguidas.', wait);
    // An empty answer is a card TransMilenio doesn't know
    return respond('el saldo', () => bodega<unknown>('lectura_tarjeta', { method: 'POST', body: { numero_tarjeta: String(numero_tarjeta), consultar: 'true' }, whenEmpty: [] }));
}
