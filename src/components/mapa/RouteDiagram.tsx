'use client';

import DetourNotice from '@/components/transit/DetourNotice';
import RouteStrip from '@/components/transit/RouteStrip';
import { useDetours } from '@/hooks/useDetours';
import { skippedStops } from '@/lib/detours';
import type { LiveBus } from '@/types/transit';
import type { MapRoute } from './types';
import StopEtaPanel from '@/components/transit/StopEtaPanel';

interface Props {
    route: MapRoute;
    buses: LiveBus[];
    selectedIndex: number | null;
    onStopClick: (index: number) => void;
    onCloseStop: () => void;
    onBusClick: (busId: string) => void;
}

/** The route as a strip map with its live buses, plus next arrivals for the selected stop. */
export default function RouteDiagram({ route, buses, selectedIndex, onStopClick, onCloseStop, onBusClick }: Props) {
    const detours = useDetours()(route.id);
    const stops = route.detail?.stops;
    if (!stops) return null;
    const selectedStop = selectedIndex !== null ? stops[selectedIndex] : null;

    return (
        <div className="space-y-4">
            <DetourNotice detours={detours} />
            {selectedStop && <StopEtaPanel key={`${route.key}-${selectedIndex}`} route={route} stop={selectedStop} onClose={onCloseStop} />}
            <RouteStrip color={route.color} stops={stops} buses={buses} skipped={skippedStops(detours, route.id)} selectedIndex={selectedIndex} onStopClick={onStopClick} onBusClick={onBusClick} />
        </div>
    );
}
