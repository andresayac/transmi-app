'use client';

import { useEffect, useMemo, useState } from 'react';
import type { LiveBus } from '@/types/transit';
import { saverInterval, useDataSaver } from '@/lib/dataSaver';
import { maxLiveAge, nextReading, type LiveReading } from '@/lib/liveReading';

export interface LiveBusRequest {
    key: string;
    codigo: string;
    nombre: string;
}

/** A round of requests slower than this counts as failed, and the next one gets its turn */
const TIMEOUT_MS = 20000;

/**
 * Polls /api/live for every requested route (default every 8s, 20s under data saver) and returns the
 * latest reading of each, keyed by route. A route whose positions stop updating keeps them for a minute
 * and a half, then loses them. Pauses while the tab is hidden; refreshes on return.
 */
export function useLiveBuses(requests: LiveBusRequest[], baseIntervalMs = 8000): Record<string, LiveReading> {
    const intervalMs = saverInterval(baseIntervalMs, useDataSaver());
    const [byRoute, setByRoute] = useState<Record<string, LiveReading>>({});

    // A stable signature so the effect only restarts when the set of routes changes
    const signature = useMemo(() => requests.map((r) => `${r.key}|${r.codigo}|${r.nombre}`).sort().join('§'), [requests]);

    useEffect(() => {
        const list = signature ? signature.split('§').map((s) => {
            const [key, codigo, nombre] = s.split('|');
            return { key, codigo, nombre };
        }) : [];
        const maxAge = maxLiveAge(intervalMs);
        let cancelled = false;
        let timer: ReturnType<typeof setInterval> | null = null;
        let controller: AbortController | null = null;

        const load = async () => {
            controller?.abort();
            const ctrl = new AbortController();
            controller = ctrl;
            let slow = false;
            const timeout = setTimeout(() => {
                slow = true;
                ctrl.abort();
            }, TIMEOUT_MS);
            const results = await Promise.allSettled(list.map(async (r) => {
                const res = await fetch(`/api/live?ruta=${encodeURIComponent(r.codigo)}&nombre=${encodeURIComponent(r.nombre)}`, { signal: ctrl.signal });
                if (!res.ok) throw new Error(String(res.status));
                return ((await res.json()) as { buses: LiveBus[] }).buses;
            }));
            clearTimeout(timeout);
            if (controller === ctrl) controller = null;
            if (cancelled || (ctrl.signal.aborted && !slow)) return;
            const now = Date.now();
            setByRoute((prev) => Object.fromEntries(list.map(({ key }, i) => {
                const result = results[i];
                return [key, nextReading(prev[key], result.status === 'fulfilled' ? result.value : null, now, maxAge)];
            })));
        };

        /** Back from the background: positions from a while ago go before the new ones arrive */
        const dropOld = () => setByRoute((prev) => {
            const now = Date.now();
            const kept = Object.entries(prev).filter(([, reading]) => reading.at !== null && now - reading.at <= maxAge);
            return kept.length === Object.keys(prev).length ? prev : Object.fromEntries(kept);
        });

        const startTimer = () => {
            // On a slow connection, let the round under way finish instead of starting over
            if (!timer && list.length) timer = setInterval(() => { if (!controller) load(); }, intervalMs);
        };
        const stopTimer = () => {
            if (timer) clearInterval(timer);
            timer = null;
        };
        const onVisibility = () => {
            if (document.hidden) stopTimer();
            else if (list.length) {
                dropOld();
                load();
                startTimer();
            }
        };

        if (list.length) {
            load();
            startTimer();
        } else {
            Promise.resolve().then(() => { if (!cancelled) setByRoute({}); });
        }
        document.addEventListener('visibilitychange', onVisibility);

        return () => {
            cancelled = true;
            stopTimer();
            controller?.abort();
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [signature, intervalMs]);

    return byRoute;
}
