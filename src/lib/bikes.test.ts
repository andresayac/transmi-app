import { describe, expect, it } from 'vitest';
import { type BikeStation, bikeFor } from './bikes';

/** Along a street that goes north from Calle 72 */
const M = 1 / 111195;
const at = (meters: number) => ({ lat: 4.657 + meters * M, lng: -74.06 });
const dock = (name: string, meters: number, more: Partial<BikeStation> = {}): BikeStation => ({ name, ...at(meters), bikes: 5, electric: 1, docks: 5, renting: true, returning: true, ...more });

describe('doing part of a walk by bike', () => {
    it('takes it near one end and leaves it near the other', () => {
        const option = bikeFor([dock('A', 100), dock('B', 1400), dock('lejos', 5000)], at(0), at(1500));
        // 100 m on foot, 1.3 km by bike, 100 m on foot: against 26 minutes of walking
        expect(option).toMatchObject({ take: { name: 'A', bikes: 5, electric: 1 }, leave: { name: 'B', docks: 5 }, minutes: 15 });
    });

    it('skips the ones that are empty, full or closed', () => {
        const others = [dock('vacía', 10, { bikes: 1 }), dock('no presta', 20, { renting: false }), dock('llena', 1490, { docks: 0 }), dock('no recibe', 1480, { returning: false })];
        expect(bikeFor([...others, dock('A', 200), dock('B', 1300)], at(0), at(1500))).toMatchObject({ take: { name: 'A' }, leave: { name: 'B' } });
        expect(bikeFor(others, at(0), at(1500))).toBeNull();
    });

    it('needs two of them', () => {
        expect(bikeFor([dock('A', 250)], at(0), at(500))).toBeNull();
        expect(bikeFor([], at(0), at(1500))).toBeNull();
    });
});
