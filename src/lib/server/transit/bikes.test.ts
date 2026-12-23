import { afterEach, expect, it, vi } from 'vitest';

const info = [
    { station_id: '60', name: '060 - CL 72 con KR 9', lat: 4.656153, lon: -74.057045 },
    { station_id: '1', name: 'Prueba', lat: -23.5, lon: -46.6 },
    { station_id: '7', name: '007 - Sin instalar', lat: 4.65, lon: -74.05 },
];
const status = (id: string, more = {}) => ({
    station_id: id, num_bikes_available: 12, num_docks_available: 5, is_installed: true, is_renting: true, is_returning: true,
    vehicle_types_available: [{ vehicle_type_id: 'FIT', count: 8 }, { vehicle_type_id: 'EFIT', count: 2 }, { vehicle_type_id: 'CARGO', count: 1 }, { vehicle_type_id: 'Handbike', count: 1 }], ...more,
});

afterEach(() => { vi.unstubAllGlobals(); });

const answers = (byName: Record<string, unknown>) => vi.stubGlobal('fetch', async (url: string) => {
    const stations = byName[url.split('/').pop()!];
    return stations ? Response.json({ data: { stations } }) : new Response('', { status: 503 });
});

it("reads the city's stations, with the bikes anybody can ride", async () => {
    vi.resetModules();
    answers({ station_information: info, station_status: [status('60'), status('1'), status('7', { is_installed: false })] });
    const { getBikeStations } = await import('./bikes');
    expect(await getBikeStations()).toEqual([{ name: 'CL 72 con KR 9', lat: 4.656153, lng: -74.057045, bikes: 10, electric: 2, docks: 5, renting: true, returning: true }]);
});

it('fails instead of saying there are none', async () => {
    vi.resetModules();
    answers({ station_information: info });
    const { getBikeStations } = await import('./bikes');
    await expect(getBikeStations()).rejects.toThrow();
});
