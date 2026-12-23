'use client';

import { useRouter } from 'next/navigation';
import { comparisonHref, useCompareStore } from '@/stores/compare';

/** The routes marked with + so far, over the navigation bar, and the button that draws them together on the map. */
export default function CompareTray() {
    const router = useRouter();
    const routes = useCompareStore((s) => s.routes);
    const clear = useCompareStore((s) => s.clear);
    if (!routes.length) return null;

    return (
        <>
            {/* Room for it under the last row of the list */}
            <div className="h-20" aria-hidden />
            <div className="fixed left-0 right-0 z-40 px-4 lg:left-[var(--rail)]" style={{ bottom: 'calc(var(--bottom-nav-height) + env(safe-area-inset-bottom) + 12px)' }}>
                <div className="mx-auto flex max-w-lg items-center gap-2 rounded-2xl bg-foreground p-2 pl-4 text-background shadow-2xl" role="region" aria-label="Comparar rutas">
                    <div className="flex -space-x-1.5" aria-hidden>
                        {routes.slice(0, 5).map((r) => <span key={r.id} className="h-5 w-5 rounded-full ring-2 ring-foreground" style={{ backgroundColor: r.color }} />)}
                    </div>
                    <span className="flex-1 text-14 font-semibold">{routes.length} {routes.length === 1 ? 'ruta' : 'rutas'} para comparar</span>
                    <button type="button" onClick={clear} className="h-9 rounded-xl px-3 text-13 font-medium opacity-70 hover:opacity-100">Limpiar</button>
                    <button type="button" onClick={() => router.push(comparisonHref(routes))} className="h-9 rounded-xl bg-background px-4 text-14 font-bold text-foreground transition active:scale-95">Ver en el mapa</button>
                </div>
            </div>
        </>
    );
}
