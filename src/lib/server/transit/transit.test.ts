import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Answer = { status?: number; body: unknown } | Error;

/** Answers for the next requests, by a piece of the URL. A list is used in order; its last answer repeats. */
let answers: [match: string, Answer | Answer[]][] = [];
let asked: string[] = [];

const respondTo = (url: string): Answer => {
    const found = answers.find(([match]) => url.includes(match));
    if (!found) throw new Error(`unexpected request: ${url}`);
    const [, answer] = found;
    if (!Array.isArray(answer)) return answer;
    return answer.length > 1 ? answer.shift()! : answer[0];
};

const fetchStub = vi.fn(async (input: string | URL) => {
    const url = String(input);
    asked.push(url);
    const answer = respondTo(url);
    if (answer instanceof Error) throw answer;
    const text = typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body);
    return new Response(text, { status: answer.status ?? 200 });
});

/** A fresh copy of the module, so every test starts with an empty cache */
async function transit() {
    vi.resetModules();
    return import('.');
}

const later = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);

beforeEach(() => {
    answers = [];
    asked = [];
    vi.stubEnv('PROXY_BASE', '');
    vi.stubGlobal('fetch', fetchStub);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-22T13:12:00-05:00'));
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

// ─── Planner ────────────────────────────────────────────

const at = (hhmmss: string) => Date.parse(`2026-12-22T${hhmmss}-05:00`);
const time = (hhmmss: string) => ({ value: at(hhmmss) / 1000 });
const spot = { lat: 4.7, lng: -74.05 };
const walk = (text: string, meters: string) => ({ travel_mode: 'WALKING', duration: { text }, distance: { text: meters }, html_instructions: 'Caminar', start_location: spot, end_location: spot });
const ride = (code: string, departs: string, arrives: string, text: string) => ({
    travel_mode: 'TRANSIT', duration: { text }, distance: { text: '6.0 km' }, html_instructions: '', start_location: spot, end_location: spot,
    transit_details: { line: { id: code, color: '#f00', name: code, short_name: code, long_name: 'Destino' }, departure_time: time(departs), arrival_time: time(arrives) },
});

/** Two of the options the planner really gave at 13:12 on a Tuesday (Usme → Calle 26). */
const direct = {
    durationValue: 3829, walkDistanceMeters: 936, transferencias: 1, departure_time: time('13:47:50'), arrival_time: time('14:51:39'),
    steps: [walk('4 min', '355 m'), ride('K54', '13:52:45', '14:43:57', '51 min'), walk('7 min', '581 m')],
};
const sooner = {
    durationValue: 3852, walkDistanceMeters: 934, transferencias: 3, departure_time: time('13:28:11'), arrival_time: time('14:32:23'),
    steps: [
        walk('3 min', '225 m'), ride('B72', '13:31:30', '13:56:23', '24 min'),
        walk('1 min', '85 m'), ride('L41', '13:59:51', '14:02:30', '2 min'),
        walk('< 1 min', '43 m'), ride('K10', '14:05:16', '14:24:41', '19 min'),
        walk('7 min', '581 m'),
    ],
};
const plan = (...legs: object[]) => ({ body: { data: { routes: legs.map((leg) => ({ legs: [leg] })) } } });
const usme = { name: 'Usme', lat: 4.533, lng: -74.119 }, calle26 = { name: 'Calle 26', lat: 4.645, lng: -74.101 };

describe('wayOf', () => {
    it.each([
        ['H712', 'G712 Bosa Estacion || H712 El Uval', 'El Uval'],
        ['G712', 'G712 Bosa Estacion || H712 El Uval', 'Bosa Estacion'],
        ['A856', 'A856 NQS/Comuneros  || L856 Tihuaque/Violetas', 'NQS/Comuneros'],
        ['599', 'Suba Gaitana ||  Bosa San Diego', 'Suba Gaitana / Bosa San Diego'],
        ['LL822', 'L822 Sidel || L822 Estacion  Av. 1 de Mayo', 'Sidel / Estacion Av. 1 de Mayo'],
        ['B13', 'Portal Norte', 'Portal Norte'],
    ])('tells where the %s goes', async (code, longName, way) => {
        const { wayOf } = await import('./planner');
        expect(wayOf(code, longName)).toBe(way);
    });
});

describe('planTrip', () => {
    it('puts first the option that arrives first, not the shortest one', async () => {
        answers = [['planeador', plan(direct, sooner)]];
        const { planTrip } = await transit();
        const [first, second] = await planTrip(usme, calle26);
        expect(first.arrivesAt).toBe(at('14:32:23'));
        expect(first.departsAt).toBe(at('13:28:11'));
        expect(first.tags).toEqual(['fastest']);
        expect(second.arrivesAt).toBe(at('14:51:39'));
        expect(second.tags).toEqual(['fewest-transfers']);
    });

    it('dates every leg and counts the waits at the stops', async () => {
        answers = [['planeador', plan(sooner)]];
        const { planTrip } = await transit();
        const [{ legs, durationMin }] = await planTrip(usme, calle26);
        expect(legs[0].startsAt).toBe(at('13:28:11'));
        expect(legs[1]).toMatchObject({ startsAt: at('13:31:30'), endsAt: at('13:56:23'), waitMin: 0 });
        expect(legs[2].startsAt).toBe(at('13:56:23')); // off the bus, walking
        expect(legs[3]).toMatchObject({ startsAt: at('13:59:51'), waitMin: 2 });
        expect(legs[5]).toMatchObject({ startsAt: at('14:05:16'), waitMin: 2 });
        expect(legs[6].endsAt).toBe(at('14:32:23'));
        // With the waits the legs add up to the trip (each one is rounded to minutes)
        const total = legs.reduce((sum, l) => sum + l.durationMin + (l.waitMin ?? 0), 0);
        expect(Math.abs(total - durationMin)).toBeLessThanOrEqual(4);
        expect(legs.reduce((sum, l) => sum + l.durationMin, 0)).toBeLessThan(durationMin - 4);
    });

    it('still works if the planner stops sending times', async () => {
        const bare = (durationValue: number) => ({ ...direct, durationValue, departure_time: undefined, arrival_time: undefined });
        answers = [['planeador', plan(bare(4000), bare(3000))]];
        const { planTrip } = await transit();
        const options = await planTrip(usme, calle26);
        expect(options.map((o) => o.durationMin)).toEqual([50, 67]);
        expect(options[0].departsAt).toBeUndefined();
        expect(options[0].legs[0].startsAt).toBeUndefined();
    });

    it("never answers with an old plan, not even when the planner is down", async () => {
        answers = [['planeador', [plan(sooner), plan(direct), new Error('timeout')]]];
        const { planTrip } = await transit();
        await planTrip(usme, calle26);
        await planTrip(usme, calle26);
        expect(asked.filter((url) => url.includes('planeador'))).toHaveLength(1); // the same question seconds later
        later(60);
        expect((await planTrip(usme, calle26))[0].arrivesAt).toBe(at('14:51:39'));
        later(60);
        await expect(planTrip(usme, calle26)).rejects.toThrow();
    });
});

// ─── Live data ──────────────────────────────────────────

describe('live data', () => {
    it('reads an empty answer as nothing coming', async () => {
        answers = [['transmi-app', { body: '' }]];
        const { getArrivals, getLiveBuses, getStopEtas } = await transit();
        expect(await getArrivals('TM0002')).toEqual([]);
        expect(await getStopEtas('TM0002', 'B13', '1', 'Portal Norte')).toEqual([]);
        expect(await getLiveBuses('B13', 'Portal Norte')).toEqual([]);
    });

    it("reads 400 as a route that isn't running now", async () => {
        answers = [['/buses', { status: 400, body: { title: 'Bad Request', status: 400, detail: 'Service Not Available' } }]];
        const { getLiveBuses } = await transit();
        expect(await getLiveBuses('H645', '')).toEqual([]);
    });

    it.each([
        ['an error inside a 200', { body: { error: 'token' } }],
        ['a rejected installation id', { status: 403, body: { error: 'forbidden' } }],
        ['a server error', { status: 503, body: '' }],
        ['a page instead of data', { body: '<html>' }],
        ['no connection', new Error('fetch failed')],
    ] as [string, Answer][])("doesn't pass %s off as no buses", async (_, answer) => {
        answers = [['transmi-app', answer]];
        const { getArrivals, getLiveBuses, getStopEtas } = await transit();
        await expect(getArrivals('TM0002')).rejects.toThrow();
        await expect(getLiveBuses('B13', '')).rejects.toThrow();
        await expect(getStopEtas('TM0002', 'B13', '1', '')).rejects.toThrow();
    });
});

// ─── Catalog ────────────────────────────────────────────

const stop = (id: string) => ({ id, codigo: id, nombre: `Parada ${id}`, direccion: '', coordenada: '4.65,-74.06', sistema: 'TransMiZonal' });
const found = (...ids: string[]) => ({ body: { STATUS: 1, listParadas: ids.map(stop) } });
const down: Answer = { status: 502, body: '' };

describe('stations catalog', () => {
    it('asks again once for a search that fails', async () => {
        answers = [['search=portal', [down, found('P1')]], ['getParaderosList', found('A1')]];
        const { getStationCatalog } = await transit();
        const { stations, complete } = await getStationCatalog();
        expect(complete).toBe(true);
        expect(stations.map((s) => s.id).sort()).toEqual(['A1', 'P1']);
    });

    it('keeps an incomplete catalog only for a minute', async () => {
        answers = [['search=portal', [down, down, found('P1')]], ['getParaderosList', found('A1')]];
        const { getStationCatalog } = await transit();
        expect((await getStationCatalog()).complete).toBe(false);
        later(30);
        expect((await getStationCatalog()).complete).toBe(false);
        later(31);
        expect((await getStationCatalog()).stations).toHaveLength(2);
    });

    it('prefers the last complete catalog to a new one with holes', async () => {
        answers = [['search=portal', [found('P1'), down]], ['getParaderosList', found('A1')]];
        const { getStationCatalog } = await transit();
        await getStationCatalog();
        later(3 * 60 * 60);
        const { stations, complete } = await getStationCatalog();
        expect(complete).toBe(true);
        expect(stations).toHaveLength(2);
    });

    it('fails when nothing came back', async () => {
        answers = [['getParaderosList', down]];
        const { getStationCatalog } = await transit();
        await expect(getStationCatalog()).rejects.toThrow();
    });
});

describe('recharge points', () => {
    it("doesn't remember an empty list for hours", async () => {
        const point = { nombre: 'Tienda', direccion: 'Cl 72', latitud: 4.65, longitud: -74.06, localidad: '', wks: '', exs: '', hds: '' };
        answers = [['puntos_recarga', [{ body: [] }, { body: [point] }]]];
        const { getServicePoints } = await transit();
        await expect(getServicePoints('recarga')).rejects.toThrow();
        expect(await getServicePoints('recarga')).toHaveLength(1);
    });
});

// ─── Lists from loader.php ──────────────────────────────

describe('catalog lists', () => {
    it("an answer without the list is a failure, not \"there's nothing\"", async () => {
        answers = [['loader.php', { body: { STATUS: false, error: 'db' } }]];
        const { getTroncales, getZones, routesAtStation, routesInZone, searchRoutes, searchStops } = await transit();
        for (const ask of [getTroncales, getZones, () => routesAtStation('1'), () => routesInZone('1'), () => searchRoutes('B2'), () => searchStops('portal')]) {
            await expect(ask()).rejects.toMatchObject({ status: 502 });
        }
    });

    it('nothing found is an empty list', async () => {
        answers = [['searchRutaByTipo', { body: { lista_rutas: [], STATUS: false } }]];
        const { searchRoutes } = await transit();
        await expect(searchRoutes('zzzz')).resolves.toEqual([]);
    });

    it('lists each route of a station once', async () => {
        answers = [['searchRutasByEstacionTroncales', { body: { lista_rutas: [{ id: '1' }, { id: '2' }, { id: '1' }] } }]];
        const { routesAtStation } = await transit();
        await expect(routesAtStation('50')).resolves.toEqual([{ id: '1' }, { id: '2' }]);
    });

    it("keeps people's names and e-mails out of the zones", async () => {
        answers = [['zonaOperacional', { body: { lista_zonas: [{ id: '3', nombre: 'Suba', cantiad: '40', nombreZonal: 'Una persona', correo: 'persona@example.com', estado: '1' }] } }]];
        const { getZones } = await transit();
        await expect(getZones()).resolves.toEqual([{ id: '3', nombre: 'Suba', cantiad: '40' }]);
    });
});

describe('card balance', () => {
    it('reads the balance, and tells an unknown card from a failure', async () => {
        const { getCardBalance } = await transit();
        answers = [['lectura_tarjeta', [
            { body: [{ saldo_tarjeta: '7100', tipo: 'Personalizada', ultima_transaccion: '2026-12-21 12:00:00 UTC' }] },
            { body: '' },
            { status: 500, body: '' },
        ]]];
        await expect(getCardBalance('1010000000000001')).resolves.toEqual({ value: 7100, kind: 'Personalizada', lastTransaction: '2026-12-21 12:00:00 UTC' });
        await expect(getCardBalance('1010000000000002')).resolves.toBeNull();
        await expect(getCardBalance('1010000000000003')).rejects.toMatchObject({ status: 500 });
    });
});
