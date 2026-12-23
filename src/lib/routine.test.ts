import { describe, expect, it } from 'vitest';
import { arrivalEstimate, leaveInMinutes, suggestRoutine, type RoutineTrip } from './routine';
import type { Itinerary, PlanPlace } from '@/types/transit';

const home: PlanPlace = { name: 'Casa', lat: 4.6486, lng: -74.0628 };
const work: PlanPlace = { name: 'Trabajo', lat: 4.6930, lng: -74.0560 };
const gym: PlanPlace = { name: 'Gimnasio', lat: 4.7100, lng: -74.0700 };

// Local-time dates: the routine works in the phone's clock
const at = (y: number, mo: number, d: number, h: number, mi = 0) => new Date(y, mo - 1, d, h, mi);
const tuesday8am = at(2026, 10, 27, 8);
const tuesday6pm = at(2026, 10, 27, 18);
const saturday10am = at(2026, 10, 31, 10);

const trip = (date: Date, to: PlanPlace): RoutineTrip => ({ startedAt: date.toISOString(), toPlace: to });

describe('suggestRoutine', () => {
    it('suggests work on weekday mornings and home in the evening', () => {
        expect(suggestRoutine({ now: tuesday8am, home, work, trips: [] })).toMatchObject({ title: 'Hacia el trabajo', reason: 'work' });
        expect(suggestRoutine({ now: tuesday6pm, home, work, trips: [] })).toMatchObject({ title: 'Hacia casa', reason: 'home' });
    });

    it('stays quiet on weekends without a learned habit', () => {
        expect(suggestRoutine({ now: saturday10am, home, work, trips: [] })).toBeNull();
    });

    it('learns a destination repeated at the same time on the same kind of day', () => {
        const trips = [trip(at(2026, 10, 24, 9, 50), gym), trip(at(2026, 10, 17, 10, 20), gym)];
        expect(suggestRoutine({ now: saturday10am, home, work, trips })).toMatchObject({ title: 'Hacia Gimnasio', reason: 'learned' });
    });

    it('needs at least two trips to call it a habit', () => {
        const trips = [trip(at(2026, 10, 24, 10), gym)];
        expect(suggestRoutine({ now: saturday10am, home, work, trips })).toBeNull();
    });

    it('ignores trips at a very different time of day', () => {
        const trips = [trip(at(2026, 10, 24, 19), gym), trip(at(2026, 10, 17, 20), gym)];
        expect(suggestRoutine({ now: saturday10am, home, work, trips })).toBeNull();
    });

    it('suggests nothing when the rider is already there', () => {
        expect(suggestRoutine({ now: tuesday8am, home, work, trips: [], here: { lat: work.lat + 0.001, lng: work.lng } })).toBeNull();
    });

    it('prefers a learned habit over the default commute', () => {
        const trips = [trip(at(2026, 10, 20, 8), gym), trip(at(2026, 10, 13, 8, 10), gym)];
        expect(suggestRoutine({ now: tuesday8am, home, work, trips })?.place.name).toBe('Gimnasio');
    });
});

describe('leaveInMinutes', () => {
    it('subtracts the walk and a one-minute margin from the bus arrival', () => {
        expect(leaveInMinutes(12, 5)).toBe(6);
        expect(leaveInMinutes(4, 5)).toBe(-2);
    });
});

describe('arrivalEstimate', () => {
    const min = (n: number) => n * 60000;
    const now = Date.UTC(2026, 11, 22, 18, 0);
    // Leaves in 10 min, 5 min walk, bus at 15, 40 min from boarding to the door (a wait included)
    const plan = {
        durationMin: 45, departsAt: now + min(10), arrivesAt: now + min(55),
        legs: [{ mode: 'WALK', durationMin: 5 }, { mode: 'TRANSIT', durationMin: 25, startsAt: now + min(15) }, { mode: 'WALK', durationMin: 4 }],
    } as unknown as Itinerary;

    it("follows the live bus, with the rest of the plan's waits", () => {
        expect(arrivalEstimate(plan, now, { minutes: 8, walkMin: 5 })).toBe(now + min(48));
    });

    it('counts the walk when the bus is already there', () => {
        expect(arrivalEstimate(plan, now, { minutes: 4, walkMin: 5 })).toBe(now + min(45));
    });

    it("uses the plan's own arrival without a live bus, or a trip from now once it left", () => {
        expect(arrivalEstimate(plan, now, null)).toBe(now + min(55));
        const later = now + min(20);
        expect(arrivalEstimate(plan, later, null)).toBe(later + min(45));
    });

    it('works with a plan without times', () => {
        const old = { ...plan, departsAt: undefined, arrivesAt: undefined, legs: plan.legs.map((l) => ({ ...l, startsAt: undefined })) };
        expect(arrivalEstimate(old, now, null)).toBe(now + min(45));
        expect(arrivalEstimate(old, now, { minutes: 8, walkMin: 5 })).toBe(now + min(48));
    });
});
