'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { saverInterval, useDataSaver } from '@/lib/dataSaver';
import { maxLiveAge } from '@/lib/liveReading';

interface LiveState<T> {
    data: T | null;
    /** The last request failed (what came before may still be in `data`) */
    error: boolean;
    loading: boolean;
    updatedAt: number | null;
}

const idle = (url: string | null) => ({ data: null, error: false, loading: !!url, updatedAt: null });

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
    const [state, setState] = useState<LiveState<T> & { url: string | null }>({ ...idle(url), url });
    const controller = useRef<AbortController | null>(null);

    // Data saver slows polling down; switching it only re-times, it doesn't reload
    const every = saverInterval(intervalMs, useDataSaver());
    const maxAge = useRef(Infinity);
    useEffect(() => {
        maxAge.current = live ? maxLiveAge(every) : Infinity;
    }, [live, every]);

    const load = useCallback(async () => {
        if (!url) return;
        controller.current?.abort();
        const ctrl = new AbortController();
        controller.current = ctrl;
        /** What's still worth showing of this same url */
        const before = (s: LiveState<T> & { url: string | null }) => {
            if (s.url !== url) return { ...idle(url), url };
            const old = s.updatedAt !== null && Date.now() - s.updatedAt > maxAge.current;
            return old ? { ...s, data: null } : s;
        };
        setState((s) => ({ ...before(s), loading: true }));
        await api<T>(url, { signal: ctrl.signal }).then(
            (data) => {
                if (!ctrl.signal.aborted) setState({ url, data, error: false, loading: false, updatedAt: Date.now() });
            },
            () => {
                if (!ctrl.signal.aborted) setState((s) => ({ ...before(s), error: true, loading: false }));
            },
        );
        if (controller.current === ctrl) controller.current = null;
    }, [url]);

    useEffect(() => {
        load();
        return () => controller.current?.abort();
    }, [load]);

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

    // Until the new url has something to say, nothing of the old one shows
    const { data, error, loading, updatedAt } = state.url === url ? state : idle(url);
    return { data, error, loading, updatedAt, refresh: load };
}
