'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { MapPin } from 'lucide-react';
import MessagePage, { messageAction } from '@/components/layout/MessagePage';
import TripView from '@/components/trip/TripView';
import { type ActiveTrip, useAppStore, useHydrated } from '@/stores/app';

function Trip() {
    const router = useRouter();
    const q = useSearchParams();
    const hydrated = useHydrated();
    const activeTrip = useAppStore((s) => s.activeTrip);
    const endTrip = useAppStore((s) => s.endTrip);
    const [finishedTrip, setFinishedTrip] = useState<ActiveTrip | null>(null);

    const demo = q.get('demo') === '1';
    const speed = Math.min(200, Math.max(1, Number(q.get('speed')) || 20));
    const trip = activeTrip ?? finishedTrip;

    if (!hydrated) {
        return (
            <div className="fixed inset-0 flex flex-col max-w-lg mx-auto">
                <div className="h-[45dvh] skeleton rounded-none" />
                <div className="p-5 space-y-3">
                    <div className="h-8 w-40 rounded skeleton" />
                    <div className="h-24 rounded-2xl skeleton" />
                </div>
            </div>
        );
    }

    if (!trip) {
        return (
            <MessagePage icon={MapPin} title="No tienes un viaje en curso" text="Planea una ruta y toca “Iniciar viaje”: te guiamos parada por parada y te avisamos antes de bajarte.">
                <Link href="/planear" className={messageAction}>Planear un viaje</Link>
                <Link href="/" className="mt-3 py-2 text-14 font-semibold text-muted-foreground">Volver al inicio</Link>
            </MessagePage>
        );
    }

    return (
        <TripView
            key={trip.startedAt}
            trip={trip}
            demo={demo}
            speed={speed}
            finished={!activeTrip && !!finishedTrip}
            onArrived={() => {
                if (!activeTrip) return;
                setFinishedTrip(activeTrip);
                // Simulated trips don't count towards "Tu movilidad"
                endTrip(!demo);
            }}
            onEnd={() => {
                endTrip(false);
                router.push('/');
            }}
        />
    );
}

export default function ViajePage() {
    return (
        <Suspense fallback={null}>
            <Trip />
        </Suspense>
    );
}
