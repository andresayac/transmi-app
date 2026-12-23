import { describe, expect, it } from 'vitest';
import { isSameBus } from './busAlerts';

describe('isSameBus', () => {
    const at = (code: string, name: string, stop = 'TM0110') => ({ stop: { code: stop, name: 'Quiroga' }, route: { code, name } });

    it('recognizes a destination written another way, and tells one way from the other', () => {
        expect(isSameBus(at('H13', 'P. TUNAL'), at('H13', 'Portal Tunal'))).toBe(true);
        expect(isSameBus(at('3', 'Corferias'), at('3', 'Portal Tunal'))).toBe(false);
        expect(isSameBus(at('H13', 'Portal Tunal'), at('H13', 'Portal Tunal', 'TM0001'))).toBe(false);
    });
});
