'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Briefcase, House, MapPin, Pencil, Plus } from 'lucide-react';
import { planHref } from '@/components/home/PlannerHero';
import { useToast } from '@/components/ui/Toast';
import { useAppStore } from '@/stores/app';
import type { PlanPlace } from '@/types/transit';
import MoveButtons from './MoveButtons';
import PlaceEditor from './PlaceEditor';

const MAX_LABEL = 24;

/** Home, work and the rider's own places: tap one to plan a trip there, or change its name, where it is and the order. */
export default function Places() {
    const toast = useToast();
    const { home, work, savedPlaces, setHome, setWork, savePlace, changePlace, removePlace, movePlace } = useAppStore();
    /** 'home', 'work', 'new', the id of a saved place, or nothing */
    const [editing, setEditing] = useState<string | null>(null);
    const [sorting, setSorting] = useState(false);

    const done = (text: string, kind: 'success' | 'info' = 'success') => {
        toast.show(text, kind);
        setEditing(null);
    };

    const fixed = [
        { id: 'home', label: 'Casa', icon: House, place: home, set: setHome },
        { id: 'work', label: 'Trabajo', icon: Briefcase, place: work, set: setWork },
    ];

    return (
        <section id="lugares" aria-labelledby="lugares-title" className="scroll-mt-20">
            <div className="flex items-baseline justify-between">
                <h2 id="lugares-title" className="font-signage text-24 font-bold">Tus lugares</h2>
                {savedPlaces.length > 1 && (
                    <button type="button" onClick={() => { setSorting(!sorting); setEditing(null); }} className="py-1 text-14 font-medium text-muted-foreground hover:text-foreground">
                        {sorting ? 'Listo' : 'Ordenar'}
                    </button>
                )}
            </div>
            <p className="mb-2 text-14 text-muted-foreground">Toca uno para planear el viaje. El asistente también los conoce: “llévame a casa”.</p>

            {fixed.map(({ id, label, icon, place, set }) => editing === id ? (
                <PlaceEditor
                    key={id}
                    title={label}
                    place={place}
                    onSave={(chosen) => { set(chosen); done(`${label}: lugar guardado`); }}
                    onRemove={place ? () => { set(null); done(`Quitamos el lugar de ${label}`, 'info'); } : undefined}
                    onCancel={() => setEditing(null)}
                />
            ) : (
                <PlaceRow key={id} icon={icon} label={label} place={place} onEdit={() => setEditing(id)} />
            ))}

            {savedPlaces.map((place, i) => editing === place.id ? (
                <PlaceEditor
                    key={place.id}
                    title={place.label}
                    label={place.label}
                    maxLabel={MAX_LABEL}
                    place={place}
                    onSave={(chosen, label) => { changePlace(place.id, chosen, label); done(`${label} guardado`); }}
                    onRemove={() => { removePlace(place.id); done(`Quitamos ${place.label}`, 'info'); }}
                    onCancel={() => setEditing(null)}
                />
            ) : (
                <PlaceRow
                    key={place.id}
                    icon={MapPin}
                    label={place.label}
                    place={place}
                    onEdit={() => setEditing(place.id)}
                    sort={sorting && <MoveButtons name={place.label} first={i === 0} last={i === savedPlaces.length - 1} onMove={(by) => movePlace(place.id, by)} />}
                />
            ))}

            {editing === 'new' ? (
                <PlaceEditor title="Nuevo lugar" label="" maxLabel={MAX_LABEL} place={null} onSave={(chosen, label) => { savePlace(chosen, label); done(`${label} guardado`); }} onCancel={() => setEditing(null)} />
            ) : (
                <button type="button" onClick={() => { setEditing('new'); setSorting(false); }} className="mt-3 inline-flex h-10 items-center gap-2 rounded-full border border-border px-4 text-14 font-semibold transition hover:bg-accent active:scale-95">
                    <Plus className="h-4 w-4" /> Agregar lugar
                </button>
            )}
        </section>
    );
}

function PlaceRow({ icon: Icon, label, place, onEdit, sort }: { icon: typeof House; label: string; place: PlanPlace | null; onEdit: () => void; sort?: React.ReactNode }) {
    const content = (
        <>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary"><Icon className="h-[18px] w-[18px]" /></span>
            <span className="min-w-0 flex-1">
                <span className="block truncate font-signage text-19 font-semibold leading-tight">{label}</span>
                <span className="block truncate text-13 text-muted-foreground">{place ? [place.name, place.detail].filter(Boolean).join(' · ') : 'Toca para agregar'}</span>
            </span>
        </>
    );
    const row = 'flex min-w-0 flex-1 items-center gap-3 py-3 text-left active:opacity-70';
    return (
        <div className="flex items-center gap-1 border-b border-border last-of-type:border-0">
            {place ? <Link href={planHref(place)} className={row}>{content}</Link> : <button type="button" onClick={onEdit} className={row}>{content}</button>}
            {sort || (
                <button type="button" onClick={onEdit} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-accent" aria-label={place ? `Editar ${label}` : `Agregar ${label}`}>
                    {place ? <Pencil className="h-4 w-4 text-muted-foreground" /> : <Plus className="h-4 w-4" />}
                </button>
            )}
        </div>
    );
}
