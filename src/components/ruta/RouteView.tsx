'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Map as MapIcon, Star } from 'lucide-react';
import AppHeader from '@/components/layout/AppHeader';
import CompareTray from '@/components/transit/CompareTray';
import DetourNotice from '@/components/transit/DetourNotice';
import RouteBadge from '@/components/transit/RouteBadge';
import RouteRow from '@/components/transit/RouteRow';
import RouteStrip from '@/components/transit/RouteStrip';
import SchedulesList from '@/components/transit/SchedulesList';
import StopEtaPanel from '@/components/transit/StopEtaPanel';
import ShareButton from '@/components/ui/ShareButton';
import { useClock } from '@/hooks/useClock';
import { useDetours } from '@/hooks/useDetours';
import { useFavorites } from '@/hooks/useFavorites';
import { useLiveBuses } from '@/hooks/useLiveBuses';
import { useLiveData } from '@/hooks/useLiveData';
import { colorForRouteCode } from '@/lib/color';
import { skippedStops } from '@/lib/detours';
import { liveBusesText } from '@/lib/liveReading';
import { routeMapHref, systemName } from '@/lib/routes';
import { bogotaNow, operatesToday, serviceNow, serviceText } from '@/lib/schedule';
import { cn, upperFirst } from '@/lib/utils';
import { routeShare } from '@/utils/share';
import type { RouteSearchResult } from '@/types/route';
import type { LiveBus, RouteDetailNormalized } from '@/types/transit';

const NO_BUSES: LiveBus[] = [];

/** A route's own page: whether it's running, its hours, its stops with the buses moving along, and the other ways it runs. */
export default function RouteView({ route, others }: { route: RouteSearchResult; others: RouteSearchResult[] }) {
    const router = useRouter();
    const { isFavorite, toggleFavorite } = useFavorites();
    const saved = isFavorite(route.id);
    const [stopIndex, setStopIndex] = useState<number | null>(null);

    const { data: detail, error, refresh } = useLiveData<RouteDetailNormalized>(
        `/api/routes/detail?${new URLSearchParams({ id: route.id, nombre: route.nombre, codigo: route.codigo })}`,
    );
    const detours = useDetours()(route.id);
    const schedules = route.horarios?.data ?? [];
    const color = detail?.color ?? colorForRouteCode(route.codigo, route.color);

    // 0 on the server: what depends on the time waits for the rider's clock
    const now = useClock();
    const bogota = bogotaNow(new Date(now));
    const service = now ? serviceNow(schedules, bogota) : null;
    // Out of hours too: the last buses may still be on their way
    const runs = now > 0 && operatesToday(schedules, bogota);
    const requests = runs ? [{ key: route.id, codigo: route.codigo, nombre: route.nombre }] : [];
    const live = useLiveBuses(requests)[route.id];
    const stop = stopIndex !== null ? detail?.stops[stopIndex] : undefined;

    const openMap = () => router.push(routeMapHref(route));

    return (
        <div className="safe-bottom">
            <AppHeader
                title={`Ruta ${route.codigo}`}
                back="/explorar"
                right={<ShareButton {...routeShare(route)} label={`Compartir la ruta ${route.codigo}`} />}
            />

            <main className="px-4 pt-5 lg:mx-auto lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start lg:gap-x-12 lg:px-8 lg:pt-2">
                <div className="space-y-5 lg:col-start-1">
                    <div className="flex items-center gap-4">
                        <RouteBadge code={route.codigo} color={color} size="xl" inactive={service?.state === 'closed'} />
                        <div className="min-w-0">
                            <p className="text-13 text-muted-foreground">{systemName(route.tipoServicio)}, hacia</p>
                            <h2 className="font-signage text-30 font-bold leading-none">{route.nombre}</h2>
                        </div>
                    </div>

                    <p className="min-h-10 text-15 leading-snug">
                        {service && serviceText(service, bogota)}
                        {runs && <span className="block text-14 text-muted-foreground tabular">{upperFirst(liveBusesText(live, now))}</span>}
                    </p>

                    <div className="flex gap-2">
                        <Link href={routeMapHref(route)} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-foreground text-14 font-semibold text-background transition active:scale-[0.98]">
                            <MapIcon className="h-4 w-4" /> Ver en el mapa
                        </Link>
                        <button
                            type="button"
                            onClick={() => toggleFavorite(route)}
                            aria-pressed={saved}
                            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-border text-14 font-semibold transition hover:bg-accent active:scale-[0.98]"
                        >
                            <Star className={cn('h-4 w-4', saved && 'fill-current')} /> {saved ? 'Guardada' : 'Guardar'}
                        </button>
                    </div>

                    <DetourNotice detours={detours} />

                    <section aria-labelledby="recorrido">
                        <h3 id="recorrido" className="font-signage text-24 font-bold leading-tight">Recorrido</h3>
                        <p className="mb-2 text-13 text-muted-foreground">
                            {detail ? `${detail.stops.length} paradas. ` : ''}Toca una para ver en cuánto llega tu bus.
                        </p>
                        {detail ? (
                            <RouteStrip
                                color={color}
                                stops={detail.stops}
                                buses={live?.buses ?? NO_BUSES}
                                skipped={skippedStops(detours, route.id)}
                                selectedIndex={stopIndex}
                                onStopClick={(i) => setStopIndex(i === stopIndex ? null : i)}
                                onBusClick={openMap}
                            />
                        ) : error ? (
                            <div className="rounded-2xl bg-secondary p-4">
                                <p className="text-14">No pudimos cargar las paradas. Revisa tu conexión e intenta de nuevo.</p>
                                <button type="button" onClick={refresh} className="mt-3 h-10 rounded-full bg-foreground px-4 text-14 font-semibold text-background">Reintentar</button>
                            </div>
                        ) : (
                            <div className="skeleton h-96 rounded-2xl" />
                        )}
                    </section>
                </div>

                <div className="mt-8 space-y-8 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:mt-0">
                    {stop && (
                        // On phones over the page: the tapped stop may be far down the list
                        <div className="fixed inset-x-3 z-40 animate-slide-up bottom-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom)+12px)] lg:static">
                            <StopEtaPanel key={stop.id} className="mx-auto max-w-lg shadow-2xl lg:shadow-none" route={{ id: route.id, codigo: route.codigo, nombre: route.nombre, color }} stop={stop} onClose={() => setStopIndex(null)} />
                        </div>
                    )}
                    <section aria-labelledby="horarios">
                        <h3 id="horarios" className="mb-2 font-signage text-24 font-bold leading-tight">Primer y último bus</h3>
                        <SchedulesList schedules={schedules} />
                    </section>
                    {others.length > 0 && (
                        <section aria-labelledby="otras">
                            <h3 id="otras" className="font-signage text-24 font-bold leading-tight">La {route.codigo} también va hacia</h3>
                            {others.map((other) => <RouteRow key={other.id} route={other} />)}
                        </section>
                    )}
                </div>
            </main>
            {!stop && <CompareTray />}
        </div>
    );
}

