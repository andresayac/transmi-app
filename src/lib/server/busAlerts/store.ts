import 'server-only';

import { z } from 'zod/v4';
import { BUS_ALERT_MAX_MS, type BusAlertCreated, type BusAlertStatus, LEAD_OPTIONS, MAX_BUS_ALERTS } from '@/lib/busAlerts';
import type { StopEta } from '@/types/transit';
import { findRoute, getStopEtas } from '../transit';
import { sendPush, subscriptionSchema, type PushTarget } from '../push';
import { keepChecking, keySchema, watchStore, type Stored } from '../watchStore';
import { type BusRequest, type BusWatchState, startState, stepBus } from './step';

/** Buses the server waits for, for "Avísame cuando venga mi bus" (see lib/busAlerts.ts). */

const CHECK_EVERY_MS = 5000;
const MAX_WATCHES = 2000;

interface BusWatch extends Stored {
    /** Site address the phone asked from (contact for the push services) */
    origin?: string;
    subscription: PushTarget;
    request: BusRequest;
    state: BusWatchState;
}

export const createSchema = z.object({
    subscription: subscriptionSchema,
    stop: z.object({ code: z.string().regex(/^[\w-]{1,20}$/), name: z.string().trim().min(1).max(80) }),
    route: z.object({ code: z.string().regex(/^[\w-]{1,10}$/), destination: z.string().trim().min(1).max(80) }),
    lead: z.union(LEAD_OPTIONS.map((minutes) => z.literal(minutes))),
});

export const cancelSchema = z.object({ key: keySchema });

// A while longer than the alert itself, so the last check gets to say that it ended
const store = watchStore<BusWatch>('avisos-bus', { maxAgeMs: BUS_ALERT_MAX_MS + 10 * 60 * 1000, max: MAX_WATCHES });

const etasOf = ({ stop, route }: BusRequest): Promise<StopEta[] | null> => getStopEtas(stop.code, route.code, route.id, route.name).catch(() => null);

export async function createBusAlert(input: z.infer<typeof createSchema>, origin: string | undefined): Promise<BusAlertCreated | 'full' | 'too_many' | 'no_route'> {
    await store.load();
    startBusAlerts();
    const { subscription, stop, lead } = input;
    const found = await findRoute(input.route.code, input.route.destination);
    if (!found) return 'no_route';
    const request: BusRequest = { stop, route: { id: found.id, code: found.codigo, name: found.nombre }, lead };
    const etas = await etasOf(request);

    const mine = [...store.items.values()].filter((w) => w.subscription.endpoint === subscription.endpoint);
    // Asked again for the same bus, with another time: the last one counts
    const same = mine.filter((w) => w.request.stop.code === stop.code && w.request.route.id === found.id);
    if (mine.length - same.length >= MAX_BUS_ALERTS) return 'too_many';
    for (const w of same) await store.remove(w.id);

    const now = Date.now();
    const state = startState(request, etas, now);
    const created = await store.create({ ...(origin ? { origin } : {}), subscription, request, state }, now);
    if (created === 'full') return 'full';
    const close = (etas ?? []).filter((eta) => state.skip.includes(eta.label)).map((eta) => eta.minutes);
    return { id: created.item.id, key: created.key, next: state.next, tooClose: close.length ? Math.max(0, Math.min(...close)) : null };
}

/** Those still waiting for their bus. */
export async function busAlertStatus(ids: string[]): Promise<BusAlertStatus[]> {
    await store.load();
    startBusAlerts();
    return ids.flatMap((id) => {
        const watch = store.items.get(id);
        return watch ? [{ id, next: watch.state.next }] : [];
    });
}

export async function cancelBusAlert(id: string, key: string): Promise<'ok' | 'not_found' | 'forbidden'> {
    const watch = await store.open(id, key);
    if (typeof watch === 'string') return watch;
    await store.remove(id);
    return 'ok';
}

/** Only what matters after a restart is written down. */
const durable = (state: BusWatchState) => JSON.stringify([state.skip, state.toldBlind]);

async function check(now: number) {
    const due = [...store.items.values()].filter((watch) => watch.state.checkAt <= now);
    // One request per route and stop, however many riders wait there
    const asked = new Map<string, Promise<StopEta[] | null>>();
    await Promise.all(due.map(async (watch) => {
        const { request } = watch;
        const place = `${request.stop.code}|${request.route.id}`;
        if (!asked.has(place)) asked.set(place, etasOf(request));
        const etas = await asked.get(place)!;
        // Cancelled in the meantime
        if (!store.items.has(watch.id)) return;

        const before = durable(watch.state);
        const { state, push, done } = stepBus(request, watch.state, etas, watch.createdAt, Date.now());
        watch.state = state;
        const sent = push ? await sendPush(watch.subscription, push, watch.origin) : 'sent';
        // One that couldn't be sent is tried again on the next check, while it's still worth it
        if (sent === 'gone' || (done && (sent === 'sent' || Date.now() - watch.createdAt >= BUS_ALERT_MAX_MS))) await store.remove(watch.id);
        else if (durable(state) !== before) await store.save(watch);
    }));
    await store.sweep(now);
}

/** Start watching (once per process). Called at boot from instrumentation.ts and on every API call. */
export function startBusAlerts() {
    keepChecking('buses', CHECK_EVERY_MS, check);
    void store.load();
}
