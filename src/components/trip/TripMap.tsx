'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, LocateFixed, Smartphone } from 'lucide-react';
import ItineraryMap from '@/components/plan/ItineraryMap';
import type { ActiveTrip } from '@/stores/app';
import type { TripProgress } from './useTripProgress';
import { useWakeLock } from './useWakeLock';

/** The trip on the map, which follows the rider until they move it. */
export default function TripMap({ trip, rider, finished, simulation }: { trip: ActiveTrip; rider: TripProgress['rider']; finished: boolean; /** "×20" */ simulation: string | null }) {
    const router = useRouter();
    const wakeLock = useWakeLock(!finished);
    const [follow, setFollow] = useState(true);
    const [recenterKey, setRecenterKey] = useState(0);
    return (
        <div className="relative h-[45dvh] shrink-0 lg:h-auto lg:flex-1 lg:min-w-0">
            <ItineraryMap
                itinerary={trip.itinerary}
                from={trip.from}
                to={trip.to}
                rider={rider}
                follow={follow && !!rider && !finished}
                onUserMove={() => setFollow(false)}
                recenterKey={recenterKey}
                padding={{ top: 80, bottom: 40, left: 40, right: 40 }}
            />
            <div className="absolute left-3 right-3 top-[max(env(safe-area-inset-top),12px)] flex items-start justify-between gap-2 pointer-events-none">
                <button
                    type="button"
                    onClick={() => router.push('/')}
                    className="pointer-events-auto w-11 h-11 rounded-full glass flex items-center justify-center shadow-lg active:scale-95"
                    aria-label="Salir al inicio (el viaje sigue activo)"
                >
                    <ArrowLeft className="w-5 h-5 text-foreground" />
                </button>
                <div className="flex flex-col items-end gap-1.5">
                    {simulation && <span className="pointer-events-auto glass rounded-full px-3 py-1 text-12 font-semibold text-foreground">Simulación {simulation}</span>}
                    {wakeLock && (
                        <span className="glass rounded-full px-3 py-1 text-12 font-medium text-foreground inline-flex items-center gap-1.5">
                            <Smartphone className="w-3.5 h-3.5" /> Pantalla activa
                        </span>
                    )}
                </div>
            </div>
            {!follow && rider && !finished && (
                <button
                    type="button"
                    onClick={() => { setFollow(true); setRecenterKey((k) => k + 1); }}
                    className="absolute right-3 bottom-7 w-11 h-11 rounded-full glass flex items-center justify-center shadow-lg active:scale-95"
                    aria-label="Centrar en mi posición"
                >
                    <LocateFixed className="w-5 h-5 text-foreground" />
                </button>
            )}
        </div>
    );
}
