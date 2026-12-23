/** A request that failed. `status` 0: TransMi wasn't reached, or took too long. */
export class ApiError extends Error {
    constructor(readonly status: number, /** What the server said, ready for the screen */ readonly reason: string | null = null) {
        super(reason ?? (status ? `HTTP ${status}` : 'no answer'));
        this.name = 'ApiError';
    }
}

interface ApiInit {
    method?: 'POST' | 'PUT' | 'DELETE';
    /** Sent as JSON */
    body?: unknown;
    /** Aborting it rejects with an AbortError, never with an ApiError */
    signal?: AbortSignal;
    timeoutMs?: number;
    keepalive?: boolean;
    cache?: RequestCache;
}

/** Longer than the server's own patience with TransMilenio, so its explanation arrives first */
const TIMEOUT_MS = 25000;

/** Ask TransMi's server for JSON. Whatever goes wrong comes out as an ApiError. */
export async function api<T>(url: string, { method, body, signal, timeoutMs = TIMEOUT_MS, keepalive, cache }: ApiInit = {}): Promise<T> {
    // By hand: AbortSignal.any() is missing in iPhones from before 2024
    const ctrl = new AbortController();
    const abort = () => ctrl.abort();
    if (signal?.aborted) abort();
    signal?.addEventListener('abort', abort);
    const timeout = setTimeout(abort, timeoutMs);
    try {
        const res = await fetch(url, {
            method: method ?? (body === undefined ? 'GET' : 'POST'),
            ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
            signal: ctrl.signal,
            keepalive,
            cache,
        });
        const json = await res.json().catch((err) => {
            // Cut while it was arriving; anything else is an answer that isn't JSON
            if (ctrl.signal.aborted) throw err;
            return undefined;
        });
        if (!res.ok || json === undefined) throw new ApiError(res.ok ? 502 : res.status, typeof json?.error === 'string' ? json.error : null);
        return json as T;
    } catch (err) {
        if (err instanceof ApiError) throw err;
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        throw new ApiError(0);
    } finally {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', abort);
    }
}

/** What to tell the rider when `api` failed. `what` completes "No pudimos …". */
export function whyFailed(err: unknown, what: string): string {
    if (err instanceof ApiError && err.reason) return err.reason;
    return err instanceof ApiError && err.status > 0
        ? `No pudimos ${what}. Intenta de nuevo en un momento.`
        : `No pudimos ${what}. Revisa tu conexión e intenta de nuevo.`;
}
