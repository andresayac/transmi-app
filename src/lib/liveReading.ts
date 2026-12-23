import type { LiveBus } from '@/types/transit';

/** The latest live positions of one route, and whether they can be trusted. */
export interface LiveReading {
    buses: LiveBus[];
    /** Last good answer (epoch ms), null until there's one */
    at: number | null;
    /** The last attempt failed */
    failing: boolean;
}

/** How long live data stays on screen without news: three missed polls, and never less than a minute and a half. */
export function maxLiveAge(everyMs: number): number {
    return Math.max(90000, everyMs * 3);
}

/** A failed poll keeps the last positions while they still say something; after `maxAgeMs` they only say where the buses were. */
export function nextReading(prev: LiveReading | undefined, buses: LiveBus[] | null, now: number, maxAgeMs: number): LiveReading {
    if (buses) return { buses, at: now, failing: false };
    const at = prev?.at ?? null;
    return { buses: at !== null && now - at <= maxAgeMs ? prev!.buses : [], at, failing: true };
}

/** "7 buses en vivo", or what's wrong with them. */
export function liveBusesText(reading: LiveReading | undefined, now: number): string {
    if (!reading) return 'buscando buses…';
    const n = reading.buses.length;
    const count = `${n} ${n === 1 ? 'bus' : 'buses'}`;
    if (!reading.failing) return n ? `${count} en vivo` : 'sin buses reportados ahora';
    if (!n || reading.at === null) return 'sin datos en vivo';
    const seconds = Math.max(0, Math.round((now - reading.at) / 1000));
    return `${count}, posición de hace ${seconds < 60 ? `${seconds} s` : `${Math.round(seconds / 60)} min`}`;
}
