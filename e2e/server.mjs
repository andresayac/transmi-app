/**
 * The built app with TransMilenio's catalog answered here: a few routes, stations
 * and lines, always the same. Any other address the server asks for is unreachable.
 */
import { rmSync } from 'node:fs';

const hours = (...rows) => ({ data: rows.map(([convencion, hora_inicio, hora_fin]) => ({ convencion, hora_inicio, hora_fin })) });
const daily = hours(['L-S', '5:00 AM', '10:00 PM'], ['D-F', '6:00 AM', '9:00 PM']);
const route = (id, codigo, nombre, tipoServicio, color, horarios = daily) => ({ id, codigo, nombre, tipoServicio, color, horarios });
const B13 = route('282', 'B13', 'Portal Norte', 'TransMilenio', '#80BA27');
const ROUTES = [
    B13,
    route('283', 'H13', 'Portal Tunal', 'TransMilenio', '#F18500'),
    route('901', 'A117', 'Chapinero', 'TransMiZonal', '#00608B'),
    route('902', 'A117', 'Chapinero Ciclovía', 'TransMiZonal', '#00608B', hours(['D-F', '5:00 AM', '2:00 PM'])),
    route('903', 'C117', 'Villa Cindy', 'TransMiZonal', '#00608B', hours(['L-V', '4:00 AM', '8:30 AM'])),
];
const stop = (id, codigo, nombre, coordenada, sistema = 'TransMilenio') => ({ id, codigo, nombre, direccion: 'AV. Caracas', coordenada, sistema });
const PORTAL = stop('1', 'TM0001', 'Portal Norte', '4.754585,-74.046');
const CALLE_72 = stop('2', 'TM0002', 'Calle 72', '4.65695,-74.06228');
const LISTS = {
    searchRutaByTipo: { lista_rutas: ROUTES },
    getParaderosList: { listParadas: [PORTAL, CALLE_72, stop('60', '151A01', 'Br. Santa Teresa', '4.7501,-74.026', 'TransMiZonal')] },
    allTroncales: { lista_troncales: [{ id: '2', letra: 'B', nombre: 'Autonorte', color: '#80BA27', ruta_esquema_pdf: null }] },
    // Calle 76 isn't among the stops: it's closed
    estacionesByTroncal: { lista_estaciones: [CALLE_72, stop('9123', 'TM0003', 'Calle 76'), PORTAL] },
    zonaOperacional: { lista_zonas: [{ id: '2', nombre: 'Suba', cantiad: '2' }] },
    searchRutasByEstacionTroncales: { lista_rutas: [B13] },
};

globalThis.fetch = async (input) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const answer = url.hostname === 'api.buscador-rutas.transmilenio.gov.co' && LISTS[url.searchParams.get('lFuncion')];
    if (!answer) throw new TypeError(`fetch failed: the tests don't go out to ${url.host}`);
    // Next keeps on disk what comes with a 200, and the next `pnpm start` would find these instead of the real ones
    return Response.json(answer, { status: 203 });
};

// Answers from the real services, if this build ever ran with them
rmSync(new URL('../.next/cache/fetch-cache', import.meta.url), { recursive: true, force: true });

process.argv = [process.argv[0], 'next', 'start', '-p', process.argv[2]];
await import('../node_modules/next/dist/bin/next');
