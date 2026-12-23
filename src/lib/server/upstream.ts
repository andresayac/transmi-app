import 'server-only';

/**
 * Single place for the upstream TransMilenio services the official app uses:
 *  - loader:  api.buscador-rutas.transmilenio.gov.co (catalog: routes, stations, schedules)
 *  - bodega:  transmi-app.transmilenio.gov.co (live buses, ETAs, arrivals, card balance, recharge points)
 *  - planner: planeador.transmilenio.gov.co (OpenTripPlanner)
 */

const LOADER_BASE = 'https://api.buscador-rutas.transmilenio.gov.co/loader.php';
const BODEGA_BASE = 'https://transmi-app.transmilenio.gov.co';
const PLANNER_BASE = 'https://planeador.transmilenio.gov.co/otp/routers/default/plan2';

const PROXY_BASE = process.env.PROXY_BASE || '';
const BUS_API_TOKEN = process.env.BUS_API_TOKEN || '';

const APP_ID = '9a2c3b48f0c24ae9bfba38e94f27c3ea';
const DEVICE_UUID = '951d0eaf-daaf-464f-8baf-1d00fe09a01b';
const APP_VERSION = '2.7.6';

// The live service answers 403 to installation ids it doesn't accept, so this one is configurable
const BODEGA_DEVICE_UUID = process.env.TM_DEVICE_UUID || DEVICE_UUID;
const BODEGA_APP_VERSION = '2.9.13';

const LOADER_HEADERS: Record<string, string> = {
    'Host': 'api.buscador-rutas.transmilenio.gov.co',
    'Appid': APP_ID,
    'Accept-Encoding': 'gzip',
    'User-Agent': 'okhttp/4.12.0',
    'uuid': DEVICE_UUID,
    'version': APP_VERSION,
    'Content-Type': 'application/json',
};

const BODEGA_HEADERS: Record<string, string> = {
    'Content-Type': 'application/json; charset=UTF-8',
    'Host': 'transmi-app.transmilenio.gov.co',
    'Appid': APP_ID,
    'User-Agent': 'okhttp/4.12.0',
    'uuid': BODEGA_DEVICE_UUID,
    'version': BODEGA_APP_VERSION,
    'x-auth-token': BUS_API_TOKEN,
};

export class UpstreamError extends Error {
    constructor(message: string, public status: number) {
        super(message);
    }
}

const DEFAULT_TIMEOUT = 15000;

async function readJson<T>(response: Response, label: string, whenEmpty?: T): Promise<T> {
    const text = await response.text();
    if (!response.ok) throw new UpstreamError(`${label} responded ${response.status}`, response.status);
    if (whenEmpty !== undefined && !text.trim()) return whenEmpty;
    try {
        return JSON.parse(text) as T;
    } catch {
        throw new UpstreamError(`${label} returned invalid JSON`, 502);
    }
}

/** GET a loader.php function, e.g. loader('infoRuta', { idRuta, nombre, codigo }). */
export async function loader<T = unknown>(fn: string, params: Record<string, string> = {}, revalidate = 300): Promise<T> {
    const qs = new URLSearchParams({ lServicio: 'Rutas', lTipo: 'api', lFuncion: fn, ...params });
    const response = await fetch(`${LOADER_BASE}?${qs.toString()}`, {
        headers: LOADER_HEADERS,
        next: { revalidate },
        signal: AbortSignal.timeout(DEFAULT_TIMEOUT),
    });
    return readJson<T>(response, `loader:${fn}`);
}

/**
 * A list from a loader.php function. "Nothing found" comes as an empty list; an
 * answer without the list is a failure, and has to look like one.
 */
export async function loaderList<T>(fn: string, key: string, params: Record<string, string> = {}, revalidate = 300): Promise<T[]> {
    const list = (await loader<Record<string, unknown> | null>(fn, params, revalidate))?.[key];
    if (!Array.isArray(list)) throw new UpstreamError(`loader:${fn} returned no ${key}`, 502);
    return list as T[];
}

interface BodegaInit<T> {
    method?: 'GET' | 'POST';
    body?: unknown;
    query?: Record<string, string>;
    revalidate?: number;
    /** What a 200 with an empty body means. Without it, that answer is an error */
    whenEmpty?: T;
}

/** Call the live-data service. Goes through PROXY_BASE when configured (needed outside Colombia). */
export async function bodega<T = unknown>(path: string, init: BodegaInit<T> = {}): Promise<T> {
    const qs = init.query ? `?${new URLSearchParams(init.query).toString()}` : '';
    const target = `${BODEGA_BASE}/${path.replace(/^\//, '')}${qs}`;
    const url = PROXY_BASE ? `${PROXY_BASE}?url=${encodeURIComponent(target)}` : target;
    const response = await fetch(url, {
        method: init.method || 'GET',
        headers: BODEGA_HEADERS,
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        ...(init.revalidate ? { next: { revalidate: init.revalidate } } : { cache: 'no-store' as const }),
        signal: AbortSignal.timeout(DEFAULT_TIMEOUT),
    });
    return readJson<T>(response, `bodega:${path}`, init.whenEmpty);
}

/**
 * OpenTripPlanner. Called directly: the planner rejects requests coming through the proxy.
 * Never through Next's fetch cache, which answers with the old plan first and refreshes later:
 * a plan is only good for about a minute (see planTrip).
 */
export async function planner<T = unknown>(params: Record<string, string>): Promise<T> {
    const qs = new URLSearchParams({ lServicio: 'Rutas', lTipo: 'api', lFuncion: 'consultarCache', lenguaje: 'es', ...params });
    const response = await fetch(`${PLANNER_BASE}?${qs.toString()}`, {
        headers: { uuid: DEVICE_UUID, version: APP_VERSION },
        cache: 'no-store',
        signal: AbortSignal.timeout(25000),
    });
    return readJson<T>(response, 'planner');
}

/** How long the main source gets before asking the other one too */
const PATIENCE_MS = 4000;

/**
 * Two sources of the same data. The second one steps in when the first fails
 * or takes too long, and then the first good answer wins. If both fail, the
 * error is the first one's.
 */
export async function withBackup<T>(main: () => Promise<T>, backup: () => Promise<T>, patienceMs = PATIENCE_MS): Promise<T> {
    const first = main();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('slow')), patienceMs); });
    try {
        return await Promise.race([first, late]);
    } catch {
        // Any of the two; when none answers, the first one says why
        return await Promise.any([first, backup()]).catch(() => first);
    } finally {
        clearTimeout(timer);
    }
}

interface MemoEntry {
    value: unknown;
    expires: number;
    pending?: Promise<unknown>;
    /** Still useful after it expires (see staleOnError) */
    keep: boolean;
}

/** Tiny in-memory TTL cache for expensive server-side aggregations. */
const memo = new Map<string, MemoEntry>();
const MEMO_MAX = 500;

/** Keep the cache bounded: coordinates and searches make endless keys. The first to expire go first. */
function prune() {
    const now = Date.now();
    for (const [key, entry] of memo) if (!entry.keep && !entry.pending && entry.expires <= now) memo.delete(key);
    if (memo.size <= MEMO_MAX) return;
    const idle = [...memo].filter(([, entry]) => !entry.pending).sort((a, b) => a[1].expires - b[1].expires);
    for (const [key] of idle.slice(0, memo.size - MEMO_MAX * 0.8)) memo.delete(key);
}

interface CacheOptions {
    /** Answer with the last value when a refresh fails (default). Off for data that misleads once it's old */
    staleOnError?: boolean;
}

/**
 * `ttlMs` can depend on the value (an incomplete one lasts less), and `load`
 * gets the previous value, to decide whether the new one is worth keeping.
 */
export async function cached<T>(
    key: string,
    ttlMs: number | ((value: T) => number),
    load: (previous?: T) => Promise<T>,
    { staleOnError = true }: CacheOptions = {},
): Promise<T> {
    const hit = memo.get(key);
    if (hit && hit.expires > Date.now()) return hit.value as T;
    if (hit?.pending) return hit.pending as Promise<T>;

    const pending = load(hit?.value as T | undefined)
        .then((value) => {
            memo.set(key, { value, expires: Date.now() + (typeof ttlMs === 'function' ? ttlMs(value) : ttlMs), keep: staleOnError });
            prune();
            return value;
        })
        .catch((err) => {
            if (hit && staleOnError) {
                memo.set(key, { value: hit.value, expires: Date.now() + 60000, keep: true });
                return hit.value as T;
            }
            memo.delete(key);
            throw err;
        });
    memo.set(key, { value: hit?.value, expires: hit?.expires ?? 0, pending, keep: staleOnError });
    return pending;
}
