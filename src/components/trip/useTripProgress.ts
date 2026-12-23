'use client';

import { useMemo, useState } from 'react';
import type { ActiveTrip } from '@/stores/app';
import { useClock } from '@/hooks/useClock';
import { useGeolocation } from '@/hooks/useGeolocation';
import { advance, buildTripModel, INITIAL_TRACK, legRemainingM, remainingMinutes, type TrackState } from './tracking';
import { useDemoPosition } from './useDemoPosition';

/** Where the rider is along the trip, from the phone's position (or a simulated one). */
export function useTripProgress(trip: ActiveTrip, { demo, speed, finished }: { demo: boolean; speed: number; finished: boolean }) {
    const clock = useClock();
    const gps = useGeolocation({ watch: true, auto: !demo && !finished });
    const sim = useDemoPosition(demo && !finished ? trip.itinerary : null, speed);
    const { latitude, longitude, heading } = demo ? sim : gps;

    const model = useMemo(() => buildTripModel(trip.itinerary, trip.to), [trip]);
    const [track, setTrack] = useState<TrackState>(INITIAL_TRACK);
    const here = useMemo(() => (latitude !== null && longitude !== null ? { lat: latitude, lng: longitude } : null), [latitude, longitude]);
    const posKey = here ? `${here.lat},${here.lng}` : '';
    if (here && posKey !== track.key && !finished) setTrack(advance(track, here, model, posKey));

    const { legs } = trip.itinerary;
    const leg = legs[track.legIndex] || legs[0];
    const riding = leg.mode === 'TRANSIT';
    const lastStop = riding ? (leg.stops?.length ?? 0) + 1 : 0;
    const remainingMin = remainingMinutes(model, track, demo ? 0 : clock);

    return {
        gps,
        here,
        rider: here ? { ...here, heading } : null,
        track,
        leg,
        riding,
        isLastLeg: track.legIndex === legs.length - 1,
        /** Stops until the rider gets off; -1 while walking */
        stopsLeft: riding ? Math.max(0, lastStop - Math.min(lastStop, Math.floor(track.stopProgress))) : -1,
        remainingM: here ? legRemainingM(model, track) : leg.distanceM,
        remainingMin,
        etaMs: clock ? clock + remainingMin * 60000 : null,
        /** 0 to 1 */
        done: model.totalMin ? Math.min(1, Math.max(0, 1 - remainingMin / model.totalMin)) : 0,
    };
}

export type TripProgress = ReturnType<typeof useTripProgress>;
