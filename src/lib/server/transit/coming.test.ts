import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Arrival, StopEta } from '@/types/transit';
import type { OfficialBus } from '../gtfs/feed';
import { pace } from '../gtfs/pace';
import { boardWithRealMinutes, officialArrivals, withRealMinutes } from './coming';

/** A straight street, 10 km east, with a stop every kilometer (s0…s10), and the route that comes back along it */
const M = 1 / 110900;
const street = vi.hoisted(() => ({ paths: {} as Record<string, unknown> }));
vi.mock('../gtfs/paths', async (original) => {
    const real = await original<typeof import('../gtfs/paths')>();
    const { encodePolyline: encode } = await import('@/lib/tripShare');
    const ids = Array.from({ length: 11 }, (_, i) => `s${i}`);
    const meters = ['0', ...Array(10).fill('rs')].join(' ');
    const ends: [number, number][] = [[-74.15, 4.6], [-74.15 + 10000 / 110900, 4.6]];
    street.paths = {
        east: real.buildPath(encode(ends), ids.join(' '), meters),
        west: real.buildPath(encode([...ends].reverse()), [...ids].reverse().join(' '), meters),
    };
    return { ...real, pathOf: (id: string) => street.paths[id] ?? null };
});
vi.mock('../gtfs/catalog', async (original) => ({
    ...(await original<typeof import('../gtfs/catalog')>()),
    officialRoutes: (code: string) => ({ B13: ['east'], 3: ['east', 'west'] })[code] ?? [],
    officialName: (id: string) => ({ east: 'Portal Norte', west: 'Portal Tunal' })[id] ?? '',
    codesOf: () => ['B13'],
}));
vi.mock('../gtfs/feed', () => ({ measureTraffic: async () => true }));
vi.mock('./stations', () => ({ getStation: async (code: string) => (code === 'TM05' ? { id: 's5' } : null) }));
const { routesAtStation, getRouteDetail } = vi.hoisted(() => ({ routesAtStation: vi.fn(), getRouteDetail: vi.fn() }));
vi.mock('./routes', () => ({ routesAtStation, getRouteDetail }));

let now = Date.parse('2026-12-23T09:00:00-05:00');

const bus = (label: string, along: number): OfficialBus => ({ id: label, label, lat: 4.6, lng: -74.15 + along * M, at: now, nextStop: '', startsAt: null });
const eta = (label: string, distanceM: number, minutes: number) => ({ vehicleId: label, label, minutes, distanceM, occupancy: null, accessibility: '' }) as unknown as StopEta;
const arrival = (more: Partial<Arrival>): Arrival => ({
    routeId: 'east' as unknown as number, code: 'B13', destination: 'Portal Norte', label: '4 min', minutes: 4, distanceLabel: '2 kms', color: '#7ab800', textColor: '#fff', ...more,
});

/** What the feed says now. The city starts from zero each time: 19 km/h, a kilometer in 3.1 minutes. */
function buses(east: OfficialBus[], west: OfficialBus[] = []) {
    pace.learn(new Map([['east', east], ['west', west]]), now);
}

beforeEach(() => {
    now += 24 * 60 * 60 * 1000;
    vi.useFakeTimers({ toFake: ['Date'], now });
});

describe('withRealMinutes', () => {
    it('gives each bus the minutes from where it really is', async () => {
        buses([bus('T1', 1000), bus('T2', 4000)]);
        const etas = await withRealMinutes([eta('T1', 4000, 7), eta('T2', 1000, 2)], 'TM05', 'B13');
        expect(etas.map((e) => [e.label, e.minutes])).toEqual([['T2', 3], ['T1', 12]]);
    });

    it("counts by the distance when the open data doesn't have the bus", async () => {
        buses([]);
        expect((await withRealMinutes([eta('T9', 2000, 3)], 'TM05', 'B13'))[0].minutes).toBe(6);
    });

    it("leaves them as they came at a stop it doesn't know", async () => {
        const etas = [eta('T1', 4000, 7)];
        expect(await withRealMinutes(etas, 'nada', 'B13')).toBe(etas);
        expect(await withRealMinutes(etas, 'TM05', 'ZZ9')).toEqual(etas);
    });
});

describe('boardWithRealMinutes', () => {
    it('has the next bus and the one after it', async () => {
        buses([bus('T1', 3000), bus('T2', 1000), bus('ya pasó', 6000)]);
        expect(await boardWithRealMinutes([arrival({})], 'TM05')).toEqual([{ ...arrival({ minutes: 6, label: '6 min', distanceLabel: '2.0 km', following: 12 }), buses: ['T1', 'T2'] }]);
    });

    it('believes the service about a bus the open data is missing', async () => {
        buses([bus('T2', 500)]);
        const [row] = await boardWithRealMinutes([arrival({ minutes: 1, label: '1 min', distanceLabel: '1000 mts' })], 'TM05');
        expect([row.minutes, row.label, row.following]).toEqual([3, '3 min', 14]);
        // Which one the first is, nobody says
        expect(row.buses).toEqual([null, 'T2']);
    });

    it('says when it is arriving', async () => {
        buses([bus('T1', 4950)]);
        expect((await boardWithRealMinutes([arrival({ minutes: 0, distanceLabel: '50 mts' })], 'TM05'))[0].label).toBe('Llegando');
    });
});

describe('officialArrivals', () => {
    const route = (id: string, nombre: string, codigo = '3') => ({ id, codigo, nombre, color: '#80BA27', tipoServicio: 'TransMilenio' });

    it('tells apart the two ways of a route with one code', async () => {
        routesAtStation.mockResolvedValue([route('1', 'Portal Norte'), route('2', 'Portal Tunal')]);
        getRouteDetail.mockResolvedValue({ stops: [{ id: 's5' }] });
        buses([bus('T1', 4000)], [bus('T2', 8000)]);
        expect((await officialArrivals('TM05')).map((a) => [a.destination, a.minutes])).toEqual([['Portal Norte', 3], ['Portal Tunal', 9]]);
    });

    it("leaves out the way that doesn't stop there", async () => {
        routesAtStation.mockResolvedValue([route('1', 'Portal Norte'), route('2', 'Portal Tunal')]);
        getRouteDetail.mockImplementation(async (id: string) => ({ stops: [{ id: id === '1' ? 's5' : 'otra' }] }));
        buses([bus('T1', 4000)], [bus('T2', 8000)]);
        expect((await officialArrivals('TM05')).map((a) => a.destination)).toEqual(['Portal Norte']);
    });

    it("fails at a stop it doesn't know, instead of saying no bus is coming", async () => {
        await expect(officialArrivals('nada')).rejects.toThrow('no arrivals');
    });
});
