'use client';

import { useEffect, useRef, useState } from 'react';
import type { Map as MapboxMap } from 'mapbox-gl';
import { createMap, setMapLight, useBasemap, type CreateMapOptions, type MapLightPref } from '@/lib/mapbox';

type MapInit = Omit<CreateMapOptions, 'container'> & { light: MapLightPref };

interface Current {
    map: MapboxMap | null;
    ready: boolean;
    basemap: string;
}

const NONE: Current = { map: null, ready: false, basemap: '' };

/**
 * The map of a screen, following the light the rider chose. During client-side
 * navigation the container can have zero size for a few frames, so we wait (up
 * to ~20 frames) before creating it, and keep it sized with a ResizeObserver.
 * If the basemap has to change, `map` is replaced by a new one on the same spot.
 */
export function useMapInstance({ light, ...init }: MapInit) {
    const containerRef = useRef<HTMLDivElement>(null);
    const options = useRef(init);
    const lightRef = useRef(light);
    useEffect(() => {
        lightRef.current = light;
    }, [light]);
    const basemap = useBasemap(light);
    const [current, setCurrent] = useState(NONE);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        let cancelled = false;
        let instance: MapboxMap | null = null;
        let observer: ResizeObserver | null = null;
        let raf = 0;
        let attempts = 0;

        const start = async () => {
            const m = await createMap({ container, light: lightRef.current, ...options.current });
            if (cancelled) {
                m.remove();
                return;
            }
            instance = m;
            observer = new ResizeObserver(() => m.resize());
            observer.observe(container);
            m.once('load', () => {
                if (cancelled) return;
                m.resize();
                setCurrent({ map: m, ready: true, basemap });
            });
            setCurrent({ map: m, ready: false, basemap });
        };

        const tryStart = () => {
            if ((container.offsetWidth > 0 && container.offsetHeight > 0) || ++attempts >= 20) {
                start();
                return;
            }
            raf = requestAnimationFrame(tryStart);
        };
        raf = requestAnimationFrame(tryStart);

        return () => {
            cancelled = true;
            cancelAnimationFrame(raf);
            observer?.disconnect();
            if (!instance) return;
            const { lng, lat } = instance.getCenter();
            options.current = { ...options.current, center: [lng, lat], zoom: instance.getZoom(), pitch: instance.getPitch(), bearing: instance.getBearing() };
            try { instance.remove(); } catch { /* already gone */ }
        };
    }, [basemap]);

    // The moment the basemap changes there's no map: the old one is being removed, and nobody should draw on it
    const { map, ready } = current.basemap === basemap ? current : NONE;
    useEffect(() => {
        if (map && ready) setMapLight(map, light);
    }, [map, ready, light]);

    return { containerRef, map, ready };
}
