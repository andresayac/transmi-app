import 'server-only';

import { z } from 'zod/v4';
import type { LatLng } from '@/lib/geo';
import { TRIP_MAX_MS } from '@/lib/trip';
import type { AlertTrip } from '@/lib/tripAlerts';
import type { LiveBus } from '@/types/transit';
import { getLiveBuses } from '../transit';
import { sendPush, subscriptionSchema, type PushTarget } from '../push';
import { keepChecking, keySchema, watchStore, type Stored } from '../watchStore';
import { applyReport, initialState, step, type WatchState } from './step';

/**
 * Trips the server watches for "Avisos con TransMi cerrada" (see lib/tripAlerts.ts),
 * until they end or after TRIP_MAX_MS. A loop checks the riders' buses every CHECK_EVERY_MS.
 */

const CHECK_EVERY_MS = 12000;
const MAX_WATCHES = 2000;

interface Watch extends Stored {
    /** Site address the phone registered from (contact for the push services) */
    origin?: string;
    subscription: PushTarget;
    trip: AlertTrip;
    state: WatchState;
}

// ─── Validation ─────────────────────────────────────────

const label = z.string().regex(/^[A-Za-z0-9-]{1,20}$/);

const tripSchema = z.object({
    dest: z.string().max(80),
    legs: z.array(z.object({
        m: z.enum(['W', 'T']),
        c: z.string().min(1).max(20).optional(),
        n: z.string().max(60).optional(),
        to: z.string().max(80),
        s: z.array(z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)])).min(2).max(200).optional(),
        d: z.number().min(0).max(600),
    })).min(1).max(30),
});

export const createSchema = z.object({
    subscription: subscriptionSchema,
    trip: tripSchema,
    leg: z.number().int().min(0).max(30),
    bus: label.nullable(),
    alarmStops: z.number().int().min(1).max(3),
});

export const updateSchema = z.object({
    key: keySchema,
    leg: z.number().int().min(0).max(30),
    bus: label.nullable(),
    visible: z.boolean(),
    fired: z.array(z.string().regex(/^(alarm|alight|hint):\d{1,2}$/)).max(100),
    alarmStops: z.number().int().min(1).max(3),
    ended: z.boolean().optional(),
});

// ─── Storage ────────────────────────────────────────────

const store = watchStore<Watch>('avisos', { maxAgeMs: TRIP_MAX_MS, max: MAX_WATCHES });

/** Only what matters after a restart is written down; the rest changes on every check. */
const durable = (s: WatchState) => JSON.stringify([s.leg, s.bus, s.legSince, s.fired, s.alarmStops, s.done]);

export async function createWatch(input: z.infer<typeof createSchema>, origin: string | undefined): Promise<{ id: string; key: string } | 'full'> {
    await store.load();
    startTripAlerts();
    // One trip per phone: a new trip replaces the previous one
    for (const w of [...store.items.values()]) if (w.subscription.endpoint === input.subscription.endpoint) await store.remove(w.id);

    const now = Date.now();
    const created = await store.create({
        ...(origin ? { origin } : {}),
        subscription: input.subscription,
        trip: input.trip,
        state: initialState(input.trip, input.leg, input.bus, input.alarmStops, now),
    }, now);
    return created === 'full' ? 'full' : { id: created.item.id, key: created.key };
}

export type UpdateResult = { result: 'ok'; fired: string[] } | { result: 'ended' | 'not_found' | 'forbidden' };

/** A report from the phone; answers with the alerts already given, so the phone doesn't repeat them. */
export async function updateWatch(id: string, update: z.infer<typeof updateSchema>): Promise<UpdateResult> {
    startTripAlerts();
    const watch = await store.open(id, update.key);
    if (typeof watch === 'string') return { result: watch };
    if (update.ended) {
        await store.remove(id);
        return { result: 'ended' };
    }
    const before = durable(watch.state);
    watch.state = applyReport(watch.trip, watch.state, update, Date.now());
    if (durable(watch.state) !== before) await store.save(watch);
    return { result: 'ok', fired: watch.state.fired };
}

// ─── The loop ───────────────────────────────────────────

async function check(now: number) {
    // One request per route per check, however many riders are on it
    const feeds = new Map<string, Promise<LiveBus[] | null>>();
    const feed = (code: string) => {
        if (!feeds.has(code)) feeds.set(code, getLiveBuses(code, '').catch(() => null));
        return feeds.get(code)!;
    };

    for (const watch of [...store.items.values()]) {
        if (now - watch.createdAt > TRIP_MAX_MS) {
            await store.remove(watch.id);
            continue;
        }
        if (watch.state.done) continue;
        const leg = watch.trip.legs[watch.state.leg];
        let live: LatLng | null | undefined;
        if (leg?.m === 'T' && leg.c && watch.state.bus) {
            const buses = await feed(leg.c);
            live = buses ? buses.find((b) => b.label === watch.state.bus) ?? null : undefined;
        }

        const before = durable(watch.state);
        const { state, push } = step(watch.trip, watch.state, live, now);
        watch.state = state;
        let gone = false;
        for (const message of push) {
            if ((await sendPush(watch.subscription, message, watch.origin)) === 'gone') gone = true;
        }
        if (gone) await store.remove(watch.id);
        else if (durable(state) !== before) await store.save(watch);
    }
    await store.sweep(now);
}

/** Start watching (once per process). Called at boot from instrumentation.ts and on every API call. */
export function startTripAlerts() {
    keepChecking('viajes', CHECK_EVERY_MS, check);
    void store.load();
}
