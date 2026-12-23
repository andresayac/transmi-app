import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { comparisonHref, toCompare, useCompareStore } from './compare';

const route = (id: string) => ({ id, codigo: `B${id}`, nombre: 'Portal Norte', tipoServicio: 'TransMilenio', color: '#80BA27' });
const { toggle, clear } = useCompareStore.getState();
const colors = () => useCompareStore.getState().routes.map((r) => r.color);

const kept = new Map<string, string>();
beforeEach(() => vi.stubGlobal('sessionStorage', { setItem: (key: string, value: string) => kept.set(key, value) }));
afterEach(() => {
    clear();
    vi.unstubAllGlobals();
});

describe('comparing routes', () => {
    it('gives each one its own color, and a freed color to the next one', () => {
        for (const id of ['1', '2', '3']) toggle(route(id));
        const [first, second, third] = colors();
        expect(new Set([first, second, third]).size).toBe(3);
        toggle(route('2'));
        toggle(route('4'));
        expect(colors()).toEqual([first, third, second]);
        expect(useCompareStore.getState().routes.map((r) => r.id)).toEqual(['1', '3', '4']);
    });

    it('leaves them ready for the map, keeping the color of each route for its badge', () => {
        toggle(route('1'));
        expect(comparisonHref(useCompareStore.getState().routes)).toBe('/mapa?multi=true&t=1');
        expect(JSON.parse(kept.get('multiRoutes')!)).toEqual([{ id: '1', codigo: 'B1', nombre: 'Portal Norte', tipoServicio: 'TransMilenio', color: colors()[0], originalColor: '#80BA27' }]);
        comparisonHref([route('8'), route('9')].map(toCompare));
        const [a, b] = JSON.parse(kept.get('multiRoutes')!);
        expect(a.color).not.toBe(b.color);
    });
});
