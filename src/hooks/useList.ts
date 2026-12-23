'use client';

import { useEffect, useState } from 'react';

/**
 * A list asked for once, the first time it's needed (`fetchList` null: not yet).
 * An empty one counts as a failure, and after a failure it can be asked for again.
 * `fetchList` has to be the same function on every render.
 */
export function useList<T>(fetchList: (() => Promise<T[]>) | null) {
    const [list, setList] = useState<T[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const needed = fetchList !== null && !list;

    useEffect(() => {
        if (!needed) return;
        let cancelled = false;
        fetchList().then(
            (value) => {
                if (cancelled) return;
                if (value.length) setList(value);
                else setFailed(true);
            },
            () => { if (!cancelled) setFailed(true); },
        );
        return () => { cancelled = true; };
    }, [needed, attempt, fetchList]);

    const retry = () => {
        setFailed(false);
        setAttempt((n) => n + 1);
    };
    return { list, loading: needed && !failed, failed: needed && failed, retry };
}
