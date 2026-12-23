import type { Detour } from '@/types/transit';
import { atClock, bogotaClock, bogotaNow } from './schedule';

/** "hoy a las 7:19 am", "ayer a las 6:27 pm", "el 22 de septiembre". */
export function reportedAt(ms: number, now = Date.now()): string {
    const day = (at: number) => {
        const date = bogotaNow(new Date(at));
        return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
    };
    const days = day(now) - day(ms);
    if (days <= 0) return `hoy ${atClock(bogotaClock(ms))}`;
    if (days === 1) return `ayer ${atClock(bogotaClock(ms))}`;
    return `el ${new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', timeZone: 'America/Bogota' }).format(ms)}`;
}

/** The stops of a route its buses may skip: those between where they leave their way and where they come back. */
export function skippedStops(detours: Detour[], routeId: string): Set<string> {
    return new Set(detours.flatMap((detour) => detour.routes.filter((route) => route.id === routeId).flatMap((route) => route.stops.slice(1, -1))));
}
