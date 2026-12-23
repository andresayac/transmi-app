'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Star } from 'lucide-react';
import RouteBadge from '@/components/transit/RouteBadge';
import { useDetours } from '@/hooks/useDetours';
import { useFavorites } from '@/hooks/useFavorites';
import { routeHref, systemName } from '@/lib/routes';
import { useAppStore } from '@/stores/app';
import { comparisonHref, toCompare } from '@/stores/compare';
import type { Detour } from '@/types/transit';
import MoveButtons from './MoveButtons';

/** Enough to compare without turning the map into a tangle */
const MAX_ON_MAP = 10;

/** One line per route: the details are on its page. */
function DetourLine({ detours }: { detours: Detour[] }) {
    if (!detours.length) return null;
    return (
        <span className="block text-12 font-medium text-warning">
            {detours.length === 1 ? `Desvío entre ${detours[0].from} y ${detours[0].to}` : `${detours.length} desvíos reportados`}
        </span>
    );
}

/** The routes with a star, in the order the rider wants them on the home screen. */
export default function SavedRoutes() {
    const router = useRouter();
    const favorites = useAppStore((s) => s.favorites);
    const move = useAppStore((s) => s.moveFavorite);
    const { toggleFavorite } = useFavorites();
    const detoursOf = useDetours(favorites.length > 0);
    const [sorting, setSorting] = useState(false);
    const action = 'py-1 text-14 font-medium text-muted-foreground hover:text-foreground';

    return (
        <section aria-labelledby="rutas-title">
            <div className="flex items-baseline justify-between">
                <h2 id="rutas-title" className="font-signage text-24 font-bold">Tus rutas</h2>
                {favorites.length > 1 && (
                    <span className="flex gap-4">
                        {!sorting && <button type="button" onClick={() => router.push(comparisonHref(favorites.slice(0, MAX_ON_MAP).map((f) => toCompare({ ...f, tipoServicio: f.tipo }))))} className={action}>Ver en el mapa</button>}
                        <button type="button" onClick={() => setSorting(!sorting)} className={action}>{sorting ? 'Listo' : 'Ordenar'}</button>
                    </span>
                )}
            </div>
            {!favorites.length && (
                <p className="mt-1 text-14 text-muted-foreground">
                    Toca la estrella en cualquier ruta para tenerla aquí. <Link href="/explorar" className="text-foreground underline underline-offset-4">Buscar rutas</Link>
                </p>
            )}
            {favorites.map((route, i) => (
                <div key={route.id} className="flex items-center gap-1 border-b border-border last:border-0">
                    <Link href={routeHref(route)} prefetch={false} className="flex min-w-0 flex-1 items-center gap-3 py-3 active:opacity-70">
                        <RouteBadge code={route.codigo} color={route.color} size="md" />
                        <span className="min-w-0">
                            <span className="block truncate font-signage text-18 font-semibold leading-tight">{route.nombre}</span>
                            {route.tipo && <span className="block text-12 text-muted-foreground">{systemName(route.tipo)}</span>}
                            <DetourLine detours={detoursOf(route.id)} />
                        </span>
                    </Link>
                    {sorting ? (
                        <MoveButtons name={route.codigo} first={i === 0} last={i === favorites.length - 1} onMove={(by) => move(route.id, by)} />
                    ) : (
                        <button type="button" onClick={() => toggleFavorite({ ...route, tipoServicio: route.tipo })} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-accent" aria-label={`Quitar ${route.codigo} de guardados`} aria-pressed>
                            <Star className="h-[18px] w-[18px] fill-current" />
                        </button>
                    )}
                </div>
            ))}
        </section>
    );
}
