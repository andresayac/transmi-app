import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clientIp, rateLimit, tooMany } from './rateLimit';

const from = (forwarded?: string, headers: Record<string, string> = {}) =>
    new Request('https://transmi.example/api', { headers: { ...(forwarded ? { 'x-forwarded-for': forwarded } : {}), ...headers } });

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-22T18:00:00Z'));
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
});

describe('clientIp', () => {
    it("reads the address the proxy saw, not the ones the visitor writes", () => {
        expect(clientIp(from('190.24.1.7'))).toBe('190.24.1.7');
        expect(clientIp(from('1.2.3.4, 5.6.7.8, 190.24.1.7'))).toBe('190.24.1.7');
    });

    it('skips internal proxies (Docker, another service on the machine)', () => {
        expect(clientIp(from('190.24.1.7, 172.18.0.1, 127.0.0.1'))).toBe('190.24.1.7');
        expect(clientIp(from('190.24.1.7, ::ffff:10.0.0.3'))).toBe('190.24.1.7');
        expect(clientIp(from('2800:e2:1::9, fd12:3456::1'))).toBe('2800:e2:1::9');
    });

    it('goes one further back with a second public proxy', () => {
        vi.stubEnv('TRUSTED_PROXIES', '2');
        expect(clientIp(from('1.2.3.4, 190.24.1.7, 172.70.1.1'))).toBe('190.24.1.7');
        expect(clientIp(from('190.24.1.7'))).toBe('190.24.1.7'); // someone who skipped the first one
    });

    it('still tells people apart without a public address', () => {
        expect(clientIp(from('192.168.1.20'))).toBe('192.168.1.20');
        expect(clientIp(from(undefined, { 'x-real-ip': '190.24.1.7' }))).toBe('190.24.1.7');
        expect(clientIp(from())).toBe('local');
    });
});

describe('rateLimit', () => {
    it('stops an IP past the limit until its ten minutes are over, and nobody else', async () => {
        const limit = rateLimit('test-a', 3);
        const [ana, luis] = [from('190.24.1.7'), from('190.24.1.8')];
        expect([limit(ana), limit(ana), limit(ana)]).toEqual([0, 0, 0]);
        vi.setSystemTime(Date.now() + 4 * 60000);
        expect(limit(ana)).toBe(360);
        expect(limit(luis)).toBe(0);

        const refused = tooMany('Hiciste muchas preguntas seguidas.', 200);
        expect(refused.status).toBe(429);
        expect(refused.headers.get('Retry-After')).toBe('200');
        expect(await refused.json()).toEqual({ error: 'Hiciste muchas preguntas seguidas. Intenta de nuevo en 4 min.' });

        vi.setSystemTime(Date.now() + 6 * 60000);
        expect(limit(ana)).toBe(0);
    });

    it("a flood of new IPs doesn't reset someone past the limit", () => {
        const limit = rateLimit('test-b', 1);
        for (let i = 0; i < 9000; i++) limit(from(`20.0.${i >> 8}.${i & 255}`));
        const ana = from('190.24.1.7');
        limit(ana);
        expect(limit(ana)).toBeGreaterThan(0);
        for (let i = 0; i < 9000; i++) limit(from(`21.0.${i >> 8}.${i & 255}`)); // the oldest go first
        expect(limit(ana)).toBeGreaterThan(0);
    });
});
