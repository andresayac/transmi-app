import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, whyFailed } from './api';

const answers = (run: (init: RequestInit) => Promise<Response>) => {
    const stub = vi.fn((_url: string, init: RequestInit) => run(init));
    vi.stubGlobal('fetch', stub);
    return stub;
};

/** Like a real fetch: hangs until its signal is aborted */
const hang = (init: RequestInit) => new Promise<Response>((_, reject) => {
    init.signal!.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
});

const failure = (request: Promise<unknown>) => request.then(() => { throw new Error('should have failed'); }, (err: unknown) => err);

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('api', () => {
    it('gets JSON', async () => {
        const stub = answers(async () => Response.json({ fare: 3550 }));
        await expect(api('/api/info')).resolves.toEqual({ fare: 3550 });
        expect(stub.mock.calls[0][1].method).toBe('GET');
    });

    it('sends a body as JSON', async () => {
        const stub = answers(async () => Response.json({ card: null }));
        await api('/api/saldo', { body: { numero_tarjeta: '1' } });
        expect(stub.mock.calls[0][1]).toMatchObject({ method: 'POST', body: '{"numero_tarjeta":"1"}', headers: { 'Content-Type': 'application/json' } });
    });

    it('carries what the server explained', async () => {
        answers(async () => Response.json({ error: 'Planeaste muchos viajes seguidos.' }, { status: 429 }));
        const err = await failure(api('/api/plan'));
        expect(err).toMatchObject({ status: 429, reason: 'Planeaste muchos viajes seguidos.' });
        expect(whyFailed(err, 'planear el viaje')).toBe('Planeaste muchos viajes seguidos.');
    });

    it("doesn't take a page for an answer", async () => {
        answers(async () => new Response('<html>Bad gateway</html>', { status: 502 }));
        const down = await failure(api('/api/plan'));
        expect(down).toMatchObject({ status: 502, reason: null });
        expect(whyFailed(down, 'planear el viaje')).toBe('No pudimos planear el viaje. Intenta de nuevo en un momento.');

        // The sign-in page of a public Wi-Fi: 200, but not from us
        answers(async () => new Response('<html>Bienvenido</html>'));
        expect(await failure(api('/api/plan'))).toBeInstanceOf(ApiError);
    });

    it('tells no connection apart', async () => {
        answers(async () => { throw new TypeError('Failed to fetch'); });
        const err = await failure(api('/api/plan'));
        expect(err).toMatchObject({ status: 0 });
        expect(whyFailed(err, 'planear el viaje')).toBe('No pudimos planear el viaje. Revisa tu conexión e intenta de nuevo.');
    });

    it('gives up on an answer that never comes', async () => {
        answers(hang);
        const request = failure(api('/api/plan', { timeoutMs: 5000 }));
        await vi.advanceTimersByTimeAsync(5000);
        expect(await request).toMatchObject({ name: 'ApiError', status: 0 });
    });

    it('stops quietly when the screen no longer needs it', async () => {
        answers(hang);
        const ctrl = new AbortController();
        const request = failure(api('/api/plan', { signal: ctrl.signal }));
        ctrl.abort();
        expect(await request).toMatchObject({ name: 'AbortError' });
    });
});
