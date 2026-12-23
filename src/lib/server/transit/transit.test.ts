import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Answer = { status?: number; body: unknown } | Error;

/** Answers for the next requests, by a piece of the URL. A list is used in order; its last answer repeats. */
let answers: [match: string, Answer | Answer[] | ((url: string) => Answer)][] = [];
let asked: string[] = [];

const respondTo = (url: string): Answer => {
    const found = answers.find(([match]) => url.includes(match));
    if (!found) throw new Error(`unexpected request: ${url}`);
    const [, answer] = found;
    if (typeof answer === 'function') return answer(url);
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
const ride = (code: string, departs: string, arrives: string, text: string, departure_stop?: object) => ({
    travel_mode: 'TRANSIT', duration: { text }, distance: { text: '6.0 km' }, html_instructions: '', start_location: spot, end_location: spot,
    transit_details: { departure_stop, line: { id: code, color: '#f00', name: code, short_name: code, long_name: 'Destino' }, departure_time: time(departs), arrival_time: time(arrives) },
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

    it('has the fare, the code of the stops, and the last buses of the day', async () => {
        const night = {
            ...direct, departure_time: time('22:47:50'), arrival_time: time('23:51:39'),
            steps: [walk('4 min', '355 m'), ride('K54', '22:52:45', '23:43:57', '51 min', { id: '7', code: '007A06_TM', name: 'Usme', location: spot }), walk('7 min', '581 m')],
        };
        answers = [
            ['planeador', { body: { data: { routes: [{ fare: { value: 3550 }, legs: [night] }] } } }],
            ['getParaderosList', { body: { listParadas: [{ ...stop('7'), codigo: '007A06' }] } }],
            ['searchRutaByTipo', { body: { lista_rutas: [{ id: '1', codigo: 'K54', nombre: 'Destino', horarios: { data: [{ convencion: 'L-S', hora_inicio: '4:00 AM', hora_fin: '11:00 PM' }] } }] } }],
            noTroncales,
        ];
        const { planTrip } = await transit();
        const [option] = await planTrip(usme, calle26);
        expect(option.fare).toBe(3550);
        expect(option.legs[1]).toMatchObject({ lastBus: true, from: { id: '7', code: '007A06' } });
    });

    it('at night offers the first trips of the morning', async () => {
        const tomorrow = (hhmmss: string) => at(hhmmss) + 86400000;
        const early = { ...direct, departure_time: { value: tomorrow('03:45:00') / 1000 }, arrival_time: { value: tomorrow('04:54:00') / 1000 }, steps: [] };
        answers = [['time=03', plan(early)], ['planeador', plan()]];
        const { planTrip } = await transit();
        const [option] = await planTrip(usme, calle26, { date: '2026-12-22', time: '23:50' });
        expect(option.departsAt).toBe(tomorrow('03:45:00'));
        expect(asked.some((url) => url.includes('date=2026-12-23') && url.includes('time=03'))).toBe(true);
        // By day, nothing is nothing
        expect(await planTrip(usme, calle26, { date: '2026-12-23', time: '15:00' })).toEqual([]);
    });

    it("doesn't leave anyone at a stop until the morning", async () => {
        const stranded = { ...direct, departure_time: time('19:30:00'), arrival_time: time('22:40:00'), steps: [ride('B905', '19:35:00', '19:55:00', '20 min'), ride('330', '22:00:00', '22:40:00', '40 min')] };
        const slower = { ...direct, departure_time: time('19:37:00'), arrival_time: time('22:50:00') };
        answers = [['planeador', [plan(stranded, slower), plan(stranded)]]];
        const { planTrip } = await transit();
        expect((await planTrip(usme, calle26)).map((o) => o.departsAt)).toEqual([at('19:37:00')]);
        // Unless there's nothing else
        later(60);
        expect(await planTrip(usme, calle26)).toHaveLength(1);
    });

    it('"llegar a las…": the last one to leave, among those that get there in time', async () => {
        // Whenever it's asked, a bus every 20 minutes that takes an hour
        answers = [['planeador', (url) => {
            const [, h, m] = url.match(/time=(\d\d)%3A(\d\d)/) ?? [null, '13', '12'];
            const first = Math.ceil((Number(h) * 60 + Number(m)) / 20) * 20 * 60 + at('00:00:00') / 1000;
            return plan(...[first, first + 1200].map((leaves) => ({ ...direct, durationValue: 3600, departure_time: { value: leaves }, arrival_time: { value: leaves + 3600 } })));
        }]];
        const { planTrip } = await transit();
        const byHour = (hour: string) => planTrip(usme, calle26, { date: '2026-12-22', time: hour, arriveBy: true });
        // The earlier ones are no better at anything
        expect(await byHour('18:00')).toMatchObject([{ departsAt: at('17:00:00'), arrivesAt: at('18:00:00'), tags: ['latest'] }]);
        expect(asked.filter((url) => url.includes('planeador')).length).toBeLessThanOrEqual(4);

        // It's 13:12, and nothing gets there by 13:30: the soonest ones
        const [soonest] = await byHour('13:30');
        expect(soonest).toMatchObject({ arrivesAt: at('14:20:00'), tags: ['fastest'] });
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

const noTroncales: [string, Answer] = ['allTroncales', { body: { lista_troncales: [] } }];

describe('stations catalog', () => {
    it('comes whole in one answer', async () => {
        answers = [['search=_', found(...Array.from({ length: 5000 }, (_, i) => String(i)))], noTroncales];
        const { getStationCatalog } = await transit();
        const { stations, complete } = await getStationCatalog();
        expect([stations.length, complete]).toEqual([5000, true]);
        expect(asked.filter((url) => url.includes('getParaderosList'))).toHaveLength(1);
    });

    it("adds the open stations that TransMilenio's search forgets, and marks the closed ones in their troncal", async () => {
        const station = (id: string, codigo: string, nombre: string) => ({ id, codigo, nombre, direccion: 'AC 13' });
        // Avenida Jiménez, open and forgotten; Calle 19, closed for the metro's works
        answers = [
            ['getParaderosList', found('A1')],
            ['allTroncales', { body: { lista_troncales: [{ id: '6', letra: 'F', nombre: 'Américas' }] } }],
            ['estacionesByTroncal', { body: { lista_estaciones: [station('9110', 'TM0070', 'Avenida Jiménez'), station('9111', 'TM0012', 'Calle 19'), station('A1', 'A1', 'Parada A1')] } }],
        ];
        const { getStation, getTroncalStations } = await transit();
        await expect(getStation('tm0070')).resolves.toMatchObject({ id: '9110', nombre: 'Avenida Jiménez', sistema: 'TransMilenio', lat: 4.60279, lng: -74.0805 });
        await expect(getStation('TM0012')).resolves.toBeNull();
        const line = await getTroncalStations('6');
        expect(Object.fromEntries(line.map((s) => [s.codigo, !!s.closed]))).toEqual({ TM0070: false, TM0012: true, A1: false });
        expect(line.every((s) => s.coordenada)).toBe(true);
    });

    it('knows a station of two troncales by the code it has in either', async () => {
        const jimenez = (codigo: string) => ({ id: '9110', codigo, nombre: 'Avenida Jiménez', direccion: 'AC 13', coordenada: '4.6028,-74.0805', sistema: 'TransMilenio' });
        answers = [
            ['getParaderosList', { body: { STATUS: 1, listParadas: [jimenez('TM0013')] } }],
            ['allTroncales', { body: { lista_troncales: [{ id: '6', letra: 'F', nombre: 'Américas' }] } }],
            ['estacionesByTroncal', { body: { lista_estaciones: [jimenez('TM0070')] } }],
        ];
        const { getStation, getTroncalStations } = await transit();
        await expect(getStation('TM0070')).resolves.toMatchObject({ id: '9110', codigo: 'TM0013' });
        await expect(getStation('TM0071')).resolves.toBeNull();
        expect((await getTroncalStations('6')).map((s) => s.codigo)).toEqual(['TM0013']);
    });

    it('asks again once for a search that fails', async () => {
        answers = [['search=u', [down, found('P1')]], ['getParaderosList', found('A1')], noTroncales];
        const { getStationCatalog } = await transit();
        const { stations, complete } = await getStationCatalog();
        expect(complete).toBe(true);
        expect(stations.map((s) => s.id).sort()).toEqual(['A1', 'P1']);
    });

    it('keeps an incomplete catalog only for a minute', async () => {
        answers = [['search=u', [down, down, found('P1')]], ['getParaderosList', found('A1')], noTroncales];
        const { getStationCatalog } = await transit();
        expect((await getStationCatalog()).complete).toBe(false);
        later(30);
        expect((await getStationCatalog()).complete).toBe(false);
        later(31);
        expect((await getStationCatalog()).stations).toHaveLength(2);
    });

    it('prefers the last complete catalog to a new one with holes', async () => {
        answers = [['search=u', [found('P1'), down]], ['getParaderosList', found('A1')], noTroncales];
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
        answers = [['searchRutaByTipo', { body: { lista_rutas: [{ id: '7', codigo: 'B13', nombre: 'Portal Norte ' }] } }]];
        const { findRoute, searchRoutes } = await transit();
        await expect(searchRoutes('zzzz')).resolves.toEqual([]);
        await expect(findRoute('b13', 'P. Norte')).resolves.toMatchObject({ id: '7', nombre: 'Portal Norte' });
        // The whole list is asked once
        expect(asked).toHaveLength(1);
    });

    it("no routes at all isn't an answer", async () => {
        answers = [['searchRutaByTipo', { body: { lista_rutas: [], STATUS: false } }]];
        const { getRoutes } = await transit();
        await expect(getRoutes()).rejects.toMatchObject({ status: 502 });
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
