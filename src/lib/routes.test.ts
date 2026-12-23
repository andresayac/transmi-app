import { describe, expect, it } from 'vitest';
import { matchRoutes, matchStops, routeAt, routeHref, slugOf } from './routes';

const route = (codigo: string, nombre: string, tipoServicio = 'TransMiZonal') => ({ codigo, nombre, tipoServicio });
const routes = [
    route('C117', 'Villa Cindy'), route('A117', 'Chapinero Ciclovía'), route('A117', 'Chapinero'),
    route('B13', 'Portal Norte – Unicervantes', 'TransMilenio'), route('H13', 'Portal Tunal', 'TransMilenio'), route('B130', 'Suba'),
    route('8-4', 'Corabastos'), route('T06', 'NQS/Comuneros'),
];
const codes = (text: string) => matchRoutes(routes, text).map((r) => r.codigo);

describe('addresses', () => {
    it('can be read, typed and shared', () => {
        expect(routeHref(routes[3])).toBe('/ruta/B13/portal-norte-unicervantes');
        expect(routeHref(routes[7])).toBe('/ruta/T06/nqs-comuneros');
        expect(slugOf('Áreandina  (Cll 72)')).toBe('areandina-cll-72');
    });

    it('lead back to the same route, in any case', () => {
        for (const r of routes) expect(routeAt(routes, r.codigo.toLowerCase(), slugOf(r.nombre))).toBe(r);
        expect(routeAt(routes, 'B13', 'portal-tunal')).toBeNull();
    });
});

describe('matchRoutes', () => {
    it('puts the exact code first', () => {
        expect(codes('b13')).toEqual(['B13', 'B130']);
        expect(codes('8-4')).toEqual(['8-4']);
    });

    it('finds both ways by the number alone, the everyday one before the ciclovía', () => {
        const found = matchRoutes(routes, '117');
        expect(found.map((r) => r.nombre)).toEqual(['Chapinero', 'Villa Cindy', 'Chapinero Ciclovía']);
    });

    it('finds where it goes, with or without accents, and code and place together', () => {
        expect(codes('PORTAL')).toEqual(['B13', 'H13']);
        expect(codes('comuneros')).toEqual(['T06']);
        expect(codes('portal b13')).toEqual(['B13']);
        expect(codes('b13 suba')).toEqual(['B130']);
        expect(codes('b13 tunal')).toEqual([]);
        expect(codes('  ')).toEqual([]);
    });
});

describe('matchStops', () => {
    const stop = (codigo: string, nombre: string, sistema = 'TransMiZonal', direccion = 'KR 7 - CL 72') => ({ codigo, nombre, sistema, direccion });
    const stops = [stop('151A01', 'Br. Marly'), stop('TM0061', 'Marly', 'TransMilenio', 'Av. Caracas'), stop('300A11', 'Las Delicias')];

    it('finds stations first, then stops, by name, code or address', () => {
        expect(matchStops(stops, 'marly').map((s) => s.codigo)).toEqual(['TM0061', '151A01']);
        expect(matchStops(stops, '300a11').map((s) => s.codigo)).toEqual(['300A11']);
        expect(matchStops(stops, 'caracas').map((s) => s.codigo)).toEqual(['TM0061']);
        expect(matchStops(stops, 'm')).toEqual([]);
    });
});
