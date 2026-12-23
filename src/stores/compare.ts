import { create } from 'zustand';
import type { StoredMultiRoute } from '@/components/mapa/types';
import type { RouteSearchResult } from '@/types/route';
import { ROUTE_COLORS } from '@/utils/constants';

/** With more than this, the map gets slow and hard to read */
export const MANY_ROUTES = 8;

interface CompareState {
    /** Routes marked with +, in order, each with the color it will have on the map */
    routes: StoredMultiRoute[];
    toggle: (route: RouteSearchResult) => void;
    clear: () => void;
}

/** The routes being picked to compare: they stay while going from one screen to another, until TransMi is closed. */
export const useCompareStore = create<CompareState>()((set) => ({
    routes: [],
    toggle: (route) => set(({ routes }) => {
        if (routes.some((r) => r.id === route.id)) return { routes: routes.filter((r) => r.id !== route.id) };
        const color = ROUTE_COLORS.find((c) => !routes.some((r) => r.color === c)) ?? ROUTE_COLORS[routes.length % ROUTE_COLORS.length];
        return { routes: [...routes, { ...toCompare(route), color }] };
    }),
    clear: () => set({ routes: [] }),
}));

type Uncolored = Omit<StoredMultiRoute, 'color'> & { color?: string };

/** A route as the map wants it: its `color` becomes the original one, and comparing gives it another. */
export const toCompare = (route: Pick<RouteSearchResult, 'id' | 'codigo' | 'nombre' | 'tipoServicio' | 'color'>): Uncolored =>
    ({ id: route.id, codigo: route.codigo, nombre: route.nombre, tipoServicio: route.tipoServicio, originalColor: route.color || '#6b7280' });

/** Leaves the routes ready for the map and returns its address. Each one without a color gets its own. */
export function comparisonHref(routes: Uncolored[]): string {
    const stored = routes.map((route, i) => ({ ...route, color: route.color ?? ROUTE_COLORS[i % ROUTE_COLORS.length] }));
    sessionStorage.setItem('multiRoutes', JSON.stringify(stored));
    return `/mapa?multi=true&t=${stored.map((r) => r.id).join('-')}`;
}
