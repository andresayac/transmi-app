import 'server-only';

import { cached, planner } from '../upstream';
import { boundsOf, type LngLat, simplify } from '@/lib/geo';
import { TRONCAL_COLORS, ZONAL_BLUE } from '@/lib/color';
import type { Itinerary, ItineraryTag, PlanLeg, PlanLine, PlanPlace, PlanStop } from '@/types/transit';
import { markDetours } from './detours';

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

export async function planTrip(from: PlanPlace, to: PlanPlace, opts: { date?: string; time?: string } = {}): Promise<Itinerary[]> {
    const params: Record<string, string> = {
        origen: `${from.lat.toFixed(6)},${from.lng.toFixed(6)}`,
        destino: `${to.lat.toFixed(6)},${to.lng.toFixed(6)}`,
    };
    if (opts.date) params.date = opts.date;
    if (opts.time) params.time = opts.time;

    const raw = await cached(`plan:${new URLSearchParams(params)}`, 45 * 1000, () => planner<RawPlan>(params), { staleOnError: false });
    const routes = raw.data?.routes || [];

    const itineraries: Itinerary[] = routes.map((r, idx) => {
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
            legs,
            bounds: boundsOf(all),
            tags: [] as ItineraryTag[],
        };
    });

    itineraries.sort(byArrival);
    const [first] = itineraries;
    if (first) {
        const least = (k: 'transfers' | 'walkMeters') => itineraries.reduce((best, it) => (it[k] < best[k] ? it : best));
        first.tags.push('fastest');
        const fewest = least('transfers');
        if (itineraries.some((it) => it.transfers > fewest.transfers)) fewest.tags.push('fewest-transfers');
        const leastWalk = least('walkMeters');
        if (leastWalk.walkMeters < first.walkMeters) leastWalk.tags.push('least-walking');
    }
    return markDetours(itineraries);
}
