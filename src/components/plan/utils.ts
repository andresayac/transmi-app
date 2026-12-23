import type { Itinerary, ItineraryTag, PlanPlace } from '@/types/transit';
import { addMinutes, bogotaClock, bogotaNow, formatTime, hm, ymd } from '@/lib/schedule';

/**
 * TransMilenio stop names pack the platform into the name: "Flores B - 4 ó 6-T"
 * is station Flores, vagón B, doors 4 or 6. Split them so the station reads first.
 */
export function stopLabel(raw: string): { station: string; platform: string | null } {
    const name = (raw || '').trim();
    const match = name.match(/^(.+?)\s+([A-Z]\d?[A-Z]?)\s+-\s+([\d\sóoy,]+?)(?:-\w+)?$/);
    if (!match) return { station: name.replace(/-T$/, ''), platform: null };
    const doors = match[3].trim();
    return { station: match[1].trim(), platform: `Vagón ${match[2]} · puerta ${doors}` };
}

export const TAG_LABELS: Record<ItineraryTag, string> = {
    'fastest': 'Llega primero',
    'latest': 'Sale más tarde',
    'fewest-transfers': 'Menos transbordos',
    'least-walking': 'Menos caminata',
};

/** OTP's own transfer counter counts boardings; derive it from the legs instead. */
export function transferCount(it: Itinerary): number {
    return Math.max(0, it.legs.filter((l) => l.mode === 'TRANSIT').length - 1);
}

export function transferText(n: number): string {
    if (n === 0) return 'Directo';
    return n === 1 ? '1 transbordo' : `${n} transbordos`;
}

/**
 * When the trip starts and ends, as clock text: the planner's own times, which
 * include the wait for each bus. `departAt` (a Bogotá wall-clock date) plus the
 * duration is the fallback for trips saved before those times existed.
 */
export function tripTimes(it: Itinerary, departAt: Date | null = null): { departs: string; arrives: string } | null {
    if (it.departsAt && it.arrivesAt) return { departs: bogotaClock(it.departsAt), arrives: bogotaClock(it.arrivesAt) };
    return departAt ? { departs: formatTime(departAt), arrives: formatTime(addMinutes(departAt, it.durationMin)) } : null;
}

/** "mié 23 dic" when the trip isn't today, so its times aren't taken for today's. */
export function otherDay(departsAt: number | undefined, now: number): string | null {
    if (!departsAt || !now) return null;
    const day = bogotaNow(new Date(departsAt));
    if (ymd(day) === ymd(bogotaNow(new Date(now)))) return null;
    return day.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/[.,]| de(?= )/g, '');
}

/** Minutes until it's time to leave, negative once that moment passed; null when it isn't known. */
export function leavesIn(it: Itinerary, now: number): number | null {
    return now && it.departsAt ? Math.round((it.departsAt - now) / 60000) : null;
}

/** An option, and the ones after it that start with the same bus at the same stop. */
export interface OptionGroup {
    first: Itinerary;
    more: Itinerary[];
}

/**
 * Six of seven options may only change what comes after the G12. Those go under the
 * first one, unless they're the best at something (fewer transfers, less walking).
 */
export function groupOptions(itineraries: Itinerary[]): OptionGroup[] {
    const groups = new Map<string, OptionGroup>();
    for (const it of itineraries) {
        const ride = it.legs.find((leg) => leg.mode === 'TRANSIT');
        const start = ride ? `${ride.line!.code}|${ride.from.id}` : 'a pie';
        const same = groups.get(start);
        if (!same) groups.set(start, { first: it, more: [] });
        else if (it.tags.length) groups.set(it.id, { first: it, more: [] });
        else same.more.push(it);
    }
    return [...groups.values()];
}

/** "$3.550" */
export const pesos = (value: number) => `$${value.toLocaleString('es-CO')}`;

export interface Departure {
    /** 'by': the date and time are for being there */
    mode: 'now' | 'at' | 'by';
    /** yyyy-MM-dd, Bogotá wall date */
    date: string;
    /** HH:mm, Bogotá wall time */
    time: string;
}

/** Wall-clock Date (getHours() = Bogotá hour) for a scheduled departure. */
export function departureDate(dep: Departure, now: Date): Date {
    if (dep.mode === 'now' || !dep.date || !dep.time) return now;
    const [y, m, d] = dep.date.split('-').map(Number);
    const [hh, mm] = dep.time.split(':').map(Number);
    return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0);
}

/** As it goes in the address of the page and in the one of the API. */
export function departureParams(dep: Departure): Record<string, string> {
    if (dep.mode === 'now') return {};
    return { date: dep.date, time: dep.time, ...(dep.mode === 'by' ? { llegar: '1' } : {}) };
}

export function departureFromParams(q: URLSearchParams): Departure {
    const date = q.get('date') || '', time = q.get('time') || '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}/.test(time)) return { mode: 'now', date: '', time: '' };
    return { mode: q.get('llegar') === '1' ? 'by' : 'at', date, time: time.slice(0, 5) };
}

/** Right after these ones have left. */
export function laterThan(itineraries: Itinerary[]): Departure | null {
    const last = Math.max(0, ...itineraries.map((it) => it.departsAt ?? 0));
    if (!last) return null;
    const wall = addMinutes(bogotaNow(new Date(last)), 1);
    return { mode: 'at', date: ymd(wall), time: hm(wall) };
}

/** Query string for /planear deep links and /api/plan. */
export function placeParams(prefix: 'from' | 'to', place: PlanPlace): Record<string, string> {
    return {
        [`${prefix}Lat`]: place.lat.toFixed(6),
        [`${prefix}Lng`]: place.lng.toFixed(6),
        [`${prefix}Name`]: place.name,
    };
}

export function placeFromParams(q: URLSearchParams, prefix: 'from' | 'to'): PlanPlace | null {
    const lat = parseFloat(q.get(`${prefix}Lat`) || '');
    const lng = parseFloat(q.get(`${prefix}Lng`) || '');
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { name: q.get(`${prefix}Name`) || (prefix === 'from' ? 'Origen' : 'Destino'), lat, lng, kind: 'place' };
}

export function samePlace(a: PlanPlace | null, b: PlanPlace | null): boolean {
    if (!a || !b) return a === b;
    return Math.abs(a.lat - b.lat) < 0.00001 && Math.abs(a.lng - b.lng) < 0.00001;
}

export function plannerUrl(from: PlanPlace | null, to: PlanPlace | null, extra: Record<string, string> = {}): string {
    const params = new URLSearchParams({
        ...(to ? placeParams('to', to) : {}),
        ...(from && from.kind !== 'gps' ? placeParams('from', from) : {}),
        ...extra,
    });
    const qs = params.toString();
    return qs ? `/planear?${qs}` : '/planear';
}
