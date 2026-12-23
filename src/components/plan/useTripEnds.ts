'use client';

import { useEffect, useMemo, useState } from 'react';
import type { PlanPlace } from '@/types/transit';
import { useGeolocation } from '@/hooks/useGeolocation';
import { placeAt } from '@/services/transmilenio';
import { placeFromParams, samePlace } from './utils';

type FromChoice = PlanPlace | 'gps';

/** Where the trip starts and ends: from the address of the page, the phone's position, or what the rider picks. */
export function useTripEnds(q: URLSearchParams) {
    const gps = useGeolocation();
    const [choice, setChoice] = useState<FromChoice>(() => placeFromParams(q, 'from') ?? 'gps');
    const [to, setTo] = useState<PlanPlace | null>(() => placeFromParams(q, 'to'));
    const [gpsName, setGpsName] = useState<{ key: string; name: string } | null>(null);

    // Deep links that arrive while the planner is already open (e.g. from the assistant)
    const urlKey = ['toLat', 'toLng', 'fromLat', 'fromLng'].map((k) => q.get(k) || '').join(',');
    const [seenUrlKey, setSeenUrlKey] = useState(urlKey);
    if (urlKey !== seenUrlKey) {
        setSeenUrlKey(urlKey);
        const t = placeFromParams(q, 'to');
        if (t && !samePlace(t, to)) setTo(t);
        const f = placeFromParams(q, 'from');
        if (f && (choice === 'gps' || !samePlace(f, choice))) setChoice(f);
    }

    const { latitude, longitude } = gps;
    const point = useMemo(() => (latitude !== null && longitude !== null ? { lat: latitude, lng: longitude } : null), [latitude, longitude]);
    const pointKey = point ? `${point.lat.toFixed(4)},${point.lng.toFixed(4)}` : '';

    // Readable name for "Mi ubicación"
    useEffect(() => {
        if (!pointKey) return;
        const ctrl = new AbortController();
        const [lat, lng] = pointKey.split(',');
        placeAt(lat, lng, ctrl.signal)
            .then((p) => p.name && setGpsName({ key: pointKey, name: [p.name, p.detail].filter(Boolean).join(', ') }))
            .catch(() => { /* the coordinates are enough */ });
        return () => ctrl.abort();
    }, [pointKey]);

    const detail = gpsName?.key === pointKey ? gpsName.name : undefined;
    const from: PlanPlace | null = useMemo(() => {
        if (choice !== 'gps') return choice;
        return point ? { name: 'Mi ubicación', detail, lat: point.lat, lng: point.lng, kind: 'gps' } : null;
    }, [choice, point, detail]);

    const setFrom = (place: PlanPlace | null) => setChoice(!place || place.kind === 'gps' ? 'gps' : place);
    const swap = () => {
        setTo(from);
        setFrom(to);
    };

    return {
        from,
        to,
        setFrom,
        setTo,
        swap,
        gps: { point, error: gps.error, loading: gps.loading, request: gps.requestLocation },
        /** The trip starts wherever the phone is, and it hasn't said where */
        lost: choice === 'gps' && !point && !!gps.error,
    };
}
