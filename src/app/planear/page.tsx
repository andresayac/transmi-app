'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import type { PlanPlace } from '@/types/transit';
import { useAppStore } from '@/stores/app';
import { useClock } from '@/hooks/useClock';
import { useIsDesktop } from '@/lib/layout';
import { bogotaNow, hm, ymd } from '@/lib/schedule';
import SystemStripe from '@/components/brand/SystemStripe';
import DeparturePicker from '@/components/plan/DeparturePicker';
import DestinationPicks from '@/components/plan/DestinationPicks';
import { ItineraryCardSkeleton } from '@/components/plan/ItineraryCard';
import ItineraryDetail from '@/components/plan/ItineraryDetail';
import PlaceSuggestions from '@/components/plan/PlaceSuggestions';
import PlannerMap from '@/components/plan/PlannerMap';
import PlanOptions from '@/components/plan/PlanOptions';
import TripForm from '@/components/plan/TripForm';
import { usePlan } from '@/components/plan/usePlan';
import { useTripEnds } from '@/components/plan/useTripEnds';
import { type Departure, departureDate, departureFromParams, departureParams, plannerUrl, samePlace } from '@/components/plan/utils';
import LoadProblem from '@/components/ui/LoadProblem';

const link = 'font-semibold text-foreground underline underline-offset-2';

function Planner() {
    const router = useRouter();
    const q = useSearchParams();
    const clock = useClock();
    const startTrip = useAppStore((s) => s.startTrip);
    const pushRecentPlace = useAppStore((s) => s.pushRecentPlace);

    const { from, to, setFrom, setTo, swap, gps, lost } = useTripEnds(q);
    const [departure, setDeparture] = useState<Departure>(() => departureFromParams(q));
    const [editing, setEditing] = useState<'from' | 'to' | null>(null);
    const selectedId = q.get('it');
    const plan = usePlan(from, to, departure, !!selectedId);

    // Keep the address shareable and back/forward friendly
    const target = plan.key ? plannerUrl(from, to, departureParams(departure)) : null;
    useEffect(() => {
        if (!target || new URLSearchParams(window.location.search).get('it')) return;
        if (`${window.location.pathname}${window.location.search}` !== target) router.replace(target, { scroll: false });
    }, [target, router]);

    const itineraries = plan.data?.itineraries ?? [];
    const now = clock ? bogotaNow(new Date(clock)) : null;
    const asked = now ? departureDate(departure, now) : null;
    const selected = itineraries.find((i) => i.id === selectedId) ?? null;

    // Computers: the map beside the list shows the open option, else the one pointed at, else the first
    const desktop = useIsDesktop();
    const [previewId, setPreviewId] = useState<string | null>(null);
    const shown = selected ?? itineraries.find((i) => i.id === previewId) ?? itineraries[0] ?? null;

    const pickPlace = (place: PlanPlace) => {
        if (editing === 'from') {
            setFrom(place);
        } else {
            setTo(place);
            pushRecentPlace(place);
        }
        setEditing(null);
    };

    const openedDetail = useRef(false);
    const openDetail = (id: string) => {
        openedDetail.current = true;
        const params = new URLSearchParams(window.location.search);
        params.set('it', id);
        router.push(`/planear?${params}`, { scroll: false });
    };
    const closeDetail = () => {
        if (openedDetail.current) {
            openedDetail.current = false;
            router.back();
            return;
        }
        const params = new URLSearchParams(window.location.search);
        params.delete('it');
        router.replace(`/planear?${params}`, { scroll: false });
    };

    const start = () => {
        if (!selected || !from || !to) return;
        if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
            Notification.requestPermission().catch(() => { /* optional */ });
        }
        startTrip({ itinerary: selected, from, to });
        pushRecentPlace(to);
        router.push('/viaje');
    };

    const goBack = () => {
        if (window.history.length > 1) router.back();
        else router.push('/');
    };

    const samePoints = !!from && !!to && samePlace(from, to);
    return (
        <div className="min-h-dvh lg:fixed lg:inset-0 lg:left-[var(--rail)] lg:flex">
            <div className="pb-[max(env(safe-area-inset-bottom),24px)] lg:w-[440px] lg:shrink-0 lg:overflow-y-auto lg:overscroll-contain lg:border-r lg:border-border">
                <header className="sticky top-0 z-30 bg-background/92 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
                    <div className="flex items-center gap-2 px-3 h-14 lg:h-20 lg:px-5">
                        <button type="button" onClick={goBack} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-accent active:scale-95 lg:hidden" aria-label="Volver">
                            <ArrowLeft className="w-5 h-5" />
                        </button>
                        <h1 className="font-signage text-24 font-bold lg:text-34">¿A dónde vas?</h1>
                    </div>
                    <SystemStripe className="lg:hidden" />
                </header>

                <section className="px-4 pt-4">
                    <TripForm from={from} to={to} locating={gps.loading} onEdit={setEditing} onSwap={swap} onClearTo={() => setTo(null)} />
                    {lost && (
                        <p className="mt-2 text-13 text-muted-foreground">
                            {gps.error}. <button type="button" onClick={gps.request} className={link}>Reintentar</button> o elige el origen a mano.
                        </p>
                    )}
                    <div className="mt-3">
                        <DeparturePicker value={departure} today={now ? ymd(now) : ''} nowTime={now ? hm(now) : ''} onChange={setDeparture} />
                    </div>
                </section>

                {!to ? <DestinationPicks onPick={setTo} onSearch={() => setEditing('to')} /> : (
                    <section className="px-4 pt-5 space-y-3" aria-live="polite" aria-busy={plan.loading}>
                        {samePoints && <p className="text-14 text-muted-foreground">El origen y el destino son el mismo lugar. Cambia uno de los dos.</p>}
                        {!from && (
                            <p className="text-14 text-muted-foreground">
                                Elige desde dónde sales para ver las rutas. <button type="button" onClick={() => setEditing('from')} className={link}>Elegir origen</button>
                            </p>
                        )}
                        {plan.loading && (
                            <>
                                <p className="text-13 text-muted-foreground">{departure.mode === 'by' ? 'Buscando a qué hora tienes que salir…' : 'Buscando las mejores opciones…'}</p>
                                <ItineraryCardSkeleton />
                                <ItineraryCardSkeleton />
                                <ItineraryCardSkeleton />
                            </>
                        )}
                        {plan.error && <LoadProblem text={plan.error} advice="" onRetry={plan.refresh} />}
                        {plan.data && !itineraries.length && (
                            <div className="rounded-2xl border border-border p-5">
                                <p className="font-signage text-20 font-bold">No encontramos rutas</p>
                                <p className="mt-1 text-14 text-muted-foreground">Prueba con un origen o destino más cerca de una estación, o con otra hora.</p>
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {departure.mode !== 'now' && (
                                        <button type="button" onClick={() => setDeparture({ ...departure, mode: 'now' })} className="h-9 px-4 rounded-full bg-foreground text-background text-13 font-semibold">Salir ahora</button>
                                    )}
                                    <button type="button" onClick={() => setEditing('from')} className="h-9 px-4 rounded-full bg-secondary text-13 font-semibold">Cambiar origen</button>
                                </div>
                            </div>
                        )}
                        {itineraries.length > 0 && (
                            <PlanOptions
                                itineraries={itineraries}
                                departure={departure}
                                asked={asked}
                                onOpen={openDetail}
                                onMapId={desktop ? shown?.id ?? null : null}
                                onPreview={setPreviewId}
                                onDeparture={setDeparture}
                                onRefresh={plan.refresh}
                            />
                        )}
                    </section>
                )}
            </div>

            {desktop && (
                <div className="relative flex-1 min-w-0">
                    <PlannerMap itinerary={shown} from={from} to={to} />
                </div>
            )}

            {editing && (
                <PlaceSuggestions
                    field={editing}
                    initialQuery={editing === 'to' && to && to.kind !== 'gps' ? to.name : ''}
                    gps={gps.point}
                    gpsError={gps.error}
                    onRequestGps={gps.request}
                    onPick={pickPlace}
                    onClose={() => setEditing(null)}
                />
            )}

            {selected && from && to && (
                <ItineraryDetail
                    itinerary={selected}
                    from={from}
                    to={to}
                    departAt={departure.mode === 'by' ? null : asked}
                    live={departure.mode === 'now'}
                    onBack={closeDetail}
                    onStart={start}
                />
            )}
        </div>
    );
}

export default function PlanearPage() {
    return (
        <Suspense fallback={<PlannerFallback />}>
            <Planner />
        </Suspense>
    );
}

function PlannerFallback() {
    return (
        <div className="px-4 pt-20 space-y-3">
            <div className="h-28 rounded-2xl skeleton" />
            <ItineraryCardSkeleton />
            <ItineraryCardSkeleton />
        </div>
    );
}
