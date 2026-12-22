import { describe, expect, it } from 'vitest';
import { buildTripModel, INITIAL_TRACK, remainingMinutes, type TrackState } from './tracking';
import type { Itinerary, PlanLeg } from '@/types/transit';

const min = (n: number) => n * 60000;
const now = Date.UTC(2026, 11, 22, 18, 0);
const stop = (lng: number) => ({ id: '', code: '', name: `s${lng}`, lat: 4.65, lng });
const leg = (mode: PlanLeg['mode'], durationMin: number, from: number, to: number, extra: Partial<PlanLeg> = {}): PlanLeg => ({
    mode, durationMin, distanceM: 0, distanceText: '', from: stop(from), to: stop(to), geometry: [[from, 4.65], [to, 4.65]], ...extra,
});

/** Walk 5, wait 5, ride 20, transfer with 6 of waiting, ride 10, walk 4: 50 minutes door to door */
const itinerary: Itinerary = {
    id: 'it-0', durationMin: 50, departsAt: now, arrivesAt: now + min(50), walkMeters: 0, walkMin: 9, transfers: 1, bounds: null, tags: [],
    legs: [
        leg('WALK', 5, -74.10, -74.09, { startsAt: now }),
        leg('TRANSIT', 20, -74.09, -74.05, { startsAt: now + min(10), waitMin: 5 }),
        leg('TRANSIT', 10, -74.05, -74.03, { startsAt: now + min(36), waitMin: 6 }),
        leg('WALK', 4, -74.03, -74.02, { startsAt: now + min(46) }),
    ],
};
const model = buildTripModel(itinerary, { name: 'Destino', lat: 4.65, lng: -74.02 });
const on = (legIndex: number, fraction = 0): TrackState => ({ ...INITIAL_TRACK, legIndex, legProgressM: model.legs[legIndex].length * fraction });

describe('remainingMinutes', () => {
    it('counts the waits: the plan says 50 minutes, not the 39 its legs add up to', () => {
        expect(remainingMinutes(model, on(0), now)).toBe(50);
        expect(itinerary.legs.reduce((sum, l) => sum + l.durationMin, 0)).toBe(39);
    });

    it('waits for the planned bus when the trip starts early', () => {
        expect(remainingMinutes(model, on(0), now - min(12))).toBe(62);
    });

    it('waits at the stop until the bus leaves, then only counts the ride', () => {
        expect(remainingMinutes(model, on(1), now + min(6))).toBe(44); // 4 more minutes at the stop
        expect(remainingMinutes(model, on(1, 0.5), now + min(20))).toBe(30);
    });

    it("keeps the plan's usual wait when running late", () => {
        // On the first bus 15 minutes late: the planned transfer is gone, the next takes about as long
        expect(remainingMinutes(model, on(1, 0.5), now + min(35))).toBe(10 + 6 + 10 + 4);
    });

    it("doesn't wait for a trip planned for another day", () => {
        expect(remainingMinutes(model, on(0), now - min(24 * 60))).toBe(5 + 5 + 20 + 6 + 10 + 4);
    });

    it('leaves waits out of the simulation and of trips saved without times', () => {
        expect(remainingMinutes(model, on(0), 0)).toBe(39);
        const old = buildTripModel({ ...itinerary, legs: itinerary.legs.map((l) => ({ ...l, startsAt: undefined, waitMin: undefined })) }, { name: '', lat: 4.65, lng: -74.02 });
        expect(remainingMinutes(old, on(0), now)).toBe(39);
    });

    it('is zero on arrival', () => {
        expect(remainingMinutes(model, { ...on(3), arrived: true }, now)).toBe(0);
    });
});
