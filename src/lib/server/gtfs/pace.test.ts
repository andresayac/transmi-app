import { describe, expect, it } from 'vitest';
import { encodePolyline } from '@/lib/tripShare';
import type { OfficialBus } from './feed';
import { Pace } from './pace';
import { buildPath, type RoutePath } from './paths';

/** A straight street, 10 km east, with a stop every kilometer */
const M = 1 / 110900;
const NOW = Date.parse('2026-12-23T09:00:00-05:00');
const MIN = 60000;
const street = buildPath(encodePolyline([[-74.15, 4.6], [-74.15 + 10000 * M, 4.6]]), [...Array(11).keys()].map((i) => `s${i}`).join(' '), ['0', ...Array(10).fill('rs')].join(' '));
const routes: Record<string, RoutePath> = { r1: street, r2: street };

const bus = (label: string, along: number, at: number, startsAt: number | null = null): OfficialBus =>
    ({ id: '7', label, lat: 4.6, lng: -74.15 + along * M, at, nextStop: '', startsAt });

/** Buses all along the street, going at this speed for ten minutes */
function traffic(metersPerMin: (along: number) => number, routeId = 'r1', pace = new Pace((id) => routes[id] ?? null)) {
    const places = Array.from({ length: 45 }, (_, i) => 200 + i * 200);
    for (let minute = 0; minute <= 10; minute++) {
        pace.learn(new Map([[routeId, places.map((along, i) => bus(`B${i}`, along, NOW + minute * MIN))]]), NOW + minute * MIN);
        places.forEach((along, i) => { places[i] = Math.min(9990, along + metersPerMin(along)); });
    }
    return pace;
}
const END = NOW + 10 * MIN;

describe('Pace', () => {
    it('counts on a typical speed until it sees the buses move', () => {
        // 14 km/h: 1 km in 4.3 minutes, not in 1.7
        expect(new Pace((id) => routes[id] ?? null).minutes('r1', 1000, 2000, NOW)).toBeCloseTo(4.3, 1);
    });

    it('learns how fast they really go', () => {
        expect(traffic(() => 100).minutes('r1', 2000, 3000, END)).toBeGreaterThan(8);
        expect(traffic(() => 500).minutes('r1', 6000, 7000, END)).toBeLessThan(2.6);
    });

    it('knows where the traffic jam is', () => {
        const pace = traffic((along) => (along > 4000 && along < 5000 ? 60 : 400));
        expect(pace.minutes('r1', 4000, 5000, END)!).toBeGreaterThan(3 * pace.minutes('r1', 6000, 7000, END)!);
    });

    it('uses what the buses of other routes found on the same street', () => {
        expect(traffic(() => 100, 'r2').minutes('r1', 2000, 3000, END)).toBeGreaterThan(6);
    });

    it('forgets: an hour later, this morning says little', () => {
        const pace = traffic(() => 100);
        expect(pace.minutes('r1', 2000, 3000, END + 90 * MIN)!).toBeLessThan(5);
    });

    it('counts from where the bus is now, not from where it was when it said so', () => {
        const pace = new Pace((id) => routes[id] ?? null);
        pace.learn(new Map([['r1', [bus('B1', 1000, NOW - MIN)]]]), NOW);
        const placed = pace.bus('B1')!;
        expect(pace.minutesOf(placed, 2000, NOW)).toBeCloseTo(3.3, 1);
        expect(pace.minutesOf(placed, 1050, NOW)).toBe(0);
    });

    it("waits with the bus that hasn't left the terminal", () => {
        const pace = new Pace((id) => routes[id] ?? null);
        pace.learn(new Map([['r1', [bus('B1', 0, NOW, NOW + 10 * MIN), bus('B2', 0, NOW, NOW - 10 * MIN)]]]), NOW);
        expect(pace.minutesOf(pace.bus('B1')!, 1000, NOW)).toBeCloseTo(14.3, 1);
        expect(pace.minutesOf(pace.bus('B2')!, 1000, NOW)).toBeCloseTo(4.3, 1);
    });

    it("doesn't count on buses that went silent, or on routes it doesn't know", () => {
        const pace = new Pace((id) => routes[id] ?? null);
        pace.learn(new Map([['r1', [bus('B1', 500, NOW - 6 * MIN)]], ['zz', [bus('B2', 500, NOW)]]]), NOW);
        expect(pace.bus('B1')).toBeNull();
        expect(pace.busesOf('zz')).toEqual([]);
        expect(pace.minutes('zz', 0, 100, NOW)).toBeNull();
    });
});
