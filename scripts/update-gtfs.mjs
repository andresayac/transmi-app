/**
 * Rebuilds src/lib/server/gtfs/catalog.json from TransMilenio's official GTFS:
 * which official routes run each code, where each one goes, its stops in order
 * and the streets it follows, and where the stations are and their platforms.
 *
 *   pnpm gtfs            downloads it (115 MB)
 *   pnpm gtfs GTFS.zip   uses a copy already downloaded
 *
 * The server only needs these lists, and they change little: run it now and
 * then, or when a new route is missing from the official positions.
 *
 *   stops   "53877 53879 …"   station or stop ids
 *   meters  "0 9k c1 …"       from each stop to the next one, in base 36
 *   paths   encoded polyline (precision 5), without the points that change it by less than 10 m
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
    return Object.fromEntries(Object.entries(visits).map(([route, list]) => [route, list.sort(([a], [b]) => a - b).map(([, stop]) => stop)]));
}

/** The streets each route follows, as [lat, lng]. Shapes are 44 MB and a million points: also line by line. */
async function readShapes(zip) {
    const { data, compressed } = findEntry(zip, 'shapes.txt');
    const input = compressed ? Readable.from([data]).pipe(createInflateRaw()) : Readable.from([data]);
    const shapes = {};
    let columns = null;
    for await (const line of createInterface({ input })) {
        const values = line.split(',');
        if (!columns) {
            columns = Object.fromEntries(values.map((name, i) => [name.replace(/^\uFEFF/, '').trim(), i]));
            continue;
        }
        (shapes[values[columns.shape_id]] ??= []).push([Number(values[columns.shape_pt_sequence]), Number(values[columns.shape_pt_lat]), Number(values[columns.shape_pt_lon])]);
    }
    return Object.fromEntries(Object.entries(shapes).map(([id, points]) => [id, points.sort(([a], [b]) => a - b).map(([, lat, lng]) => [lat, lng])]));
}

/** Meters east and north. Bogotá is small and next to the equator: a degree is ~110.9 km one way and ~110.6 the other. */
const flatten = ([lat, lng]) => [lng * 110900, lat * 110600];

/**
 * How far along its route each stop is. The timetable has a column for it, but
 * in half of the SITP routes it says the same for the whole way out. So they
 * are placed on the streets: each stop as close to its place as possible, and
 * never behind the one before, since many routes go twice along a street.
 */
function placeStops(path, stops) {
    const line = path.map(flatten);
    let total = 0;
    const at = line.map((point, i) => (total += i ? Math.hypot(point[0] - line[i - 1][0], point[1] - line[i - 1][1]) : 0));
    let before = [{ along: 0, cost: 0, meters: [] }];
    for (const stop of stops) {
        const [x, y] = flatten(stop);
        const places = [];
        for (let i = 0; i + 1 < line.length; i++) {
            const [ax, ay] = line[i], dx = line[i + 1][0] - ax, dy = line[i + 1][1] - ay, long = dx * dx + dy * dy;
            const t = long ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / long)) : 0;
            const place = { along: at[i] + t * Math.sqrt(long), away: Math.hypot(x - ax - t * dx, y - ay - t * dy) };
            // The closest of each time the route goes by
            const last = places.at(-1);
            if (last && place.along - last.along < 80) { if (place.away < last.away) places[places.length - 1] = place; }
            else places.push(place);
        }
        const near = places.filter((place) => place.away < 120);
        const options = near.length ? near : [places.reduce((a, b) => (b.away < a.away ? b : a))];
        const here = options.flatMap(({ along, away }) => {
            const from = before.filter((b) => b.along <= along + 30).reduce((a, b) => (!a || b.cost < a.cost ? b : a), null);
            return from ? [{ along: Math.max(along, from.along), cost: from.cost + away, meters: [from, Math.max(along, from.along)] }] : [];
        });
        // Nowhere ahead: it stays where the one before is
        before = here.length ? here : before.map((b) => ({ along: b.along, cost: b.cost + 500, meters: [b, b.along] }));
    }
    let best = before.reduce((a, b) => (b.cost < a.cost ? b : a));
    const meters = [];
    for (; best.meters.length; [best] = best.meters) meters.unshift(best.meters[1]);
    return meters;
}

/** Douglas-Peucker: drops the points that change the line by less than this many meters. */
function simplify(points, tolerance = 10) {
    const flat = points.map(flatten);
    const keep = new Uint8Array(points.length);
    keep[0] = keep[points.length - 1] = 1;
    const pending = [[0, points.length - 1]];
    while (pending.length) {
        const [first, last] = pending.pop();
        const [ax, ay] = flat[first], dx = flat[last][0] - ax, dy = flat[last][1] - ay, long = dx * dx + dy * dy;
        let farthest = 0, index = 0;
        for (let i = first + 1; i < last; i++) {
            const t = long ? Math.max(0, Math.min(1, ((flat[i][0] - ax) * dx + (flat[i][1] - ay) * dy) / long)) : 0;
            const away = Math.hypot(flat[i][0] - ax - t * dx, flat[i][1] - ay - t * dy);
            if (away > farthest) [farthest, index] = [away, i];
        }
        if (farthest > tolerance) {
            keep[index] = 1;
            pending.push([first, index], [index, last]);
        }
    }
    return points.filter((_, i) => keep[i]);
}

/** Google's encoded polyline, the one decodePolyline (src/lib/tripShare.ts) reads. */
function encode(points) {
    const number = (value) => {
        let rest = value < 0 ? ~(value << 1) : value << 1, out = '';
        for (; rest >= 32; rest >>= 5) out += String.fromCharCode((32 | (rest & 31)) + 63);
        return out + String.fromCharCode(rest + 63);
    };
    let last = [0, 0], out = '';
    for (const point of points) {
        const next = point.map((value) => Math.round(value * 1e5));
        out += number(next[0] - last[0]) + number(next[1] - last[1]);
        last = next;
    }
    return out;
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

const routes = {}, names = {};
for (const route of parseCsv(readEntry(zip, 'routes.txt'))) {
    for (const code of publicCodes(route)) (routes[code] ??= []).push(route.route_id);
    names[route.route_id] = route.route_long_name.replace(/\s+/g, ' ').trim();
}
const places = parseCsv(readEntry(zip, 'stops.txt'));
const coordinates = new Map(places.map((stop) => [stop.stop_id, [Number(stop.stop_lat), Number(stop.stop_lon)]]));
const platforms = Object.fromEntries(places.filter((stop) => stop.parent_station).map((stop) => [stop.stop_id, stop.parent_station]));
const stations = Object.fromEntries(places.filter((stop) => stop.location_type === '1').map((stop) => [stop.stop_id, coordinates.get(stop.stop_id).map((value) => Math.round(value * 1e5) / 1e5)]));
const shapeOf = new Map(parseCsv(readEntry(zip, 'trips.txt')).map((trip) => [trip.route_id, trip.shape_id]));
console.log('Leyendo las paradas y el recorrido de cada ruta…');
const [visits, shapes] = await Promise.all([readStops(zip), readShapes(zip)]);
const each = (value) => Object.fromEntries(Object.entries(visits).map(([route, list]) => [route, value(list, route)]));
const lines = each((_, route) => simplify(shapes[shapeOf.get(route)] ?? []));
const known = Object.keys(visits).length;
if (Object.keys(routes).length < 300 || known < 300 || Object.values(lines).some((line) => line.length < 2)) throw new Error('El catálogo llegó incompleto: no se cambió nada');
const stops = each((list) => list.map((stop) => platforms[stop] ?? stop).join(' '));
const meters = each((list, route) => placeStops(lines[route], list.map((stop) => coordinates.get(stop)))
    .map(Math.round).map((at, i, all) => (at - (all[i - 1] ?? 0)).toString(36)).join(' '));
const paths = each((_, route) => encode(lines[route]));

const sorted = (record) => Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(TARGET, `${JSON.stringify({ routes: sorted(routes), names: sorted(names), stops: sorted(stops), meters: sorted(meters), paths: sorted(paths), platforms: sorted(platforms), stations: sorted(stations) })}\n`);
console.log(`${Object.keys(routes).length} códigos de ruta, ${known} recorridos y ${Object.keys(platforms).length} plataformas guardados`);
