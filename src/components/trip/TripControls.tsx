'use client';

import { useState } from 'react';
import { Bell, BellRing, Share2, Square, Volume2, VolumeX } from 'lucide-react';
import { useAppStore } from '@/stores/app';
import { cn } from '@/lib/utils';
import { chime, notificationsState, unlockAudio } from './alerts';
import LockAlertsCard from './LockAlertsCard';
import type { useLockAlerts } from './useLockAlerts';

interface TripControlsProps {
    riding: boolean;
    /** The bus the rider is on, when it's known */
    bus: string | null;
    /** Missing in a simulation, which has no alerts with TransMi closed */
    lockAlerts: ReturnType<typeof useLockAlerts> | null;
    onShare: () => void;
}

/** How the trip warns the rider, and sharing it. */
export default function TripControls({ riding, bus, lockAlerts, onShare }: TripControlsProps) {
    const settings = useAppStore((s) => s.settings);
    const updateSettings = useAppStore((s) => s.updateSettings);
    const [notifState, setNotifState] = useState(() => notificationsState());

    const enableAlerts = async () => {
        unlockAudio();
        chime();
        if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
            setNotifState(await Notification.requestPermission().catch(() => 'denied' as NotificationPermission));
        }
    };

    return (
        <>
            <div className="mt-6 flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={() => { unlockAudio(); updateSettings({ voice: !settings.voice }); }}
                    className="h-11 px-4 rounded-full bg-secondary inline-flex items-center gap-2 text-14 font-semibold active:scale-95"
                    aria-pressed={settings.voice}
                >
                    {settings.voice ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    {settings.voice ? 'Voz activa' : 'Voz apagada'}
                </button>
                <div className="h-11 pl-3 pr-1 rounded-full bg-secondary inline-flex items-center gap-1" role="radiogroup" aria-label="Avisarme antes de bajar">
                    <BellRing className="w-4 h-4 mr-1" />
                    {[1, 2, 3].map((n) => (
                        <button
                            key={n}
                            type="button"
                            role="radio"
                            aria-checked={settings.alarmStops === n}
                            aria-label={n === 1 ? 'Avisar 1 parada antes' : `Avisar ${n} paradas antes`}
                            onClick={() => { unlockAudio(); updateSettings({ alarmStops: n }); }}
                            className={cn('w-9 h-9 rounded-full text-14 font-bold tabular', settings.alarmStops === n ? 'bg-foreground text-background' : 'text-muted-foreground')}
                        >
                            {n}
                        </button>
                    ))}
                </div>
                <button
                    type="button"
                    onClick={onShare}
                    className="h-11 px-4 rounded-full bg-foreground text-background inline-flex items-center gap-2 text-14 font-semibold active:scale-95"
                >
                    <Share2 className="w-4 h-4" /> Compartir
                </button>
            </div>
            <p className="mt-2 text-12 text-muted-foreground">
                Te avisamos {settings.alarmStops === 1 ? '1 parada' : `${settings.alarmStops} paradas`} antes de bajarte, con vibración{settings.voice ? ', sonido y voz' : ' y sonido'}.
            </p>

            {lockAlerts?.hasRides && lockAlerts.status !== 'unsupported' ? (
                <LockAlertsCard
                    status={lockAlerts.status}
                    riding={riding}
                    busLabel={bus}
                    onEnable={() => {
                        unlockAudio();
                        void lockAlerts.enable().then(() => setNotifState(notificationsState()));
                    }}
                    onRetry={lockAlerts.retry}
                />
            ) : notifState === 'default' && (
                <button type="button" onClick={enableAlerts} className="mt-3 w-full h-11 rounded-full border border-border inline-flex items-center justify-center gap-2 text-14 font-semibold active:scale-[0.99]">
                    <Bell className="w-4 h-4" /> Activar avisos con la pantalla bloqueada
                </button>
            )}
        </>
    );
}

/** The button that ends the trip, which asks first. */
export function EndTrip({ onEnd }: { onEnd: () => void }) {
    const [asking, setAsking] = useState(false);
    if (!asking) {
        return (
            <button type="button" onClick={() => setAsking(true)} className="mt-4 w-full h-11 rounded-full text-14 font-semibold text-destructive inline-flex items-center justify-center gap-2 hover:bg-destructive/10">
                <Square className="w-4 h-4" /> Terminar viaje
            </button>
        );
    }
    return (
        <div className="mt-4 rounded-2xl border border-border p-4">
            <p className="text-15 font-semibold">¿Terminar el viaje?</p>
            <p className="text-13 text-muted-foreground">Dejaremos de seguir tu ubicación y de avisarte.</p>
            <div className="mt-3 flex gap-2">
                <button type="button" onClick={onEnd} className="h-10 px-4 rounded-full bg-foreground text-background text-14 font-semibold">Sí, terminar</button>
                <button type="button" onClick={() => setAsking(false)} className="h-10 px-4 rounded-full bg-secondary text-14 font-semibold">Seguir</button>
            </div>
        </div>
    );
}
