'use client';

import { useState } from 'react';
import { MapPin, Trash2 } from 'lucide-react';
import PlacePicker from '@/components/places/PlacePicker';
import type { PlanPlace } from '@/types/transit';

interface Props {
    title: string;
    /** The name the rider gives it; home and work don't have one */
    label?: string;
    maxLabel?: number;
    place: PlanPlace | null;
    onSave: (place: PlanPlace, label: string) => void;
    onRemove?: () => void;
    onCancel: () => void;
}

/** Where a saved place is and what it's called. */
export default function PlaceEditor({ title, label, maxLabel, place, onSave, onRemove, onCancel }: Props) {
    const named = label !== undefined;
    const [chosen, setChosen] = useState(place);
    const [name, setName] = useState(label ?? '');
    const [searching, setSearching] = useState(!place);

    const pick = (found: PlanPlace) => {
        // Nothing else to ask for home and work
        if (!named) return onSave(found, '');
        setChosen(found);
        if (!name.trim()) setName(found.name.slice(0, maxLabel));
        setSearching(false);
    };

    return (
        <form
            className="my-3 space-y-3 rounded-2xl border border-border p-4"
            aria-label={`Editar ${title}`}
            onSubmit={(e) => { e.preventDefault(); if (chosen && name.trim()) onSave(chosen, name.trim()); }}
        >
            <p className="font-signage text-20 font-bold leading-tight">{title}</p>
            {searching || !chosen ? (
                <PlacePicker onPick={pick} onCancel={() => (chosen ? setSearching(false) : onCancel())} />
            ) : (
                <div className="flex items-center gap-3 rounded-xl bg-secondary py-2 pl-3.5 pr-2">
                    <MapPin className="h-[18px] w-[18px] shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-15 font-medium">{chosen.name}</span>
                        {chosen.detail && <span className="block truncate text-12 text-muted-foreground">{chosen.detail}</span>}
                    </span>
                    <button type="button" onClick={() => setSearching(true)} className="h-9 shrink-0 rounded-lg px-3 text-14 font-semibold hover:bg-accent">Cambiar</button>
                </div>
            )}
            {named && chosen && !searching && (
                <label className="block text-13 text-muted-foreground">
                    Nombre
                    <input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        maxLength={maxLabel}
                        placeholder="Universidad, Gimnasio…"
                        className="mt-1 h-11 w-full rounded-xl bg-secondary px-3.5 text-16 text-foreground outline-none focus:ring-2 focus:ring-ring"
                    />
                </label>
            )}
            <div className="flex items-center gap-2">
                {named && <button type="submit" disabled={!chosen || searching || !name.trim()} className="h-11 rounded-xl bg-foreground px-5 text-14 font-semibold text-background transition active:scale-[0.98] disabled:opacity-40">Guardar</button>}
                <button type="button" onClick={onCancel} className="h-11 rounded-xl border border-border px-4 text-14 font-semibold hover:bg-accent">Cancelar</button>
                {onRemove && (
                    <button type="button" onClick={onRemove} className="ml-auto inline-flex h-11 items-center gap-2 rounded-xl px-3 text-14 font-medium text-destructive hover:bg-accent">
                        <Trash2 className="h-4 w-4" /> Quitar
                    </button>
                )}
            </div>
        </form>
    );
}
