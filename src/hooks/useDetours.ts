'use client';

import { useLiveData } from '@/hooks/useLiveData';
import type { Detour } from '@/types/transit';

const EVERY_MS = 3 * 60 * 1000;

/** The detours of these routes, by route id. `needed`: false doesn't ask for anything. */
export function useDetours(needed = true): (routeId: string) => Detour[] {
    const { data } = useLiveData<{ detours: Detour[] }>(needed ? '/api/desvios' : null, EVERY_MS, { live: true });
    return (routeId) => (data?.detours ?? []).filter((detour) => detour.routes.some((route) => route.id === routeId));
}
