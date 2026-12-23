'use client';

import { useEffect, useRef, useState } from 'react';
import { stopLabel } from '@/components/plan/utils';
import { api } from '@/lib/api';
import { atClock, bogotaClock } from '@/lib/schedule';
import { buildSharedTrip, packTrip, shareUrl, shortShareUrl } from '@/lib/tripShare';
import { type ActiveTrip, useAppStore } from '@/stores/app';

interface Now {
    currentLeg: number;
    /** Expected arrival, epoch ms */
    etaMs: number | null;
    /** The bus the rider is on, when it's known */
    bus: string | null;
}

export interface ShareLink {
    creating: boolean;
    /** The short link couldn't be created: the whole trip goes in a #link instead */
    long: boolean;
    /** Built on the tap: the long link carries the trip as it is at that moment */
    url: (by: string) => string;
    message: string;
}

/**
 * The trip's "Sigue mi viaje" link, and the message it goes with. It's created
 * once per trip, as soon as it's `wanted`, so it's ready on the tap: browsers
 * open the share sheet or WhatsApp only during the tap itself.
 */
export function useShareLink(trip: ActiveTrip, { currentLeg, etaMs, bus }: Now, wanted: boolean): ShareLink {
    const shareName = useAppStore((s) => s.settings.shareName);
    const setTripShare = useAppStore((s) => s.setTripShare);
    const [failed, setFailed] = useState(false);
    const asking = useRef(false);
    const open = useRef(false);

    useEffect(() => {
        open.current = true;
        return () => { open.current = false; };
    }, []);

    const id = trip.share?.id;
    const snapshot = (by: string) => ({ currentLeg, etaMs: etaMs ?? Date.now(), bus, by });
    useEffect(() => {
        if (!wanted || id || asking.current) return;
        asking.current = true;
        api<{ id: string; key: string }>('/api/sigue', { body: { trip: buildSharedTrip(trip, snapshot(shareName)) } })
            .then(
                // Not on another trip that started meanwhile
                (created) => { if (open.current) setTripShare({ ...created, from: currentLeg }); },
                () => { if (open.current) setFailed(true); },
            )
            .finally(() => { asking.current = false; });
        // Created once, with what's known then; later changes travel as reports
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [wanted, id]);

    const line = trip.itinerary.legs[currentLeg]?.line;
    const destination = stopLabel(trip.to.name).station;
    const eta = etaMs ? atClock(bogotaClock(etaMs)) : null;
    const long = failed && !id;
    return {
        creating: !id && !failed,
        long,
        url: (by) => (id ? shortShareUrl(id) : long ? shareUrl(packTrip(trip, snapshot(by))) : ''),
        message: line
            ? `Voy en la ${line.code} hacia ${line.longName || line.name}. Llego a ${destination}${eta ? ` aprox. ${eta}` : ''}. ${bus ? 'Sigue mi bus en vivo' : 'Sigue mi viaje'}:`
            : `Voy en camino a ${destination}${eta ? `, llego aprox. ${eta}` : ''}. Sigue mi viaje:`,
    };
}
