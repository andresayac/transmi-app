import { describe, expect, it } from 'vitest';
import { departureFromParams, departureParams, groupOptions, laterThan, leavesIn, plannerUrl, tripTimes } from './utils';
import type { Itinerary } from '@/types/transit';

const it0 = { durationMin: 35, departsAt: Date.parse('2026-12-22T13:16:52-05:00'), arrivesAt: Date.parse('2026-12-22T13:51:36-05:00') } as Itinerary;

describe('tripTimes', () => {
    it("shows the planner's times, not now plus the duration", () => {
        // Asked at 13:12: adding 35 minutes to that would promise 1:47
        expect(tripTimes(it0, new Date(2026, 11, 22, 13, 12))).toEqual({ departs: '1:16 pm', arrives: '1:51 pm' });
    });

    it('falls back to the asked departure for trips without times', () => {
        const old = { durationMin: 35 } as Itinerary;
        expect(tripTimes(old, new Date(2026, 11, 22, 13, 12))).toEqual({ departs: '1:12 pm', arrives: '1:47 pm' });
        expect(tripTimes(old)).toBeNull();
    });
});

describe('leavesIn', () => {
    it('counts down to the departure and past it', () => {
        expect(leavesIn(it0, Date.parse('2026-12-22T13:12:00-05:00'))).toBe(5);
        expect(leavesIn(it0, Date.parse('2026-12-22T13:20:00-05:00'))).toBe(-3);
        expect(leavesIn(it0, 0)).toBeNull(); // the clock isn't known while rendering on the server
    });
});

describe('groupOptions', () => {
    const option = (id: string, rides: string[], tags: Itinerary['tags'] = []) =>
        ({ id, tags, legs: [{ mode: 'WALK' }, ...rides.map((code) => ({ mode: 'TRANSIT', line: { code }, from: { id: 'portal' } }))] }) as unknown as Itinerary;
    const shape = (list: Itinerary[]) => groupOptions(list).map(({ first, more }) => [first.id, ...more.map((it) => it.id)].join(' '));

    it('puts together the ones that start with the same bus', () => {
        expect(shape([option('a', ['G12', 'A947'], ['fastest']), option('b', ['G12', 'S42']), option('c', ['B12']), option('d', ['G12', 'T163'])])).toEqual(['a b d', 'c']);
    });

    it('leaves in sight the one that is best at something', () => {
        expect(shape([option('a', ['G12', 'A947'], ['fastest']), option('b', ['G12', 'S42']), option('c', ['G12'], ['fewest-transfers'])])).toEqual(['a b', 'c']);
    });

    it('has room for the ones without a bus', () => {
        expect(shape([option('a', []), option('b', ['G12'])])).toEqual(['a', 'b']);
    });
});

describe('the moment of the trip', () => {
    it('goes to the address and back', () => {
        for (const mode of ['at', 'by'] as const) {
            const departure = { mode, date: '2026-12-23', time: '08:00' };
            expect(departureFromParams(new URLSearchParams(departureParams(departure)))).toEqual(departure);
        }
        expect(departureFromParams(new URLSearchParams({ date: '23/12', time: '08:00' })).mode).toBe('now');
        expect(departureParams({ mode: 'now', date: '2026-12-23', time: '08:00' })).toEqual({});
    });

    it('goes on after the last option', () => {
        const late = { departsAt: Date.parse('2026-12-22T23:59:30-05:00') } as Itinerary;
        expect(laterThan([it0, late])).toEqual({ mode: 'at', date: '2026-12-23', time: '00:00' });
        expect(laterThan([{} as Itinerary])).toBeNull();
    });
});

describe('plannerUrl', () => {
    it('keeps a scheduled departure', () => {
        const url = plannerUrl({ name: 'Casa', lat: 4.6, lng: -74.08 }, { name: 'Unicentro', lat: 4.7, lng: -74.04 }, { date: '2026-12-23', time: '08:00' });
        const q = new URL(url, 'https://x').searchParams;
        expect([q.get('date'), q.get('time'), q.get('fromName')]).toEqual(['2026-12-23', '08:00', 'Casa']);
    });
});
