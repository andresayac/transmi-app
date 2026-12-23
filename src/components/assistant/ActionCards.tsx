'use client';

import { Briefcase, Check, House, Star } from 'lucide-react';
import BusAlertButton from '@/components/transit/BusAlertButton';
import RouteBadge from '@/components/transit/RouteBadge';
import { sameSpot } from '@/lib/geo';
import { useAppStore } from '@/stores/app';
import type { AssistantCard } from './types';

/** What the assistant leaves ready and the rider does with a tap: it never changes anything by itself. */
const shell = 'rounded-2xl border border-border bg-card p-4';

const AS = {
    home: { icon: House, save: 'Guardar como Casa', saved: 'Guardado como Casa', label: 'Casa' },
    work: { icon: Briefcase, save: 'Guardar como Trabajo', saved: 'Guardado como Trabajo', label: 'Trabajo' },
    place: { icon: Star, save: 'Guardar este lugar', saved: 'Guardado en tus lugares', label: '' },
};

export function SavePlaceCard({ card: { place, as, label } }: { card: Extract<AssistantCard, { kind: 'save-place' }> }) {
    const { icon: Icon, save, saved, label: fixed } = AS[as];
    const before = useAppStore((s) => (as === 'place' ? null : s[as]));
    const isSaved = useAppStore((s) => (as === 'place' ? s.savedPlaces.some((p) => p.label === label && sameSpot(p, place)) : !!s[as] && sameSpot(s[as], place)));

    const tap = () => {
        const { setHome, setWork, savePlace } = useAppStore.getState();
        if (as === 'home') setHome(place);
        else if (as === 'work') setWork(place);
        else savePlace(place, label);
    };

    return (
        <div className={shell}>
            <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary"><Icon className="h-4 w-4" aria-hidden /></span>
                <div className="min-w-0">
                    <p className="font-signage text-19 font-bold leading-tight">{fixed || label}</p>
                    {(fixed || label !== place.name) && <p className="text-14">{place.name}</p>}
                    {place.detail && <p className="truncate text-12 text-muted-foreground">{place.detail}</p>}
                    {before && !isSaved && <p className="mt-1 text-13 text-muted-foreground">Reemplaza a {before.name}.</p>}
                </div>
            </div>
            {isSaved ? (
                <p className="mt-3 flex h-11 items-center justify-center gap-2 text-14 font-semibold text-muted-foreground" role="status"><Check className="h-4 w-4" aria-hidden /> {saved}</p>
            ) : (
                <button type="button" onClick={tap} className="mt-3 h-11 w-full rounded-full bg-foreground text-14 font-semibold text-background transition active:scale-[0.98]">{save}</button>
            )}
        </div>
    );
}

export function BusAlertCard({ card: { stop, route } }: { card: Extract<AssistantCard, { kind: 'bus-alert' }> }) {
    return (
        <div className={shell}>
            <div className="flex items-center gap-3">
                <RouteBadge code={route.code} color={route.color} size="md" />
                <div className="min-w-0">
                    <p className="truncate font-signage text-19 font-bold leading-tight">{route.name}</p>
                    <p className="truncate text-13 text-muted-foreground">En {stop.name}</p>
                </div>
            </div>
            <BusAlertButton variant="wide" className="mt-3 w-full" stop={stop} route={route} />
        </div>
    );
}
