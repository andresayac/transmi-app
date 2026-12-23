import { expect, it } from 'vitest';
import { placesNamed } from './places';

const places = ['Gimnasio', 'Donde mi abuela', 'U', '📍'].map((label) => ({ label }));
const named = (text: string) => placesNamed(places, text).map((p) => p.label);

it('finds the saved places a question names, however it writes them', () => {
    expect(named('¿Cómo llego al GIMNASIO desde donde mi abuela?')).toEqual(['Gimnasio', 'Donde mi abuela']);
    expect(named('Llévame a la U.')).toEqual(['U']);
    // Inside another word it isn't that place
    expect(named('¿Qué gimnasios hay cerca de Unicentro?')).toEqual([]);
    expect(named('')).toEqual([]);
});
