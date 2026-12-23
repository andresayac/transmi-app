import { TriangleAlert } from 'lucide-react';
import { reportedAt } from '@/lib/detours';
import type { Detour } from '@/types/transit';

/** What a route's detours mean for whoever is about to take it. */
export default function DetourNotice({ detours }: { detours: Detour[] }) {
    if (!detours.length) return null;
    return (
        <section aria-label="Desvíos" className="flex gap-3 rounded-2xl border border-warning/50 p-4">
            <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden />
            <div className="min-w-0 space-y-2">
                {detours.map((detour) => (
                    <p key={detour.id} className="text-14 leading-snug">
                        <b className="font-semibold">Desvío entre {detour.from} y {detour.to}</b>
                        <span className="block text-13 text-muted-foreground">Reportado {reportedAt(detour.since)}</span>
                    </p>
                ))}
                <p className="text-13 leading-snug text-muted-foreground">Los buses pueden no parar en ese tramo. Si vas a una de esas paradas, bájate antes o después.</p>
            </div>
        </section>
    );
}
