'use client';

import { useEffect } from 'react';
import { useDataSaver } from '@/lib/dataSaver';
import { routeDetailUrl } from '@/lib/routes';
import { useAppStore, useHydrated } from '@/stores/app';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Enough for anybody's routes, and a few megabytes at most */
const MAX_KEPT = 40;

/**
 * Asks the service worker to keep the saved routes on the phone (hours, stops
 * and streets), so they open without signal even if they were never opened.
 */
export default function KeepRoutes() {
    const hydrated = useHydrated();
    const favorites = useAppStore((s) => s.favorites);
    const saving = useDataSaver();

    useEffect(() => {
        if (!hydrated || !navigator.serviceWorker) return;
        const urls = favorites.slice(0, MAX_KEPT).map(routeDetailUrl);
        // Hours are in the list of all the routes
        if (urls.length) urls.unshift('/api/rutas');
        // Never resolves where there's no worker (development)
        void navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type: 'keep', urls, freshMs: saving ? 7 * DAY_MS : DAY_MS }));
    }, [hydrated, favorites, saving]);

    return null;
}
