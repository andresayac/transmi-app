import { beforeEach, expect, it, vi } from 'vitest';
import type { Arrival } from '@/types/transit';

const { bodega } = vi.hoisted(() => ({ bodega: vi.fn() }));
vi.mock('../upstream', async (original) => ({ ...(await original<typeof import('../upstream')>()), bodega }));
// Which buses each row is about, as the open data tells it
vi.mock('./coming', () => ({
    boardWithRealMinutes: async (rows: Arrival[]) => rows.map((row) => ({ ...row, following: 9, buses: row.code === '8' ? undefined : [`${row.code}-1`, `${row.code}-2`] })),
}));

const row = (code: string) => ({ ruta_sae: 1, ruta_extraida: code, destino_limpio: 'Portal Norte', labelparadero: '2 kms', labeltiempo: '4 min', color_ruta: '#f00', color_texto: '#fff' });
const bus = (label: string, ocupacion_bus: string) => ({ id: label, label, latitude: 4.6, longitude: -74.1, ocupacion_bus });
let routes: Record<string, unknown[] | Error> = {};

beforeEach(() => {
    vi.resetModules();
    bodega.mockImplementation(async (path: string, { body }: { body: { ruta: string } }) => {
        if (path === 'paradero/buses') return Object.keys(routes).map(row);
        const buses = routes[body.ruta];
        if (buses instanceof Error) throw buses;
        return buses;
    });
});

it('tells how full the next buses of each route come', async () => {
    routes = { B13: [bus('B13-1', 'LLENO'), bus('B13-2', 'VACIO')], 8: [bus('8-1', 'LLENO')], C15: [bus('C15-1', 'DESCONOCIDO'), bus('C15-2', 'MEDIO')], D24: new Error('down') };
    const { getArrivals } = await import('./live');
    const board = Object.fromEntries((await getArrivals('TM0110')).map((a) => [a.code, a]));
    expect(board.B13).toMatchObject({ occupancy: 'LLENO', followingOccupancy: 'VACIO' });
    // Not known which bus it is, the bus doesn't say, or the list doesn't come: the row stays without it
    expect(board['8']).not.toHaveProperty('occupancy');
    expect(board.C15).not.toHaveProperty('occupancy');
    expect(board.C15).toMatchObject({ followingOccupancy: 'MEDIO' });
    expect(board.D24).toMatchObject({ minutes: 4 });
    expect(board.B13).not.toHaveProperty('buses');
});
