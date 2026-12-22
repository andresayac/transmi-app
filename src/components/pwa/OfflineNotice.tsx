'use client';

import { usePathname } from 'next/navigation';
import { WifiOff } from 'lucide-react';
import { useOnline } from '@/hooks/useOnline';

/** "Sin conexión", on every screen while it lasts: what's shown may be from a while ago. */
export default function OfflineNotice() {
    const online = useOnline();
    const pathname = usePathname();
    // That page is the same message, in full
    const shown = !online && pathname !== '/offline';

    return (
        <div role="status" className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+10px)] z-[70] flex justify-center pointer-events-none lg:left-[var(--rail)]">
            {shown && (
                <p className="inline-flex h-9 items-center gap-2 rounded-full bg-foreground px-4 text-13 font-semibold text-background shadow-lg animate-fade-in">
                    <WifiOff className="h-4 w-4" aria-hidden /> Sin conexión
                </p>
            )}
        </div>
    );
}
