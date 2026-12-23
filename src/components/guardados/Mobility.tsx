'use client';

import Link from 'next/link';
import RouteBadge from '@/components/transit/RouteBadge';
import { useAppStore, type TripLog } from '@/stores/app';

/** A rough figure for a car in the city: the screen says it's an estimate */
const CO2_KG_PER_KM = 0.12;

function summary(trips: TripLog[]) {
    const minutes = trips.reduce((sum, t) => sum + t.durationMin, 0);
    const km = trips.reduce((sum, t) => sum + t.distanceM, 0) / 1000;
    const times = new Map<string, number>();
    for (const line of trips.flatMap((t) => t.lines)) times.set(line, (times.get(line) ?? 0) + 1);
    const topLine = [...times].sort((a, b) => b[1] - a[1])[0]?.[0];
    return { minutes, km, topLine };
}

/** What the trips made with TransMi add up to. */
export default function Mobility() {
    const trips = useAppStore((s) => s.trips);
    const { minutes, km, topLine } = summary(trips);
    return (
        <section aria-labelledby="movilidad-title">
            <h2 id="movilidad-title" className="font-signage text-24 font-bold">Tu movilidad</h2>
            {trips.length ? (
                <div className="relative mt-2 overflow-hidden rounded-2xl bg-black p-5 text-white ring-1 ring-white/10">
                    <div className="system-stripe absolute inset-x-0 top-0 h-[4px]" aria-hidden />
                    <p className="font-signage text-40 font-bold leading-none tabular">{trips.length} {trips.length === 1 ? 'viaje' : 'viajes'}</p>
                    <p className="mt-2 text-15 text-white/75 tabular">
                        {minutes >= 90 ? `${(minutes / 60).toFixed(1)} horas` : `${minutes} minutos`} en el sistema · {km.toFixed(1)} km recorridos
                    </p>
                    <p className="mt-1 text-14 text-white/55">≈ {(km * CO2_KG_PER_KM).toFixed(1)} kg de CO₂ que no emitiste frente a ir en carro (estimado)</p>
                    {topLine && <p className="mt-4 flex items-center gap-2 text-14 text-white/75">Tu línea más usada <RouteBadge code={topLine} size="sm" /></p>}
                </div>
            ) : (
                <p className="mt-1 text-14 text-muted-foreground">
                    Cuando completes viajes con el modo viaje, aquí verás tus minutos, kilómetros y la línea que más usas. <Link href="/planear" className="text-foreground underline underline-offset-4">Planear un viaje</Link>
                </p>
            )}
        </section>
    );
}
