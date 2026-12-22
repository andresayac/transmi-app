import 'server-only';

import { NextResponse } from 'next/server';

const WINDOW_MS = 10 * 60 * 1000;
/** IPs remembered per limit; past it, the oldest ones are forgotten */
const MAX_IPS = 10000;

/** Addresses of this machine or its internal network: a proxy's, not a visitor's */
const INTERNAL = /^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd][\da-f]{2}:|fe80:)/i;

/**
 * The visitor's IP behind the reverse proxy ("local" in development). Every
 * proxy adds the address it saw at the end of X-Forwarded-For, and whatever
 * comes before was written by the visitor. So it's read from the end: the last
 * public address with one proxy, the one before it with TRUSTED_PROXIES=2
 * (Cloudflare in front of nginx, for example).
 */
export function clientIp(request: Request): string {
    const chain = (request.headers.get('x-forwarded-for') ?? '').split(',').map((ip) => ip.trim().replace(/^::ffff:/i, '')).filter(Boolean);
    const outside = chain.filter((ip) => !INTERNAL.test(ip));
    const proxies = Math.max(1, Math.trunc(Number(process.env.TRUSTED_PROXIES)) || 1);
    return outside[outside.length - proxies] ?? outside[0] ?? request.headers.get('x-real-ip') ?? chain[0] ?? 'local';
}

type Windows = Map<string, { count: number; since: number }>;

/**
 * At most `max` requests per IP every ten minutes, counted in memory (one Node
 * process serves the app). Returns the seconds to wait, or 0 within the limit.
 * Keep them generous: a mobile carrier puts many people behind the same IP.
 */
export function rateLimit(name: string, max: number): (request: Request) => number {
    const g = globalThis as typeof globalThis & { __rateLimits?: Map<string, Windows> };
    const all = (g.__rateLimits ??= new Map<string, Windows>());
    const windows: Windows = all.get(name) ?? new Map();
    all.set(name, windows);

    return (request) => {
        const ip = clientIp(request);
        const now = Date.now();
        const open = windows.get(ip);
        if (open && now - open.since < WINDOW_MS) {
            open.count++;
            return open.count <= max ? 0 : Math.ceil((open.since + WINDOW_MS - now) / 1000);
        }
        // Added again at the end, so the map stays sorted by age and the finished windows are in front
        windows.delete(ip);
        windows.set(ip, { count: 1, since: now });
        for (const [old, { since }] of windows) {
            if (windows.size <= MAX_IPS && now - since < WINDOW_MS) break;
            windows.delete(old);
        }
        return 0;
    };
}

/** "…. Intenta de nuevo en 4 min.", for as long as a rate limit says. */
export function tooManyText(reason: string, waitSeconds: number): string {
    return `${reason} Intenta de nuevo en ${Math.ceil(waitSeconds / 60)} min.`;
}

export function tooMany(reason: string, waitSeconds: number): NextResponse {
    return NextResponse.json({ error: tooManyText(reason, waitSeconds) }, { status: 429, headers: { 'Retry-After': String(waitSeconds), 'Cache-Control': 'no-store' } });
}
