'use client';

import { useEffect, useRef, useState } from 'react';
import { api, whyFailed } from '@/lib/api';
import type { PlanPlace, PlanResponse } from '@/types/transit';
import { type Departure, departureParams, placeParams, samePlace } from './utils';

interface Results {
    key: string;
    data?: PlanResponse;
    error?: string;
    /** When these options were asked for (epoch ms) */
    at?: number;
}

/** Coming back to the app after this long, the buses in the options have probably left */
const OLD_PLAN_MS = 2 * 60 * 1000;

/**
 * The options between two places, asked for again whenever an end or the moment
 * changes. `open`: one of them is on screen, so they don't change under it.
 */
export function usePlan(from: PlanPlace | null, to: PlanPlace | null, departure: Departure, open: boolean) {
    const [results, setResults] = useState<Results>({ key: '' });
    const [turn, setTurn] = useState(0);
    const refresh = () => setTurn((n) => n + 1);

    const key = from && to && !samePlace(from, to)
        ? `${from.lat.toFixed(5)},${from.lng.toFixed(5)}|${to.lat.toFixed(5)},${to.lng.toFixed(5)}|${new URLSearchParams(departureParams(departure))}|${turn}`
        : null;
    const latest = useRef({ from, to, departure });
    useEffect(() => { latest.current = { from, to, departure }; });

    useEffect(() => {
        if (!key) return;
        const ctrl = new AbortController();
        const params = new URLSearchParams({ ...placeParams('from', latest.current.from!), ...placeParams('to', latest.current.to!), ...departureParams(latest.current.departure) });
        api<PlanResponse>(`/api/plan?${params}`, { signal: ctrl.signal, timeoutMs: 40000 }).then(
            (data) => setResults({ key, data, at: Date.now() }),
            (err) => { if (!ctrl.signal.aborted) setResults({ key, error: whyFailed(err, 'planear el viaje') }); },
        );
        return () => ctrl.abort();
    }, [key]);

    const current = key && results.key === key ? results : null;

    // Options carry real departure times: ask again on return, unless one is open or there's no connection
    const plannedAt = departure.mode === 'now' && !open ? current?.at : undefined;
    useEffect(() => {
        if (!plannedAt) return;
        const onVisible = () => {
            if (!document.hidden && navigator.onLine && Date.now() - plannedAt > OLD_PLAN_MS) setTurn((n) => n + 1);
        };
        document.addEventListener('visibilitychange', onVisible);
        return () => document.removeEventListener('visibilitychange', onVisible);
    }, [plannedAt]);

    return { key, data: current?.data ?? null, error: current?.error ?? null, loading: !!key && !current, refresh };
}
