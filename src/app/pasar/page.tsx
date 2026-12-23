'use client';

import { useSyncExternalStore } from 'react';
import AppHeader from '@/components/layout/AppHeader';
import ReceiveData from '@/components/pasar/ReceiveData';
import SendData from '@/components/pasar/SendData';
import { parseCode } from '@/lib/transfer';
import { useHydrated } from '@/stores/app';

/** Scanning opens this page, or moves to it if it was already open */
const subscribe = (onChange: () => void) => {
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
};

/** /pasar: both ends of moving to another phone. /pasar#CODE, from the QR, is the new one. */
export default function PasarPage() {
    const hydrated = useHydrated();
    const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '');
    const scanned = hash ? parseCode(hash) : null;

    return (
        <div className="safe-bottom">
            <AppHeader title="Pasar a otro teléfono" back="/ajustes" width="narrow" />
            <main className="space-y-10 px-4 pt-5 lg:mx-auto lg:max-w-3xl lg:px-8 lg:pt-0">
                {!hydrated ? (
                    <div className="skeleton h-64 rounded-2xl" />
                ) : scanned ? (
                    <ReceiveData key={scanned} scanned={scanned} />
                ) : (
                    <>
                        <SendData />
                        <ReceiveData scanned={null} />
                    </>
                )}
            </main>
        </div>
    );
}
