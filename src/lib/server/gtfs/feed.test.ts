import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bytes, float, message, number } from '@/test/protobuf';
import { parseAlerts, parsePositions } from './feed';

const MADE_AT = 1_798_033_800;
const header = bytes(1, message(bytes(1, '2.0'), number(3, MADE_AT)));

/** The fields TransMilenio's feed really has, with one of its buses */
const bus = ({ route = '10979', label = 'KE0292', at = MADE_AT - 34, stop = '53877' } = {}) => bytes(2, message(
    bytes(1, '28292'),
    bytes(4, message(
        bytes(1, message(bytes(1, `KE4CD0007.6.${route}`), bytes(2, '08:29:00'), bytes(3, '20261223'), bytes(5, route))),
        bytes(2, message(float(1, 4.622248), float(2, -74.163193))),
        number(3, 5),
        number(5, at),
        bytes(7, stop),
        bytes(8, message(bytes(1, '28292'), bytes(2, label), bytes(3, 'GUX552'))),
    )),
));

const alert = (id: string, title: string, { effect = 4, stops = ['53601', '73694'] } = {}) => bytes(2, message(
    bytes(1, id),
    bytes(5, message(
        bytes(1, message(number(1, MADE_AT - 3600), number(2, MADE_AT - 3600))),
        ...stops.map((stop) => bytes(5, message(bytes(2, '10499'), bytes(5, stop)))),
        number(7, effect),
        bytes(10, message(bytes(1, message(bytes(1, title), bytes(2, 'es'))))),
    )),
));

describe('official positions', () => {
    it('reads each bus with its route, its number and the stop it is heading to', () => {
        const { madeAt, buses } = parsePositions(new Uint8Array(message(header, bus(), bus({ route: '10076', label: 'D0175', stop: '73694' }))));
        expect(madeAt).toBe(MADE_AT * 1000);
        expect(buses.get('10979')).toEqual([{ id: '28292', label: 'KE0292', lat: expect.closeTo(4.622248, 5), lng: expect.closeTo(-74.163193, 5), at: (MADE_AT - 34) * 1000, nextStop: '53877', startsAt: Date.parse('2026-12-23T08:29:00-05:00') }]);
        // A platform counts as its station
        expect(buses.get('10076')?.[0].nextStop).not.toBe('73694');
    });

    it('refuses a file cut halfway', () => {
        const whole = message(header, bus());
        expect(() => parsePositions(new Uint8Array(whole.slice(0, -5)))).toThrow(/protobuf/);
    });
});

describe('official alerts', () => {
    it('keeps the detours, and knows which are only buses going to their depot', () => {
        const feed = new Uint8Array(message(header, alert('1', 'Cierre vial era de Mayo'), alert('2', 'ingreso a patio Y'), alert('3', 'Demoras', { effect: 3 }), alert('4', 'TP56', { stops: ['53601'] })));
        expect(parseAlerts(feed)).toMatchObject([
            { id: '1', line: '10499', fromStop: '53601', since: (MADE_AT - 3600) * 1000, depot: false },
            { id: '2', depot: true },
        ]);
    });
});

describe('officialBuses', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(MADE_AT * 1000 + 10000);
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    const read = async (feed: number[]) => {
        vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array(feed))));
        vi.resetModules();
        const { officialBuses } = await import('./feed');
        return officialBuses(['10979']);
    };

    it('leaves out buses that stopped reporting', async () => {
        const buses = await read(message(header, bus(), bus({ label: 'KE0001', at: MADE_AT - 1200 })));
        expect(buses.map((b) => b.label)).toEqual(['KE0292']);
    });

    it("doesn't trust a file nobody renews", async () => {
        vi.setSystemTime(MADE_AT * 1000 + 6 * 60000);
        await expect(read(message(header, bus()))).rejects.toThrow('old');
    });
});
