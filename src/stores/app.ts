'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useEffect, useSyncExternalStore } from 'react';
import type { Itinerary, PlanPlace } from '@/types/transit';
import type { ShareHandle } from '@/lib/tripShare';
import type { TrustedContact } from '@/lib/contact';
import { sameSpot } from '@/lib/geo';
import { isTripOpen } from '@/lib/trip';
import { api } from '@/lib/api';
import { type BusAlert, isBusAlertOpen, isSameBus, MAX_BUS_ALERTS } from '@/lib/busAlerts';
import { DEFAULT_TTS_VOICE } from '@/lib/voices';

export interface FavoriteRoute {
    id: string;
    codigo: string;
    nombre: string;
    tipo: string;
    color: string;
    addedAt: string;
}

export interface SavedPlace extends PlanPlace {
    id: string;
    label: string;
}

export interface TripLog {
    id: string;
    from: string;
    to: string;
    startedAt: string;
    endedAt: string;
    durationMin: number;
    distanceM: number;
    lines: string[];
    /** Where the trip went (used to learn routines); missing on trips logged before v3.1 */
    toPlace?: PlanPlace;
}

export interface ActiveTrip {
    itinerary: Itinerary;
    from: PlanPlace;
    to: PlanPlace;
    startedAt: string;
    /** Short "Sigue mi viaje" link, once shared: the key lets this phone report progress */
    share?: ShareHandle;
    /** Trip registered for alerts with TransMi closed (see lib/tripAlerts.ts) */
    alerts?: { id: string; key: string };
}

/** A station or stop the rider checks every day, shown with live arrivals on the home screen. */
export interface PinnedStop {
    codigo: string;
    nombre: string;
    lat: number;
    lng: number;
    sistema: string;
}

export type ThemePref = 'system' | 'light' | 'dark';
/** "auto" follows the phone's own data saver (see lib/dataSaver.ts) */
export type DataSaverPref = 'auto' | 'on' | 'off';
export type TextSize = 'normal' | 'large' | 'xlarge';
/** Which system the home "Cerca de ti" board shows; "auto" picks the closer one */
export type NearbySystem = 'auto' | 'TransMilenio' | 'TransMiZonal';

export interface Settings {
    theme: ThemePref;
    /** Spoken announcements during a trip */
    voice: boolean;
    /** Stops before the destination at which the wake-up alarm fires */
    alarmStops: number;
    mapLight: 'auto' | 'day' | 'night';
    /** Edge neural voice for announcements and read-aloud (see lib/voices.ts) */
    ttsVoice: string;
    /** Name shown on shared trips (optional) */
    shareName: string;
    dataSaver: DataSaverPref;
    /** Scales the whole interface (root font size) */
    textSize: TextSize;
    highContrast: boolean;
    nearbySystem: NearbySystem;
    /** Alerts by push notification while TransMi is closed or in the background */
    lockAlerts: boolean;
}

export interface AppState {
    favorites: FavoriteRoute[];
    searchHistory: string[];
    home: SavedPlace | null;
    work: SavedPlace | null;
    savedPlaces: SavedPlace[];
    recentPlaces: PlanPlace[];
    trips: TripLog[];
    activeTrip: ActiveTrip | null;
    pinnedStops: PinnedStop[];
    /** Who to tell about each trip (see lib/contact.ts) */
    trustedContact: TrustedContact | null;
    /** Buses the server tells this phone about (see lib/busAlerts.ts) */
    busAlerts: BusAlert[];
    cardNumber: string;
    lastBalance: { value: number; at: string } | null;
    settings: Settings;

    addFavorite: (route: { id: string; codigo: string; nombre: string; tipo?: string; tipoServicio?: string; color?: string }) => void;
    removeFavorite: (id: string) => void;
    moveFavorite: (id: string, by: -1 | 1) => void;
    addSearch: (term: string) => void;
    removeSearch: (term: string) => void;
    clearSearches: () => void;
    setHome: (place: PlanPlace | null) => void;
    setWork: (place: PlanPlace | null) => void;
    savePlace: (place: PlanPlace, label: string) => void;
    changePlace: (id: string, place: PlanPlace, label: string) => void;
    removePlace: (id: string) => void;
    movePlace: (id: string, by: -1 | 1) => void;
    pushRecentPlace: (place: PlanPlace) => void;
    startTrip: (trip: Omit<ActiveTrip, 'startedAt'>) => void;
    endTrip: (completed: boolean) => void;
    clearTrips: () => void;
    setTripShare: (share: ShareHandle) => void;
    setTripAlerts: (alerts: { id: string; key: string } | undefined) => void;
    pinStop: (stop: PinnedStop) => void;
    unpinStop: (codigo: string) => void;
    setTrustedContact: (contact: TrustedContact | null) => void;
    /** One per route and stop: asking again replaces it */
    saveBusAlert: (alert: BusAlert) => void;
    /** The rider no longer wants it: the server forgets it too */
    cancelBusAlert: (id: string) => void;
    /** They ended by themselves */
    forgetBusAlerts: (ids: string[]) => void;
    setCard: (number: string, balance?: number) => void;
    updateSettings: (patch: Partial<Settings>) => void;
}

const STORAGE_KEY = 'transmi-store';

/** The list with one item a place up or down; the same when it's already at that end. */
function moved<T extends { id: string }>(list: T[], id: string, by: -1 | 1): T[] {
    const from = list.findIndex((item) => item.id === id), to = from + by;
    if (from < 0 || to < 0 || to >= list.length) return list;
    const next = [...list];
    [next[from], next[to]] = [next[to], next[from]];
    return next;
}

function readLegacy<T>(key: string, fallback: T): T {
    try {
        const raw = localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
        return fallback;
    }
}

const uid = () => Math.random().toString(36).slice(2, 10);

export const useAppStore = create<AppState>()(
    persist(
        (set, get) => ({
            favorites: [],
            searchHistory: [],
            home: null,
            work: null,
            savedPlaces: [],
            recentPlaces: [],
            trips: [],
            activeTrip: null,
            pinnedStops: [],
            trustedContact: null,
            busAlerts: [],
            cardNumber: '',
            lastBalance: null,
            settings: { theme: 'system', voice: true, alarmStops: 2, mapLight: 'auto', ttsVoice: DEFAULT_TTS_VOICE, shareName: '', dataSaver: 'auto', textSize: 'normal', highContrast: false, nearbySystem: 'auto', lockAlerts: false },

            addFavorite: (route) => {
                if (get().favorites.some((f) => f.id === route.id)) return;
                set((s) => ({
                    favorites: [
                        {
                            id: route.id,
                            codigo: route.codigo,
                            nombre: route.nombre,
                            tipo: route.tipo || route.tipoServicio || '',
                            color: route.color || '#6b7280',
                            addedAt: new Date().toISOString(),
                        },
                        ...s.favorites,
                    ],
                }));
            },
            removeFavorite: (id) => set((s) => ({ favorites: s.favorites.filter((f) => f.id !== id) })),
            moveFavorite: (id, by) => set((s) => ({ favorites: moved(s.favorites, id, by) })),

            addSearch: (term) => {
                const t = term.trim();
                if (!t) return;
                set((s) => ({ searchHistory: [t, ...s.searchHistory.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 10) }));
            },
            removeSearch: (term) => set((s) => ({ searchHistory: s.searchHistory.filter((x) => x !== term) })),
            clearSearches: () => set({ searchHistory: [] }),

            setHome: (place) => set({ home: place ? { ...place, id: 'home', label: 'Casa', kind: 'home' } : null }),
            setWork: (place) => set({ work: place ? { ...place, id: 'work', label: 'Trabajo', kind: 'work' } : null }),
            savePlace: (place, label) => set((s) => ({ savedPlaces: [{ ...place, id: uid(), label, kind: 'saved' as const }, ...s.savedPlaces].slice(0, 20) })),
            changePlace: (id, place, label) => set((s) => ({ savedPlaces: s.savedPlaces.map((p) => (p.id === id ? { ...place, id, label, kind: 'saved' as const } : p)) })),
            removePlace: (id) => set((s) => ({ savedPlaces: s.savedPlaces.filter((p) => p.id !== id) })),
            movePlace: (id, by) => set((s) => ({ savedPlaces: moved(s.savedPlaces, id, by) })),
            pushRecentPlace: (place) => {
                if (place.kind === 'gps') return;
                set((s) => ({ recentPlaces: [place, ...s.recentPlaces.filter((p) => !sameSpot(p, place))].slice(0, 8) }));
            },

            startTrip: (trip) => set({ activeTrip: { ...trip, startedAt: new Date().toISOString() } }),
            endTrip: (completed) => {
                const trip = get().activeTrip;
                if (trip && completed) {
                    const started = new Date(trip.startedAt);
                    const log: TripLog = {
                        id: uid(),
                        from: trip.from.name,
                        to: trip.to.name,
                        startedAt: trip.startedAt,
                        endedAt: new Date().toISOString(),
                        durationMin: Math.max(1, Math.round((Date.now() - started.getTime()) / 60000)),
                        distanceM: trip.itinerary.legs.reduce((s, l) => s + l.distanceM, 0),
                        lines: trip.itinerary.legs.filter((l) => l.line).map((l) => l.line!.code),
                        toPlace: { name: trip.to.name, lat: trip.to.lat, lng: trip.to.lng, detail: trip.to.detail },
                    };
                    set((s) => ({ trips: [log, ...s.trips].slice(0, 500) }));
                }
                set({ activeTrip: null });
            },
            clearTrips: () => set({ trips: [] }),

            setTripShare: (share) => set((s) => (s.activeTrip ? { activeTrip: { ...s.activeTrip, share } } : {})),
            setTripAlerts: (alerts) => set((s) => (s.activeTrip ? { activeTrip: { ...s.activeTrip, alerts } } : {})),

            pinStop: (stop) => {
                if (get().pinnedStops.some((p) => p.codigo === stop.codigo)) return;
                set((s) => ({ pinnedStops: [...s.pinnedStops, stop].slice(-4) }));
            },
            unpinStop: (codigo) => set((s) => ({ pinnedStops: s.pinnedStops.filter((p) => p.codigo !== codigo) })),

            setTrustedContact: (trustedContact) => set({ trustedContact }),

            saveBusAlert: (alert) => set((s) => ({
                busAlerts: [alert, ...s.busAlerts.filter((a) => !isSameBus(a, alert))].slice(0, MAX_BUS_ALERTS),
            })),
            cancelBusAlert: (id) => {
                const alert = get().busAlerts.find((a) => a.id === id);
                get().forgetBusAlerts([id]);
                // Without signal it ends by itself after two hours
                if (alert) void api(`/api/avisos/bus/${id}`, { method: 'DELETE', body: { key: alert.key }, keepalive: true }).catch(() => undefined);
            },
            forgetBusAlerts: (ids) => set((s) => ({ busAlerts: s.busAlerts.filter((a) => !ids.includes(a.id)) })),

            setCard: (number, balance) =>
                set({ cardNumber: number, ...(balance !== undefined ? { lastBalance: { value: balance, at: new Date().toISOString() } } : {}) }),

            updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
        }),
        {
            name: STORAGE_KEY,
            version: 1,
            storage: createJSONStorage(() => localStorage),
            skipHydration: true,
            merge: (persisted, current) => {
                if (persisted) {
                    const saved = persisted as Partial<AppState>;
                    return {
                        ...current,
                        ...saved,
                        // Without this, a trip nobody ended would still be "en curso" the next day
                        activeTrip: saved.activeTrip && isTripOpen(saved.activeTrip.startedAt) ? saved.activeTrip : null,
                        busAlerts: (saved.busAlerts ?? []).filter((alert) => isBusAlertOpen(alert, Date.now())),
                        settings: { ...current.settings, ...(saved.settings || {}) },
                    };
                }
                // First run on v3: bring over data saved by the previous version
                const legacyDark = typeof window !== 'undefined' ? localStorage.getItem('darkMode') : null;
                return {
                    ...current,
                    favorites: readLegacy<FavoriteRoute[]>('transmilenio_favorites', []),
                    searchHistory: readLegacy<string[]>('transmi_search_history', []),
                    cardNumber: typeof window !== 'undefined' ? localStorage.getItem('tm_last_card') || '' : '',
                    settings: { ...current.settings, theme: legacyDark === 'true' ? 'dark' : legacyDark === 'false' ? 'light' : 'system' },
                };
            },
        },
    ),
);

/** A trip nobody ended: closed without counting it as finished. */
export function closeForgottenTrip() {
    const { activeTrip, endTrip } = useAppStore.getState();
    if (activeTrip && !isTripOpen(activeTrip.startedAt)) endTrip(false);
}

if (typeof window !== 'undefined') {
    // Keep open tabs in sync: when another tab saves, reload that data here, so this
    // tab's older in-memory state can't overwrite it on its next save.
    window.addEventListener('storage', (event) => {
        if (event.key === STORAGE_KEY && event.newValue && useAppStore.persist.hasHydrated()) void useAppStore.persist.rehydrate();
        // Another tab erased everything: with what's in memory, this one would write it again
        if (event.key === null) window.location.reload();
    });
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) closeForgottenTrip();
    });
}

/** True once persisted state has been loaded (avoids SSR/client mismatches). */
export function useHydrated(): boolean {
    const hydrated = useSyncExternalStore(
        (onChange) => useAppStore.persist.onFinishHydration(onChange),
        () => useAppStore.persist.hasHydrated(),
        () => false,
    );
    useEffect(() => {
        if (!useAppStore.persist.hasHydrated()) useAppStore.persist.rehydrate();
    }, []);
    return hydrated;
}
