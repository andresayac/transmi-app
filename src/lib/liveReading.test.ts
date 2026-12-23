import { describe, expect, it } from 'vitest';
import { liveBusesText, maxLiveAge, nextReading } from './liveReading';
import type { LiveBus } from '@/types/transit';

const bus = { id: '1', label: 'A10072' } as LiveBus;
const now = Date.UTC(2026, 11, 22, 18, 0);
const MAX = maxLiveAge(8000);

describe('live positions', () => {
    it('keeps the last positions through a hiccup, says how old they are, and then lets them go', () => {
        const good = nextReading(undefined, [bus, bus], now, MAX);
        expect(liveBusesText(good, now)).toBe('2 buses en vivo');

        const hiccup = nextReading(good, null, now + 40000, MAX);
        expect(hiccup.buses).toHaveLength(2);
        expect(liveBusesText(hiccup, now + 40000)).toBe('2 buses, posición de hace 40 s');

        const old = nextReading(hiccup, null, now + MAX + 1000, MAX);
        expect(old.buses).toEqual([]);
        expect(liveBusesText(old, now + MAX + 1000)).toBe('sin datos en vivo');

        expect(liveBusesText(nextReading(old, [bus], now + MAX + 9000, MAX), now + MAX + 9000)).toBe('1 bus en vivo');
    });

    it("tells no buses, no data and not asked yet apart", () => {
        expect(liveBusesText(undefined, now)).toBe('buscando buses…');
        expect(liveBusesText(nextReading(undefined, [], now, MAX), now)).toBe('sin buses reportados ahora');
        expect(liveBusesText(nextReading(undefined, null, now, MAX), now)).toBe('sin datos en vivo');
    });

    it('gives slow polling (data saver) more time', () => {
        expect(maxLiveAge(8000)).toBe(90000);
        expect(maxLiveAge(60000)).toBe(180000);
    });
});
