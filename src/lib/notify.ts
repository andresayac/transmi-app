'use client';

/** The phone and the server can give the same trip alert seconds apart: the second one replaces the first without ringing */
const ECHO_MS = 20 * 1000;

interface Shown {
    title: string;
    tag: string;
    data?: { at?: number } | null;
}

/** `shown`: the notifications on screen with the same tag. The service worker asks itself the same (see service-worker.js). */
export const isEcho = (shown: Shown[], title: string, now: number) => shown.some((n) => n.tag.startsWith('trip-') && n.title === title && now - (n.data?.at ?? 0) < ECHO_MS);

/** The tag matches the server's push for the same alert (see lib/tripAlerts.ts), so only one shows. */
export async function notify(title: string, body: string, tag: string, url = '/viaje') {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const at = Date.now();
    // Without "renotify", one that nobody dismissed (from another trip, even) makes the new one come in silence
    const options = (renotify: boolean) => ({ body, tag, renotify, icon: '/icon-192.png', badge: '/badge-96.png', data: { url, at } }) as NotificationOptions;
    try {
        const reg = await navigator.serviceWorker?.getRegistration();
        if (reg) {
            const shown = await reg.getNotifications({ tag }).catch(() => []);
            await reg.showNotification(title, options(!isEcho(shown, title, at)));
            return;
        }
    } catch { /* fall back below */ }
    try {
        new Notification(title, options(true));
    } catch { /* Android Chrome only allows SW notifications */ }
}
