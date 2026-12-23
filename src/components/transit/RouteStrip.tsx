'use client';

import { useMemo } from 'react';
import LineDiagram, { type DiagramBus, type DiagramStop } from '@/components/transit/LineDiagram';
import { projectOnPath } from '@/lib/geo';
import type { LiveBus, RouteStopDetail } from '@/types/transit';

interface Props {
    color: string;
    stops: RouteStopDetail[];
    buses: LiveBus[];
    /** Stops the buses may skip because of a detour */
    skipped: Set<string>;
    selectedIndex: number | null;
    onStopClick: (index: number) => void;
    onBusClick: (busId: string) => void;
}

/** A route drawn as a line with its stops and its live buses. */
export default function RouteStrip({ color, stops, buses, skipped, selectedIndex, onStopClick, onBusClick }: Props) {
    const drawnStops: DiagramStop[] = stops.map((s) => ({
        id: s.id,
        name: s.name,
        sub: s.platform ? `${s.address} · Vagón ${s.platform}` : s.address,
        isPortal: s.isPortal,
        active: s.active,
        detour: skipped.has(s.id),
    }));

    const drawnBuses = useMemo(() => {
        if (stops.length < 2) return [];
        return buses.flatMap((bus): DiagramBus[] => {
            const at = projectOnPath({ lat: bus.lat, lng: bus.lng }, stops);
            return at.offset < 400 ? [{ id: bus.id, index: at.index, label: bus.label, occupancy: bus.occupancy }] : [];
        });
    }, [buses, stops]);

    if (!stops.length) return <p className="text-14 text-muted-foreground">Esta ruta no tiene paradas publicadas.</p>;
    const away = buses.length - drawnBuses.length;
    return (
        <>
            {away > 0 && (
                <p className="text-12 text-muted-foreground">
                    {away} {away === 1 ? 'bus' : 'buses'} fuera del recorrido (en patio o en desvío) solo {away === 1 ? 'aparece' : 'aparecen'} en el mapa.
                </p>
            )}
            <LineDiagram color={color} stops={drawnStops} buses={drawnBuses} selectedIndex={selectedIndex} onStopClick={onStopClick} onBusClick={(bus) => onBusClick(bus.id)} />
        </>
    );
}
