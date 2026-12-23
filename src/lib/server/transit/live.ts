import 'server-only';

import { bodega, cached, UpstreamError, withBackup } from '../upstream';
import { within } from '../within';
import { colorForRouteCode, readableOn } from '@/lib/color';
import type { Arrival, LiveBus, Occupancy, StopEta } from '@/types/transit';
import { type BoardRow, boardWithRealMinutes, officialArrivals, withRealMinutes } from './coming';
import { officialLiveBuses, officialStopEtas } from './official';

/**
 * A list from the live service. When nothing is coming it answers 200 with an
 * empty body. Any other answer that isn't a list is a failure, and has to look
 * like one: "no buses" sends people home.
 */
async function liveList<T>(path: string, body: Record<string, string>): Promise<T[]> {
    const data = await bodega<T[]>(path, { method: 'POST', body, whenEmpty: [] });
    if (!Array.isArray(data)) throw new UpstreamError(`bodega:${path} didn't return a list`, 502);
    return data;
}

const normalizeOccupancy = (v?: string): Occupancy => {
    const s = (v || '').toUpperCase();
    if (s.startsWith('VAC')) return 'VACIO';
    if (s.startsWith('MED')) return 'MEDIO';
    if (s.startsWith('LLE')) return 'LLENO';
    return 'DESCONOCIDO';
};

interface RawBus {
    id: string;
    latitude: number;
    longitude: number;
    label: string;
    lasttime: string;
    destino_limpio: string;
    posicion: number;
    angulo: number;
    accesibilidad?: string;
    ocupacion_bus?: string;
    nombre_estado?: string;
}

export function getLiveBuses(codigo: string, nombre: string): Promise<LiveBus[]> {
    return withBackup(() => appLiveBuses(codigo, nombre), () => officialLiveBuses(codigo, nombre));
}

async function appLiveBuses(codigo: string, nombre: string): Promise<LiveBus[]> {
    // 400 "Service Not Available" is how it answers for a route that isn't running at this hour
    const data = await liveList<RawBus>('buses', { ruta: codigo, Nombre: nombre }).catch((err) => {
        if (err instanceof UpstreamError && err.status === 400) return [];
        throw err;
    });
    return data
        .filter((b) => Number.isFinite(b.latitude) && Number.isFinite(b.longitude) && b.latitude !== 0)
        .map((b) => ({
            id: String(b.id),
            label: b.label,
            lat: b.latitude,
            lng: b.longitude,
            bearing: Number(b.angulo) || 0,
            destination: b.destino_limpio || '',
            occupancy: normalizeOccupancy(b.ocupacion_bus),
            accessibility: b.accesibilidad || '',
            status: b.nombre_estado || '',
            lastSeen: b.lasttime || '',
            position: Number(b.posicion) || 0,
        }));
}

interface RawEta {
    vehicleid: number;
    etiqueta: string;
    acessiblidad?: string;
    ocupacion_bus?: string;
    estadobus?: string;
    longitud: number;
    latitud: number;
    time: number;
    distancia: number;
    destino_limpio: string;
}

export async function getStopEtas(estacion: string, ruta: string, idRuta: string, nombre: string): Promise<StopEta[]> {
    const etas = await withBackup(() => appStopEtas(estacion, ruta, idRuta, nombre), () => officialStopEtas(estacion, ruta, idRuta, nombre));
    return withRealMinutes(etas, estacion, ruta);
}

async function appStopEtas(estacion: string, ruta: string, idRuta: string, nombre: string): Promise<StopEta[]> {
    const data = await liveList<RawEta>('getServicios', { estacion, ruta, idRuta, Nombre: nombre, Distancia: '100' });
    return data
        .map((e) => ({
            vehicleId: e.vehicleid,
            label: e.etiqueta,
            minutes: Math.max(0, Math.round(Number(e.time) || 0)),
            distanceM: Number(e.distancia) || 0,
            occupancy: normalizeOccupancy(e.ocupacion_bus || e.estadobus),
            accessibility: e.acessiblidad || '',
            destination: e.destino_limpio || '',
            lat: e.latitud,
            lng: e.longitud,
        }))
        .sort((a, b) => a.minutes - b.minutes);
}

interface RawArrival {
    ruta_sae: number;
    ruta_extraida: string;
    destino_limpio: string;
    labelparadero: string;
    labeltiempo: string;
    color_ruta: string;
    color_texto: string;
}

function minutesFromLabel(label: string): number | null {
    const l = label.toLowerCase();
    if (l.includes('llegando')) return 0;
    const nums = l.match(/\d+/g);
    if (nums?.length) return parseInt(nums[0]);
    return null;
}

export async function getArrivals(paradero: string): Promise<Arrival[]> {
    const rows = await withBackup(async () => {
        const board = await appArrivals(paradero);
        // Asked while the minutes are worked out, so it's usually there by then
        for (const { code, destination } of board.slice(0, FULLNESS_ROWS)) void fullnessOf(code, destination).catch(() => undefined);
        return withFullness(await boardWithRealMinutes(board, paradero));
    }, () => officialArrivals(paradero));
    // The labels were only for finding out how full those buses come
    return rows.map((row) => {
        const arrival = { ...row };
        delete arrival.buses;
        return arrival;
    });
}

/** The first rows are the ones read, and each route is one more request */
const FULLNESS_ROWS = 6;
const FULLNESS_MS = 60 * 1000;
/** The minutes don't wait longer than this for it: it'll be there on the next refresh */
const FULLNESS_PATIENCE_MS = 1200;

/** How full each bus of a route is, by its label. */
const fullnessOf = (code: string, destination: string) =>
    cached(`fullness:${code}|${destination}`, FULLNESS_MS, async () => new Map((await appLiveBuses(code, destination)).map((bus) => [bus.label, bus.occupancy])), { staleOnError: false });

/** The board doesn't say how full its buses come; the list of the buses of each route does. */
async function withFullness(rows: BoardRow[]): Promise<BoardRow[]> {
    return Promise.all(rows.map(async (row, i) => {
        if (!row.buses || i >= FULLNESS_ROWS) return row;
        const fullness = await within(FULLNESS_PATIENCE_MS, fullnessOf(row.code, row.destination), null);
        const [first, second] = row.buses.map((label) => {
            const value = label ? fullness?.get(label) : undefined;
            return value === 'DESCONOCIDO' ? undefined : value;
        });
        return { ...row, ...(first ? { occupancy: first } : {}), ...(second ? { followingOccupancy: second } : {}) };
    }));
}

async function appArrivals(paradero: string): Promise<Arrival[]> {
    const data = await liveList<RawArrival>('paradero/buses', { paradero });
    return data
        .map((a) => {
            const color = colorForRouteCode(a.ruta_extraida, a.color_ruta);
            return {
                routeId: a.ruta_sae,
                code: a.ruta_extraida,
                destination: a.destino_limpio,
                label: a.labeltiempo,
                minutes: minutesFromLabel(a.labeltiempo),
                distanceLabel: a.labelparadero,
                color,
                textColor: readableOn(color),
            };
        })
        .sort((a, b) => (a.minutes ?? 99) - (b.minutes ?? 99));
}
