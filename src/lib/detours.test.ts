import { describe, expect, it } from 'vitest';
import { reportedAt, skippedStops } from './detours';

const at = (when: string) => Date.parse(`${when}-05:00`);

describe('reportedAt', () => {
    it("counts the days as Bogotá does", () => {
        const now = at('2026-12-23T00:20:00');
        expect(reportedAt(at('2026-12-23T00:05:00'), now)).toBe('hoy a las 12:05 am');
        expect(reportedAt(at('2026-12-22T13:10:00'), now)).toBe('ayer a la 1:10 pm');
        expect(reportedAt(at('2026-09-22T16:03:00'), now)).toBe('el 22 de septiembre');
    });
});

describe('skippedStops', () => {
    it('are the ones between the two ends, of that route only', () => {
        const detour = { id: '1', since: 0, from: 'A', to: 'D', codes: [], routes: [{ id: '940', code: 'H712', name: '', stops: ['a', 'b', 'c', 'd'] }, { id: '941', code: 'G712', name: '', stops: ['x', 'y', 'z'] }] };
        expect([...skippedStops([detour], '940')]).toEqual(['b', 'c']);
    });
});
