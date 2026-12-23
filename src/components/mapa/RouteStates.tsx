import Link from 'next/link';
import { Loader2 } from 'lucide-react';

/** The map without buses because they couldn't be read, not because there are none. */
export function LiveProblem() {
    return (
        <p role="status" className="mb-3 rounded-xl bg-secondary px-3.5 py-2.5 text-13 leading-snug">
            TransMilenio no está entregando la posición de los buses. Puede haber buses aunque no los veas: seguimos intentando.
        </p>
    );
}

export function LoadingPill({ text }: { text: string }) {
    return (
        <div className="absolute left-1/2 -translate-x-1/2 z-40 glass rounded-full px-4 h-10 flex items-center gap-2 shadow-lg" style={{ top: 'calc(env(safe-area-inset-top, 0px) + 66px)' }} role="status">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-13 font-medium">{text}</span>
        </div>
    );
}

export function DiagramSkeleton() {
    return (
        <div className="space-y-3 pt-2" aria-hidden>
            {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4">
                    <div className="w-4 h-4 rounded-full bg-secondary animate-pulse ml-3.5" />
                    <div className="h-4 rounded bg-secondary animate-pulse" style={{ width: `${50 + ((i * 17) % 35)}%` }} />
                </div>
            ))}
        </div>
    );
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
    return (
        <div className="rounded-2xl bg-secondary p-4">
            <p className="text-14 font-semibold">No pudimos cargar la ruta</p>
            <p className="text-13 text-muted-foreground mt-0.5">Revisa tu conexión e inténtalo de nuevo. Si sigue fallando, búscala otra vez desde Explorar.</p>
            <div className="mt-3 flex gap-2">
                <button onClick={onRetry} className="h-10 px-4 rounded-full bg-foreground text-background text-14 font-semibold">Reintentar</button>
                <Link href="/explorar" className="h-10 px-4 rounded-full border border-border flex items-center text-14 font-semibold">Ir a Explorar</Link>
            </div>
        </div>
    );
}
