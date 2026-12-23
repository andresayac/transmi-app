'use client';

import { ArrowDownUp, X } from 'lucide-react';
import type { PlanPlace } from '@/types/transit';
import { cn } from '@/lib/utils';

function FieldButton({ label, place, placeholder, marker, onClick, onClear }: {
    label: string;
    place: PlanPlace | null;
    placeholder: string;
    marker: React.ReactNode;
    onClick: () => void;
    onClear?: () => void;
}) {
    return (
        <div className="flex items-center gap-3 min-h-[52px]">
            <span className="w-5 flex justify-center shrink-0">{marker}</span>
            <button type="button" onClick={onClick} className="flex-1 min-w-0 text-left py-1.5" aria-label={`${label}: ${place?.name || placeholder}`}>
                <span className="block text-12 text-muted-foreground">{label}</span>
                <span className={cn('block truncate text-16 font-semibold', place ? 'text-foreground' : 'text-muted-foreground')}>
                    {place?.name || placeholder}
                </span>
            </button>
            {place && onClear && (
                <button type="button" onClick={onClear} className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-accent" aria-label={`Borrar ${label.toLowerCase()}`}>
                    <X className="w-4 h-4" />
                </button>
            )}
        </div>
    );
}

interface TripFormProps {
    from: PlanPlace | null;
    to: PlanPlace | null;
    /** Waiting for the phone's position */
    locating: boolean;
    onEdit: (field: 'from' | 'to') => void;
    onSwap: () => void;
    onClearTo: () => void;
}

/** From here to there. */
export default function TripForm({ from, to, locating, onEdit, onSwap, onClearTo }: TripFormProps) {
    return (
        <div className="relative rounded-2xl border border-border bg-card px-3 py-1">
            <FieldButton
                label="Desde"
                place={from}
                placeholder={locating ? 'Buscando tu ubicación…' : 'Elige el punto de partida'}
                marker={<span className="w-3.5 h-3.5 rounded-full border-[3.5px] border-foreground bg-background" />}
                onClick={() => onEdit('from')}
            />
            <div className="ml-8 mr-12 border-t border-border" />
            <FieldButton
                label="Hasta"
                place={to}
                placeholder="Busca un lugar o estación"
                marker={<span className="w-3.5 h-3.5 rounded-[3px] bg-foreground" />}
                onClick={() => onEdit('to')}
                onClear={onClearTo}
            />
            <span aria-hidden className="absolute left-[21px] top-[38px] h-[30px] border-l-2 border-dotted border-muted-foreground/60" />
            <button
                type="button"
                onClick={onSwap}
                disabled={!from && !to}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-secondary flex items-center justify-center active:scale-95 disabled:opacity-40"
                aria-label="Intercambiar origen y destino"
            >
                <ArrowDownUp className="w-[18px] h-[18px]" />
            </button>
        </div>
    );
}
