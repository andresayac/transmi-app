'use client';

import { useMemo, useState } from 'react';
import RouteRow from '@/components/transit/RouteRow';
import StopRow from '@/components/transit/StopRow';
import LoadProblem from '@/components/ui/LoadProblem';
import { useList } from '@/hooks/useList';
import { matchRoutes, matchStops } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { getStationCatalog } from '@/services/stationCatalog';
import { getRoutes } from '@/services/transmilenio';

const SYSTEMS = [{ key: 'all', label: 'Todo' }, { key: 'TransMilenio', label: 'TransMilenio' }, { key: 'TransMiZonal', label: 'SITP' }] as const;
type System = typeof SYSTEMS[number]['key'];

/** More than this is a list nobody reads: better to keep typing */
const MAX_ROUTES = 40, MAX_STOPS = 30;
const FIRST_STOPS = 4;

const getStops = () => getStationCatalog();

/** Routes, stations and stops at once, searched on the phone: no waiting, and also without signal. */
export default function SearchResults({ text }: { text: string }) {
    const routes = useList(getRoutes);
    const stops = useList(getStops);
    const [system, setSystem] = useState<System>('all');
    const [allStops, setAllStops] = useState(false);

    const foundRoutes = useMemo(() => matchRoutes(routes.list ?? [], text), [routes.list, text]);
    const foundStops = useMemo(() => matchStops(stops.list ?? [], text, 200), [stops.list, text]);
    const inSystem = (name: string) => system === 'all' || name === system;
    const shownRoutes = foundRoutes.filter((r) => inSystem(r.tipoServicio));
    const shownStops = foundStops.filter((s) => inSystem(s.sistema));
    const loading = routes.loading || stops.loading;

    const routesSection = routes.failed ? <LoadProblem text="No pudimos cargar las rutas." onRetry={routes.retry} /> : shownRoutes.length > 0 && (
        <section aria-labelledby="rutas-encontradas">
            <h2 id="rutas-encontradas" className="font-signage text-22 font-bold">Rutas <span className="text-muted-foreground tabular">{shownRoutes.length}</span></h2>
            {shownRoutes.slice(0, MAX_ROUTES).map((route) => <RouteRow key={route.id} route={route} />)}
            {shownRoutes.length > MAX_ROUTES && <p className="py-3 text-13 text-muted-foreground">Estas son las primeras {MAX_ROUTES}. Escribe algo más para encontrar la tuya.</p>}
        </section>
    );

    const stopsSection = stops.failed ? <LoadProblem text="No pudimos cargar las estaciones y los paraderos." onRetry={stops.retry} /> : shownStops.length > 0 && (
        <section aria-labelledby="paradas-encontradas">
            <h2 id="paradas-encontradas" className="font-signage text-22 font-bold">Estaciones y paraderos</h2>
            {/* The code is on the stop's sign; a few have a name there instead */}
            {shownStops.slice(0, allStops ? MAX_STOPS : FIRST_STOPS).map((stop) => <StopRow key={stop.id} stop={stop} aside={/\s/.test(stop.codigo) ? undefined : stop.codigo} />)}
            {!allStops && shownStops.length > FIRST_STOPS && (
                <button type="button" onClick={() => setAllStops(true)} className="mt-2 h-10 rounded-full border border-border px-4 text-14 font-semibold transition hover:bg-accent active:scale-95">Ver más paradas</button>
            )}
        </section>
    );

    return (
        <div className="space-y-6">
            {(foundRoutes.length > 0 || foundStops.length > 0) && (
                <div className="flex gap-1.5" role="group" aria-label="Sistema">
                    {SYSTEMS.map((s) => (
                        <button
                            key={s.key}
                            type="button"
                            onClick={() => setSystem(s.key)}
                            aria-pressed={system === s.key}
                            className={cn('h-9 rounded-full px-3.5 text-13 font-semibold transition', system === s.key ? 'bg-foreground text-background' : 'bg-secondary text-muted-foreground')}
                        >
                            {s.label}
                        </button>
                    ))}
                </div>
            )}

            {/* With a number, it's surely a route */}
            {/\d/.test(text) ? <>{routesSection}{stopsSection}</> : <>{stopsSection}{routesSection}</>}

            {loading && <div className="skeleton h-64 rounded-2xl" aria-label="Buscando" />}
            {!loading && !routes.failed && !stops.failed && !shownRoutes.length && !shownStops.length && (
                <p className="py-6 text-center text-14 text-muted-foreground">
                    No encontramos nada con “{text}”{system === 'all' ? '' : ' en ese sistema'}. Prueba con el código de la ruta (B23) o con el nombre de la estación.
                </p>
            )}
        </div>
    );
}
