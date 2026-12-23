'use client';

import Link from 'next/link';
import { ChevronRight, LocateFixed, X } from 'lucide-react';
import StopRow from '@/components/transit/StopRow';
import LoadProblem from '@/components/ui/LoadProblem';
import { useKnownLocation } from '@/hooks/useKnownLocation';
import { useList } from '@/hooks/useList';
import { useLiveData } from '@/hooks/useLiveData';
import { readableOn } from '@/lib/color';
import { formatDistance } from '@/lib/geo';
import { troncalHref, zoneHref } from '@/lib/routes';
import { getTroncales, getZones, nearbyUrl } from '@/services/transmilenio';
import { useAppStore, useHydrated } from '@/stores/app';
import type { StationMapEntry } from '@/types/station';

const heading = 'font-signage text-24 font-bold leading-tight';

/** What there is to look at before searching: the last searches, the stops around, the troncales and the SITP zones. */
export default function ExploreHome({ onSearch }: { onSearch: (text: string) => void }) {
    return (
        <div className="space-y-8 pt-2">
            <RecentSearches onSearch={onSearch} />
            <NearbyStops />
            <Troncales />
            <Zones />
        </div>
    );
}

function RecentSearches({ onSearch }: { onSearch: (text: string) => void }) {
    const hydrated = useHydrated();
    const history = useAppStore((s) => s.searchHistory);
    const remove = useAppStore((s) => s.removeSearch);
    const clear = useAppStore((s) => s.clearSearches);
    if (!hydrated || !history.length) return null;
    return (
        <section aria-label="Búsquedas recientes">
            <div className="mb-1.5 flex items-center justify-between text-13 text-muted-foreground">
                <span>Búsquedas recientes</span>
                <button type="button" onClick={clear} className="py-1 hover:text-foreground">Borrar</button>
            </div>
            <div className="flex flex-wrap gap-1.5">
                {history.map((text) => (
                    <span key={text} className="inline-flex h-9 items-center rounded-full bg-secondary text-14">
                        <button type="button" onClick={() => onSearch(text)} className="h-full pl-3.5 pr-1.5">{text}</button>
                        <button type="button" onClick={() => remove(text)} className="h-full pr-2.5 text-muted-foreground" aria-label={`Quitar ${text}`}><X className="h-3.5 w-3.5" /></button>
                    </span>
                ))}
            </div>
        </section>
    );
}

type Nearby = { stations: (StationMapEntry & { distanceM: number })[] };

/** Stations count from farther away than stops: there are fewer, and they're worth the walk. */
function NearbyStops() {
    const { latitude, longitude, permission, loading, error, requestLocation } = useKnownLocation();
    const here = latitude !== null && longitude !== null;
    const stations = useLiveData<Nearby>(here ? nearbyUrl(latitude, longitude, 'TransMilenio', 2) : null);
    const stops = useLiveData<Nearby>(here ? nearbyUrl(latitude, longitude, 'TransMiZonal', 4) : null);
    const found = [
        ...(stations.data?.stations ?? []).filter((s) => s.distanceM <= 1500),
        ...(stops.data?.stations ?? []).filter((s) => s.distanceM <= 600),
    ].sort((a, b) => a.distanceM - b.distanceM);

    return (
        <section aria-labelledby="cerca">
            <h2 id="cerca" className={heading}>Cerca de ti</h2>
            {!here ? (
                <>
                    <p className="mt-1 text-14 text-muted-foreground">
                        {error ?? (permission === 'denied' ? 'La ubicación está bloqueada. Actívala en los permisos del navegador.' : 'Las estaciones y los paraderos que tienes a unos pasos.')}
                    </p>
                    {permission !== 'denied' && (
                        <button type="button" onClick={requestLocation} disabled={loading} className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-foreground px-4 text-14 font-semibold text-background transition active:scale-95 disabled:opacity-60">
                            <LocateFixed className="h-4 w-4" /> {loading ? 'Buscando…' : 'Usar mi ubicación'}
                        </button>
                    )}
                </>
            ) : stations.loading || stops.loading ? (
                <div className="skeleton mt-3 h-48 rounded-2xl" />
            ) : found.length ? (
                found.map((s) => <StopRow key={s.id} stop={s} aside={formatDistance(s.distanceM)} />)
            ) : (
                <p className="mt-1 text-14 text-muted-foreground">No encontramos paradas cerca de donde estás.</p>
            )}
        </section>
    );
}

function Troncales() {
    const { list, failed, retry } = useList(getTroncales);
    return (
        <section aria-labelledby="troncales">
            <h2 id="troncales" className={`${heading} mb-3`}>Troncales de TransMilenio</h2>
            {failed ? <LoadProblem text="No pudimos cargar las troncales." onRetry={retry} /> : !list ? <div className="skeleton h-64 rounded-2xl" /> : (
                <div className="grid grid-cols-3 gap-2.5 lg:grid-cols-5">
                    {list.map((t) => (
                        <Link key={t.id} href={troncalHref(t.letra)} prefetch={false} className="flex flex-col items-start gap-2 rounded-2xl border border-border p-3 transition hover:bg-accent/60 active:scale-[0.97]">
                            <span className="flex h-11 w-11 items-center justify-center rounded-xl font-signage text-28 font-bold" style={{ backgroundColor: t.color, color: readableOn(t.color) }}>{t.letra}</span>
                            <span className="line-clamp-2 font-signage text-16 font-semibold leading-tight">{t.nombre}</span>
                        </Link>
                    ))}
                </div>
            )}
        </section>
    );
}

function Zones() {
    const { list, failed, retry } = useList(getZones);
    return (
        <section aria-labelledby="zonas">
            <h2 id="zonas" className={heading}>Zonas del SITP</h2>
            {failed ? <LoadProblem text="No pudimos cargar las zonas." onRetry={retry} /> : !list ? <div className="skeleton mt-3 h-64 rounded-2xl" /> : (
                <div className="lg:grid lg:grid-cols-2 lg:gap-x-8">
                    {list.map((zone) => (
                        <Link key={zone.id} href={zoneHref(zone.nombre)} prefetch={false} className="flex items-center justify-between border-b border-border py-3.5 transition hover:bg-accent/40 active:bg-accent">
                            <span className="font-signage text-19 font-semibold leading-tight">{zone.nombre}</span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                        </Link>
                    ))}
                </div>
            )}
        </section>
    );
}
