'use client';

import { useToast } from '@/components/ui/Toast';
import { useAppStore, useHydrated } from '@/stores/app';
import type { RouteSearchResult } from '@/types/route';

/** The saved routes, and the star that saves or removes one and says so. */
export function useFavorites() {
    const toast = useToast();
    const hydrated = useHydrated();
    const favorites = useAppStore((s) => s.favorites);
    const addFavorite = useAppStore((s) => s.addFavorite);
    const removeFavorite = useAppStore((s) => s.removeFavorite);

    const isFavorite = (id: string) => hydrated && favorites.some((f) => f.id === id);

    const toggleFavorite = (route: Pick<RouteSearchResult, 'id' | 'codigo' | 'nombre' | 'tipoServicio' | 'color'>) => {
        if (isFavorite(route.id)) {
            removeFavorite(route.id);
            toast.show(`${route.codigo} ya no está en guardados`, 'info');
        } else {
            addFavorite(route);
            toast.show(`${route.codigo} guardada`, 'success');
        }
    };

    return { isFavorite, toggleFavorite };
}
