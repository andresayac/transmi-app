import { badRequest, respond } from '@/lib/server/respond';
import { rateLimit, tooMany } from '@/lib/server/rateLimit';
import { getCardBalance } from '@/lib/server/transit';

// Few enough that card numbers can't be tried one after another
const limit = rateLimit('saldo', 20);

// POST /api/saldo { numero_tarjeta } → { card: { value, kind, lastTransaction } }, or { card: null } if TransMilenio doesn't know it
export async function POST(request: Request) {
    const { numero_tarjeta: number } = (await request.json().catch(() => null)) ?? {};
    if (!/^\d{8,20}$/.test(String(number ?? ''))) return badRequest('Escribe el número de la tarjeta, sin espacios');
    const wait = limit(request);
    if (wait) return tooMany('Consultaste el saldo muchas veces seguidas.', wait);
    return respond('el saldo', async () => ({ card: await getCardBalance(String(number)) }));
}
