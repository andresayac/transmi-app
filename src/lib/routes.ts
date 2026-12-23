import { plainText } from './text';

/** What's needed to name a route, wherever it comes from. */
export interface RouteName {
    codigo: string;
    nombre: string;
}

// ─── Addresses ──────────────────────────────────────────

/** "Portal Norte – Unicervantes" → "portal-norte-unicervantes" */
export const slugOf = (name: string) => plainText(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** /ruta/B13/portal-norte: the code and where it goes tell a route from the other 1,200 */
export const routeHref = ({ codigo, nombre }: RouteName) => `/ruta/${encodeURIComponent(codigo)}/${slugOf(nombre)}`;
export const stopHref = (codigo: string) => `/estacion/${encodeURIComponent(codigo)}`;
export const troncalHref = (letra: string) => `/troncal/${encodeURIComponent(letra)}`;
export const zoneHref = (name: string) => `/zona/${slugOf(name)}`;

export const routeMapHref = (route: RouteName & { id: string }) =>
    `/mapa?${new URLSearchParams({ id: route.id, nombre: route.nombre, codigo: route.codigo })}`;
export const stopMapHref = (codigo: string) => `/mapa?estacion=${encodeURIComponent(codigo)}`;

/** A route's hours, stops and streets */
export const routeDetailUrl = (route: RouteName & { id: string }) =>
    `/api/routes/detail?${new URLSearchParams({ id: route.id, nombre: route.nombre, codigo: route.codigo })}`;

/** The route an address names. Codes are typed in any case. */
export function routeAt<T extends RouteName>(routes: T[], code: string, slug: string): T | null {
    return routesWithCode(routes, code).find((route) => slugOf(route.nombre) === slug) ?? null;
}

export function routesWithCode<T extends RouteName>(routes: T[], code: string): T[] {
    const wanted = code.trim().toUpperCase();
    return routes.filter((route) => route.codigo.toUpperCase() === wanted);
}

/** Each list names the systems its own way ("TRONCAL", "TransMiZonal", "URBANO"…). */
export const systemName = (service: string) => (/transmilenio|troncal/i.test(service) ? 'TransMilenio' : /alimentador/i.test(service) ? 'Alimentador' : 'SITP');

/** For lists by code: 8 before 12, B13 before B130. */
export const byCode = (a: RouteName, b: RouteName) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }) || a.nombre.localeCompare(b.nombre, 'es');

// ─── Search ─────────────────────────────────────────────

/** How well a name answers what was typed; 0 when it doesn't. */
export function nameScore(name: string, q: string): number {
    const text = plainText(name);
    if (text === q) return 60;
    if (text.startsWith(q)) return 50;
    if (text.includes(` ${q}`)) return 40;
    return q.length > 2 && text.includes(q) ? 30 : 0;
}

function codeScore(code: string, q: string): number {
    const text = code.toLowerCase();
    if (text === q) return 100;
    if (text.startsWith(q)) return 80;
    // "117" is how people say the A117 and the C117
    return /^\d+$/.test(q) && text.replace(/^[a-z]+/, '') === q ? 90 : 0;
}

/** Routes by code, by where they go, or both ("b13 norte"), the best answers first. */
export function matchRoutes<T extends RouteName & { tipoServicio?: string }>(routes: T[], text: string): T[] {
    const q = plainText(text).replace(/\s+/g, ' ');
    if (!q) return [];
    const words = q.split(' ');
    const score = (route: T) => {
        const whole = Math.max(codeScore(route.codigo, q), nameScore(route.nombre, q));
        if (whole || words.length < 2) return whole;
        const each = words.map((word) => Math.max(codeScore(route.codigo, word), nameScore(route.nombre, word)));
        return each.every(Boolean) ? Math.max(...each) - 5 : 0;
    };
    /** Sundays' detour for the ciclovía is a route of its own: after the usual one */
    const rank = (route: T) => Number(/ciclov[ií]a/i.test(route.nombre)) * 2 + Number(route.tipoServicio !== 'TransMilenio');
    return routes
        .map((route) => ({ route, score: score(route) }))
        .filter((found) => found.score > 0)
        .sort((a, b) => b.score - a.score || rank(a.route) - rank(b.route) || byCode(a.route, b.route))
        .map((found) => found.route);
}

/** Stations and stops by name, code or address. Stations first: they're what people usually mean. */
export function matchStops<T extends { nombre: string; codigo: string; direccion: string; sistema: string }>(stops: T[], text: string, limit = 30): T[] {
    const q = plainText(text).replace(/\s+/g, ' ');
    if (q.length < 2) return [];
    return stops
        .map((stop) => ({
            stop,
            score: Math.max(nameScore(stop.nombre, q), stop.codigo.toLowerCase() === q ? 100 : 0, q.length > 3 && plainText(stop.direccion).includes(q) ? 20 : 0),
        }))
        .filter((found) => found.score > 0)
        .map((found) => ({ ...found, score: found.score + (found.stop.sistema === 'TransMilenio' ? 15 : 0) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((found) => found.stop);
}
