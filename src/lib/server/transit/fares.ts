import 'server-only';

import { bodega, cached } from '../upstream';
import type { CardBalance } from '@/types/transit';

interface RawBalance {
    saldo_tarjeta: string;
    tipo: string;
    ultima_transaccion: string;
}

/** Balance of a TuLlave card, or null when the number isn't a card TransMilenio knows. */
export async function getCardBalance(cardNumber: string): Promise<CardBalance | null> {
    const data = await bodega<RawBalance[] | RawBalance | null>('lectura_tarjeta', { method: 'POST', body: { numero_tarjeta: cardNumber, consultar: 'true' }, whenEmpty: null });
    const first = Array.isArray(data) ? data[0] : data;
    const value = parseInt(first?.saldo_tarjeta || '');
    return first && !Number.isNaN(value) ? { value, kind: first.tipo || '', lastTransaction: first.ultima_transaccion || '' } : null;
}

/** 2026 fare, for when the file can't be read and there's no earlier reading */
const FARE_FALLBACK = 3550;

export function getFare(): Promise<number> {
    return cached('fare', 24 * 60 * 60 * 1000, async () => {
        const res = await fetch('https://firebasestorage.googleapis.com/v0/b/transmilenio-transmiapp.appspot.com/o/info.json?alt=media', {
            next: { revalidate: 86400 },
            signal: AbortSignal.timeout(8000),
        });
        const text = await res.text();
        const match = text.match(/TransMilenio\s*:\s*<\/strong>\s*([\d.]+)/i);
        const value = match ? parseInt(match[1].replace(/\./g, '')) : NaN;
        if (!Number.isFinite(value) || value <= 1000) throw new Error('fare not found');
        return value;
    }).catch(() => FARE_FALLBACK);
}
