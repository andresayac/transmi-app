'use client';

import { useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Map as MapIcon, Navigation } from 'lucide-react';
import AppHeader from '@/components/layout/AppHeader';
import ArrivalBoard from '@/components/transit/ArrivalBoard';
import BusAlertButton from '@/components/transit/BusAlertButton';
import CompareTray from '@/components/transit/CompareTray';
import PinStopButton from '@/components/transit/PinStopButton';
import RouteRow from '@/components/transit/RouteRow';
import StopRow from '@/components/transit/StopRow';
import ShareButton from '@/components/ui/ShareButton';
import { useList } from '@/hooks/useList';
import { useLiveData } from '@/hooks/useLiveData';
import { sameDirection } from '@/lib/direction';
import { formatDistance } from '@/lib/geo';
import { byCode, routeHref, stopHref, stopMapHref } from '@/lib/routes';
import { getStopRoutes, nearbyUrl } from '@/services/transmilenio';
import type { StationMapEntry } from '@/types/station';
import type { Arrival } from '@/types/transit';

/** How far another stop is still "around here" */
const AROUND_M = { TransMilenio: 1500, TransMiZonal: 300 };

/** A station's or stop's own page: what's coming, the routes that stop there, and the stops around it. */
export default function StationView({ station }: { station: StationMapEntry }) {
    const router = useRouter();
    const isStation = station.sistema === 'TransMilenio';
    const system = isStation ? 'TransMilenio' : 'TransMiZonal';
    const fetchRoutes = useCallback(async () => [...await getStopRoutes(station.id)].sort(byCode), [station.id]);
    const { list: routes, loading, failed, retry } = useList(fetchRoutes);
    const { data: around } = useLiveData<{ stations: (StationMapEntry & { distanceM: number })[] }>(nearbyUrl(station.lat, station.lng, system, 5));
    const others = (around?.stations ?? []).filter((s) => s.id !== station.id && s.distanceM <= AROUND_M[system]);
    const kind = isStation ? 'Estación' : 'Paradero';

    const openArrival = (arrival: Arrival) => {
        const ways = (routes ?? []).filter((r) => r.codigo === arrival.code);
        const route = ways.find((r) => sameDirection(r.nombre, arrival.destination)) ?? ways[0];
        router.push(route ? routeHref(route) : `/ruta/${encodeURIComponent(arrival.code)}`);
    };

    return (
        <div className="safe-bottom">
            <AppHeader
                title={`${kind} ${station.nombre}`}
                back="/explorar"
                width="narrow"
                right={<ShareButton title={`${kind} ${station.nombre}`} text={`Los próximos buses en ${station.nombre}`} path={stopHref(station.codigo)} label={`Compartir ${station.nombre}`} />}
            />
            <main className="space-y-7 px-4 pt-4 lg:mx-auto lg:max-w-3xl lg:px-8 lg:pt-0">
                <div>
                    <p className="text-14 text-muted-foreground">{isStation ? 'TransMilenio' : 'SITP'} · {station.direccion} · <span className="tabular">{station.codigo}</span></p>
                    <div className="mt-3 flex gap-2">
                        <Link
                            href={`/planear?${new URLSearchParams({ toLat: String(station.lat), toLng: String(station.lng), toName: `${kind} ${station.nombre}` })}`}
                            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-foreground text-14 font-semibold text-background transition active:scale-[0.98]"
                        >
                            <Navigation className="h-4 w-4" /> Cómo llegar
                        </Link>
                        <Link href={stopMapHref(station.codigo)} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-border text-14 font-semibold transition hover:bg-accent active:scale-[0.98]">
                            <MapIcon className="h-4 w-4" /> Ver en el mapa
                        </Link>
                        <PinStopButton className="h-11 w-11 rounded-xl" stop={{ codigo: station.codigo, nombre: station.nombre, lat: station.lat, lng: station.lng, sistema: station.sistema }} />
                    </div>
                </div>

                <ArrivalBoard paradero={station.codigo} stopName={station.nombre} title="Próximas llegadas" limit={8} onSelect={openArrival} />

                <section aria-labelledby="rutas-aqui">
                    <h2 id="rutas-aqui" className="font-signage text-24 font-bold leading-tight">Rutas que paran aquí</h2>
                    {loading && <div className="skeleton mt-3 h-48 rounded-2xl" />}
                    {failed && (
                        <p className="mt-1 text-14 text-muted-foreground">
                            No pudimos cargar sus rutas. <button type="button" onClick={retry} className="font-semibold text-foreground underline underline-offset-4">Reintentar</button>
                        </p>
                    )}
                    {routes?.map((route) => (
                        <RouteRow
                            key={route.id}
                            route={route}
                            extra={<BusAlertButton stop={{ code: station.codigo, name: station.nombre }} route={{ code: route.codigo, name: route.nombre, color: route.color }} />}
                        />
                    ))}
                </section>

                {others.length > 0 && (
                    <section aria-labelledby="cerca">
                        <h2 id="cerca" className="font-signage text-24 font-bold leading-tight">{isStation ? 'Estaciones cerca' : 'Otros paraderos cerca'}</h2>
                        {!isStation && <p className="text-13 text-muted-foreground">El del otro lado de la calle suele ir en sentido contrario.</p>}
                        {others.map((s) => <StopRow key={s.id} stop={s} aside={formatDistance(s.distanceM)} />)}
                    </section>
                )}
            </main>
            <CompareTray />
        </div>
    );
}
