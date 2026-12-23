'use client';

import { useCallback, useState, useSyncExternalStore } from 'react';
import { pushSubscription, pushSupport } from '@/lib/pwa';

const noopSubscribe = () => () => undefined;

/** Notifications with TransMi closed: whether this phone can get them, and asking for them. */
export function usePush() {
    const support = useSyncExternalStore(noopSubscribe, pushSupport, () => 'unsupported' as const);
    const [permission, setPermission] = useState<NotificationPermission | null>(() => (typeof Notification === 'undefined' ? null : Notification.permission));

    /** From a tap: asks for permission if needed, and subscribes. False when the answer was no. */
    const allow = useCallback(async (): Promise<boolean> => {
        if (support !== 'ok') return false;
        const result = Notification.permission === 'default' ? await Notification.requestPermission().catch(() => 'denied' as const) : Notification.permission;
        setPermission(result);
        if (result !== 'granted') return false;
        // Subscribing inside the tap keeps iPhone happy; whoever needs the subscription asks for it again
        await pushSubscription().catch(() => undefined);
        return true;
    }, [support]);

    return { support, permission, denied: support === 'ok' && permission === 'denied', allow };
}
