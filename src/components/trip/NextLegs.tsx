import { Footprints } from 'lucide-react';
import { stopLabel } from '@/components/plan/utils';
import RouteBadge from '@/components/transit/RouteBadge';
import type { PlanLeg } from '@/types/transit';

/** What comes after the leg under way. */
export default function NextLegs({ legs }: { legs: PlanLeg[] }) {
    if (!legs.length) return null;
    return (
        <div className="mt-6">
            <h2 className="text-13 font-semibold text-muted-foreground mb-1">Después</h2>
            <ol>
                {legs.map((l, i) => (
                    <li key={i} className="flex items-center gap-3 py-2.5 border-b border-border last:border-0">
                        {l.mode === 'TRANSIT' && l.line ? (
                            <RouteBadge code={l.line.code} color={l.line.color} size="sm" />
                        ) : (
                            <span className="w-9 flex justify-center"><Footprints className="w-4 h-4 text-muted-foreground" /></span>
                        )}
                        <span className="flex-1 min-w-0 truncate text-14">
                            {l.mode === 'TRANSIT' ? `Hasta ${stopLabel(l.to.name).station}` : `Camina hasta ${i === legs.length - 1 ? 'tu destino' : stopLabel(l.to.name).station}`}
                        </span>
                        <span className="text-13 text-muted-foreground tabular">{l.durationMin} min</span>
                    </li>
                ))}
            </ol>
        </div>
    );
}
