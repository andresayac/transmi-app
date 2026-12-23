import { describe, expect, it } from 'vitest';
import { buildSharedTrip, decodePolyline, encodePolyline, minutesAfter, packTrip, plannedLegAt, shareUpdate, toItinerary, unpackTrip } from './tripShare';
import type { ActiveTrip } from '@/stores/app';
import type { LngLat } from './geo';

describe('polyline', () => {
    it('round-trips coordinates at ~1 m precision', () => {
        const coords: LngLat[] = [[-74.06281, 4.64859], [-74.06377, 4.65335], [-74.04576, 4.75513]];
        const back = decodePolyline(encodePolyline(coords));
        expect(back).toHaveLength(3);
        back.forEach(([lng, lat], i) => {
            expect(lng).toBeCloseTo(coords[i][0], 5);
            expect(lat).toBeCloseTo(coords[i][1], 5);
        });
    });

    it('matches the reference encoding of Google\'s algorithm', () => {
        // Example from the polyline algorithm documentation (lat, lng order)
        expect(encodePolyline([[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]])).toBe('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
    });
});

const trip: ActiveTrip = {
    startedAt: '2026-10-31T23:00:00.000Z',
    from: { name: 'Mi ubicación', lat: 4.6486, lng: -74.0628 },
    to: { name: 'Portal Norte', lat: 4.757, lng: -74.046 },
    itinerary: {
        id: 'it-0',
        durationMin: 48,
        walkMeters: 1200,
        walkMin: 16,
        transfers: 0,
        bounds: null,
        tags: [],
        legs: [
            {
                mode: 'WALK', durationMin: 9, distanceM: 685, distanceText: '685 m',
                from: { id: '', code: '', name: 'Mi ubicación', lat: 4.6486, lng: -74.0628 },
                to: { id: '', code: '', name: 'Flores B - 4 ó 6-T', lat: 4.65335, lng: -74.06377 },
                geometry: [[-74.0628, 4.6486], [-74.06377, 4.65335]],
            },
            {
                mode: 'TRANSIT', durationMin: 31, distanceM: 12000, distanceText: '12 km',
                from: { id: '1', code: 'X', name: 'Flores B - 4 ó 6-T', lat: 4.65335, lng: -74.06377 },
                to: { id: '2', code: 'Y', name: 'Portal Norte T5A', lat: 4.75385, lng: -74.04636 },
                geometry: [[-74.06377, 4.65335], [-74.0597, 4.6718], [-74.04636, 4.75385]],
                line: { id: '12814', code: 'B13', name: 'B13', longName: 'Portal Norte', color: '#80BA27', agency: 'Transmilenio-Troncal', kind: 'troncal' },
                stops: [],
            },
        ],
    },
};

describe('packTrip / unpackTrip', () => {
    it('round-trips what the follower page needs', () => {
        const packed = packTrip(trip, { currentLeg: 1, etaMs: Date.parse('2026-10-31T23:48:00Z'), bus: 'A10072', by: 'Andrés' });
        expect(packed).toMatch(/^[A-Za-z0-9_-]+$/); // URL-safe
        const back = unpackTrip(packed)!;
        expect(back.by).toBe('Andrés');
        expect(back.bus).toBe('A10072');
        expect(back.to[0]).toBe('Portal Norte');
        expect(back.legs[back.cur]).toMatchObject({ m: 'T', c: 'B13', n: 'Portal Norte', k: '#80BA27', d: 31 });

        const { itinerary, to } = toItinerary(back);
        expect(to.name).toBe('Portal Norte');
        expect(itinerary.legs[0].line?.code).toBe('B13');
        expect(itinerary.legs[0].geometry.length).toBeGreaterThanOrEqual(2);
        expect(itinerary.durationMin).toBe(31);
        // The map frames what's left of the trip
        expect(itinerary.bounds).toEqual([[-74.06377, 4.65335], [-74.046, 4.757]]);
    });

    it.each([0, 1])('never says where the trip started, shared on leg %i', (currentLeg) => {
        const shared = buildSharedTrip(trip, { currentLeg, etaMs: Date.parse('2026-10-31T23:48:00Z') });
        const text = JSON.stringify(shared);
        for (const origin of ['Mi ubicación', '4.6486', '74.0628']) expect(text).not.toContain(origin);
        // The walk's line starts at the door: nothing of it, encoded or not
        const points = shared.legs.flatMap((l) => decodePolyline(l.g));
        expect(points.some(([lng, lat]) => Math.abs(lng + 74.0628) < 1e-4 && Math.abs(lat - 4.6486) < 1e-4)).toBe(false);
        // The follower still knows the stop it walks to, and the ride after it
        expect(shared.legs[0]).toMatchObject(currentLeg ? { m: 'T', c: 'B13' } : { m: 'W', d: 9, t: ['Flores B - 4 ó 6-T', 4.65335, -74.06377] });
        expect(toItinerary(shared).from.name).toBe('Flores B - 4 ó 6-T');
    });

    it("reports progress in the link's terms, which starts at the leg it was shared on", () => {
        const progress = { leg: 3, bus: 'A10072', eta: 1 };
        expect(shareUpdate({ id: 'x', key: 'k', from: 2 }, progress)).toEqual({ key: 'k', leg: 1, bus: 'A10072', eta: 1 });
        expect(shareUpdate({ id: 'x', key: 'k' }, progress).leg).toBe(3); // links made before
        // After reloading the page the trip is followed from its first leg until there's a position
        expect(shareUpdate({ id: 'x', key: 'k', from: 2 }, { ...progress, leg: 0 }).leg).toBe(0);
    });

    it('counts the waits at the stops in the rest of the trip', () => {
        const ride = trip.itinerary.legs[1];
        const long: ActiveTrip = { ...trip, itinerary: { ...trip.itinerary, legs: [...trip.itinerary.legs, { ...ride, durationMin: 10, waitMin: 6 }] } };
        const { legs } = buildSharedTrip(long, { currentLeg: 1, etaMs: 0 });
        expect(legs.map((l) => l.w)).toEqual([undefined, 6]);
        expect(minutesAfter(legs, 0)).toBe(16);
        const at = (min: number) => plannedLegAt(legs, 0, 0, min * 60000);
        expect([at(5), at(30), at(32), at(46), at(500)]).toEqual([0, 0, 1, 1, 1]);
    });

    it('rejects links that were cut or tampered with', () => {
        expect(unpackTrip('not-a-trip')).toBeNull();
        expect(unpackTrip(packTrip(trip, { currentLeg: 0, etaMs: 0 }).slice(0, 30))).toBeNull();
    });
});
