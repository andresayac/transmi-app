'use client';

import Link from 'next/link';
import { Check, Plus, Star } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { useClock } from '@/hooks/useClock';
import { useFavorites } from '@/hooks/useFavorites';
import { MANY_ROUTES, useCompareStore } from '@/stores/compare';
import type { RouteSearchResult } from '@/types/route';
import { routeHref, systemName } from '@/lib/routes';
import { bogotaNow, serviceLabel, serviceNow } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import RouteBadge from './RouteBadge';

/** One route in a list: opens its page; a star to save it and a + to compare it on the map. `extra`: one more button. */
export default function RouteRow({ route, extra }: { route: RouteSearchResult; extra?: React.ReactNode }) {
    const toast = useToast();
    const { isFavorite, toggleFavorite } = useFavorites();
    const compared = useCompareStore((s) => s.routes.find((r) => r.id === route.id));
    const toggleCompare = useCompareStore((s) => s.toggle);
    const now = useClock();

    // Not on the server: its clock isn't the rider's, and the page may be seen much later
    const service = now ? serviceNow(route.horarios?.data, bogotaNow(new Date(now))) : null;
    const closed = service?.state === 'closed';
    const saved = isFavorite(route.id);

    const compare = () => {
        toggleCompare(route);
        if (!compared && useCompareStore.getState().routes.length === MANY_ROUTES) toast.show('Con muchas rutas el mapa puede ir más lento', 'warning');
    };

    return (
        <div className={cn('flex items-center gap-3 border-b border-border py-3 last:border-0', compared && '-mx-2 rounded-xl border-transparent bg-accent/50 px-2')}>
            <Link href={routeHref(route)} prefetch={false} className="flex min-w-0 flex-1 items-center gap-3 active:opacity-70">
                <RouteBadge code={route.codigo} color={route.color} size="md" inactive={closed} />
                <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                        <span className="truncate font-signage text-18 font-semibold leading-tight">{route.nombre}</span>
                        {service?.state === 'running' && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-success" title="Operando ahora" />}
                    </span>
                    <span className="block truncate text-12 text-muted-foreground">
                        {[systemName(route.tipoServicio), service && serviceLabel(service, bogotaNow(new Date(now)))].filter(Boolean).join(' · ')}
                    </span>
                </span>
            </Link>

            <div className="-mr-1 flex shrink-0 items-center">
                {extra}
                <button
                    type="button"
                    onClick={() => toggleFavorite(route)}
                    className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-accent active:scale-90"
                    aria-label={saved ? `Quitar ${route.codigo} de guardados` : `Guardar ${route.codigo}`}
                    aria-pressed={saved}
                >
                    <Star className={cn('h-[18px] w-[18px]', saved ? 'fill-foreground text-foreground' : 'text-muted-foreground')} />
                </button>
                <button
                    type="button"
                    onClick={compare}
                    className={cn('flex h-9 w-9 items-center justify-center rounded-full border transition active:scale-90', compared ? 'border-transparent' : 'border-border hover:bg-accent')}
                    style={compared && { backgroundColor: compared.color }}
                    aria-label={compared ? `Quitar ${route.codigo} de la comparación` : `Comparar ${route.codigo}`}
                    aria-pressed={!!compared}
                >
                    {compared ? <Check className="h-4 w-4 text-white" strokeWidth={3} /> : <Plus className="h-4 w-4 text-muted-foreground" />}
                </button>
            </div>
        </div>
    );
}
