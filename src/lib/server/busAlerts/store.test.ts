import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { StopEta } from '@/types/transit';

const getStopEtas = vi.fn<() => Promise<StopEta[]>>();
const sendPush = vi.fn<(target: unknown, message: { title: string }) => Promise<string>>();
vi.mock('../transit', () => ({
    getStopEtas,
    findRoute: async (code: string, name: string) => (code === 'ZZ9' ? null : { id: `id-${code}`, codigo: code, nombre: name }),
}));
vi.mock('../push', async (original) => ({ ...(await original<typeof import('../push')>()), sendPush }));

const { busAlertStatus, cancelBusAlert, createBusAlert, createSchema } = await import('./store');

const dataDir = mkdtempSync(path.join(tmpdir(), 'transmi-buses-'));
const files = () => readdirSync(path.join(dataDir, 'avisos-bus')).length;

beforeAll(() => {
    process.env.DATA_DIR = dataDir;
    vi.useFakeTimers({ toFake: ['Date', 'setInterval'] });
});
afterAll(() => {
    vi.useRealTimers();
    rmSync(dataDir, { recursive: true, force: true });
});
beforeEach(() => {
    getStopEtas.mockResolvedValue([]);
    sendPush.mockReset().mockResolvedValue('sent');
});

const eta = (label: string, minutes: number) => ({ label, minutes }) as StopEta;
const input = (phone: string, code = 'B13', lead = 5) => createSchema.parse({
    subscription: { endpoint: `https://fcm.googleapis.com/fcm/send/${phone}`, keys: { p256dh: 'BPx', auth: 'xyz' } },
    stop: { code: 'TM0110', name: 'Calle 72' },
    route: { code, destination: 'Portal Norte' },
    lead,
});
const create = async (...args: Parameters<typeof input>) => {
    const created = await createBusAlert(input(...args), undefined);
    if (typeof created === 'string') throw new Error(created);
    return created;
};
/** Let the loop look, and finish what it started */
const pass = async (seconds: number) => {
    await vi.advanceTimersByTimeAsync(seconds * 1000);
    await new Promise((resolve) => setTimeout(resolve, 30));
};

describe('bus alerts store', () => {
    it('only takes the times it offers', () => {
        expect(createSchema.safeParse({ ...input('a'), lead: 7 }).success).toBe(false);
    });

    it('watches the bus and tells the phone once', async () => {
        getStopEtas.mockResolvedValue([eta('T1', 7)]);
        const { id, next, tooClose } = await create('uno');
        expect({ next, tooClose }).toEqual({ next: 7, tooClose: null });
        await pass(20);
        expect(sendPush).not.toHaveBeenCalled();
        getStopEtas.mockResolvedValue([eta('T1', 5)]);
        await pass(20);
        await pass(60);
        expect(sendPush).toHaveBeenCalledTimes(1);
        expect(sendPush.mock.calls[0][1].title).toBe('Tu B13 llega en unos 5 min');
        expect(await busAlertStatus([id])).toEqual([]);
        expect(files()).toBe(0);
    });

    it('tries again when the message could not be sent', async () => {
        await create('dos');
        sendPush.mockResolvedValueOnce('failed');
        getStopEtas.mockResolvedValue([eta('T1', 4)]);
        await pass(65);
        await pass(20);
        expect(sendPush).toHaveBeenCalledTimes(2);
        expect(files()).toBe(0);
    });

    it('keeps one per route and stop, three per phone', async () => {
        const first = await create('tres');
        const again = await create('tres', 'B13', 10);
        expect((await busAlertStatus([first.id, again.id])).map((a) => a.id)).toEqual([again.id]);
        await create('tres', 'B11');
        await create('tres', 'B23');
        expect(await createBusAlert(input('tres', 'B74'), undefined)).toBe('too_many');
        expect(await createBusAlert(input('cuatro', 'ZZ9'), undefined)).toBe('no_route');
    });

    it('is cancelled only with its key', async () => {
        const { id, key } = await create('cinco');
        expect(await cancelBusAlert(id, 'x'.repeat(32))).toBe('forbidden');
        expect(await cancelBusAlert(id, key)).toBe('ok');
        expect(await cancelBusAlert(id, key)).toBe('not_found');
    });
});
