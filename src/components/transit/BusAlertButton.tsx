'use client';

import { useState } from 'react';
import { Bell, BellRing } from 'lucide-react';
import { useAppStore } from '@/stores/app';
import { type BusAlert, isSameBus } from '@/lib/busAlerts';
import { cn } from '@/lib/utils';
import BusAlertSheet from './BusAlertSheet';

interface Props {
    stop: BusAlert['stop'];
    route: BusAlert['route'];
    /** "board": over the arrivals board, always dark */
    variant?: 'icon' | 'board' | 'wide';
    className?: string;
}

/** The bell next to a bus: "avísame cuando venga". Filled in while there's an alert for it. */
export default function BusAlertButton({ stop, route, variant = 'icon', className }: Props) {
    const [open, setOpen] = useState(false);
    const alert = useAppStore((s) => s.busAlerts.find((a) => isSameBus(a, { stop, route })));
    const Icon = alert ? BellRing : Bell;
    const label = alert ? `Cambiar el aviso de la ${route.code} hacia ${route.name}` : `Avísame cuando venga la ${route.code} hacia ${route.name}`;

    return (
        <>
            {variant === 'wide' ? (
                <button type="button" onClick={() => setOpen(true)} className={cn('flex h-11 items-center justify-center gap-2 rounded-xl border text-14 font-semibold transition active:scale-[0.98]', alert ? 'border-foreground' : 'border-border hover:bg-accent', className)}>
                    <Icon className="h-4 w-4" /> {alert ? `Te avisamos ${alert.lead} min antes` : 'Avísame cuando venga'}
                </button>
            ) : (
                <button
                    type="button"
                    onClick={() => setOpen(true)}
                    aria-label={label}
                    title={alert ? `Te avisamos ${alert.lead} min antes` : 'Avísame cuando venga'}
                    className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition active:scale-90',
                        variant === 'board'
                            ? alert ? 'text-[#FCBD1B] hover:bg-white/10' : 'text-white/55 hover:bg-white/10 hover:text-white'
                            : alert ? 'text-foreground hover:bg-accent' : 'text-muted-foreground hover:bg-accent',
                        className,
                    )}
                >
                    <Icon className="h-[18px] w-[18px]" />
                </button>
            )}
            {open && <BusAlertSheet stop={stop} route={route} alert={alert} onClose={() => setOpen(false)} />}
        </>
    );
}
