'use client';

import { Briefcase, Clock3, House, MapPin } from 'lucide-react';
import type { PlanPlace } from '@/types/transit';
import { useAppStore, useHydrated } from '@/stores/app';

/** Before a destination is chosen: home, work and the latest ones. */
export default function DestinationPicks({ onPick, onSearch }: { onPick: (place: PlanPlace) => void; onSearch: () => void }) {
    const hydrated = useHydrated();
    const home = useAppStore((s) => s.home);
    const work = useAppStore((s) => s.work);
    const recent = useAppStore((s) => s.recentPlaces);
    const own = [{ place: home, label: 'Casa', Icon: House }, { place: work, label: 'Trabajo', Icon: Briefcase }];

    return (
        <section className="px-4 pt-6">
            {hydrated && (home || work) && (
                <div className="flex gap-2 mb-5">
                    {own.map(({ place, label, Icon }) => place && (
                        <button key={label} type="button" onClick={() => onPick(place)} className="flex-1 flex items-center gap-2.5 rounded-2xl border border-border p-3 active:scale-[0.98]">
                            <Icon className="w-5 h-5" /><span className="font-semibold text-15">{label}</span>
                        </button>
                    ))}
                </div>
            )}
            {hydrated && recent.length > 0 ? (
                <>
                    <h2 className="text-14 font-semibold text-muted-foreground mb-1">Viajes recientes</h2>
                    <ul>
                        {recent.map((p, i) => (
                            <li key={`${p.lat},${p.lng},${i}`}>
                                <button type="button" onClick={() => onPick(p)} className="w-full flex items-center gap-3 py-3 text-left border-b border-border last:border-0">
                                    <Clock3 className="w-4 h-4 text-muted-foreground shrink-0" />
                                    <span className="min-w-0">
                                        <span className="block truncate text-15 font-medium">{p.name}</span>
                                        {p.detail && <span className="block truncate text-12 text-muted-foreground">{p.detail}</span>}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </>
            ) : (
                <button type="button" onClick={onSearch} className="w-full rounded-2xl border border-dashed border-border p-5 text-left active:scale-[0.99]">
                    <MapPin className="w-5 h-5 mb-2" />
                    <p className="font-signage text-20 font-bold">Escribe tu destino</p>
                    <p className="text-13 text-muted-foreground mt-0.5">Una dirección, un lugar como “Movistar Arena” o una estación.</p>
                </button>
            )}
        </section>
    );
}
