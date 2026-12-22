'use client';

import { useEffect, useState } from 'react';
import { getFare } from '@/services/transmilenio';

let known = 3550;

/** Current TransMilenio fare: asked once per session and shared by every card that needs it. */
export function useFare(): number {
    const [fare, setFare] = useState(known);
    useEffect(() => {
        let alive = true;
        getFare().then((value) => {
            known = value || known;
            if (alive) setFare(known);
        }, () => { /* the last fare we know is close enough */ });
        return () => { alive = false; };
    }, []);
    return fare;
}
