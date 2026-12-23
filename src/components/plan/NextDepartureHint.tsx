'use client';

import { useLiveData } from '@/hooks/useLiveData';
import type { ArrivalsResponse, PlanLeg } from '@/types/transit';
import { cn } from '@/lib/utils';
import { nextArrivalFor } from '@/lib/direction';
import { stopLabel } from './utils';

/** "Próximos B13: 4 y 11 min" for a ride, from the live arrivals at the stop where it starts. */
export default function NextDepartureHint({ leg, className }: { leg: PlanLeg; className?: string }) {
    const code = leg.line?.code;
    const { data } = useLiveData<ArrivalsResponse>(
        code && leg.from.code ? `/api/llegadas?paradero=${encodeURIComponent(leg.from.code)}` : null, 30000, { live: true },
    );
    const next = data && code ? nextArrivalFor(data.arrivals, code, leg.line!.longName || leg.line!.name, stopLabel(leg.from.name).station) : null;
    if (!next || next.minutes === null) return null;
    const after = next.following !== undefined && next.following > next.minutes ? next.following : null;

    return (
        <span className={cn('inline-flex items-center gap-1.5 text-13 font-medium text-foreground', className)}>
            <span className="live-dot" />
            {next.minutes === 0
                ? `${code} está llegando${after ? `, el siguiente en ${after} min` : ''}`
                : after ? `Próximos ${code}: ${next.minutes} y ${after} min` : `Próximo ${code}: ${next.minutes} min`}
        </span>
    );
}
