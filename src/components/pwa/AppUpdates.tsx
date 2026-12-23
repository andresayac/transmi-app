'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { RefreshCw, X } from 'lucide-react';
import { useAppStore } from '@/stores/app';

const CHECK_EVERY_MS = 30 * 60 * 1000;
const ANSWER_MS = 2000;

/** Where nobody is in the middle of something. */
const SHOWN_ON = ['/', '/favoritos', '/ajustes'];

/** Which build a worker belongs to; null if it's one from before workers could tell. */
function buildOf(worker: ServiceWorker): Promise<string | null> {
    return new Promise((resolve) => {
        const { port1, port2 } = new MessageChannel();
        const timer = setTimeout(() => resolve(null), ANSWER_MS);
        port1.onmessage = (e) => {
            clearTimeout(timer);
            resolve(String(e.data));
        };
        worker.postMessage({ type: 'build' }, [port2]);
    });
}

/**
 * Registers the service worker and tells when there's a new version. Screens
 * open from the copies saved on the phone, so a new version waits until the
 * rider accepts it here or closes TransMi.
 */
export default function AppUpdates() {
    const pathname = usePathname();
    const onTrip = useAppStore((s) => s.activeTrip !== null);
    const [ready, setReady] = useState(false);
    const waiting = useRef<ServiceWorker | null>(null);
    const reloading = useRef(false);

    useEffect(() => {
        if (!('serviceWorker' in navigator)) return;
        const { serviceWorker } = navigator;
        // In development it would serve old bundles
        if (process.env.NODE_ENV !== 'production') {
            serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister())).catch(() => undefined);
            return;
        }

        let registration: ServiceWorkerRegistration | null = null;
        let checkedAt = Date.now();

        /** A worker installed and waiting: this same version just takes over; a newer one is offered. */
        const consider = async (worker: ServiceWorker | null) => {
            if (!worker || !serviceWorker.controller) return;
            if (await buildOf(worker) === process.env.APP_BUILD) worker.postMessage({ type: 'activate' });
            else {
                waiting.current = worker;
                setReady(true);
            }
        };

        const watch = () => {
            const worker = registration?.installing;
            worker?.addEventListener('statechange', () => { if (worker.state === 'installed') void consider(worker); });
        };

        serviceWorker.register('/sw.js').then((reg) => {
            registration = reg;
            reg.addEventListener('updatefound', watch);
            watch();
            void consider(reg.waiting);
        }).catch(() => undefined); // works without it, only not offline

        const onController = async () => {
            if (reloading.current) return window.location.reload();
            // Another tab took the new version: this one is the old one now
            const { controller } = serviceWorker;
            if (controller && await buildOf(controller) !== process.env.APP_BUILD) setReady(true);
        };
        const onVisible = () => {
            if (document.hidden || Date.now() - checkedAt < CHECK_EVERY_MS) return;
            checkedAt = Date.now();
            registration?.update().catch(() => undefined);
        };
        serviceWorker.addEventListener('controllerchange', onController);
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            registration?.removeEventListener('updatefound', watch);
            serviceWorker.removeEventListener('controllerchange', onController);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, []);

    const update = useCallback(() => {
        const worker = waiting.current;
        if (worker?.state !== 'installed') return window.location.reload();
        reloading.current = true; // on "controllerchange", once the new worker answers
        worker.postMessage({ type: 'activate' });
    }, []);

    if (!ready || onTrip || !SHOWN_ON.includes(pathname)) return null;

    return (
        <div role="status" className="fixed inset-x-0 z-40 px-4 lg:left-[var(--rail)]" style={{ bottom: 'calc(var(--bottom-nav-height) + env(safe-area-inset-bottom) + 12px)' }}>
            <div className="mx-auto flex max-w-md items-center gap-2 rounded-2xl bg-foreground p-2 pl-4 text-background shadow-2xl animate-slide-up">
                <p className="min-w-0 flex-1 text-14 font-semibold leading-snug">Hay una versión nueva de TransMi</p>
                <button type="button" onClick={update} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-background px-3.5 text-14 font-semibold text-foreground active:scale-95 transition">
                    <RefreshCw className="h-4 w-4" /> Actualizar
                </button>
                <button type="button" onClick={() => setReady(false)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl active:scale-95" aria-label="Más tarde">
                    <X className="h-4 w-4" />
                </button>
            </div>
        </div>
    );
}
