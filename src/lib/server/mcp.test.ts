import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createMcpServer } from './mcp';
import { buildContextBlock } from './assistant/prompt';
import { createTools } from './assistant/tools';
import type { AssistantCard, AssistantEvent } from '@/components/assistant/types';
import type { Itinerary } from '@/types/transit';
import { getCardBalance, planTrip } from '@/lib/server/transit';
import { getSharedTrip } from '@/lib/server/sharedTrips';

const CARD = '1234567890123456';

vi.mock('@/lib/server/transit', () => ({
    planTrip: vi.fn(async () => [{ durationMin: 42, walkMeters: 300, transfers: 1, tags: [], legs: [] } as unknown as Itinerary]),
    getFare: vi.fn(async () => 3550),
    findStations: vi.fn(async () => [{ id: '2', codigo: 'TM0002', nombre: 'Calle 72' }]),
    routesAtStation: vi.fn(async () => [
        { id: '282', codigo: 'B13', nombre: 'Portal Norte', color: '#80BA27' },
        { id: '1', codigo: '143', nombre: 'Germania', color: '#00608B' },
        { id: '2', codigo: '143', nombre: 'Las Acacias', color: '#00608B' },
    ]),
    getDetours: vi.fn(async () => [
        { id: '1', since: Date.parse('2026-11-05T12:19:00Z'), from: 'Br. El Satélite', to: 'Br. Santa Librada', codes: ['H712'], routes: [{ id: '940', code: 'H712', name: 'El Uval', stops: [] }] },
    ]),
    getCardBalance: vi.fn(async (n: string) => (n === '1234567890123456' ? { value: 5000, kind: 'Básica', lastTransaction: '2026-11-05 13:30:00 UTC' } : null)),
    nearestServicePoints: vi.fn(async () => [
        { name: 'Droguería de la tarde', address: 'Cl 72 # 10-20', lat: 4.658, lng: -74.063, locality: '', hours: { wk: '14:00-18:00', sat: '', hol: '' }, distanceM: 120 },
        { name: 'Tienda del día', address: 'Cr 11 # 72-30', lat: 4.659, lng: -74.062, locality: '', hours: { wk: '08:00-21:00', sat: '', hol: '' }, distanceM: 300 },
    ]),
}));

vi.mock('@/lib/server/sharedTrips', () => ({
    SHARE_ID: /^[A-Za-z0-9_-]{10}$/,
    getSharedTrip: vi.fn(async (id: string) => (id !== 'Xk3a9Qz2Lp' ? null : {
        trip: {
            v: 1,
            by: 'Andrés',
            to: ['Unicentro', 4.7024, -74.0412],
            at: 1793710800,
            eta: 1793713000,
            sh: 1793710900,
            cur: 0,
            legs: [
                { m: 'W', f: ['Casa', 4.61, -74.08], t: ['Calle 72', 4.658, -74.063], d: 5, g: '' },
                { m: 'T', c: 'B13', n: 'Portal Norte', k: '#000', f: ['Calle 72', 4.658, -74.063], t: ['Calle 100', 4.686, -74.056], d: 12, g: '' },
                { m: 'T', c: '192', n: 'Unicentro', k: '#000', f: ['Calle 100', 4.686, -74.056], t: ['Unicentro', 4.7024, -74.0412], d: 8, g: '' },
            ],
        },
        state: { leg: 1, bus: 'A10072', eta: Date.parse('2026-11-05T15:25:00Z'), since: Date.now() - 300000, at: Date.now() - 120000, ended: false },
    })),
}));

beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-05T15:00:00Z')); // 10:00 in Bogotá
});

afterAll(() => {
    vi.useRealTimers();
});

async function connect(): Promise<Client> {
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await createMcpServer('https://transmi.example').connect(serverSide);
    const client = new Client({ name: 'test', version: '1.0.0' });
    await client.connect(clientSide);
    return client;
}

const trip = {
    origen: { nombre: 'Casa', lat: 4.6097, lng: -74.0817 },
    destino: { nombre: 'Unicentro', lat: 4.7024, lng: -74.0412 },
};

describe('MCP server', () => {
    it('offers the assistant tools, read-only', async () => {
        const { tools } = await (await connect()).listTools();
        const names = tools.map((t) => t.name);
        const inApp = createTools(() => { }, {}).map((t) => t.name);
        // The ones that leave something ready on the phone have no use outside the app, and go last
        expect(inApp).toEqual([...names, 'guardar_lugar', 'avisar_bus']);
        for (const tool of tools) {
            expect(tool.annotations?.readOnlyHint).toBe(true);
            expect(tool.inputSchema.type).toBe('object');
        }
        expect(tools.find((t) => t.name === 'planear_viaje')?.inputSchema.required).toEqual(['origen', 'destino']);
    });

    it('describes links instead of the app cards, and leaves the app descriptions alone', async () => {
        const { tools } = await (await connect()).listTools();
        const plan = tools.find((t) => t.name === 'planear_viaje')!;
        expect(plan.description).not.toContain('la app muestra');
        expect(plan.description).toContain('enlace');
        const app = createTools(() => { }, {}).find((t) => t.name === 'planear_viaje')!;
        expect(app.description).toMatch(/; la app muestra las tarjetas completas\.$/);
    });

    it('links a planned trip to the planner, leaving at the asked time', async () => {
        const result = await (await connect()).callTool({ name: 'planear_viaje', arguments: { ...trip, hora_salida: '18:30' } });
        expect(result.isError).toBeFalsy();
        const body = JSON.parse((result.content as { type: string; text: string }[])[0].text);
        expect(body.opciones).toHaveLength(1);
        const link = new URL(body.abrir_en_transmi);
        expect(link.origin + link.pathname).toBe('https://transmi.example/planear');
        expect(Object.fromEntries(link.searchParams)).toMatchObject({
            fromName: 'Casa',
            toName: 'Unicentro',
            toLat: '4.702400',
            date: '2026-11-05',
            time: '18:30',
        });
    });

    // It's 10:00 on November 5
    it.each([
        [{ hora_salida: '7:30' }, { date: '2026-11-06', time: '07:30' }], // already passed: tomorrow
        [{ hora_salida: '9:40' }, { date: '2026-11-05', time: '09:40' }], // just now
        [{ hora_salida: '0:15' }, { date: '2026-11-06', time: '00:15' }],
        [{ fecha: '2026-11-09' }, { date: '2026-11-09', time: '10:00' }], // a day alone keeps the hour
        [{ hora_salida: '7:30', fecha: '2026-11-09' }, { date: '2026-11-09', time: '07:30' }],
        [{}, undefined],
    ])('reads the departure %o as %o, for the planner and for the card', async (asked, when) => {
        const cards: AssistantCard[] = [];
        const tools = createTools((e: AssistantEvent) => { if (e.type === 'card') cards.push(e.card); }, {});
        await tools.find((t) => t.name === 'planear_viaje')!.run({ ...trip, ...asked });
        expect(vi.mocked(planTrip).mock.lastCall?.[2]).toEqual(when);
        expect(cards).toHaveLength(1);
        expect(cards[0]).toMatchObject({ kind: 'itineraries', to: { name: 'Unicentro' } });
        expect((cards[0] as { when?: unknown }).when).toEqual(when);
    });

    it('plans for being there at an hour, and says when no option makes it', async () => {
        const cards: AssistantCard[] = [];
        const tools = createTools((e: AssistantEvent) => { if (e.type === 'card') cards.push(e.card); }, {});
        const answer = await tools.find((t) => t.name === 'planear_viaje')!.run({ ...trip, hora_llegada: '9:40' });
        // It's 10:00: that's tomorrow
        expect(vi.mocked(planTrip).mock.lastCall?.[2]).toEqual({ date: '2026-11-06', time: '09:40', arriveBy: true });
        expect((cards[0] as { when?: unknown }).when).toEqual({ date: '2026-11-06', time: '09:40', llegar: '1' });
        expect(JSON.parse(answer).aviso).toContain('Ninguna opción llega a las 9:40');
    });

    /** The tools as the app has them, with the cards they leave */
    function inApp() {
        const cards: AssistantCard[] = [];
        const tools = createTools((e: AssistantEvent) => { if (e.type === 'card') cards.push(e.card); }, {});
        return { cards, run: (name: string, input: object) => tools.find((t) => t.name === name)!.run(input) };
    }

    it('leaves a place ready to be saved, and says that it is not saved yet', async () => {
        const { cards, run } = inApp();
        const lugar = { nombre: 'Cra. 7 # 72-41', lat: 4.6565, lng: -74.0566 };
        expect(await run('guardar_lugar', { lugar, como: 'trabajo' })).toMatch(/^Todavía no está guardado.*"Guardar como Trabajo"/);
        await run('guardar_lugar', { lugar, como: 'lugar', etiqueta: 'Gimnasio' });
        const place = { name: lugar.nombre, lat: lugar.lat, lng: lugar.lng };
        expect(cards).toEqual([{ kind: 'save-place', place, as: 'work', label: lugar.nombre }, { kind: 'save-place', place, as: 'place', label: 'Gimnasio' }]);
    });

    it('leaves a bus alert ready, asking which way when there are two', async () => {
        const { cards, run } = inApp();
        const ask = (more: object) => run('avisar_bus', { estacion: 'Calle 72', ...more });
        expect(await ask({ ruta: 'b13' })).toMatch(/^El aviso todavía no está activo/);
        expect(cards).toEqual([{ kind: 'bus-alert', stop: { code: 'TM0002', name: 'Calle 72' }, route: { code: 'B13', name: 'Portal Norte', color: '#80BA27' } }]);
        expect(JSON.parse(await ask({ ruta: '143' })).destinos).toEqual(['Germania', 'Las Acacias']);
        expect(cards).toHaveLength(1);
        await ask({ ruta: '143', destino: 'las acacias' });
        expect(cards[1]).toMatchObject({ route: { code: '143', name: 'Las Acacias' } });
        expect(JSON.parse(await ask({ ruta: 'K23' }))).toEqual({ nota: 'La K23 no para en Calle 72.', rutas_que_paran: ['B13', '143'] });
    });

    it('tells the model where the places it was asked about are', () => {
        const block = buildContextBlock({ home: null, places: [{ label: 'Gimnasio', place: { name: 'Cl. 80 # 60-10', lat: 4.68, lng: -74.08 } }] });
        expect(block).toContain('Lugar guardado "Gimnasio": Cl. 80 # 60-10 — 4.68000, -74.08000');
        expect(block).toContain('Casa: no guardado');
    });

    it('tells the model when to leave and when the trip arrives', async () => {
        vi.mocked(planTrip).mockResolvedValueOnce([{
            durationMin: 64, walkMeters: 300, transfers: 0, tags: ['fastest'],
            departsAt: Date.parse('2026-11-05T10:28:11-05:00'), arrivesAt: Date.parse('2026-11-05T11:32:23-05:00'),
            legs: [{
                mode: 'TRANSIT', durationMin: 57, from: { name: 'Marly' }, to: { name: 'Calle 100' }, stops: [], line: { code: 'B72', longName: 'Portal Norte' },
                startsAt: Date.parse('2026-11-05T10:31:30-05:00'), waitMin: 0,
            }],
        } as unknown as Itinerary]);
        const body = JSON.parse(textOf(await (await connect()).callTool({ name: 'planear_viaje', arguments: trip })));
        expect(body.opciones[0]).toMatchObject({ sale: '10:28 am', llega: '11:32 am', etiquetas: ['Llega primero'] });
        expect(body.opciones[0].tramos[0]).toContain('subir en Marly (10:31 am)');
    });

    it('rejects places outside Bogotá before calling the planner', async () => {
        const result = await (await connect()).callTool({
            name: 'planear_viaje',
            arguments: { ...trip, destino: { nombre: 'Madrid', lat: 40.4, lng: -3.7 } },
        });
        expect(result.isError).toBe(true);
    });

    it('reads a TuLlave balance as trips left, without echoing the card number', async () => {
        const text = textOf(await (await connect()).callTool({ name: 'consultar_saldo', arguments: { numero_tarjeta: CARD } }));
        expect(text).not.toContain(CARD);
        const body = JSON.parse(text);
        expect(body).toMatchObject({ saldo_cop: 5000, alcanza_para_viajes: 1, tarifa_cop: 3550 });
        expect(body.ultima_transaccion).toMatch(/^5\/11\/2026 8:30/); // 13:30 UTC is 8:30 in Bogotá
        expect(body.nota).toContain('puntos_recarga_cercanos');
    });

    it('turns down a tool past its limit, saying why, and leaves the others working', async () => {
        const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
        await createMcpServer('https://transmi.example', (tool) => (tool === 'consultar_saldo' ? 'Intenta de nuevo en 4 min.' : null)).connect(serverSide);
        const client = new Client({ name: 'test', version: '1.0.0' });
        await client.connect(clientSide);
        vi.mocked(getCardBalance).mockClear();
        const refused = await client.callTool({ name: 'consultar_saldo', arguments: { numero_tarjeta: CARD } });
        expect(refused.isError).toBe(true);
        expect(textOf(refused)).toBe('Intenta de nuevo en 4 min.');
        expect(getCardBalance).not.toHaveBeenCalled();
        expect((await client.callTool({ name: 'planear_viaje', arguments: trip })).isError).toBeFalsy();
    });

    it('asks to check the number when the card cannot be read', async () => {
        const text = textOf(await (await connect()).callTool({ name: 'consultar_saldo', arguments: { numero_tarjeta: '9999999999' } }));
        expect(text).toContain('revisar el número');
    });

    it('keeps only recharge points open right now, with their closing time', async () => {
        const text = textOf(await (await connect()).callTool({
            name: 'puntos_recarga_cercanos',
            arguments: { lat: 4.658, lng: -74.063, solo_abiertos: true },
        }));
        const points = JSON.parse(text);
        expect(points.map((p: { nombre: string }) => p.nombre)).toEqual(['Tienda del día']);
        expect(points[0].abierto_ahora).toBe(true);
        expect(points[0].cierra).toMatch(/^9:00/);
    });

    it('tells the detours, all of them or those of a route', async () => {
        const ask = async (args: object) => JSON.parse(textOf(await (await connect()).callTool({ name: 'desvios', arguments: { ...args } })));
        const detour = { rutas: ['H712 hacia El Uval'], entre: 'Br. El Satélite', y: 'Br. Santa Librada', reportado: 'hoy a las 7:19 am' };
        expect((await ask({})).desvios).toEqual([detour]);
        expect((await ask({ ruta: 'h712' })).desvios).toEqual([detour]);
        expect(await ask({ ruta: 'B13' })).toMatchObject({ desvios: [], nota: expect.stringContaining('en la B13') });
    });

    it('follows a shared trip from its full link', async () => {
        const body = JSON.parse(textOf(await (await connect()).callTool({
            name: 'seguir_viaje',
            arguments: { enlace: 'Mira mi viaje: https://transmi.example/sigue/Xk3a9Qz2Lp' },
        })));
        expect(body).toMatchObject({
            quien: 'Andrés',
            destino: 'Unicentro',
            llego: false,
            tramo_actual: 'En el B13 hacia Portal Norte, de Calle 72 a Calle 100',
            bus: 'A10072',
            despues: 'Toma el 192 en Calle 100',
            ver_en_vivo: 'https://transmi.example/sigue/Xk3a9Qz2Lp',
        });
        expect(body.llegada_estimada).toMatch(/^10:25/);
        expect(body.nota).toBeUndefined();
    });

    it.each([
        [2, { llego: true, hora_de_llegada: '9:58 am' }],
        [1, { llego: false, termino_el_viaje_antes_de_llegar: '9:58 am' }], // ended on the first bus
    ])('tells arriving from ending the trip early (leg %i)', async (leg, expected) => {
        const shared = (await getSharedTrip('Xk3a9Qz2Lp'))!;
        vi.mocked(getSharedTrip).mockResolvedValueOnce({ ...shared, state: { ...shared.state, leg, ended: true } });
        const body = JSON.parse(textOf(await (await connect()).callTool({ name: 'seguir_viaje', arguments: { enlace: 'Xk3a9Qz2Lp' } })));
        expect(body).toMatchObject(expected);
        expect(body.tramo_actual).toBeUndefined();
    });
});

function textOf(result: Awaited<ReturnType<Client['callTool']>>): string {
    return (result.content as { type: string; text: string }[])[0].text;
}
