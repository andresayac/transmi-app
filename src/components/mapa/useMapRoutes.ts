'use client';

import { useEffect, useMemo, useState } from 'react';
import { useClock } from '@/hooks/useClock';
import { useLiveBuses } from '@/hooks/useLiveBuses';
import { api } from '@/lib/api';
import { colorForRouteCode } from '@/lib/color';
import { liveBusesText } from '@/lib/liveReading';
import { operatesToday } from '@/lib/schedule';
import type { LiveBus, RouteDetailNormalized } from '@/types/transit';
import type { MapRoute, StoredMultiRoute } from './types';
import type { BusGroup } from './useBusMarkers';

const NO_BUSES: LiveBus[] = [];

function toMapRoute(r: StoredMultiRoute, multi: boolean): MapRoute {
    const own = colorForRouteCode(r.codigo, r.originalColor);
    return {
        key: r.id,
        id: r.id,
        codigo: r.codigo,
        nombre: r.nombre,
        tipoServicio: r.tipoServicio,
        color: multi ? r.color : own,
        originalColor: own,
        visible: true,
        detail: null,
        status: 'loading',
    };
}

const fetchDetail = (r: MapRoute) =>
    api<RouteDetailNormalized>(`/api/routes/detail?id=${encodeURIComponent(r.id)}&nombre=${encodeURIComponent(r.nombre)}&codigo=${encodeURIComponent(r.codigo)}`);

/** The routes on the map: their streets, stops and timetable, and their buses while they're visible. */
export function useMapRoutes(initial: StoredMultiRoute[], multi: boolean) {
    const [routes, setRoutes] = useState<MapRoute[]>(() => initial.map((r) => toMapRoute(r, multi)));
    const [attempt, setAttempt] = useState(0);

    // Load every route's normalized detail (real geometry + stops + schedules)
    useEffect(() => {
        let cancelled = false;
        const base = initial.map((r) => toMapRoute(r, multi));
        Promise.allSettled(base.map(fetchDetail)).then((results) => {
            if (cancelled) return;
            setRoutes((prev) => base.map((r, i) => {
                const res = results[i];
                const visible = prev.find((p) => p.key === r.key)?.visible ?? true;
                if (res.status === 'rejected') return { ...r, visible, status: 'error' as const };
                const detail = res.value;
                return {
                    ...r,
                    visible,
                    detail,
                    status: 'ready' as const,
                    color: multi ? r.color : detail.color,
                    originalColor: multi ? r.originalColor : detail.color,
                };
            }));
        });
        return () => {
            cancelled = true;
        };
    }, [initial, multi, attempt]);

    const retry = () => {
        setRoutes((prev) => prev.map((r) => (r.status === 'error' ? { ...r, status: 'loading' as const } : r)));
        setAttempt((a) => a + 1);
    };

    const loading = routes.some((r) => r.status === 'loading');
    const failedAll = !loading && routes.length > 0 && routes.every((r) => r.status === 'error');

    // Live buses for visible routes that run today
    const liveRequests = useMemo(
        () => routes
            .filter((r) => r.visible && r.detail && operatesToday(r.detail.schedules))
            .map((r) => ({ key: r.key, codigo: r.codigo, nombre: r.nombre })),
        [routes],
    );
    const byRoute = useLiveBuses(liveRequests);
    const now = useClock();
    const busesOf = (key: string) => byRoute[key]?.buses ?? NO_BUSES;
    /** "7 buses en vivo", or null for a route nobody is asking about (hidden, or not running today) */
    const liveText = (key: string) => (liveRequests.some((r) => r.key === key) ? liveBusesText(byRoute[key], now) : null);

    const groups: BusGroup[] = useMemo(
        () => routes
            .filter((r) => r.visible)
            .map((r) => ({ key: r.key, color: r.color, routeCode: r.codigo, buses: byRoute[r.key]?.buses ?? NO_BUSES })),
        [routes, byRoute],
    );

    return {
        routes,
        loading,
        failedAll,
        retry,
        groups,
        busesOf,
        liveText,
        now,
        totalBuses: groups.reduce((s, g) => s + g.buses.length, 0),
        /** Routes whose buses couldn't be read, and there are none from before to show */
        failing: liveRequests.filter((r) => byRoute[r.key]?.failing && !busesOf(r.key).length).length,
        toggleVisible: (key: string) => setRoutes((prev) => prev.map((r) => (r.key === key ? { ...r, visible: !r.visible } : r))),
        setAllVisible: (visible: boolean) => setRoutes((prev) => prev.map((r) => ({ ...r, visible }))),
    };
}

export type MapRoutes = ReturnType<typeof useMapRoutes>;
