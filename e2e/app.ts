import { test as base, expect, type Page, type Request } from '@playwright/test';
import type { PlanResponse } from '../src/types/transit';
import planFile from './plan.json';

/** A real answer from the planner, asked at this moment: the tests live in that afternoon. */
export const plan = planFile as unknown as PlanResponse;
export const NOW = new Date(plan.requestedAt);

export const PORTAL_NORTE = { name: 'Portal Norte', detail: 'Estación TransMilenio', lat: 4.754585, lng: -74.046, kind: 'station' };
export const ARENA = { name: 'Movistar Arena', detail: 'Galerías', lat: 4.648611, lng: -74.077222, kind: 'place' };

export const plannerUrl = `/planear?${new URLSearchParams({
    fromLat: String(PORTAL_NORTE.lat), fromLng: String(PORTAL_NORTE.lng), fromName: PORTAL_NORTE.name,
    toLat: String(ARENA.lat), toLng: String(ARENA.lng), toName: ARENA.name,
})}`;

/** An answer: the JSON itself, one with another status, or no connection at all. `real`: let the server answer. */
type Reply = { json: unknown; status?: number } | 'offline' | 'real';

export class Api {
    /** Every request, as "/api/plan?…" */
    readonly asked: string[] = [];
    readonly unexpected: string[] = [];
    /** Errors that reached the page: a test that provokes one takes it out of here */
    readonly errors: string[] = [];

    private replies: [path: RegExp, reply: (url: URL, request: Request) => Reply][] = [
        [/^\/api\/plan$/, () => ({ json: plan })],
        [/^\/api\/geocode$/, (url) => {
            const q = (url.searchParams.get('q') ?? '').toLowerCase();
            return { json: { places: [PORTAL_NORTE, ARENA].filter((p) => p.name.toLowerCase().includes(q)) } };
        }],
        [/^\/api\/geocode\/reverse$/, () => ({ json: { ...PORTAL_NORTE, name: 'Autopista Norte' } })],
        [/^\/api\/stations\/nearby$/, () => ({ json: { stations: [] } })],
        [/^\/api\/stations$/, () => ({ json: { complete: true, stations: [{ id: '1', codigo: 'TM0001', nombre: PORTAL_NORTE.name, direccion: 'Autopista Norte', lat: PORTAL_NORTE.lat, lng: PORTAL_NORTE.lng, sistema: 'TransMilenio' }] } })],
        [/^\/api\/llegadas$/, () => ({ json: { arrivals: [] } })],
        [/^\/api\/live$/, () => ({ json: { buses: [] } })],
        [/^\/api\/desvios$/, () => ({ json: { detours: [] } })],
        [/^\/api\/puntos$/, () => ({ json: { points: [] } })],
        [/^\/api\/info$/, () => ({ json: { fare: 3550 } })],
        // Without the weather or the server's voice the app manages on its own
        [/^\/api\/(clima|voz)$/, () => ({ json: { error: 'No disponible' }, status: 502 })],
    ];

    on(path: RegExp, reply: (url: URL, request: Request) => Reply) {
        this.replies.unshift([path, reply]);
    }

    async attach(page: Page) {
        page.on('pageerror', (err) => this.errors.push(err.message));
        await page.clock.install({ time: NOW });
        await page.route('**/*', (route) => {
            const request = route.request();
            const url = new URL(request.url());
            // Maps: an empty style, and a Mapbox that refuses whatever token the build has
            if (url.host === 'tiles.openfreemap.org') return route.fulfill({ json: { version: 8, sources: {}, layers: [], glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf' } });
            if (url.host === 'api.mapbox.com') return route.fulfill({ status: 401, json: { message: 'Not Authorized - Invalid Token' } });
            if (url.hostname !== 'localhost') return route.abort();
            if (!url.pathname.startsWith('/api/')) return route.continue();

            this.asked.push(url.pathname + url.search);
            const reply = this.replies.find(([path]) => path.test(url.pathname))?.[1](url, request);
            if (reply === 'real') return route.continue();
            if (reply === 'offline') return route.abort('internetdisconnected');
            if (!reply) this.unexpected.push(`${request.method()} ${url.pathname}`);
            return route.fulfill({ status: reply ? reply.status ?? 200 : 500, json: reply?.json ?? {} });
        });
    }
}

export const test = base.extend<{ api: Api }>({
    api: [async ({ page }, provide) => {
        const api = new Api();
        await api.attach(page);
        await provide(api);
        expect(api.unexpected, 'requests nobody answers').toEqual([]);
        expect(api.errors, 'errors in the page').toEqual([]);
    }, { auto: true }],
});

export { expect };
