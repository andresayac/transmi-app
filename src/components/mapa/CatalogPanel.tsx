'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import RouteBadge from '@/components/transit/RouteBadge';
import LoadProblem from '@/components/ui/LoadProblem';
import SearchField from '@/components/ui/SearchField';
import { useList } from '@/hooks/useList';
import { readableOn, TRONCAL_COLORS } from '@/lib/color';
import { byCode, matchRoutes } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { getRoutes } from '@/services/transmilenio';
import type { RouteSearchResult } from '@/types/route';

interface CatalogPanelProps {
    onSelectRoutes: (routes: RouteSearchResult[]) => void;
    onClose: () => void;
}

const SYSTEMS = [{ key: 'TransMilenio', label: 'TransMilenio' }, { key: 'TransMiZonal', label: 'SITP' }] as const;

/** The letter that says where a route goes ("B" in B13), or null: numbers alone, "13-7", "TC30". */
const letterOf = (code: string) => code.match(/^([A-Z])\d+[A-Z]?$/i)?.[1].toUpperCase() ?? null;

/** Every route of the system: pick several to see them together on the map. */
export default function CatalogPanel({ onSelectRoutes, onClose }: CatalogPanelProps) {
    const { list, failed, retry } = useList(getRoutes);
    const [search, setSearch] = useState('');
    const [system, setSystem] = useState<typeof SYSTEMS[number]['key']>('TransMilenio');
    const [letter, setLetter] = useState<string | null>(null);
    const [selected, setSelected] = useState<Set<string>>(new Set());

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const inSystem = useMemo(() => (list ?? []).filter((r) => r.tipoServicio === system).sort(byCode), [list, system]);
    const letters = useMemo(() => [...new Set(inSystem.flatMap((r) => letterOf(r.codigo) ?? []))].sort(), [inSystem]);
    const shown = useMemo(() => {
        // A search looks everywhere: whoever types a code doesn't think about filters
        if (search.trim()) return matchRoutes(list ?? [], search);
        return letter ? inSystem.filter((r) => letterOf(r.codigo) === letter) : inSystem;
    }, [list, inSystem, letter, search]);

    const toggle = (id: string) => setSelected((prev) => {
        const next = new Set(prev);
        if (!next.delete(id)) next.add(id);
        return next;
    });

    const chip = (active: boolean) => cn('h-9 shrink-0 rounded-full px-3.5 text-13 font-semibold transition', active ? 'bg-foreground text-background' : 'bg-secondary text-muted-foreground');

    return (
        <div className="absolute inset-0 z-50 flex flex-col justify-end bg-black/55 lg:justify-center lg:p-8" onClick={onClose} role="dialog" aria-modal="true" aria-label="Catálogo de rutas">
            <div
                className="mx-auto flex h-[88dvh] w-full max-w-lg animate-slide-up flex-col overflow-hidden rounded-t-[22px] border-t border-border bg-background shadow-2xl lg:rounded-[22px] lg:border"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="shrink-0 space-y-3 px-4 pb-2 pt-4">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <h2 className="font-signage text-24 font-bold leading-tight">Catálogo de rutas</h2>
                            <p className="text-13 text-muted-foreground tabular">{list ? `${list.length.toLocaleString('es-CO')} rutas. Marca varias para verlas juntas` : 'Todas las rutas en un solo lugar'}</p>
                        </div>
                        <button type="button" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-accent" aria-label="Cerrar catálogo">
                            <X className="h-5 w-5" />
                        </button>
                    </div>
                    <SearchField value={search} onChange={setSearch} placeholder="Código o destino: E44, Portal Norte" />
                    {!search.trim() && (
                        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 scrollbar-hidden">
                            {SYSTEMS.map((s) => <button key={s.key} type="button" aria-pressed={system === s.key} onClick={() => { setSystem(s.key); setLetter(null); }} className={chip(system === s.key)}>{s.label}</button>)}
                            <span className="mx-1 w-px shrink-0 self-stretch bg-border" aria-hidden />
                            {letters.map((l) => {
                                const active = letter === l;
                                const color = system === 'TransMilenio' ? TRONCAL_COLORS[l] : undefined;
                                return (
                                    <button
                                        key={l}
                                        type="button"
                                        onClick={() => setLetter(active ? null : l)}
                                        aria-pressed={active}
                                        aria-label={`Rutas que empiezan por ${l}`}
                                        className={cn(chip(active), 'min-w-9 px-2.5 font-signage text-15')}
                                        style={active && color ? { backgroundColor: color, color: readableOn(color) } : undefined}
                                    >
                                        {l}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div className="flex-1 overflow-y-auto px-2 pb-4">
                    {failed && <div className="px-2"><LoadProblem text="No pudimos cargar las rutas." onRetry={retry} /></div>}
                    {!list && !failed && <div className="skeleton mx-2 h-full rounded-2xl" />}
                    {list && !shown.length && <p className="px-2 py-4 text-14 text-muted-foreground">Ninguna ruta coincide con “{search.trim()}”.</p>}
                    {shown.map((route) => {
                        const checked = selected.has(route.id);
                        return (
                            <button
                                key={route.id}
                                type="button"
                                onClick={() => toggle(route.id)}
                                role="checkbox"
                                aria-checked={checked}
                                // 970 rows in the SITP: the browser only draws the ones on screen
                                className={cn('flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition [contain-intrinsic-size:auto_52px] [content-visibility:auto]', checked ? 'bg-accent' : 'hover:bg-accent/60')}
                            >
                                <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2', checked ? 'border-foreground bg-foreground' : 'border-muted-foreground/50')}>
                                    {checked && <Check className="h-3.5 w-3.5 text-background" strokeWidth={3} />}
                                </span>
                                <RouteBadge code={route.codigo} color={route.color} size="md" />
                                <span className="min-w-0 flex-1 truncate font-signage text-17 font-semibold">{route.nombre}</span>
                            </button>
                        );
                    })}
                </div>

                {selected.size > 0 && (
                    <div className="flex shrink-0 items-center gap-3 border-t border-border px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-2">
                        <button type="button" onClick={() => setSelected(new Set())} className="h-12 rounded-full px-4 text-14 font-semibold hover:bg-accent">Limpiar</button>
                        <button
                            type="button"
                            onClick={() => onSelectRoutes((list ?? []).filter((r) => selected.has(r.id)))}
                            className="h-12 flex-1 rounded-full bg-foreground text-15 font-semibold text-background transition active:scale-[0.98]"
                        >
                            Ver {selected.size} en el mapa
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
