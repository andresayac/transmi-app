import 'server-only';

import { z } from 'zod/v4';
import { TRANSFER_MS } from '@/lib/transfer';

/**
 * Data on its way from one phone to another (see lib/transfer.ts). It comes
 * encrypted with a code only those two phones have, and it's kept in memory,
 * never on disk, until the other one picks it up or 15 minutes go by.
 */

/** ~500 trips and everything else take under 200 KB */
export const MAX_BOX = 600 * 1024;
const MAX_ALL = 60 * 1024 * 1024;

export const TRANSFER_ID = /^[0-9a-f]{32}$/;
export const transferSchema = z.object({
    id: z.string().regex(TRANSFER_ID),
    box: z.string().min(1).max(MAX_BOX).regex(/^[A-Za-z0-9+/]+={0,2}$/),
});

interface Kept {
    /** null once the other phone has it */
    box: string | null;
    until: number;
}

// Shared through globalThis: each API route may be bundled apart
const g = globalThis as typeof globalThis & { __transfers?: Map<string, Kept> };
const kept = (g.__transfers ??= new Map<string, Kept>());

function dropOld(now: number) {
    for (const [id, { until }] of kept) if (until <= now) kept.delete(id);
}

export function keepTransfer(id: string, box: string, now = Date.now()): 'ok' | 'taken' | 'full' {
    dropOld(now);
    if (kept.has(id)) return 'taken';
    let size = box.length;
    for (const one of kept.values()) size += one.box?.length ?? 0;
    if (size > MAX_ALL) return 'full';
    kept.set(id, { box, until: now + TRANSFER_MS });
    // Nobody may ask again: it goes away by itself
    setTimeout(() => dropOld(Date.now()), TRANSFER_MS + 1000).unref?.();
    return 'ok';
}

/** null: there's nothing with that name, or not anymore. */
export function getTransfer(id: string, now = Date.now()): Kept | null {
    dropOld(now);
    return kept.get(id) ?? null;
}

/** The other phone has it: only the fact is remembered, for the first one to know. */
export function finishTransfer(id: string, now = Date.now()): boolean {
    const one = getTransfer(id, now);
    if (one) one.box = null;
    return one !== null;
}
