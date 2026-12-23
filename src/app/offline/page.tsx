'use client';

import { useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bookmark, Compass, Navigation, RotateCw, WifiOff } from 'lucide-react';
import AppHeader from '@/components/layout/AppHeader';
import OfflineRoute, { routeAddress } from '@/components/ruta/OfflineRoute';
import { useAppStore, useHydrated } from '@/stores/app';

const CHECK_MS = 5000;

/** The page that was asked for (?de=…), only within TransMi. */
function wanted(): string {
    const url = new URL(new URLSearchParams(window.location.search).get('de') || '/', window.location.origin);
    return url.origin === window.location.origin && url.pathname !== '/offline' ? url.pathname + url.search : '/';
}

const retry = () => window.location.replace(wanted());

/** The address doesn't change while this page is open */
const never = () => () => undefined;

/** Where the service worker sends a page that needs internet when there isn't any. A route's opens from what the phone keeps. */
export default function OfflinePage() {
    const router = useRouter();
    const hydrated = useHydrated();
    const trip = useAppStore((s) => s.activeTrip);
    const asked = useSyncExternalStore(never, wanted, () => null);
    const route = asked ? routeAddress(asked) : null;

    // Opens what was asked for once TransMi answers. The phone saying "online" isn't enough: a Wi-Fi without internet says it too
    useEffect(() => {
        let leaving = false;
        const check = async () => {
            if (document.hidden) return;
            const answer = await fetch('/manifest.json', { method: 'HEAD', cache: 'no-store' }).catch(() => null);
            if (!answer?.ok || leaving) return;
            // Reading a route's hours: its page takes over without a blank screen or losing the place
            if (routeAddress(wanted())) router.replace(wanted(), { scroll: false });
            else retry();
        };
        const leave = () => { leaving = true; };
        const timer = setInterval(check, CHECK_MS);
        window.addEventListener('online', check);
        window.addEventListener('beforeunload', leave);
        return () => {
            leave();
            clearInterval(timer);
            window.removeEventListener('online', check);
            window.removeEventListener('beforeunload', leave);
        };
    }, [router]);

    const row = 'flex items-center gap-3 py-3.5 text-15 font-medium';

    const page = (
        <div className="safe-bottom">
            <AppHeader title="Sin conexión" width="narrow" />
            <main className="px-4 pt-8 lg:max-w-3xl lg:mx-auto lg:px-8">
                <WifiOff className="h-9 w-9" />
                <h2 className="mt-4 font-signage text-28 font-bold leading-tight">Esta pantalla necesita internet</h2>
                <p className="mt-1 text-15 text-muted-foreground">Se abre sola cuando vuelva la señal.</p>
                <button type="button" onClick={retry} className="mt-4 h-11 px-5 rounded-full bg-foreground text-background text-14 font-semibold inline-flex items-center gap-2 active:scale-95 transition">
                    <RotateCw className="h-4 w-4" /> Reintentar
                </button>

                <h3 className="mt-9 font-signage text-22 font-bold">Mientras tanto</h3>
                <div className="mt-1 divide-y divide-border">
                    {hydrated && trip && (
                        <Link href="/viaje" className={row}><Navigation className="h-5 w-5 shrink-0" /> Tu viaje a {trip.to.name}</Link>
                    )}
                    <Link href="/favoritos" className={row}><Bookmark className="h-5 w-5 shrink-0" /> Tus rutas guardadas, con horarios y paradas</Link>
                    <Link href="/explorar" className={row}><Compass className="h-5 w-5 shrink-0" /> Los horarios de las demás rutas</Link>
                </div>
            </main>
        </div>
    );
    return route ? <OfflineRoute {...route} missing={page} /> : page;
}
