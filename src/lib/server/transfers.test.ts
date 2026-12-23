import { describe, expect, it } from 'vitest';
import { TRANSFER_MS } from '@/lib/transfer';
import { finishTransfer, getTransfer, keepTransfer, transferSchema } from './transfers';

const id = (n: number) => n.toString(16).padStart(32, '0');

describe('data on its way to another phone', () => {
    it('waits for it, and after that only the fact is kept', () => {
        expect(keepTransfer(id(1), 'AAAA', 0)).toBe('ok');
        expect(getTransfer(id(1), 1000)?.box).toBe('AAAA');
        expect(finishTransfer(id(1), 2000)).toBe(true);
        expect(getTransfer(id(1), 3000)).toMatchObject({ box: null });
        expect(keepTransfer(id(1), 'BBBB', 4000)).toBe('taken');
    });

    it('is gone after 15 minutes', () => {
        keepTransfer(id(2), 'AAAA', 0);
        expect(getTransfer(id(2), TRANSFER_MS - 1)).not.toBeNull();
        expect(getTransfer(id(2), TRANSFER_MS)).toBeNull();
        expect(finishTransfer(id(2), TRANSFER_MS)).toBe(false);
    });

    it("doesn't fill the server up", () => {
        const now = 10 * TRANSFER_MS, box = 'A'.repeat(600 * 1024);
        const results = Array.from({ length: 120 }, (_, i) => keepTransfer(id(100 + i), box, now));
        expect(results[0]).toBe('ok');
        expect(results.at(-1)).toBe('full');
        // And there's room again later
        expect(keepTransfer(id(999), box, now + TRANSFER_MS)).toBe('ok');
    });

    it('takes only something encrypted', () => {
        expect(transferSchema.safeParse({ id: id(1), box: 'QUJD' }).success).toBe(true);
        for (const bad of [{ id: '../x', box: 'QUJD' }, { id: id(1), box: '{"home":1}' }, { id: id(1) }]) expect(transferSchema.safeParse(bad).success).toBe(false);
    });
});
