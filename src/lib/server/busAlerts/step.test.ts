import { describe, expect, it } from 'vitest';
import { BUS_ALERT_MAX_MS } from '@/lib/busAlerts';
import type { StopEta } from '@/types/transit';
import { type BusRequest, type BusWatchState, startState, stepBus } from './step';

const request: BusRequest = { stop: { code: 'TM0110', name: 'Calle 72' }, route: { id: '282', code: 'B13', name: 'Portal Norte' }, lead: 5 };
const T0 = 1_800_000_000_000;
const min = (n: number) => n * 60000;
const eta = (label: string, minutes: number) => ({ label, minutes }) as StopEta;

const next = (state: BusWatchState, etas: StopEta[] | null, now: number) => stepBus(request, state, etas, T0, now);

describe('"avísame cuando venga mi bus"', () => {
    it('tells once the bus is as close as asked', () => {
        const start = startState(request, [eta('T1', 12)], T0);
        expect(start).toMatchObject({ skip: [], next: 12 });
        const waiting = next(start, [eta('T1', 7)], T0 + min(5));
        expect(waiting).toMatchObject({ push: null, done: false, state: { next: 7 } });
        const { push, done } = next(waiting.state, [eta('T1', 5)], T0 + min(7));
        expect(done).toBe(true);
        expect(push).toEqual({ title: 'Tu B13 llega en unos 5 min', body: 'Calle 72, hacia Portal Norte. Bus T1.', tag: 'bus-TM0110-B13', url: '/estacion/TM0110' });
    });

    it('tells how full it comes, when the bus says it', () => {
        const { push } = next(startState(request, [], T0), [{ ...eta('T1', 4), occupancy: 'LLENO' }], T0 + min(1));
        expect(push?.body).toBe('Calle 72, hacia Portal Norte. Bus T1, viene lleno.');
        expect(next(startState(request, [], T0), [{ ...eta('T1', 4), occupancy: 'DESCONOCIDO' }], T0 + min(1)).push?.body).toBe('Calle 72, hacia Portal Norte. Bus T1.');
    });

    it('is about the next one when a bus was already too close', () => {
        const start = startState(request, [eta('T1', 3), eta('T2', 14)], T0);
        expect(start).toMatchObject({ skip: ['T1'], next: 14 });
        expect(next(start, [eta('T1', 1), eta('T2', 12)], T0 + min(2)).push).toBeNull();
        expect(next(start, [eta('T2', 4)], T0 + min(10)).push?.body).toContain('T2');
    });

    it('looks more often as the bus gets closer', () => {
        const wait = (minutes: number) => next(startState(request, null, T0), [eta('T1', minutes)], T0).state.checkAt - T0;
        expect([wait(30), wait(12), wait(7)]).toEqual([60000, 30000, 15000]);
    });

    it("admits it when TransMilenio doesn't say where the buses are, once", () => {
        const start = startState(request, null, T0);
        expect(next(start, null, T0 + min(4)).push).toBeNull();
        const blind = next(start, null, T0 + min(5));
        expect(blind).toMatchObject({ done: false, push: { title: 'No podemos ver dónde va tu B13' } });
        expect(next(blind.state, null, T0 + min(9)).push).toBeNull();
        // No buses is an answer too
        expect(next(start, [], T0 + min(9)).push).toBeNull();
    });

    it('ends after two hours, and says so', () => {
        const { push, done } = next(startState(request, [], T0), [], T0 + BUS_ALERT_MAX_MS);
        expect(done).toBe(true);
        expect(push?.title).toBe('Dejamos de buscar tu B13');
    });
});
