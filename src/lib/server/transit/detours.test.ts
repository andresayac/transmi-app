import { describe, expect, it } from 'vitest';
import { codesOf } from '../gtfs/catalog';
import type { OfficialAlert } from '../gtfs/feed';
import type { PlanLeg } from '@/types/transit';
import { detourOnLeg, type KnownDetour, resolveRoutes, stretch } from './detours';

/** What TransMilenio published on December 23rd: the number of a route, and stops of another one */
const alert = (id: string, line: string, fromStop: string, toStop: string): OfficialAlert => ({ id, line, fromStop, toStop, since: 0, depot: false });
const codes = (resolved: Map<string, string[]>, id: string) => [...new Set((resolved.get(id) ?? []).flatMap(codesOf))].sort();

describe('resolveRoutes', () => {
    it('finds the route by its stops, not by the number of the alert', () => {
        // It says H707, but the only one that stops at both is the A610/H610
        expect(codes(resolveRoutes([alert('234084', '10235', '51855', '54886')]), '234084')).toEqual(['A610', 'H610']);
    });

    it('uses the other alerts with the same number when several routes stop at both', () => {
        const doubtful = alert('234195', '10376', '54648', '54649');
        expect(resolveRoutes([doubtful]).size).toBe(0);
        const all = resolveRoutes([doubtful, alert('234183', '10376', '54872', '54630')]);
        expect(codes(all, '234195')).toEqual(['H529']);
        expect(codes(all, '234183')).toEqual(['G529']);
    });

    it('says nothing when it could be more than one', () => {
        expect(resolveRoutes([alert('234144', '10664', '54077', '56104')]).size).toBe(0);
    });
});

describe('stretch', () => {
    it('gives the stops between two, the shortest way when one is repeated', () => {
        expect(stretch(['a', 'b', 'c', 'a', 'd', 'e'], 'a', 'e')).toEqual(['a', 'd', 'e']);
        expect(stretch(['a', 'b', 'c'], 'c', 'a')).toBeNull();
    });
});

describe('detourOnLeg', () => {
    const detour: KnownDetour = { id: '1', since: 0, from: 'A', to: 'D', codes: ['H712'], lineIds: ['13151'], routes: [{ id: '940', code: 'H712', name: 'El Uval', stops: ['a', 'b', 'c', 'd'] }] };
    const place = (id: string) => ({ id, name: id, lat: 0, lng: 0 });
    const ride = (from: string, stops: string[], to: string, line = '13151') => ({ mode: 'TRANSIT', from: place(from), stops: stops.map(place), to: place(to), line: { id: line, code: 'H712' } }) as unknown as PlanLeg;

    it('warns when the bus may skip the stop where the rider gets on or off', () => {
        expect(detourOnLeg(ride('b', ['c', 'd'], 'z'), [detour])).toEqual({ from: 'A', to: 'D', boarding: true, alighting: false });
        expect(detourOnLeg(ride('x', ['a', 'b'], 'c'), [detour])).toMatchObject({ boarding: false, alighting: true });
        expect(detourOnLeg(ride('x', ['a', 'b', 'c', 'd'], 'z'), [detour])).toMatchObject({ boarding: false, alighting: false });
    });

    it("says nothing when the ride doesn't go through it, or is on another route", () => {
        expect(detourOnLeg(ride('x', ['y'], 'a'), [detour])).toBeNull();
        expect(detourOnLeg(ride('a', ['b', 'c'], 'd', '10076'), [detour])).toBeNull();
    });
});
