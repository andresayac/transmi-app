'use client';

import { Bike } from 'lucide-react';
import { useLiveData } from '@/hooks/useLiveData';
import { BIKE_SAVES_MIN, type BikeOption } from '@/lib/bikes';
import type { PlanLeg } from '@/types/transit';

const at = ({ lat, lng }: { lat: number; lng: number }) => `${lat.toFixed(5)},${lng.toFixed(5)}`;
const some = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** A long walk, done by public bike: only when there's one to take, a place to leave it and it saves time. */
export default function BikeHint({ leg }: { leg: PlanLeg }) {
    const { data } = useLiveData<{ bike: BikeOption | null }>(`/api/bicis?desde=${at(leg.from)}&hasta=${at(leg.to)}`, 60000, { live: true });
    const bike = data?.bike;
    if (!bike || leg.durationMin - bike.minutes < BIKE_SAVES_MIN) return null;
    const { take, leave } = bike;
    return (
        <div className="mt-2 flex gap-2.5 rounded-xl bg-secondary px-3 py-2.5 text-13 leading-snug">
            <Bike className="mt-px h-4 w-4 shrink-0" aria-hidden />
            <div>
                <p className="font-semibold">En bici pública, unos {bike.minutes} min</p>
                <p className="mt-0.5 text-muted-foreground">
                    Tómala en {take.name} ({some(take.bikes, 'bici', 'bicis')}{take.electric ? `, ${some(take.electric, 'eléctrica', 'eléctricas')}` : ''}) y déjala en {leave.name} ({some(leave.docks, 'espacio libre', 'espacios libres')}).
                </p>
                <p className="mt-0.5 text-muted-foreground">Es lo que hay ahora. Se desbloquean con la app de Tembici.</p>
            </div>
        </div>
    );
}
