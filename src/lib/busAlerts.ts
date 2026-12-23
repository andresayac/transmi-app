import { sameDirection } from './direction';

/**
 * "Avísame cuando venga mi bus": the rider picks a route at a stop, and how
 * long before, and can close TransMi. The server watches the buses that are
 * coming to that stop and sends one push when one is that close.
 *
 * The minutes are TransMilenio's, which are short: they count on 35 km/h, and
 * on a weekday morning (5,500 buses over 27 minutes, December 2026) "5 min" took
 * 9 in the troncales and 13 in the SITP. For an alert that's the good side to be
 * wrong on: it comes early, never once the bus has left.
 */

export const LEAD_OPTIONS = [5, 10, 15] as const;
export type Lead = (typeof LEAD_OPTIONS)[number];

/** Nobody waits longer than this for a bus: the alert ends by itself, and says so */
export const BUS_ALERT_MAX_MS = 2 * 60 * 60 * 1000;
export const MAX_BUS_ALERTS = 3;

/** What the server found when the alert was created, to tell the rider what to expect. */
export interface BusAlertCreated {
    id: string;
    key: string;
    /** Minutes to the bus it will be about; null when none is on its way yet */
    next: number | null;
    /** Minutes to one that was already too close to warn about in time */
    tooClose: number | null;
}

/** How an alert is going. One the server no longer lists has ended. */
export interface BusAlertStatus {
    id: string;
    next: number | null;
}

/** An alert, as this phone remembers it. */
export interface BusAlert {
    id: string;
    key: string;
    stop: { code: string; name: string };
    route: { code: string; name: string; color?: string };
    lead: Lead;
    /** Epoch ms */
    createdAt: number;
}

/** The same bus at the same stop. The arrivals board and the list of routes write the destination each in its own way. */
export const isSameBus = (a: Pick<BusAlert, 'stop' | 'route'>, b: Pick<BusAlert, 'stop' | 'route'>) =>
    a.stop.code === b.stop.code && a.route.code === b.route.code && (a.route.name === b.route.name || sameDirection(a.route.name, b.route.name));

export const isBusAlertOpen = (alert: BusAlert, now: number) => now - alert.createdAt < BUS_ALERT_MAX_MS;
