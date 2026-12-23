import { describe, expect, it } from 'vitest';
import { emptierNext, fullnessText, howFull } from './occupancy';

describe('how full a bus comes', () => {
    it('is said in words, or not at all', () => {
        expect(fullnessText('VACIO')).toBe('viene con espacio');
        expect(fullnessText('LLENO', 'DESCONOCIDO')).toBe('viene lleno');
        expect(fullnessText('DESCONOCIDO', 'VACIO')).toBeNull();
        expect(fullnessText()).toBeNull();
        expect(howFull('DESCONOCIDO')).toBeNull();
    });

    it('brings up the next one when it is worth the wait', () => {
        expect(fullnessText('LLENO', 'VACIO')).toBe('el primero viene lleno; el siguiente, con espacio');
        expect(fullnessText('LLENO', 'MEDIO')).toBe('el primero viene lleno; el siguiente, medio lleno');
        expect(fullnessText('VACIO', 'LLENO')).toBe('viene con espacio');
        expect(emptierNext('LLENO', 'LLENO')).toBe(false);
    });
});
