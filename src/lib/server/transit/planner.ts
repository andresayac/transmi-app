import 'server-only';

import { cached, planner } from '../upstream';
import { within } from '../within';
import { stationOf } from '../gtfs/catalog';
import { boundsOf, haversine, type LngLat, simplify } from '@/lib/geo';
import { TRONCAL_COLORS, ZONAL_BLUE } from '@/lib/color';
import { sameDirection } from '@/lib/direction';
import { routesWithCode } from '@/lib/routes';
import { bogotaNow, hm, isAmongLast, ymd } from '@/lib/schedule';
import type { Itinerary, ItineraryTag, PlanLeg, PlanLine, PlanPlace, PlanStop } from '@/types/transit';
import { markDetours } from './detours';
import { getRoutes } from './routes';
import { getStations } from './stations';

interface RawStop {
    code: string;
    name: string;
    id: string;
    location: { lat: number; lng: number };
}

/** Epoch seconds */
interface RawTime {
    value?: number;
}

interface RawStep {
    duration: { text: string };
    distance: { text: string };
    travel_mode: 'WALKING' | 'TRANSIT';
    html_instructions: string;
    start_location: { lat: number; lng: number };
    end_location: { lat: number; lng: number };
    geometry?: { coordinates: LngLat[] };
    transit_details?: {
        intermediate_stops?: RawStop[];
        num_nodos_suspendidos?: number;
        line?: { color: string; name: string; short_name: string; agencies?: { name: string }[]; id: string; long_name: string };
        departure_stop?: RawStop;
        arrival_stop?: RawStop;
        departure_time?: RawTime;
        arrival_time?: RawTime;
    };
}

interface RawPlan {
    data?: {
        routes?: {
            fare?: { value?: number };
            legs: {
                durationValue: number;
                walkDistanceMeters: number;
                transferencias: number;
                departure_time?: RawTime;
                arrival_time?: RawTime;
                steps: RawStep[];
            }[];
        }[];
    };
}

const parseMinutes = (text: string) => {
    const h = text.match(/(\d+)\s*h/);
    const m = text.match(/(\d+)\s*min/);
    return (h ? parseInt(h[1]) * 60 : 0) + (m ? parseInt(m[1]) : 0) || 1;
};

const parseMeters = (text: string) => {
    const km = text.match(/([\d.]+)\s*km/);
    if (km) return Math.round(parseFloat(km[1]) * 1000);
    const m = text.match(/([\d.]+)\s*m/);
    return m ? Math.round(parseFloat(m[1])) : 0;
};

const stripHtml = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

function toStop(raw: RawStop | undefined, fallback: { lat: number; lng: number }, fallbackName: string): PlanStop {
    if (!raw) return { id: '', code: '', name: fallbackName, lat: fallback.lat, lng: fallback.lng };
    return { id: raw.id, code: raw.code, name: raw.name, lat: raw.location.lat, lng: raw.location.lng };
}

function lineKind(agency: string, code: string): PlanLine['kind'] {
    const a = agency.toLowerCase();
    if (a.includes('cable')) return 'cable';
    if (a.includes('troncal')) return 'troncal';
    if (a.includes('alimenta')) return 'alimentador';
    if (/^[A-Z]\d/i.test(code) && !a.includes('zonal')) return 'troncal';
    return 'zonal';
}

/**
 * The planner only sends placeholder colors (#ff0000 troncal, #0000ff zonal),
 * so colors come from the route code and service type instead.
 */
function lineColor(kind: PlanLine['kind'], code: string): string {
    if (kind === 'cable') return TRONCAL_COLORS.T;
    if (kind === 'alimentador') return '#5BA33B';
    if (kind === 'zonal') return ZONAL_BLUE;
    const letter = code.trim().charAt(0).toUpperCase();
    // Numbered "rutas fáciles" have no troncal letter
    return /^[A-Z]\d/i.test(code.trim()) && TRONCAL_COLORS[letter] ? TRONCAL_COLORS[letter] : '#404040';
}

const toMs = (time?: RawTime) => (time?.value ? time.value * 1000 : undefined);

/**
 * Clock times for every leg. The planner dates the trip and each ride. A walk
 * starts when the previous leg ends, and what's left until the next bus leaves
 * is waiting at the stop, which the durations alone don't count.
 */
function withTimes(legs: PlanLeg[], steps: RawStep[], departsAt: number, arrivesAt: number): PlanLeg[] {
    let clock = departsAt;
    return legs.map((leg, i) => {
        if (leg.mode === 'WALK') {
            const startsAt = clock;
            clock = i === legs.length - 1 ? arrivesAt : clock + leg.durationMin * 60000;
            return { ...leg, startsAt, endsAt: clock };
        }
        const startsAt = toMs(steps[i].transit_details?.departure_time) ?? clock;
        const endsAt = toMs(steps[i].transit_details?.arrival_time) ?? startsAt + leg.durationMin * 60000;
        const waitMin = Math.max(0, Math.round((startsAt - clock) / 60000));
        clock = endsAt;
        return { ...leg, startsAt, endsAt, waitMin };
    });
}

/** Earliest arrival first; the shorter trip when they tie or the planner gave no times. */
const byArrival = (a: Itinerary, b: Itinerary) => ((a.arrivesAt ?? 0) - (b.arrivesAt ?? 0)) || a.durationMin - b.durationMin;

/**
 * Where the bus is going. Lines that run both ways come with both names, "G712
 * Bosa Estacion || H712 El Uval": the way is the one with the ride's code. Some
 * don't say which is which ("Suba Gaitana || Bosa San Diego"), and keep both.
 */
export function wayOf(code: string, longName: string): string {
    const ways = longName.split('||').map((way) => way.trim().replace(/\s+/g, ' ')).filter(Boolean);
    const mine = ways.find((way) => way.startsWith(`${code} `));
    if (mine) return mine.slice(code.length + 1);
    return ways.length > 1 ? ways.map((way) => way.replace(/^[A-Z]{1,2}\d{3} /, '')).join(' / ') : longName;
}

/** What the planner answers: options that leave in the half hour after this moment, or from now on without one. */
async function ask(from: PlanPlace, to: PlanPlace, when: { date?: string; time?: string } = {}): Promise<Itinerary[]> {
    const params: Record<string, string> = {
        origen: `${from.lat.toFixed(6)},${from.lng.toFixed(6)}`,
        destino: `${to.lat.toFixed(6)},${to.lng.toFixed(6)}`,
    };
    if (when.date) params.date = when.date;
    if (when.time) params.time = when.time;

    const raw = await cached(`plan:${new URLSearchParams(params)}`, 45 * 1000, () => planner<RawPlan>(params), { staleOnError: false });
    const routes = raw.data?.routes || [];

    return routes.map((r, idx) => {
        const leg = r.legs[0];
        const departsAt = toMs(leg.departure_time), arrivesAt = toMs(leg.arrival_time);
        const untimed: PlanLeg[] = leg.steps.map((s, i) => {
            const isLast = i === leg.steps.length - 1;
            const geometry = simplify(s.geometry?.coordinates || [[s.start_location.lng, s.start_location.lat], [s.end_location.lng, s.end_location.lat]]);
            if (s.travel_mode === 'TRANSIT' && s.transit_details?.line) {
                const td = s.transit_details;
                const line = td.line!;
                const agency = line.agencies?.[0]?.name || '';
                const code = line.short_name || line.name;
                const kind = lineKind(agency, code);
                const color = lineColor(kind, code);
                return {
                    mode: 'TRANSIT' as const,
                    durationMin: parseMinutes(s.duration.text),
                    distanceM: parseMeters(s.distance.text),
                    distanceText: s.distance.text,
                    from: toStop(td.departure_stop, s.start_location, 'Salida'),
                    to: toStop(td.arrival_stop, s.end_location, 'Llegada'),
                    geometry,
                    line: { id: line.id, code, name: line.name, longName: wayOf(code, line.long_name || ''), color, agency, kind },
                    stops: (td.intermediate_stops || []).map((st) => toStop(st, st.location, st.name)),
                    suspendedStops: td.num_nodos_suspendidos || 0,
                };
            }
            const target = isLast ? to.name : stripHtml(s.html_instructions || '');
            return {
                mode: 'WALK' as const,
                durationMin: parseMinutes(s.duration.text),
                distanceM: parseMeters(s.distance.text),
                distanceText: s.distance.text,
                from: { id: '', code: '', name: i === 0 ? from.name : 'Bajada', lat: s.start_location.lat, lng: s.start_location.lng },
                to: { id: '', code: '', name: target || 'Destino', lat: s.end_location.lat, lng: s.end_location.lng },
                geometry,
            };
        });

        const legs = departsAt && arrivesAt ? withTimes(untimed, leg.steps, departsAt, arrivesAt) : untimed;
        const all = legs.flatMap((l) => l.geometry);
        const walkMeters = Math.round(leg.walkDistanceMeters || 0);
        return {
            id: `it-${idx}`,
            durationMin: Math.round((leg.durationValue || 0) / 60) || legs.reduce((s, l) => s + l.durationMin, 0),
            ...(departsAt && arrivesAt ? { departsAt, arrivesAt } : {}),
            walkMeters,
            walkMin: legs.filter((l) => l.mode === 'WALK').reduce((s, l) => s + l.durationMin, 0),
            // Upstream 'transferencias' counts boardings (1 for a direct ride); derive real transfers from the legs
            transfers: Math.max(0, legs.filter((l) => l.mode === 'TRANSIT').length - 1),
            ...(r.fare?.value ? { fare: r.fare.value } : {}),
            legs,
            bounds: boundsOf(all),
            tags: [] as ItineraryTag[],
        };
    });

}

/** Numbered in order, with what each one is the best at. The first one is for being first. */
function tagged(options: Itinerary[], firstIs: ItineraryTag): Itinerary[] {
    const itineraries = options.map((it, i) => ({ ...it, id: `it-${i}`, tags: [] as ItineraryTag[] }));
    const [first] = itineraries;
    if (!first) return [];
    const least = (k: 'transfers' | 'walkMeters') => itineraries.reduce((best, it) => (it[k] < best[k] ? it : best));
    first.tags.push(firstIs);
    const fewest = least('transfers');
    if (itineraries.some((it) => it.transfers > fewest.transfers)) fewest.tags.push('fewest-transfers');
    const leastWalk = least('walkMeters');
    if (leastWalk.walkMeters < first.walkMeters) leastWalk.tags.push('least-walking');
    return itineraries;
}

const MIN = 60000;
/** Late at night the planner joins the last bus of today with the first one of tomorrow. Nobody waits this long at a stop */
const TOO_LONG_AT_A_STOP_MIN = 60;
const longestWait = (it: Itinerary) => Math.max(0, ...it.legs.map((leg) => leg.waitMin ?? 0));

/** Options that leave after this moment and don't leave anyone at a stop half the night. */
const sensible = (options: Itinerary[], since = 0) =>
    options.filter((it) => (it.departsAt ?? Infinity) >= since && longestWait(it) < TOO_LONG_AT_A_STOP_MIN);

/** Bogotá doesn't change its clocks */
const momentOf = (date: string, time: string) => Date.parse(`${date}T${time.slice(0, 5)}:00-05:00`);
const whenOf = (moment: number) => {
    const wall = bogotaNow(new Date(moment));
    return { date: ymd(wall), time: `${hm(wall)}:00` };
};

/**
 * Between the last bus and the first one the planner has nothing to say. These are
 * the first trips of the morning: some routes start at 3:30, and most at 4:00 or 5:00.
 */
async function firstOfTheMorning(from: PlanPlace, to: PlanPlace, asked: number): Promise<Itinerary[]> {
    const wall = bogotaNow(new Date(asked)), hour = wall.getHours();
    if (hour >= 4 && hour < 21) return [];
    const date = ymd(new Date(wall.getFullYear(), wall.getMonth(), wall.getDate() + (hour >= 21 ? 1 : 0)));
    const [three, four] = await Promise.all(['03:00:00', '04:00:00'].map((time) => ask(from, to, { date, time }).catch(() => [])));
    return sensible(three.length ? three : four, asked);
}

/** The better one leaves later, with no more transfers and no more walking */
const beats = (a: Itinerary, b: Itinerary) => a.departsAt! >= b.departsAt! && a.transfers <= b.transfers && a.walkMeters <= b.walkMeters
    && (a.departsAt! > b.departsAt! || a.transfers < b.transfers || a.walkMeters < b.walkMeters);
const MOST_OPTIONS = 8;

/**
 * "Llegar a las 8": the planner only knows about leaving, so it's asked for a few
 * departures, and the options that get there in time are kept, the last one to
 * leave first. When none does, the ones that get there the soonest.
 */
async function arrivingBy(from: PlanPlace, to: PlanPlace, target: number): Promise<{ options: Itinerary[]; inTime: boolean }> {
    const now = Date.now();
    const asked = new Set<number>();
    const leaving = async (leads: number[]): Promise<Itinerary[]> => {
        const moments = [...new Set(leads.map((lead) => Math.max(now, target - Math.round(lead) * MIN)))].filter((moment) => !asked.has(moment));
        moments.forEach((moment) => asked.add(moment));
        const answers = await Promise.allSettled(moments.map((moment) => ask(from, to, moment === now ? {} : whenOf(moment))));
        if (moments.length && answers.every((a) => a.status === 'rejected')) throw (answers[0] as PromiseRejectedResult).reason;
        return sensible(answers.flatMap((a) => (a.status === 'fulfilled' ? a.value : [])));
    };
    const dated = (options: Itinerary[]) => options.filter((it) => it.departsAt && it.arrivesAt);

    // What a trip that long usually takes, and a slow one
    const usual = 20 + (haversine(from, to) / 1000) * 5;
    const rough = dated(await leaving([usual + 15, usual * 1.6 + 30]));
    if (!rough.length) return { options: [], inTime: false };
    const quickest = Math.min(...rough.map((it) => it.durationMin));
    const fine = dated(await leaving([quickest + 15, quickest + 35]).catch(() => []));

    const all = [...new Map([...rough, ...fine].map((it) => [`${it.departsAt}|${it.arrivesAt}|${it.legs.map((leg) => leg.line?.code)}`, it])).values()];
    const inTime = all.filter((it) => it.arrivesAt! <= target);
    if (!inTime.length) return { options: all.sort(byArrival).slice(0, MOST_OPTIONS), inTime: false };
    const best = inTime.filter((it) => !inTime.some((other) => beats(other, it)));
    return { options: best.sort((a, b) => b.departsAt! - a.departsAt!).slice(0, MOST_OPTIONS), inTime: true };
}

/** The plan matters more than these details: it doesn't wait longer than this for the lists they come from */
const PATIENCE_MS = 1500;

/** The planner's own code of a stop in the street is TransMi's: "007A06_TM". In the stations it names a platform */
const zonalCode = (code: string) => code.match(/^(.+)_TM$/)?.[1] ?? '';

/** The code of the stop where each ride starts, and which rides are among the last ones of the day. */
async function withStopsAndLastBuses(itineraries: Itinerary[]): Promise<Itinerary[]> {
    const [stations, routes] = await Promise.all([within(PATIENCE_MS, getStations(), []), within(PATIENCE_MS, getRoutes(), [])]);
    const codes = new Map(stations.map((station) => [station.id, station.codigo]));
    const among = (leg: PlanLeg) => {
        if (!leg.startsAt) return false;
        const same = routesWithCode(routes, leg.line!.code);
        const mine = same.filter((r) => sameDirection(r.nombre, leg.line!.longName));
        return isAmongLast((mine.length ? mine : same).flatMap((r) => r.horarios?.data ?? []), bogotaNow(new Date(leg.startsAt)));
    };
    return itineraries.map((it) => ({
        ...it,
        legs: it.legs.map((leg) => (leg.line
            ? { ...leg, from: { ...leg.from, code: codes.get(stationOf(leg.from.id)) ?? zonalCode(leg.from.code) }, ...(among(leg) ? { lastBus: true } : {}) }
            : leg)),
    }));
}

export interface PlanOptions {
    /** yyyy-MM-dd, in Bogotá */
    date?: string;
    /** HH:mm, in Bogotá */
    time?: string;
    /** That's when to be there, not when to leave */
    arriveBy?: boolean;
}

export async function planTrip(from: PlanPlace, to: PlanPlace, { date, time, arriveBy }: PlanOptions = {}): Promise<Itinerary[]> {
    let options: Itinerary[], firstIs: ItineraryTag = 'fastest';
    if (arriveBy && date && time) {
        const found = await arrivingBy(from, to, momentOf(date, time));
        options = found.options;
        if (found.inTime) firstIs = 'latest';
    } else {
        const all = await ask(from, to, { date, time });
        options = sensible(all);
        if (!options.length) options = await firstOfTheMorning(from, to, date && time ? momentOf(date, time) : Date.now());
        // A long wait is still better than nothing
        options = [...(options.length ? options : all)].sort(byArrival);
    }
    return markDetours(await withStopsAndLastBuses(tagged(options, firstIs)));
}
