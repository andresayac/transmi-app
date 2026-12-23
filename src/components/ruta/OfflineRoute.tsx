'use client';

import { useEffect } from 'react';
import { WifiOff } from 'lucide-react';
import { useList } from '@/hooks/useList';
import { routeAt, routesWithCode, slugOf } from '@/lib/routes';
import { getRoutes } from '@/services/transmilenio';
import { useAppStore } from '@/stores/app';
import type { RouteSearchResult } from '@/types/route';
import RouteView from './RouteView';

/** The route an address asks for (/ruta/B13/portal-norte), or null if it's something else. */
export function routeAddress(path: string): { code: string; slug: string } | null {
    const [, code, slug] = path.match(/^\/ruta\/([^/?]+)\/([^/?]+)/) ?? [];
    if (!code) return null;
    try {
        return { code: decodeURIComponent(code), slug: decodeURIComponent(slug) };
    } catch {
        return null;
    }
}

/** The one with that name; or the one it used to be, since TransMilenio changes the names. */
function findRoute(routes: RouteSearchResult[], code: string, slug: string, savedId?: string): RouteSearchResult | null {
    const ways = routesWithCode(routes, code);
    return routeAt(ways, code, slug) ?? ways.find((route) => route.id === savedId) ?? (ways.length === 1 ? ways[0] : null);
}

/** A route's page without internet, from the timetables the phone keeps. `missing` when they don't have it. */
export default function OfflineRoute({ code, slug, missing }: { code: string; slug: string; missing: React.ReactNode }) {
    const { list, loading } = useList(getRoutes);
    const saved = useAppStore((s) => s.favorites.find((route) => route.codigo === code && slugOf(route.nombre) === slug));
    const route = list && findRoute(list, code, slug, saved?.id);
    const isSaved = useAppStore((s) => s.favorites.some((one) => one.id === route?.id));

    useEffect(() => {
        if (route) document.title = `Ruta ${route.codigo} · ${route.nombre} · TransMi`;
    }, [route]);

    if (loading) return <div className="px-4 pt-20 lg:mx-auto lg:max-w-6xl lg:px-8"><div className="skeleton h-64 rounded-2xl" /></div>;
    if (!route) return missing;
    return (
        <RouteView
            route={route}
            others={routesWithCode(list, code).filter((r) => r.id !== route.id)}
            notice={
                <p className="flex items-start gap-2.5 rounded-2xl bg-secondary px-4 py-3 text-14">
                    <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <span>
                        <b className="font-semibold">Sin conexión.</b> Estos son los horarios guardados en tu teléfono; los buses en vivo vuelven con la señal.
                        {!isSaved && ' De las rutas que guardas también tienes las paradas.'}
                    </span>
                </p>
            }
        />
    );
}
