'use client';

import { useEffect, useRef } from 'react';
import { stopLabel } from '@/components/plan/utils';
import { notify } from '@/lib/notify';
import { prefetchSpeech } from '@/lib/speech';
import { alertTag } from '@/lib/tripAlerts';
import { type ActiveTrip, useAppStore } from '@/stores/app';
import { chime, speak, vibrate } from './alerts';
import { speakableCode } from './tracking';
import type { useLockAlerts } from './useLockAlerts';
import type { TripProgress } from './useTripProgress';

/**
 * What the phone says during the trip: the instruction once per leg; the wake-up
 * alarm and "get off here" once per leg, given here or by the server's push.
 */
export function useAnnouncements(trip: ActiveTrip, progress: TripProgress, finished: boolean, lockAlerts: ReturnType<typeof useLockAlerts>, onArrived: () => void) {
    const { voice, alarmStops } = useAppStore((s) => s.settings);
    const { given, give, stop: stopLockAlerts } = lockAlerts;
    const { track: { legIndex, arrived }, leg, isLastLeg, stopsLeft } = progress;
    const located = !!progress.here;
    const destination = trip.to.name;

    const announcedLeg = useRef(-1);
    useEffect(() => {
        if (!located || finished) return;
        const exit = stopLabel(leg.to.name).station;

        if (announcedLeg.current !== legIndex) {
            announcedLeg.current = legIndex;
            if (voice && leg.mode === 'TRANSIT') {
                // Synthesize the alarm phrases now so they play instantly when the moment comes
                const alarmWhen = alarmStops === 1 ? 'la próxima parada' : `${alarmStops} paradas`;
                prefetchSpeech(`Prepárate. Te bajas en ${alarmWhen}: ${exit}.`);
                prefetchSpeech(`Bájate aquí: ${exit}.`);
                if (isLastLeg) prefetchSpeech(`Llegaste a ${destination}.`);
            }
            if (voice) {
                if (leg.mode === 'TRANSIT' && leg.line) {
                    speak(`Toma el ${speakableCode(leg.line.code)}, dirección ${leg.line.longName || leg.line.name}. Te bajas en ${exit}.`);
                } else {
                    speak(`Camina hasta ${isLastLeg ? destination : exit}.`);
                }
            }
        }

        if (leg.mode !== 'TRANSIT') return;
        const alarmKey = `alarm:${legIndex}`;
        const alightKey = `alight:${legIndex}`;
        if (stopsLeft > 0 && stopsLeft <= alarmStops && !given(alarmKey)) {
            give(alarmKey);
            const when = stopsLeft === 1 ? 'la próxima parada' : `${stopsLeft} paradas`;
            vibrate();
            chime();
            if (voice) speak(`Prepárate. Te bajas en ${when}: ${exit}.`);
            notify('Prepárate para bajarte', `Te bajas en ${when}: ${exit}`, alertTag('alarm', legIndex));
        }
        if (stopsLeft === 0 && !given(alightKey)) {
            give(alightKey);
            vibrate([500, 120, 500]);
            chime();
            if (voice) speak(`Bájate aquí: ${exit}.`);
            notify('Bájate aquí', exit, alertTag('alight', legIndex));
        }
    }, [located, finished, legIndex, stopsLeft, leg, isLastLeg, destination, voice, alarmStops, given, give]);

    const arrivedFired = useRef(false);
    useEffect(() => {
        if (!arrived || arrivedFired.current || finished) return;
        arrivedFired.current = true;
        vibrate([300, 100, 300]);
        chime();
        if (voice) speak(`Llegaste a ${destination}.`);
        stopLockAlerts();
        onArrived();
    }, [arrived, finished, onArrived, voice, destination, stopLockAlerts]);
}
