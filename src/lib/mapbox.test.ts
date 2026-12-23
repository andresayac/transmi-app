import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/dataSaver', () => ({ isDataSaver: () => false }));

let session: Map<string, string>;

/** Fresh module: the provider is decided once per page */
async function mapbox(env: { token?: string; provider?: string } = {}) {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_MAPBOX_TOKEN', env.token ?? '');
    vi.stubEnv('NEXT_PUBLIC_MAP_PROVIDER', env.provider ?? '');
    return import('./mapbox');
}

beforeEach(() => {
    session = new Map();
    vi.stubGlobal('sessionStorage', { getItem: (key: string) => session.get(key) ?? null });
});
afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

describe('who draws the map', () => {
    it('is Mapbox with a token, OpenFreeMap without one', async () => {
        expect((await mapbox({ token: 'pk.x' })).mapProvider()).toBe('mapbox');
        expect((await mapbox()).mapProvider()).toBe('openfreemap');
    });

    it('remembers that Mapbox refused the token', async () => {
        session.set('transmi-map-provider', 'openfreemap');
        expect((await mapbox({ token: 'pk.x' })).mapProvider()).toBe('openfreemap');
    });

    it('can be chosen', async () => {
        expect((await mapbox({ token: 'pk.x', provider: 'openfreemap' })).mapProvider()).toBe('openfreemap');
    });
});

describe('forMapLibre', () => {
    it('drops only what MapLibre would reject the layer for', async () => {
        const { forMapLibre } = await mapbox();
        const layer = {
            id: 'x', type: 'circle' as const, source: 's', slot: 'top',
            paint: { 'circle-color': '#fff', 'circle-emissive-strength': 1 },
        };
        expect(forMapLibre(layer)).toEqual({ id: 'x', type: 'circle', source: 's', paint: { 'circle-color': '#fff' } });
        expect(layer.slot).toBe('top');
    });
});

describe('clusterZoom', () => {
    it('reads both ways of answering', async () => {
        const { clusterZoom } = await mapbox();
        type AnyMap = Parameters<typeof clusterZoom>[0];
        const map = (getClusterExpansionZoom: unknown) => ({ getSource: () => ({ getClusterExpansionZoom }) }) as unknown as AnyMap;
        await expect(clusterZoom(map((_id: number, done: (err: null, zoom: number) => void) => done(null, 14)), 's', 1)).resolves.toBe(14);
        await expect(clusterZoom(map(async () => 13), 's', 1)).resolves.toBe(13);
        await expect(clusterZoom(map(async () => { throw new Error('gone'); }), 's', 1)).rejects.toThrow('gone');
    });
});
