import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cached, withBackup } from './upstream';

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-22T18:00:00Z'));
});

afterEach(() => {
    vi.useRealTimers();
});

const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

describe('cached', () => {
    it('keeps a value as long as the value itself says', async () => {
        const load = vi.fn(async () => load.mock.calls.length);
        const read = () => cached('by-value', (n: number) => (n === 1 ? 1000 : 60000), load);
        expect(await read()).toBe(1);
        later(1001);
        expect(await read()).toBe(2);
        later(1001);
        expect(await read()).toBe(2);
    });

    it('falls back to the last value on failure, unless that would mislead', async () => {
        const once = () => vi.fn(async () => 'old').mockResolvedValueOnce('old').mockRejectedValue(new Error('down'));
        const keep = once(), drop = once();
        await cached('keep', 1000, keep);
        await cached('drop', 1000, drop, { staleOnError: false });
        later(1001);
        expect(await cached('keep', 1000, keep)).toBe('old');
        await expect(cached('drop', 1000, drop, { staleOnError: false })).rejects.toThrow('down');
    });

    it('shares one load between simultaneous requests', async () => {
        const load = vi.fn(async () => 'x');
        await Promise.all([cached('shared', 1000, load), cached('shared', 1000, load)]);
        expect(load).toHaveBeenCalledTimes(1);
    });

    it("doesn't grow without limit, and drops first what expires first", async () => {
        const longLived = vi.fn(async () => 'catalog');
        await cached('catalog', 24 * 3600 * 1000, longLived);
        for (let i = 0; i < 1500; i++) await cached(`search:${i}`, 60000, async () => i);
        await cached('catalog', 24 * 3600 * 1000, longLived);
        expect(longLived).toHaveBeenCalledTimes(1); // still there after 1500 searches

        const again = vi.fn(async () => 'x');
        await cached('search:0', 60000, again);
        expect(again).toHaveBeenCalledTimes(1); // the early searches are gone
    });
});

describe('withBackup', () => {
    const down = () => Promise.reject(new Error('down'));
    const after = <T>(ms: number, value: T) => () => new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));

    it("doesn't bother the second source while the first one answers", async () => {
        const backup = vi.fn(async () => 'backup');
        expect(await withBackup(async () => 'main', backup)).toBe('main');
        expect(backup).not.toHaveBeenCalled();
    });

    it('uses it when the first one fails or takes too long', async () => {
        expect(await withBackup(down, async () => 'backup')).toBe('backup');
        expect(await withBackup(after(200, 'main'), async () => 'backup', 10)).toBe('backup');
        // Slow, but it was the only one
        expect(await withBackup(after(40, 'main'), down, 10)).toBe('main');
    });

    it("explains the first one's failure when both fail", async () => {
        await expect(withBackup(down, () => Promise.reject(new Error('backup down')))).rejects.toThrow(/^down$/);
    });
});
