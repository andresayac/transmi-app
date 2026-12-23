import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActiveTrip } from './app';

const saved = new Map<string, string>();
vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
    removeItem: (k: string) => void saved.delete(k),
});

const { closeForgottenTrip, useAppStore } = await import('./app');

const HOUR = 60 * 60 * 1000;
const trip = (hoursAgo: number) => ({
    startedAt: new Date(Date.now() - hoursAgo * HOUR).toISOString(),
    from: { name: 'Casa', lat: 4.6, lng: -74.08 },
    to: { name: 'Unicentro', lat: 4.7, lng: -74.04 },
    itinerary: { legs: [] },
} as unknown as ActiveTrip);

const open = async (state: object) => {
    saved.set('transmi-store', JSON.stringify({ state, version: 1 }));
    await useAppStore.persist.rehydrate();
    return useAppStore.getState();
};

beforeEach(() => {
    saved.clear();
    useAppStore.setState({ activeTrip: null, trips: [] });
});

describe('a trip left open', () => {
    it('is still there when TransMi opens again on the way', async () => {
        expect((await open({ activeTrip: trip(1) })).activeTrip?.to.name).toBe('Unicentro');
    });

    it('is closed the next day, and nothing else is lost', async () => {
        const state = await open({ activeTrip: trip(14), searchHistory: ['B13'], settings: { theme: 'dark' } });
        expect(state.activeTrip).toBeNull();
        expect(state.trips).toEqual([]); // nobody knows if it was finished: it doesn't count as a trip
        expect(state.searchHistory).toEqual(['B13']);
        expect(state.settings).toMatchObject({ theme: 'dark', alarmStops: 2 });
    });

    it('is closed on coming back to a TransMi that stayed open', () => {
        useAppStore.setState({ activeTrip: trip(5) });
        closeForgottenTrip();
        expect(useAppStore.getState().activeTrip).not.toBeNull();
        useAppStore.setState({ activeTrip: trip(7) });
        closeForgottenTrip();
        expect(useAppStore.getState().activeTrip).toBeNull();
        expect(useAppStore.getState().trips).toEqual([]);
    });
});
