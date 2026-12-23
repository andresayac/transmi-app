'use client';

import { ChevronRight, Clock3, Footprints, Repeat, TriangleAlert } from 'lucide-react';
import type { Itinerary } from '@/types/transit';
import SegmentBar from '@/components/transit/SegmentBar';
import { formatDistance } from '@/lib/geo';
import NextDepartureHint from './NextDepartureHint';
import { useClock } from '@/hooks/useClock';
import { leavesIn, pesos, TAG_LABELS, transferCount, transferText, tripTimes } from './utils';
import { cn } from '@/lib/utils';

const SOON_MIN = 45;

interface ItineraryCardProps {
    itinerary: Itinerary;
    /** Wall-clock departure (now or scheduled) */
    departAt: Date | null;
    live: boolean;
    onSelect: () => void;
    /** Computers: pointing at the card shows it on the map beside the list */
    onPreview?: () => void;
    /** It's the one on that map */
    onMap?: boolean;
}

export default function ItineraryCard({ itinerary, departAt, live, onSelect, onPreview, onMap = false }: ItineraryCardProps) {
    const firstRide = itinerary.legs.find((l) => l.mode === 'TRANSIT');
    const detoured = [...new Set(itinerary.legs.filter((l) => l.detour).map((l) => l.line!.code))];
    const transfers = transferCount(itinerary);
    const times = tripTimes(itinerary, departAt);
    const wait = leavesIn(itinerary, useClock());
    const gone = live && wait !== null && wait < -1;
    // For a trip that starts in hours, the bus that comes now says nothing
    const soon = live && !gone && (wait === null || wait < SOON_MIN);
    const last = [...new Set(itinerary.legs.filter((l) => l.lastBus).map((l) => l.line!.code))];

    return (
        <button
            type="button"
            onClick={onSelect}
            onMouseEnter={onPreview}
            onFocus={onPreview}
            aria-current={onMap || undefined}
            className={cn('route-card w-full text-left rounded-2xl border border-border bg-card p-4 hover:border-foreground/30 focus-visible:border-foreground', onMap && 'border-foreground hover:border-foreground')}
            aria-label={`Opción de ${itinerary.durationMin} minutos${times ? `, sales ${times.departs} y llegas ${times.arrives}` : ''}, ${transferText(transfers)}`}
        >
            <div className="flex items-start justify-between gap-3">
                <div>
                    <p className="font-signage tabular text-34 font-bold leading-none text-foreground">
                        {itinerary.durationMin}<span className="text-20 font-semibold ml-1">min</span>
                    </p>
                    {times && (
                        <p className={cn('mt-1.5 text-14 tabular', gone && 'line-through opacity-60')}>
                            {times.departs} → <span className="font-semibold">{times.arrives}</span>
                        </p>
                    )}
                    {gone ? (
                        <p className="mt-0.5 text-13 text-muted-foreground">Ya salió: actualiza las opciones</p>
                    ) : soon && wait !== null && wait >= 5 && (
                        <p className="mt-0.5 text-13 text-muted-foreground">Sales en {wait} min</p>
                    )}
                </div>
                <div className="flex flex-wrap justify-end gap-1.5 max-w-[55%]">
                    {itinerary.tags.map((t) => (
                        <span key={t} className={cn('px-2 py-0.5 rounded-full text-11 font-semibold', t === 'fastest' || t === 'latest' ? 'bg-foreground text-background' : 'bg-secondary text-foreground')}>
                            {TAG_LABELS[t]}
                        </span>
                    ))}
                </div>
            </div>

            <SegmentBar legs={itinerary.legs} className="mt-3" />

            <div className="mt-3 flex items-center gap-4 text-13 text-muted-foreground">
                <span className="inline-flex items-center gap-1.5"><Footprints className="w-3.5 h-3.5" />{formatDistance(itinerary.walkMeters)}</span>
                <span className="inline-flex items-center gap-1.5"><Repeat className="w-3.5 h-3.5" />{transferText(transfers)}</span>
                {itinerary.fare && <span className="tabular" aria-label={`Pasaje: ${pesos(itinerary.fare)}`}>{pesos(itinerary.fare)}</span>}
                <ChevronRight className="w-4 h-4 ml-auto" />
            </div>

            {detoured.length > 0 && (
                <p className="mt-2.5 flex items-center gap-1.5 text-13 font-medium text-warning">
                    <TriangleAlert className="w-3.5 h-3.5 shrink-0" /> Desvío en la {detoured.join(' y la ')}
                </p>
            )}

            {last.length > 0 && (
                <p className="mt-2.5 flex items-center gap-1.5 text-13 font-medium text-warning">
                    <Clock3 className="w-3.5 h-3.5 shrink-0" /> {last.join(' y ')}: de los últimos buses de hoy
                </p>
            )}

            {soon && firstRide && <NextDepartureHint leg={firstRide} className="mt-2.5" />}
        </button>
    );
}

/** An option much like the one above it: only what changes. */
export function ItineraryLine({ itinerary, departAt, onSelect, onPreview, onMap = false }: Omit<ItineraryCardProps, 'live'>) {
    const times = tripTimes(itinerary, departAt);
    return (
        <button
            type="button"
            onClick={onSelect}
            onMouseEnter={onPreview}
            onFocus={onPreview}
            aria-current={onMap || undefined}
            aria-label={`Opción de ${itinerary.durationMin} minutos${times ? `, sales ${times.departs} y llegas ${times.arrives}` : ''}, ${transferText(transferCount(itinerary))}`}
            className={cn('route-card w-full rounded-xl px-3 py-2.5 text-left hover:bg-accent focus-visible:bg-accent', onMap && 'bg-accent')}
        >
            <span className="flex items-baseline justify-between gap-3 text-14 tabular">
                <span>{times && <>{times.departs} → <span className="font-semibold">{times.arrives}</span></>}</span>
                <span className="text-13 text-muted-foreground">{itinerary.durationMin} min</span>
            </span>
            <SegmentBar legs={itinerary.legs} className="mt-1.5 h-6" />
        </button>
    );
}

export function ItineraryCardSkeleton() {
    return (
        <div className="rounded-2xl border border-border bg-card p-4">
            <div className="h-8 w-24 rounded skeleton" />
            <div className="mt-2 h-3 w-32 rounded skeleton" />
            <div className="mt-3 h-7 w-full rounded-md skeleton" />
            <div className="mt-3 h-3 w-40 rounded skeleton" />
        </div>
    );
}
