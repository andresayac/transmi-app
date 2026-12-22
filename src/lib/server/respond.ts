import 'server-only';

import { NextResponse } from 'next/server';
import { UpstreamError } from './upstream';

/** Wrap a route handler body: JSON on success, a clear error payload on failure. `cacheSeconds` can depend on the data. */
export async function respond<T>(label: string, run: () => Promise<T>, cacheSeconds: number | ((data: T) => number) = 0): Promise<NextResponse> {
    try {
        const data = await run();
        const seconds = typeof cacheSeconds === 'function' ? cacheSeconds(data) : cacheSeconds;
        const headers: Record<string, string> = seconds
            ? { 'Cache-Control': `public, s-maxage=${seconds}, stale-while-revalidate=${seconds * 2}` }
            : { 'Cache-Control': 'no-store' };
        return NextResponse.json(data, { headers });
    } catch (error) {
        const status = error instanceof UpstreamError ? (error.status >= 500 ? 502 : error.status) : 500;
        console.error(`[${label}]`, error instanceof Error ? error.message : error);
        return NextResponse.json({ error: `No se pudo obtener ${label}. Intenta de nuevo en un momento.` }, { status });
    }
}

export function badRequest(message: string) {
    return NextResponse.json({ error: message }, { status: 400 });
}

export function num(value: string | null): number | null {
    if (value === null || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}
