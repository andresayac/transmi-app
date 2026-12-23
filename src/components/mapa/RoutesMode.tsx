'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Map as MapboxMap } from 'mapbox-gl';
import { panelPadding } from '@/lib/layout';
import CompareRoutes from './CompareRoutes';
import SingleRoute from './SingleRoute';
import type { RoutePanelProps, StopSelection, StoredMultiRoute } from './types';
import { useBusMarkers } from './useBusMarkers';
import { useMapRoutes } from './useMapRoutes';
import { fitRoutes, useRouteLayers } from './useRouteLayers';

interface Props {
    map: MapboxMap | null;
    ready: boolean;
    darkPreset: boolean;
    multi: boolean;
    initial: StoredMultiRoute[];
}

const SNAPS = [176, 0.52, 0.9];

/** The map with one route or several, and the panel that goes with it. */
export default function RoutesMode({ map, ready, darkPreset, multi, initial }: Props) {
    const data = useMapRoutes(initial, multi);
    const { routes, loading } = data;
    const [selection, setSelection] = useState<StopSelection | null>(null);
    const [focusedKey, setFocusedKey] = useState<string | null>(multi ? null : initial[0]?.id ?? null);
    const [snap, setSnap] = useState(1);
    const { focusBus } = useBusMarkers(map, data.groups);

    // Fit the camera once everything is loaded
    const fitted = useRef(false);
    useEffect(() => {
        if (!map || !ready || loading || fitted.current) return;
        const drawn = routes.filter((r) => r.detail && r.visible);
        if (!drawn.length) return;
        fitted.current = true;
        fitRoutes(map, drawn, window.innerHeight * 0.5);
    }, [map, ready, loading, routes]);

    const flyToStop = useCallback((routeKey: string, index: number) => {
        const stop = routes.find((r) => r.key === routeKey)?.detail?.stops[index];
        if (!stop || !map) return;
        map.flyTo({ center: [stop.lng, stop.lat], zoom: Math.max(map.getZoom(), 15.5), duration: 900, padding: panelPadding(window.innerHeight * 0.45) });
    }, [routes, map]);

    const selectStop = useCallback((routeKey: string, index: number) => {
        setSelection({ routeKey, stopIndex: index });
        setFocusedKey(routeKey);
        setSnap((s) => Math.max(s, 1));
        flyToStop(routeKey, index);
    }, [flyToStop]);

    useRouteLayers(map, ready, routes, { darkPreset, onStopClick: selectStop, highlight: selection });

    const focusRoute = (key: string) => {
        const next = focusedKey === key ? null : key;
        setFocusedKey(next);
        if (selection?.routeKey !== key) setSelection(null);
        const route = routes.find((r) => r.key === key);
        if (next && route && map) fitRoutes(map, [route], window.innerHeight * 0.55);
    };

    const panel: RoutePanelProps = {
        data,
        snaps: SNAPS,
        snap,
        onSnapChange: setSnap,
        selection,
        onStopClick: selectStop,
        onCloseStop: () => setSelection(null),
        onBusClick: (routeKey, busId) => {
            setSnap(0);
            focusBus(routeKey, busId);
        },
    };
    return multi ? <CompareRoutes {...panel} focusedKey={focusedKey} onFocus={focusRoute} /> : <SingleRoute {...panel} />;
}
