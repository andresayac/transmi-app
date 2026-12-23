'use client';

import { useState } from 'react';
import { Star } from 'lucide-react';
import BottomSheet from '@/components/ui/BottomSheet';
import ShareButton from '@/components/ui/ShareButton';
import RouteBadge from '@/components/transit/RouteBadge';
import SchedulesList from '@/components/transit/SchedulesList';
import { useFavorites } from '@/hooks/useFavorites';
import { bogotaNow, serviceLabel, serviceNow } from '@/lib/schedule';
import { cn, upperFirst } from '@/lib/utils';
import { routeShare } from '@/utils/share';
import RouteDiagram from './RouteDiagram';
import { DiagramSkeleton, LiveProblem, LoadError, LoadingPill } from './RouteStates';
import type { RoutePanelProps } from './types';

type Tab = 'recorrido' | 'horarios';

/** One route: its stops with its buses, and its timetable. */
export default function SingleRoute({ data, snaps, snap, onSnapChange, selection, onStopClick, onCloseStop, onBusClick }: RoutePanelProps) {
    const { isFavorite, toggleFavorite } = useFavorites();
    const [tab, setTab] = useState<Tab>('recorrido');
    const { routes: [route], now, loading, failing, retry } = data;
    // A stop picked on the map shows in the diagram
    const [seen, setSeen] = useState(selection);
    if (selection !== seen) {
        setSeen(selection);
        if (selection) setTab('recorrido');
    }
    if (!route) return null;

    const isFav = isFavorite(route.id);
    const service = route.detail && now ? serviceNow(route.detail.schedules, bogotaNow(new Date(now))) : null;
    const buses = data.busesOf(route.key);
    const live = data.liveText(route.key);

    const toggleFav = () => toggleFavorite({ ...route, tipoServicio: route.tipoServicio || route.detail?.serviceType || '', color: route.originalColor });

    return (
        <>
            {loading && <LoadingPill text="Cargando ruta…" />}
            <BottomSheet
                snaps={snaps}
                snap={snap}
                onSnapChange={onSnapChange}
                header={
                    <div className="px-4 pb-3">
                        <div className="flex items-center gap-3">
                            <RouteBadge code={route.codigo} color={route.originalColor} size="lg" inactive={service?.state === 'closed'} />
                            <div className="flex-1 min-w-0">
                                <h2 className="font-signage text-22 font-bold leading-tight truncate">{route.detail?.name || route.nombre}</h2>
                                <p className="flex items-center gap-1.5 text-13 text-muted-foreground whitespace-nowrap">
                                    {service?.state === 'running' && <span className="live-dot shrink-0" />}
                                    {service ? upperFirst(serviceLabel(service, bogotaNow(new Date(now)))) : route.status === 'ready' && 'Sin horario publicado'}
                                    {route.status === 'ready' && live && <span className="tabular truncate">· {live}</span>}
                                </p>
                            </div>
                            <button onClick={toggleFav} onPointerDown={(e) => e.stopPropagation()} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-accent active:scale-90 transition" aria-label={isFav ? 'Quitar de guardados' : 'Guardar ruta'} aria-pressed={isFav}>
                                <Star className={cn('w-5 h-5', isFav && 'fill-current')} />
                            </button>
                            <span onPointerDown={(e) => e.stopPropagation()}><ShareButton {...routeShare(route)} label="Compartir ruta" /></span>
                        </div>
                        <Tabs tab={tab} onChange={setTab} />
                    </div>
                }
            >
                <div className="px-4 pb-8 pt-1">
                    {route.status === 'loading' && <DiagramSkeleton />}
                    {route.status === 'error' && <LoadError onRetry={retry} />}
                    {failing > 0 && tab === 'recorrido' && <LiveProblem />}
                    {route.status === 'ready' && tab === 'recorrido' && (
                        <RouteDiagram
                            route={route}
                            buses={buses}
                            selectedIndex={selection?.routeKey === route.key ? selection.stopIndex : null}
                            onStopClick={(i) => onStopClick(route.key, i)}
                            onCloseStop={onCloseStop}
                            onBusClick={(busId) => onBusClick(route.key, busId)}
                        />
                    )}
                    {route.status === 'ready' && tab === 'horarios' && <SchedulesList schedules={route.detail?.schedules || []} />}
                </div>
            </BottomSheet>
        </>
    );
}

function Tabs({ tab, onChange }: { tab: 'recorrido' | 'horarios'; onChange: (t: 'recorrido' | 'horarios') => void }) {
    return (
        <div role="tablist" className="mt-3 grid grid-cols-2 gap-1 rounded-full bg-secondary p-1" onPointerDown={(e) => e.stopPropagation()}>
            {(['recorrido', 'horarios'] as const).map((t) => (
                <button
                    key={t}
                    role="tab"
                    aria-selected={tab === t}
                    onClick={() => onChange(t)}
                    className={cn('h-8 rounded-full text-14 font-semibold transition', tab === t ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground')}
                >
                    {t === 'recorrido' ? 'Recorrido' : 'Horarios'}
                </button>
            ))}
        </div>
    );
}
