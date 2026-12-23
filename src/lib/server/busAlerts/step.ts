import { BUS_ALERT_MAX_MS } from '@/lib/busAlerts';
import { howFull } from '@/lib/occupancy';
import { stopHref } from '@/lib/routes';
import type { StopEta } from '@/types/transit';
import type { PushMessage } from '../push';

/** What the rider asked for. */
export interface BusRequest {
    stop: { code: string; name: string };
    route: { id: string; code: string; name: string };
    /** Minutes before the bus gets to the stop */
    lead: number;
}

export interface BusWatchState {
    /** Buses that were already that close when the rider asked: it's about the one after them */
    skip: string[];
    /** Minutes to the bus it's about, as of the last answer; null when none is on its way */
    next: number | null;
    /** Last time the live service answered (epoch ms) */
    heardAt: number;
    /** The rider already knows that the buses can't be seen */
    toldBlind: boolean;
    /** When to look again (epoch ms) */
    checkAt: number;
}

/** Without answers for this long, the rider can't count on the alert: better to say it */
const BLIND_MS = 5 * 60 * 1000;

/** The closer the bus, the more often it's checked. */
function nextCheck(next: number | null, lead: number): number {
    if (next === null || next > lead + 10) return 60 * 1000;
    return next > lead + 3 ? 30 * 1000 : 15 * 1000;
}

const closest = (etas: StopEta[]) => etas.reduce<StopEta | null>((best, eta) => (!best || eta.minutes < best.minutes ? eta : best), null);

/** `etas`: null when the live service didn't answer. */
export function startState(request: BusRequest, etas: StopEta[] | null, now: number): BusWatchState {
    const skip = [...new Set((etas ?? []).filter((eta) => eta.minutes <= request.lead).map((eta) => eta.label))];
    const next = closest((etas ?? []).filter((eta) => !skip.includes(eta.label)))?.minutes ?? null;
    return { skip, next, heardAt: now, toldBlind: false, checkAt: now + nextCheck(next, request.lead) };
}

/** One check of an alert. `done`: nothing left to watch, whether the bus came or not. */
export function stepBus(request: BusRequest, prev: BusWatchState, etas: StopEta[] | null, createdAt: number, now: number): { state: BusWatchState; push: PushMessage | null; done: boolean } {
    const { stop, route, lead } = request;
    // The same tag for all: what's new about a bus replaces what was said before
    const say = (title: string, body: string): PushMessage => ({ title, body, tag: `bus-${stop.code}-${route.code}`, url: stopHref(stop.code) });
    const toward = `${stop.name}, hacia ${route.name}`;

    const bus = closest((etas ?? []).filter((eta) => !prev.skip.includes(eta.label)));
    const state: BusWatchState = {
        ...prev,
        next: etas ? bus?.minutes ?? null : prev.next,
        ...(etas ? { heardAt: now, toldBlind: false } : {}),
        checkAt: now + nextCheck(etas ? bus?.minutes ?? null : prev.next, lead),
    };

    if (bus && bus.minutes <= lead) {
        const title = bus.minutes <= 0 ? `Tu ${route.code} está llegando` : `Tu ${route.code} llega en unos ${bus.minutes} min`;
        const full = howFull(bus.occupancy);
        return { state, push: say(title, `${toward}. Bus ${bus.label}${full ? `, viene ${full}` : ''}.`), done: true };
    }
    if (now - createdAt >= BUS_ALERT_MAX_MS) {
        return { state, push: say(`Dejamos de buscar tu ${route.code}`, `Pasaron 2 horas sin ver uno cerca de ${stop.name}. Si aún lo esperas, pide el aviso otra vez.`), done: true };
    }
    if (!etas && !state.toldBlind && now - state.heardAt >= BLIND_MS) {
        return { state: { ...state, toldBlind: true }, push: say(`No podemos ver dónde va tu ${route.code}`, `TransMilenio no está dando la posición de los buses. Seguimos intentando, pero no te confíes: revisa en ${stop.name}.`), done: false };
    }
    return { state, push: null, done: false };
}
