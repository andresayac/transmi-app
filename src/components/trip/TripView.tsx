'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';
import { atClock, bogotaClock } from '@/lib/schedule';
import { type ActiveTrip, useAppStore } from '@/stores/app';
import ArrivalSummary from './ArrivalSummary';
import CurrentLeg from './CurrentLeg';
import NextLegs from './NextLegs';
import ShareTripSheet from './ShareTripSheet';
import { TellContact } from './TellContact';
import TripControls, { EndTrip } from './TripControls';
import TripMap from './TripMap';
import { useAnnouncements } from './useAnnouncements';
import { useLockAlerts } from './useLockAlerts';
import { useMyBus } from './useMyBus';
import { useShareLink } from './useShareLink';
import { reportShare, useShareRelay } from './useShareRelay';
import { useTripProgress } from './useTripProgress';

interface TripViewProps {
    trip: ActiveTrip;
    demo: boolean;
    speed: number;
    finished: boolean;
    onArrived: () => void;
    onEnd: () => void;
}

/** The trip under way: where the rider is, what to do now and what comes next. */
export default function TripView({ trip, demo, speed, finished, onArrived, onEnd }: TripViewProps) {
    const router = useRouter();
    const toast = useToast();
    const alarmStops = useAppStore((s) => s.settings.alarmStops);
    const lastLog = useAppStore((s) => s.trips[0] || null);
    const [shareOpen, setShareOpen] = useState(false);

    const progress = useTripProgress(trip, { demo, speed, finished });
    const { gps, here, track, leg, riding, isLastLeg, remainingMin, etaMs, done } = progress;
    const legs = trip.itinerary.legs;
    const eta = etaMs ? bogotaClock(etaMs) : null;

    // Which bus is the rider on (lets shared links and the server's alerts follow that bus)
    const myBus = useMyBus(riding && !finished ? leg.line?.code ?? null : null, here);
    const bus = riding ? myBus?.label ?? null : null;
    // Alerts with TransMi closed: the server follows that bus while the phone is in the background
    const lockAlerts = useLockAlerts(trip, !finished && !demo, { leg: track.legIndex, bus, alarmStops });
    useAnnouncements(trip, progress, finished, lockAlerts, onArrived);
    // Shared trip: tell the follower's page about transfers, the bus and the end of the trip
    useShareRelay(trip.share, { leg: track.legIndex, bus, eta: etaMs, ended: finished });
    // With a trusted contact the link is made right away: their message is ready from the start
    const tells = useAppStore((s) => s.trustedContact !== null) && !demo && !finished;
    const link = useShareLink(trip, { currentLeg: track.legIndex, etaMs, bus }, tells || shareOpen);

    const endTrip = () => {
        if (trip.share) reportShare(trip.share, { leg: track.legIndex, bus: null, eta: null, ended: true }, true);
        lockAlerts.stop();
        onEnd();
    };

    const share = async () => {
        const text = finished
            ? `Llegué a ${trip.to.name} en TransMilenio.`
            : `Voy en TransMilenio de ${trip.from.name} a ${trip.to.name}.${eta ? ` Llego aprox. ${atClock(eta)}.` : ''}`;
        try {
            if (navigator.share) await navigator.share({ title: 'Mi viaje', text });
            else {
                await navigator.clipboard.writeText(text);
                toast.show('Texto copiado', 'success');
            }
        } catch (err) {
            if ((err as Error).name !== 'AbortError') toast.show('No se pudo compartir', 'error');
        }
    };

    return (
        <div className="fixed inset-0 z-40 bg-background flex flex-col max-w-lg mx-auto lg:max-w-none lg:mx-0 lg:left-[var(--rail)] lg:flex-row-reverse">
            <TripMap trip={trip} rider={progress.rider} finished={finished} simulation={demo ? `×${speed}` : null} />

            <div className="flex-1 overflow-y-auto overscroll-contain -mt-4 relative rounded-t-[22px] bg-background border-t border-border lg:flex-none lg:w-[440px] lg:mt-0 lg:rounded-none lg:border-t-0 lg:border-r">
                <div className="px-5 pt-5 pb-[max(env(safe-area-inset-bottom),20px)] lg:pt-7">
                    {finished ? (
                        <ArrivalSummary trip={trip} log={lastLog && lastLog.to === trip.to.name ? lastLog : null} onShare={share} onDone={() => router.push('/')} />
                    ) : (
                        <>
                            <div className="flex items-end justify-between">
                                <div>
                                    <p className="text-13 text-muted-foreground">Llegada estimada</p>
                                    <p className="font-signage tabular text-30 font-bold leading-none">{eta ?? '—'}</p>
                                </div>
                                <p className="font-signage tabular text-30 font-bold leading-none">
                                    {remainingMin}<span className="text-18 font-semibold ml-1">min</span>
                                </p>
                            </div>
                            <div className="mt-3 h-1.5 rounded-full bg-secondary overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(done * 100)} aria-label="Avance del viaje">
                                <div className="h-full bg-foreground rounded-full transition-[width] duration-1000" style={{ width: `${done * 100}%` }} />
                            </div>
                            {myBus && (
                                <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-secondary pl-2.5 pr-3 h-8 text-13 font-medium">
                                    <span className="live-dot" /> Vas en el bus {myBus.label}
                                </p>
                            )}

                            {!here && (
                                <div className="mt-5 rounded-2xl border border-border p-4">
                                    {gps.error && !demo ? (
                                        <>
                                            <p className="text-15 font-semibold">{gps.error}</p>
                                            <p className="mt-1 text-13 text-muted-foreground">Sin tu ubicación no podemos avisarte cuándo bajarte.</p>
                                            <div className="mt-3 flex flex-wrap gap-2">
                                                <button type="button" onClick={gps.requestLocation} className="h-9 px-4 rounded-full bg-foreground text-background text-13 font-semibold">Reintentar</button>
                                                <button type="button" onClick={() => router.replace('/viaje?demo=1')} className="h-9 px-4 rounded-full bg-secondary text-13 font-semibold">Ver simulación</button>
                                            </div>
                                        </>
                                    ) : (
                                        <p className="text-14 text-muted-foreground">Buscando tu ubicación…</p>
                                    )}
                                </div>
                            )}

                            <div className="mt-5">
                                <CurrentLeg
                                    leg={leg}
                                    nextLeg={legs[track.legIndex + 1] || null}
                                    isLastLeg={isLastLeg}
                                    remainingM={progress.remainingM}
                                    stopProgress={track.stopProgress}
                                    alarmStops={alarmStops}
                                />
                            </div>
                            {tells && <div className="mt-4"><TellContact link={link} /></div>}
                            <NextLegs legs={legs.slice(track.legIndex + 1)} />
                            <TripControls riding={riding} bus={bus} lockAlerts={demo ? null : lockAlerts} onShare={() => setShareOpen(true)} />
                            <EndTrip onEnd={endTrip} />
                        </>
                    )}
                </div>
            </div>

            {shareOpen && !finished && (
                <ShareTripSheet trip={trip} currentLeg={track.legIndex} etaMs={etaMs} bus={riding ? myBus : null} link={link} onClose={() => setShareOpen(false)} />
            )}
        </div>
    );
}
