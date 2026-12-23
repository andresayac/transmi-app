'use client';

import { useSyncExternalStore } from 'react';
import { currentDevice, isStandalone, type Device } from '@/lib/pwa';

interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
    interface Window {
        /** The browser's offer to install, kept by installBootScript */
        __installOffer?: BeforeInstallPromptEvent | null;
        __installed?: boolean;
    }
}

const CHANGED = 'transmi:install';

/** Inline script for <head>: the browser may offer to install before React is ready, and it only does it once. */
export const installBootScript = `(function(){var w=window,t=function(){w.dispatchEvent(new Event('${CHANGED}'))};w.addEventListener('beforeinstallprompt',function(e){e.preventDefault();w.__installOffer=e;t()});w.addEventListener('appinstalled',function(){w.__installOffer=null;w.__installed=true;t()})})();`;

/**
 * - "installed": running as an app, or just installed
 * - "offer": the browser can install it right now with one tap
 * - "steps": it takes a couple of taps in the browser's menu, or another browser
 */
export type InstallState = 'installed' | 'offer' | 'steps';

function subscribe(onChange: () => void) {
    window.addEventListener(CHANGED, onChange);
    return () => window.removeEventListener(CHANGED, onChange);
}

const read = (): InstallState => (isStandalone() || window.__installed ? 'installed' : window.__installOffer ? 'offer' : 'steps');

let device: Device | undefined;

/** How TransMi can be installed here. `state` is null until the page is in the browser. */
export function useInstall() {
    const state = useSyncExternalStore(subscribe, read, () => null);
    const here = useSyncExternalStore(subscribe, () => (device ??= currentDevice()), () => null);

    /** From a tap. Resolves to whether the person accepted. */
    const install = async (): Promise<boolean> => {
        const offer = window.__installOffer;
        if (!offer) return false;
        window.__installOffer = null; // it only works once
        await offer.prompt();
        const { outcome } = await offer.userChoice.catch(() => ({ outcome: 'dismissed' as const }));
        window.dispatchEvent(new Event(CHANGED));
        return outcome === 'accepted';
    };

    return { state, device: here, install };
}
