/* TransMi's service worker, served at /sw.js (see app/sw.js/route.ts, which fills in the build).
 *
 * - The screens that work without internet (SHELL) are saved with everything
 *   they load, and open from the phone: right away, with or without signal.
 *   A new build brings a new worker with its own copies, so a page never mixes
 *   with files from another build.
 * - Other pages come from the network; without it, the "Sin conexión" page.
 * - Build files: saved copy first (their names change with their content).
 * - Catalogs (stations, troncales, recharge points, fare, routes): saved copy
 *   first and refreshed behind; after a day, the network first.
 * - The rider's saved routes: kept apart, so no other catalog takes their place
 *   (see components/pwa/KeepRoutes.tsx).
 * - Everything live (buses, arrivals, plans, assistant): always the network.
 */
const BUILD = '__BUILD__';
const PAGES = `transmi-pages-${BUILD}`;
const STATIC = `transmi-static-${BUILD}`;
const DATA = `transmi-data-${BUILD}`;
const SAVED = `transmi-saved-${BUILD}`;

const OFFLINE = '/offline';
/** Without these there's nothing to open: if they can't be saved, the previous worker stays */
const ESSENTIAL = [OFFLINE, '/', '/viaje'];
const SHELL = ['/planear', '/explorar', '/favoritos', '/ajustes'];

const CATALOG_API = /^\/api\/(rutas|stations|troncales|zonas|puntos|info|routes\/detail)$/;
const CATALOG_FRESH_MS = 24 * 60 * 60 * 1000;
/** Every route and every place asked for recharge points is one more entry */
const MAX_DATA = 80;

const ASSET = /\/_next\/static\/[^"'\\\s)<>]+/g;

// ─── Saving the screens ─────────────────────────────────

async function saveAsset(url) {
    const cache = await caches.open(STATIC);
    if (await cache.match(url)) return;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} ${response.status}`);
    await cache.put(url, response);
}

/** A page is saved only once everything it loads is: a page missing its scripts is worse than none. */
async function savePage(path) {
    const response = await fetch(path, { cache: 'reload' });
    if (!response.ok) throw new Error(`${path} ${response.status}`);
    // Old browsers' polyfills: this worker doesn't run there
    const html = (await response.clone().text()).replace(/<script[^>]*nomodule[^>]*>/gi, '');
    await Promise.all([...new Set(html.match(ASSET) || [])].map(saveAsset));
    await (await caches.open(PAGES)).put(path, response);
}

async function saveShell() {
    for (const path of ESSENTIAL) await savePage(path);
    // The phone asked to save data: the rest are saved by nobody, and come from the network
    if (self.navigator.connection && self.navigator.connection.saveData) return;
    for (const path of SHELL) await savePage(path).catch(() => undefined);
}

self.addEventListener('install', (event) => event.waitUntil(saveShell()));

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const current = [PAGES, STATIC, DATA, SAVED];
        const names = await caches.keys();
        await Promise.all(names.filter((name) => name.startsWith('transmi-') && !current.includes(name)).map((name) => caches.delete(name)));
        await self.clients.claim();
    })());
});

// ─── Answering ──────────────────────────────────────────

async function page(request) {
    const pages = await caches.open(PAGES);
    const { pathname, search } = new URL(request.url);
    // By path: the screens read their own query (?toLat=…)
    const saved = await pages.match(pathname);
    if (saved) return saved;
    try {
        return await fetch(request);
    } catch {
        // A redirect, so the address matches the page; it goes back when there's signal
        return Response.redirect(`${OFFLINE}?de=${encodeURIComponent(pathname + search)}`);
    }
}

async function buildFile(request) {
    const cache = await caches.open(STATIC);
    const saved = await cache.match(request);
    if (saved) return saved;
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
}

/** "no-store" answers are incomplete or about this minute: never saved. */
const savable = (response) => response.ok && !/no-store/i.test(response.headers.get('Cache-Control') || '');

/** Kept by its id: the address also has the name, and TransMilenio changes the names. */
function keptAs(address) {
    const url = new URL(address, self.location.origin);
    return url.pathname === '/api/routes/detail' ? `${url.origin}${url.pathname}?id=${url.searchParams.get('id')}` : url.href;
}

const ageOf = (response) => Date.now() - Date.parse(response.headers.get('Date') || '');

async function catalog(event) {
    const cache = await caches.open(DATA);
    const saved = await cache.match(event.request) || await (await caches.open(SAVED)).match(keptAs(event.request.url));
    const fresh = fetch(event.request).then(async (response) => {
        if (savable(response)) {
            await cache.put(event.request, response.clone());
            const keys = await cache.keys();
            await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_DATA)).map((key) => cache.delete(key)));
        }
        return response;
    });
    if (!saved) return fresh;
    if (ageOf(saved) < CATALOG_FRESH_MS) {
        event.waitUntil(fresh.catch(() => undefined));
        return saved;
    }
    return fresh.then((response) => (response.ok ? response : saved), () => saved);
}

/** The saved routes' answers, and only those: one that's no longer saved goes away. */
async function keep(urls, freshMs) {
    const cache = await caches.open(SAVED);
    const wanted = new Map(urls.map((url) => [keptAs(url), url]));
    for (const request of await cache.keys()) if (!wanted.has(request.url)) await cache.delete(request);
    // One by one: this can wait, what the rider is looking at can't
    for (const [name, url] of wanted) {
        const saved = await cache.match(name);
        if (saved && ageOf(saved) < freshMs) continue;
        const response = await fetch(url).catch(() => null);
        if (response && savable(response)) await cache.put(name, response);
    }
}

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    if (request.mode === 'navigate') event.respondWith(page(request));
    else if (url.pathname.startsWith('/_next/static/')) event.respondWith(buildFile(request));
    else if (CATALOG_API.test(url.pathname)) event.respondWith(catalog(event));
    // Anything else goes straight to the network
});

// ─── What the app asks (see AppUpdates.tsx and KeepRoutes.tsx, in components/pwa) ──

self.addEventListener('message', (event) => {
    const { type, urls, freshMs } = event.data || {};
    if (type === 'build' && event.ports[0]) event.ports[0].postMessage(BUILD);
    if (type === 'activate') self.skipWaiting();
    if (type === 'keep') event.waitUntil(keep(urls, freshMs));
});

// ─── Notifications ──────────────────────────────────────

// Alerts from TransMi's server while the app is closed (see lib/tripAlerts.ts and lib/busAlerts.ts)
self.addEventListener('push', (event) => {
    let data = {};
    try {
        data = event.data ? event.data.json() : {};
    } catch {
        data = { body: event.data ? event.data.text() : '' };
    }
    event.waitUntil(tell(data));
});

const ECHO_MS = 20 * 1000;

async function tell({ title = 'TransMi', body = '', tag = 'transmi', url = '/viaje' }) {
    const at = Date.now();
    // The phone may have given this same trip alert itself seconds ago (see lib/notify.ts): replace it without
    // ringing twice. Anything else rings, also over one that nobody dismissed
    const shown = await self.registration.getNotifications({ tag }).catch(() => []);
    const echo = tag.startsWith('trip-') && shown.some((n) => n.title === title && at - ((n.data && n.data.at) || 0) < ECHO_MS);
    await self.registration.showNotification(title, {
        body,
        icon: '/icon-192.png',
        badge: '/badge-96.png',
        tag,
        renotify: !echo,
        vibrate: [200, 100, 200, 100, 400],
        data: { url, at },
    });
}

/** Back to TransMi where it was left; opened again only when it's closed. */
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const target = (event.notification.data && event.notification.data.url) || '/viaje';
    event.waitUntil((async () => {
        const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        const at = (client) => new URL(client.url).pathname;
        const there = windows.find((client) => at(client) === target || at(client) + new URL(client.url).search === target);
        if (there) return there.focus();
        // Someone else's trip open in another tab isn't TransMi "where it was left"
        const open = windows.find((client) => !at(client).startsWith('/sigue'));
        if (open) {
            const moved = await open.navigate(target).catch(() => null);
            if (moved) return moved.focus();
        }
        return self.clients.openWindow(target);
    })());
});
