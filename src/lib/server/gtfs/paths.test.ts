import { describe, expect, it } from 'vitest';
import { encodePolyline } from '@/lib/tripShare';
import { buildPath, passesBy, pathOf, placeBus, pointAt } from './paths';

/** 1 km east along a street and back along the same one, with a stop every 500 m */
const M = 1 / 110900;
const out = buildPath(encodePolyline([[-74.1, 4.6], [-74.1 + 1000 * M, 4.6], [-74.1, 4.6]]), 'a b c b2 a', '0 dw dw dw dw');
const at = (meters: number, nextStop = '') => ({ lat: 4.6, lng: -74.1 + meters * M, nextStop });

describe('route paths', () => {
    it('measures the streets, with each stop where it is along them', () => {
        expect(out.length).toBeCloseTo(2000, -1);
        expect(out.stops.map((stop) => stop.along)).toEqual([0, 500, 1000, 1500, 2000]);
        expect(pointAt(out, 1500).x).toBeCloseTo(pointAt(out, 500).x, -1);
    });

    it('finds both times the route goes by a place, and none far from it', () => {
        expect(passesBy(out, at(300)).map((m) => Math.round(m / 50) * 50)).toEqual([300, 1700]);
        expect(passesBy(out, { lat: 4.61, lng: -74.1 })).toEqual([]);
    });

    it('tells the way out from the way back by the next stop', () => {
        expect(placeBus(out, at(300, 'b'))).toBeCloseTo(300, -1);
        expect(placeBus(out, at(300, 'a'))).toBeCloseTo(1700, -1);
    });

    it('believes where the bus was before the stop the feed names', () => {
        expect(placeBus(out, at(300, 'a'), [100, 700])).toBeCloseTo(300, -1);
        // Unless it can't be anywhere near there
        expect(placeBus(out, at(300, 'a'), [800, 1000])).toBeCloseTo(1700, -1);
    });
});

describe('the catalog', () => {
    it("has the B13's way, with its last stop at the end", () => {
        const path = pathOf('14082')!;
        expect(path.length).toBeGreaterThan(15000);
        expect(path.stops[0].along).toBeLessThan(300);
        expect(path.length - path.stops.at(-1)!.along).toBeLessThan(500);
        expect(path.stops.every((stop, i) => !i || stop.along > path.stops[i - 1].along)).toBe(true);
        expect(pathOf('nada')).toBeNull();
    });
});
