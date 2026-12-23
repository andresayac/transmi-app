import { describe, expect, it } from 'vitest';
import type { OfficialBus } from '../gtfs/feed';
import type { RouteStopDetail } from '@/types/transit';
import { etasAt, headingOnStreet, placeOnRoute } from './official';

/** A route north along one street and back south along the next one, with a stop every ~500 m */
const STEP = 0.0045;
const stop = (i: number, lat: number, lng: number): RouteStopDetail => ({ id: `s${i}`, code: `C${i}`, name: `Parada ${i}`, address: '', lat, lng, position: i * 500, active: true, isPortal: false });
const north = [0, 1, 2, 3].map((i) => stop(i, 4.6 + i * STEP, -74.08));
const south = [4, 5, 6].map((i) => stop(i, 4.6 + (7 - i) * STEP, -74.0795));
const route = [...north, ...south];

const bus = (lat: number, lng: number, nextStop: string, label = 'T1'): OfficialBus => ({ id: '1', label, lat, lng, at: 0, nextStop, startsAt: null });

describe('placeOnRoute', () => {
    it('knows how far along each bus is, and which way it goes', () => {
        const [placed] = placeOnRoute([bus(4.6 + 1.5 * STEP, -74.08, 's2')], route);
        expect(placed.along).toBeCloseTo(750, -1);
        expect(placed.heading).toBeCloseTo(0, 0);
    });

    it('takes the heading from the route, even if the feed still names the stop behind', () => {
        const [placed] = placeOnRoute([bus(4.6 + 1.2 * STEP, -74.08, 's1')], route);
        expect(placed.heading).toBeCloseTo(0, 0);
        const [back] = placeOnRoute([bus(4.6 + 1.5 * STEP, -74.0795, 's6')], route);
        expect(back.heading).toBeCloseTo(180, 0);
    });

    it('leaves out the ones going to a stop of another route, or far from this one', () => {
        expect(placeOnRoute([bus(4.6, -74.08, 'x9'), bus(4.7, -74.08, 's2')], route)).toEqual([]);
    });
});

describe('etasAt', () => {
    it("counts the minutes at TransMilenio's own speed, the closest first", () => {
        const etas = etasAt('C3', [bus(4.6, -74.08, 's0', 'lejos'), bus(4.6 + 2 * STEP, -74.08, 's2', 'cerca')], route, 'Norte');
        expect(etas.map((eta) => [eta.label, eta.minutes, eta.distanceM])).toEqual([['cerca', 1, 500], ['lejos', 3, 1500]]);
    });

    it("doesn't announce a bus that already went by", () => {
        expect(etasAt('C1', [bus(4.6 + 1.4 * STEP, -74.08, 's1')], route, 'Norte')).toEqual([]);
    });
});

describe('headingOnStreet', () => {
    it('follows the street, not the line between stops', () => {
        const [placed] = placeOnRoute([bus(4.6 + 0.25 * STEP, -74.08, 's1')], route);
        // The street goes north-east there, and its way back runs right beside it
        const east = headingOnStreet(placed, [[-74.0803, 4.6], [-74.0797, 4.6 + 0.5 * STEP], [-74.0803, 4.6]]);
        expect(east).toBeGreaterThan(5);
        expect(east).toBeLessThan(45);
    });
});
