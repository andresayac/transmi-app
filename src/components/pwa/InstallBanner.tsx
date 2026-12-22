'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Download, X } from 'lucide-react';
import { useInstall } from '@/hooks/useInstall';

const DISMISS_KEY = 'transmi-install-dismissed';
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

function recentlyDismissed() {
    try {
        const at = Number(localStorage.getItem(DISMISS_KEY));
        return Number.isFinite(at) && Date.now() - at < SNOOZE_MS;
    } catch {
        return false;
    }
}

/**
 * "Ten TransMi a un toque", on phones: one tap where the browser can install it,
 * and the steps where it can't (iPhone). Computers have it in Ajustes.
 */
export default function InstallBanner() {
    const { state, device, install } = useInstall();
    const [hidden, setHidden] = useState(false);

    // Until the browser answers there's nothing to say, and then the snooze can be read
    if (hidden || !device || device.os === 'desktop' || state === 'installed' || recentlyDismissed()) return null;
    const oneTap = state === 'offer';
    // Browsers that make the offer don't when TransMi is already on the phone
    if (!oneTap && 'onbeforeinstallprompt' in window) return null;

    const dismiss = () => {
        try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* private mode */ }
        setHidden(true);
    };

    const start = async () => {
        if (!(await install())) dismiss();
    };

    const action = 'mt-3 h-11 px-5 rounded-full bg-foreground text-background text-14 font-semibold inline-flex items-center gap-2 active:scale-95 transition';

    return (
        <section aria-label="Instalar TransMi" className="relative rounded-2xl bg-secondary p-4 pr-12">
            <button type="button" onClick={dismiss} className="absolute right-1.5 top-1.5 w-11 h-11 rounded-full flex items-center justify-center hover:bg-accent" aria-label="Ahora no">
                <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- the same small icon the phone will show */}
                <img src="/icon-192.png" alt="" width={48} height={48} className="w-12 h-12 shrink-0" />
                <div className="min-w-0">
                    <p className="font-signage text-20 font-bold leading-tight">Ten TransMi a un toque</p>
                    <p className="text-13 text-muted-foreground leading-snug">Con su ícono, a pantalla completa y abre aunque no tengas señal.</p>
                </div>
            </div>
            {oneTap ? (
                <button type="button" onClick={start} className={action}>
                    <Download className="w-4 h-4" /> Instalar
                </button>
            ) : (
                <Link href="/instalar" className={action}>
                    <Download className="w-4 h-4" /> Ver cómo instalarla
                </Link>
            )}
        </section>
    );
}
