'use client';

import { useState } from 'react';
import { ChevronDown, Clock3, RefreshCw } from 'lucide-react';
import type { Itinerary } from '@/types/transit';
import { atClock, bogotaNow, formatTime, whenText } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import ItineraryCard, { ItineraryLine } from './ItineraryCard';
import { type Departure, groupOptions, laterThan, type OptionGroup } from './utils';

interface PlanOptionsProps {
    itineraries: Itinerary[];
    departure: Departure;
    /** The moment that was asked about, as a Bogotá wall-clock date */
    asked: Date | null;
    onOpen: (id: string) => void;
    /** Computers: the one the map beside the list shows */
    onMapId: string | null;
    onPreview: (id: string) => void;
    onDeparture: (departure: Departure) => void;
    onRefresh: () => void;
}

/** If the first trip leaves this much later than asked, there's no service at that hour */
const NO_SERVICE_MIN = 60;

/** What the rider should know before the options: that none gets there in time, or that service starts tomorrow. */
function noticeFor(itineraries: Itinerary[], departure: Departure, asked: Date | null): string | null {
    const leaves = Math.min(...itineraries.map((it) => it.departsAt ?? Infinity)), arrives = Math.min(...itineraries.map((it) => it.arrivesAt ?? Infinity));
    if (!asked || !Number.isFinite(leaves) || !Number.isFinite(arrives)) return null;
    if (departure.mode === 'by') {
        if (bogotaNow(new Date(arrives)) <= asked) return null;
        return `No hay cómo llegar ${atClock(formatTime(asked))}. Esto es lo más pronto que llegas.`;
    }
    const first = bogotaNow(new Date(leaves));
    return first.getTime() - asked.getTime() > NO_SERVICE_MIN * 60000 ? `A esa hora no hay servicio. El primer viaje sale ${whenText(first, asked)}.` : null;
}

function Group({ group: { first, more }, card }: { group: OptionGroup; card: (it: Itinerary) => Omit<React.ComponentProps<typeof ItineraryCard>, 'live'> & { live: boolean } }) {
    const [open, setOpen] = useState(false);
    const code = first.legs.find((leg) => leg.mode === 'TRANSIT')?.line?.code;
    return (
        <div>
            <ItineraryCard {...card(first)} />
            {more.length > 0 && (
                <>
                    <button
                        type="button"
                        onClick={() => setOpen((v) => !v)}
                        aria-expanded={open}
                        className="flex w-full items-center gap-1 px-4 py-2 text-13 font-semibold text-muted-foreground hover:text-foreground"
                    >
                        {more.length === 1 ? '1 opción más' : `${more.length} opciones más`} que {more.length === 1 ? 'empieza' : 'empiezan'} con {code ? `el ${code}` : 'esa caminata'}
                        <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />
                    </button>
                    {open && (
                        <ul className="ml-4 space-y-1 border-l-2 border-border pl-1.5">
                            {more.map((it) => <li key={it.id}><ItineraryLine {...card(it)} /></li>)}
                        </ul>
                    )}
                </>
            )}
        </div>
    );
}

/** The options of a plan, the ones that start the same way together. */
export default function PlanOptions({ itineraries, departure, asked, onOpen, onMapId, onPreview, onDeparture, onRefresh }: PlanOptionsProps) {
    const notice = noticeFor(itineraries, departure, asked);
    const later = departure.mode === 'by' ? null : laterThan(itineraries);
    const card = (it: Itinerary) => ({
        itinerary: it,
        departAt: departure.mode === 'by' ? null : asked,
        live: departure.mode === 'now',
        onSelect: () => onOpen(it.id),
        onPreview: () => onPreview(it.id),
        onMap: onMapId === it.id,
    });
    return (
        <>
            {notice && (
                <p className="flex items-start gap-2 rounded-2xl bg-secondary px-4 py-3 text-14 font-medium">
                    <Clock3 className="mt-0.5 h-4 w-4 shrink-0" /> {notice}
                </p>
            )}
            <div className="flex items-center justify-between">
                <p className="text-13 text-muted-foreground">
                    {itineraries.length === 1 ? '1 opción' : `${itineraries.length} opciones`}
                    {departure.mode === 'by' && !notice && asked && ` para llegar antes de ${atClock(formatTime(asked)).slice(2)}`}
                </p>
                <button type="button" onClick={onRefresh} className="inline-flex items-center gap-1.5 text-13 font-semibold text-foreground" aria-label="Actualizar opciones">
                    <RefreshCw className="w-3.5 h-3.5" /> Actualizar
                </button>
            </div>
            {groupOptions(itineraries).map((group) => <Group key={group.first.id} group={group} card={card} />)}
            {later && (
                <button type="button" onClick={() => onDeparture(later)} className="h-11 w-full rounded-full bg-secondary text-14 font-semibold active:scale-[0.99]">
                    Ver salidas más tarde
                </button>
            )}
        </>
    );
}
