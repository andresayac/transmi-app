'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { saverInterval, useDataSaver } from '@/lib/dataSaver';
import { maxLiveAge } from '@/lib/liveReading';

interface LiveState<T> {
    data: T | null;
    error: string | null;
    loading: boolean;
    updatedAt: number | null;
}

/** A request slower than this counts as failed, and the next one gets its turn */
const TIMEOUT_MS = 25000;

interface LiveOptions {
    /**
     * Data about this very moment (arrivals, positions): when updates stop
     * coming it's dropped instead of staying on screen as if it were current.
     */
    live?: boolean;
}

/**
 * Fetch JSON from `url` and optionally re-poll every `intervalMs` (half as often under data saver).
 * Polling pauses while the tab is hidden and resumes (with an immediate refresh) when visible.
 * Pass `null` as url to stay idle.
 */
export function useLiveData<T>(url: string | null, intervalMs = 0, { live = false }: LiveOptions = {}) {
    const [state, setState] = useState<LiveState<T>>({ data: null, error: null, loading: !!url, updatedAt: null });
    const controller = useRef<AbortController | null>(null);
    const urlRef = useRef(url);

    // Data saver slows polling down; switching it only re-times, it doesn't reload
    const every = saverInterval(intervalMs, useDataSaver());
    const maxAge = useRef(Infinity);
    useEffect(() => {
        maxAge.current = live ? maxLiveAge(every) : Infinity;
    }, [live, every]);

    const load = useCallback(async () => {
        const target = urlRef.current;
        if (!target) return;
        controller.current?.abort();
        const ctrl = new AbortController();
        controller.current = ctrl;
        let slow = false;
        const timeout = setTimeout(() => {
            slow = true;
            ctrl.abort();
        }, TIMEOUT_MS);
        const current = (s: LiveState<T>) => (s.updatedAt !== null && Date.now() - s.updatedAt > maxAge.current ? null : s.data);
        setState((s) => ({ ...s, data: current(s), loading: true }));
        try {
            const res = await fetch(target, { signal: ctrl.signal });
            const json = await res.json();
            if (!res.ok) throw new Error(json?.error || 'Error de conexión');
            if (urlRef.current === target) setState({ data: json as T, error: null, loading: false, updatedAt: Date.now() });
        } catch (err) {
            if ((err as Error).name === 'AbortError' && !slow) return;
            setState((s) => ({ ...s, data: current(s), error: (!slow && (err as Error).message) || 'Error de conexión', loading: false }));
        } finally {
            clearTimeout(timeout);
            if (controller.current === ctrl) controller.current = null;
        }
    }, []);

    useEffect(() => {
        urlRef.current = url;
        if (!url) {
            setState({ data: null, error: null, loading: false, updatedAt: null });
            return;
        }
        setState((s) => ({ ...s, data: null, error: null, updatedAt: null }));
        load();
        return () => controller.current?.abort();
    }, [url, load]);

    useEffect(() => {
        if (!url || !every) return;
        // On a slow connection, let the request under way finish instead of starting over
        const poll = () => { if (!controller.current) load(); };
        let timer: ReturnType<typeof setInterval> | null = setInterval(poll, every);
        const onVisibility = () => {
            if (document.hidden) {
                if (timer) clearInterval(timer);
                timer = null;
            } else if (!timer) {
                load();
                timer = setInterval(poll, every);
            }
        };
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            if (timer) clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [url, every, load]);

    return { ...state, refresh: load };
}
