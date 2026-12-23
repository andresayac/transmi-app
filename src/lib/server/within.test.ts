import { describe, expect, it } from 'vitest';
import { within } from './within';

describe('within', () => {
    it('waits only so long, and a failure is no answer either', async () => {
        expect(await within(50, Promise.resolve('sí'), 'no')).toBe('sí');
        expect(await within(5, new Promise(() => {}), 'no')).toBe('no');
        expect(await within(50, Promise.reject(new Error('down')), 'no')).toBe('no');
    });
});
