import { describe, expect, it } from 'vitest';
import { leavesIn, plannerUrl, tripTimes } from './utils';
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

describe('plannerUrl', () => {
    it('keeps a scheduled departure', () => {
        const url = plannerUrl({ name: 'Casa', lat: 4.6, lng: -74.08 }, { name: 'Unicentro', lat: 4.7, lng: -74.04 }, { date: '2026-12-23', time: '08:00' });
        const q = new URL(url, 'https://x').searchParams;
        expect([q.get('date'), q.get('time'), q.get('fromName')]).toEqual(['2026-12-23', '08:00', 'Casa']);
    });
});
