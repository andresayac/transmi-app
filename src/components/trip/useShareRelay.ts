'use client';

import { useEffect, useRef } from 'react';
import { shareUpdate, type ShareHandle, type ShareUpdate } from '@/lib/tripShare';

const HEARTBEAT_MS = 60000;

/** One progress report for a shared trip (`leg` as the trip counts them). Failures are fine: the next report repeats the state. */
export function reportShare(share: ShareHandle, progress: Omit<ShareUpdate, 'key'>, keepalive = false) {
    return fetch(`/api/sigue/${share.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(shareUpdate(share, progress)),
        keepalive,
    }).catch(() => undefined);
}

interface Progress {
    leg: number;
    bus: string | null;
    /** Expected arrival, epoch ms */
    eta: number | null;
    ended: boolean;
}

/**
 * While the trip is shared, keep the follower's page in step: report right away
 * when the leg or the bus changes (a transfer, the bus detected) or the trip
 * ends, and every minute in between (fresh ETA, and proof the phone is still on it).
 */
export function useShareRelay(share: ShareHandle | undefined, progress: Progress) {
    const latest = useRef(progress);
    useEffect(() => {
        latest.current = progress;
    });

    const id = share?.id;
    const key = share?.key;
    const from = share?.from;
    const { leg, bus, ended } = progress;
    useEffect(() => {
        if (!id || !key) return;
        const send = () => {
            const p = latest.current;
            reportShare({ id, key, from }, p, p.ended);
        };
        send();
        if (ended) return;
        const timer = setInterval(send, HEARTBEAT_MS);
        return () => clearInterval(timer);
    }, [id, key, from, leg, bus, ended]);
}
