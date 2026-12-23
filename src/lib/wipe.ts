import { useAppStore } from '@/stores/app';
import { api } from './api';

const quietly = (request: Promise<unknown>) => void request.catch(() => undefined);

/**
 * "Borrar todo de este teléfono": what's saved here, and what TransMi's server
 * was watching for it. Without signal, the server forgets by itself: a trip
 * after hours, a shared link after 3 days. Then TransMi opens as if new.
 */
export async function wipePhone(): Promise<void> {
    const { activeTrip, busAlerts, cancelBusAlert } = useAppStore.getState();
    busAlerts.forEach((alert) => cancelBusAlert(alert.id));
    if (activeTrip?.share) {
        const { id, key } = activeTrip.share;
        quietly(api(`/api/sigue/${id}`, { method: 'PUT', body: { key, leg: 0, bus: null, eta: null, ended: true }, keepalive: true }));
    }
    if (activeTrip?.alerts) {
        const { id, key } = activeTrip.alerts;
        quietly(api(`/api/avisos/${id}`, { method: 'PUT', body: { key, leg: 0, bus: null, visible: true, fired: [], alarmStops: 1, ended: true }, keepalive: true }));
    }

    const push = await navigator.serviceWorker?.getRegistration().then((reg) => reg?.pushManager?.getSubscription()).catch(() => null);
    await push?.unsubscribe().catch(() => false);
    // Their saved routes, and what they looked for near them
    const names = await globalThis.caches?.keys().catch(() => []) ?? [];
    await Promise.all(names.filter((name) => /^transmi-(data|saved)-/.test(name)).map((name) => caches.delete(name)));

    sessionStorage.clear();
    localStorage.clear();
    window.location.replace('/');
}
