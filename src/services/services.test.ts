import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/dataSaver', () => ({ isDataSaver: () => false }));

type Reply = { status?: number; body: unknown };
let reply: (url: string) => Reply;
let asked: string[];
let kept: Map<string, string>;

/** Fresh modules, so every test starts with nothing remembered */
async function services() {
    vi.resetModules();
    return { ...(await import('./transmilenio')), ...(await import('./stationCatalog')), ...(await import('./routeCatalog')) };
}

beforeEach(() => {
    asked = [];
    kept = new Map();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-22T13:00:00-05:00'));
    vi.stubGlobal('window', {});
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => kept.get(key) ?? null,
        setItem: (key: string, value: string) => { kept.set(key, value); },
        removeItem: (key: string) => { kept.delete(key); },
    });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
        asked.push(url);
        const { status = 200, body } = reply(url);
        return Response.json(body, { status });
    }));
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

const later = (hours: number) => vi.setSystemTime(Date.now() + hours * 60 * 60 * 1000);

describe('answers that barely change', () => {
    it('are asked once while recent, even by two screens at the same time', async () => {
        reply = () => ({ body: { lista_troncales: [{ id: '1' }] } });
        const { getTroncales } = await services();
        await Promise.all([getTroncales(), getTroncales()]);
        await getTroncales();
        expect(asked).toHaveLength(1);
        later(2);
        await getTroncales();
        expect(asked).toHaveLength(2);
    });

    it("don't keep a failure", async () => {
        reply = () => ({ status: 502, body: { error: 'No pudimos obtener las troncales.' } });
        const { getTroncales } = await services();
        await expect(getTroncales()).rejects.toThrow('No pudimos obtener las troncales.');
        reply = () => ({ body: { lista_troncales: [{ id: '1' }] } });
        await expect(getTroncales()).resolves.toHaveLength(1);
    });
});

describe('station catalog', () => {
    const portal = { id: '1', nombre: 'Portal Norte' };

    it('comes from the phone at once and refreshes when a day old', async () => {
        reply = () => ({ body: { stations: [portal], complete: true } });
        const { getStationCatalog } = await services();
        await getStationCatalog();
        await getStationCatalog();
        expect(asked).toHaveLength(1);
        later(25);
        await expect(getStationCatalog()).resolves.toEqual([portal]);
        expect(asked).toHaveLength(2);
    });

    it("isn't kept when it came incomplete", async () => {
        reply = () => ({ body: { stations: [portal], complete: false } });
        const { getStationCatalog } = await services();
        await expect(getStationCatalog()).resolves.toEqual([portal]);
        expect(kept.size).toBe(0);
    });
});

describe('route catalog', () => {
    const network = (broken: string[] = []) => (url: string): Reply => {
        if (url === '/api/troncales') return { body: { lista_troncales: [{ id: 'A', nombre: 'Caracas', letra: 'A', color: '#00f' }] } };
        if (url.endsWith('/estaciones')) return { body: { lista_estaciones: [{ id: '1', nombre: 'Calle 72' }, { id: '2', nombre: 'Calle 76' }] } };
        if (broken.some((id) => url.includes(`/estaciones/${id}/`))) return { status: 502, body: { error: 'x' } };
        return { body: { lista_rutas: [{ id: '10', codigo: 'B11', nombre: 'Portal Norte' }, { id: url.includes('/1/') ? '20' : '30', codigo: 'H20', nombre: 'Portal Tunal' }] } };
    };

    it('has every route once and is kept for the day', async () => {
        reply = network();
        const { loadRouteCatalog, keptRouteCatalog } = await services();
        const catalog = await loadRouteCatalog(() => undefined);
        expect(catalog.entries.map((e) => e.id).sort()).toEqual(['10', '20', '30']);
        expect(keptRouteCatalog()).toEqual(catalog);
        later(25);
        expect(keptRouteCatalog()).toBeNull();
    });

    it("works with a station missing, but isn't kept like that", async () => {
        reply = network(['2']);
        const { loadRouteCatalog, keptRouteCatalog } = await services();
        await expect(loadRouteCatalog(() => undefined)).resolves.toMatchObject({ estacionCount: 2 });
        expect(keptRouteCatalog()).toBeNull();
    });

    it('fails when no station answered, instead of showing an empty catalog', async () => {
        reply = network(['1', '2']);
        const { loadRouteCatalog } = await services();
        await expect(loadRouteCatalog(() => undefined)).rejects.toThrow();
    });
});
