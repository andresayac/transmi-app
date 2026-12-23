'use client';

import { useState } from 'react';
import { ChevronDown, Eye, EyeOff } from 'lucide-react';
import BottomSheet from '@/components/ui/BottomSheet';
import RouteBadge from '@/components/transit/RouteBadge';
import { isActiveNow } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import RouteDiagram from './RouteDiagram';
import { LoadError, LoadingPill } from './RouteStates';
import type { RoutePanelProps } from './types';

/** Several routes at once: which ones show on the map, and the stops of the one that's open. */
export default function CompareRoutes({ data, snaps, snap, onSnapChange, selection, onStopClick, onCloseStop, onBusClick, focusedKey, onFocus }: RoutePanelProps & {
    focusedKey: string | null;
    onFocus: (key: string) => void;
}) {
    const { routes, loading, failedAll, failing, totalBuses, retry, busesOf, liveText, toggleVisible, setAllVisible } = data;
    const [panelOpen, setPanelOpen] = useState(false);
    const visibleCount = routes.filter((r) => r.visible).length;

    return (
        <>
            {loading && <LoadingPill text={`Cargando ${routes.length} rutas…`} />}

            {/* Visibility panel */}
            <div className="absolute left-16 z-40" style={{ top: 'calc(env(safe-area-inset-top, 0px) + 12px)' }}>
                <button
                    onClick={() => setPanelOpen((v) => !v)}
                    className="glass h-11 rounded-full pl-2 pr-3 flex items-center gap-2 shadow-lg active:scale-95 transition"
                    aria-expanded={panelOpen}
                >
                    <span className="flex -space-x-1.5">
                        {routes.slice(0, 4).map((r) => (
                            <span key={r.key} className="w-5 h-5 rounded-full ring-2 ring-background" style={{ backgroundColor: r.color, opacity: r.visible ? 1 : 0.3 }} />
                        ))}
                    </span>
                    <span className="text-14 font-semibold tabular">{visibleCount}/{routes.length} rutas</span>
                    <ChevronDown className={cn('w-4 h-4 transition-transform', panelOpen && 'rotate-180')} />
                </button>
                {panelOpen && (
                    <div className="mt-2 w-[270px] max-h-[50dvh] overflow-y-auto rounded-2xl bg-background border border-border shadow-2xl p-2 animate-slide-up">
                        <div className="flex items-center justify-between px-2 py-1.5">
                            <span className="text-13 text-muted-foreground">Mostrar en el mapa</span>
                            <div className="flex gap-1">
                                <button onClick={() => setAllVisible(true)} className="px-2.5 h-7 rounded-full text-12 font-semibold hover:bg-accent">Todas</button>
                                <button onClick={() => setAllVisible(false)} className="px-2.5 h-7 rounded-full text-12 font-semibold hover:bg-accent">Ninguna</button>
                            </div>
                        </div>
                        {routes.map((r) => (
                            <button
                                key={r.key}
                                onClick={() => toggleVisible(r.key)}
                                className={cn('w-full flex items-center gap-2.5 px-2 py-2 rounded-xl hover:bg-accent transition', !r.visible && 'opacity-45')}
                                aria-pressed={r.visible}
                            >
                                <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: r.color }} />
                                <RouteBadge code={r.codigo} color={r.originalColor} size="xs" />
                                <span className="flex-1 min-w-0 text-left text-13 truncate">{r.nombre}</span>
                                {r.visible ? <Eye className="w-4 h-4 text-muted-foreground" /> : <EyeOff className="w-4 h-4 text-muted-foreground" />}
                            </button>
                        ))}
                    </div>
                )}
            </div>
            {panelOpen && <div className="absolute inset-0 z-30" onClick={() => setPanelOpen(false)} aria-hidden />}

            <BottomSheet
                snaps={snaps}
                snap={snap}
                onSnapChange={onSnapChange}
                header={
                    <div className="px-4 pb-3">
                        <h2 className="font-signage text-22 font-bold leading-tight">Comparando {routes.length} rutas</h2>
                        <p className="text-13 text-muted-foreground tabular">
                            {visibleCount} visibles · {totalBuses} {totalBuses === 1 ? 'bus' : 'buses'} en vivo · toca una ruta para ver su recorrido
                        </p>
                        {failing > 0 && <p className="mt-0.5 text-13 text-muted-foreground">{failing === 1 ? 'Una ruta está' : `${failing} rutas están`} sin datos en vivo por ahora. Seguimos intentando.</p>}
                    </div>
                }
            >
                <div className="px-3 pb-8 space-y-1.5">
                    {failedAll && <LoadError onRetry={retry} />}
                    {routes.map((r) => {
                        const isOpen = focusedKey === r.key;
                        const buses = busesOf(r.key);
                        const live = liveText(r.key);
                        const active = r.detail ? isActiveNow(r.detail.schedules) : null;
                        return (
                            <div key={r.key} className={cn('rounded-2xl transition', isOpen && 'bg-secondary/60')}>
                                <div className="flex items-center gap-1">
                                    <button
                                        onClick={() => onFocus(r.key)}
                                        className={cn('flex-1 min-w-0 flex items-center gap-3 px-2 py-2.5 rounded-2xl text-left hover:bg-accent/60 transition', !r.visible && 'opacity-45')}
                                        aria-expanded={isOpen}
                                    >
                                        <span className="w-1.5 self-stretch rounded-full shrink-0" style={{ backgroundColor: r.color }} aria-hidden />
                                        <RouteBadge code={r.codigo} color={r.originalColor} size="md" inactive={active === false} />
                                        <span className="flex-1 min-w-0">
                                            <span className="block font-signage text-17 font-semibold truncate">{r.nombre}</span>
                                            <span className="block text-12 text-muted-foreground tabular">
                                                {r.status === 'loading' && 'Cargando…'}
                                                {r.status === 'error' && 'No se pudo cargar'}
                                                {r.status === 'ready' && [`${r.detail?.stops.length ?? 0} paradas`, live, active === false ? 'fuera de horario' : ''].filter(Boolean).join(' · ')}
                                            </span>
                                        </span>
                                        <ChevronDown className={cn('w-4 h-4 text-muted-foreground transition-transform shrink-0', isOpen && 'rotate-180')} />
                                    </button>
                                    <button
                                        onClick={() => toggleVisible(r.key)}
                                        className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-accent shrink-0"
                                        aria-label={r.visible ? `Ocultar ${r.codigo}` : `Mostrar ${r.codigo}`}
                                        aria-pressed={r.visible}
                                    >
                                        {r.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4 text-muted-foreground" />}
                                    </button>
                                </div>
                                {isOpen && r.status === 'ready' && (
                                    <div className="px-2 pb-3 pt-1">
                                        <RouteDiagram
                                            route={r}
                                            buses={buses}
                                            selectedIndex={selection?.routeKey === r.key ? selection.stopIndex : null}
                                            onStopClick={(i) => onStopClick(r.key, i)}
                                            onCloseStop={onCloseStop}
                                            onBusClick={(busId) => onBusClick(r.key, busId)}
                                        />
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </BottomSheet>
        </>
    );
}
