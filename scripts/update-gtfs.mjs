/**
 * Rebuilds src/lib/server/gtfs/catalog.json from TransMilenio's official GTFS:
 * which official routes run each code, the stops of each one in order, and the
 * station every platform belongs to.
 *
 *   pnpm gtfs            downloads it (115 MB)
 *   pnpm gtfs GTFS.zip   uses a copy already downloaded
 *
 * The server only needs these lists, and they change little: run it now and
 * then, or when a new route is missing from the official positions.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { createInflateRaw, inflateRawSync } from 'node:zlib';

const SOURCE = 'https://gtfs.transmilenio.gov.co/GTFS.zip';
const TARGET = new URL('../src/lib/server/gtfs/catalog.json', import.meta.url);

async function download() {
    console.log(`Descargando ${SOURCE}…`);
    const response = await fetch(SOURCE);
    if (!response.ok) throw new Error(`${SOURCE} respondió ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
}

/** One file of the zip, still compressed. */
function findEntry(zip, name) {
    let end = zip.length - 22;
    while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
    if (end < 0) throw new Error('El archivo no es un zip');
    let at = zip.readUInt32LE(end + 16);
    for (let left = zip.readUInt16LE(end + 10); left > 0; left--) {
        const nameLength = zip.readUInt16LE(at + 28);
        if (zip.toString('utf8', at + 46, at + 46 + nameLength) === name) {
            const method = zip.readUInt16LE(at + 10), size = zip.readUInt32LE(at + 20), local = zip.readUInt32LE(at + 42);
            const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
            return { data: zip.subarray(start, start + size), compressed: method === 8 };
        }
        at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    }
    throw new Error(`El zip no trae ${name}`);
}

function readEntry(zip, name) {
    const { data, compressed } = findEntry(zip, name);
    return (compressed ? inflateRawSync(data) : data).toString('utf8');
}

/** The stops of each route in order. The timetable (540 MB) is read line by line, and only one trip of each route. */
async function readStops(zip) {
    const routeOf = new Map();
    const known = new Set();
    for (const { route_id: route, trip_id: trip } of parseCsv(readEntry(zip, 'trips.txt'))) {
        if (known.has(route)) continue;
        known.add(route);
        routeOf.set(trip, route);
    }
    const { data, compressed } = findEntry(zip, 'stop_times.txt');
    const input = compressed ? Readable.from([data]).pipe(createInflateRaw()) : Readable.from([data]);
    const visits = {};
    let columns = null;
    for await (const line of createInterface({ input })) {
        const values = line.split(',');
        if (!columns) {
            columns = Object.fromEntries(values.map((name, i) => [name.replace(/^\uFEFF/, '').trim(), i]));
            continue;
        }
        const route = routeOf.get(values[columns.trip_id]);
        if (route) (visits[route] ??= []).push([Number(values[columns.stop_sequence]), values[columns.stop_id]]);
    }
    return visits;
}

function parseCsv(text) {
    const split = (line) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1].replace(/^"|"$/g, '').replaceAll('""', '"'));
    const [head, ...lines] = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
    const columns = split(head);
    return lines.map((line) => Object.fromEntries(split(line).slice(0, columns.length).map((value, i) => [columns[i], value.trim()])));
}

/**
 * The codes riders see. Routes that run both ways come as one, "CA117", with
 * each way in the long name: "A117 Chapinero || C117 Villa Cindy".
 */
function publicCodes({ route_short_name: short, route_long_name: long }) {
    const codes = long.split('||').map((way) => way.trim().match(/^([A-Z]{1,2}\d{1,3}[A-Z]?) /)?.[1]).filter(Boolean);
    return codes.length ? [...new Set(codes)] : [short];
}

const zip = process.argv[2] ? readFileSync(process.argv[2]) : await download();

const routes = {};
for (const route of parseCsv(readEntry(zip, 'routes.txt'))) {
    for (const code of publicCodes(route)) (routes[code] ??= []).push(route.route_id);
}
const platforms = Object.fromEntries(
    parseCsv(readEntry(zip, 'stops.txt')).filter((stop) => stop.parent_station).map((stop) => [stop.stop_id, stop.parent_station]),
);
console.log('Leyendo las paradas de cada ruta…');
const stops = Object.fromEntries(Object.entries(await readStops(zip)).map(([route, visits]) => [
    route,
    visits.sort(([a], [b]) => a - b).map(([, stop]) => platforms[stop] ?? stop).join(' '),
]));
if (Object.keys(routes).length < 300 || Object.keys(stops).length < 300) throw new Error('El catálogo llegó incompleto: no se cambió nada');

const sorted = (record) => Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(TARGET, `${JSON.stringify({ routes: sorted(routes), stops: sorted(stops), platforms: sorted(platforms) })}\n`);
console.log(`${Object.keys(routes).length} códigos de ruta y ${Object.keys(platforms).length} plataformas guardados`);
