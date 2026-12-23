'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import RouteBadge from '@/components/transit/RouteBadge';
import { useLiveData } from '@/hooks/useLiveData';
import type { BusAlertStatus } from '@/lib/busAlerts';
import { stopHref } from '@/lib/routes';
import { useAppStore, useHydrated } from '@/stores/app';

/** The buses the rider asked to be told about, and how far they are. */
export default function BusAlerts() {
    const hydrated = useHydrated();
    const alerts = useAppStore((s) => s.busAlerts);
    const cancel = useAppStore((s) => s.cancelBusAlert);
    const forget = useAppStore((s) => s.forgetBusAlerts);
    const ids = alerts.map((alert) => alert.id).join(',');
    const { data } = useLiveData<{ alerts: BusAlertStatus[] }>(hydrated && ids ? `/api/avisos/bus?ids=${encodeURIComponent(ids)}` : null, 30000);

    // Already told, or over: the server no longer has them
    useEffect(() => {
        if (!data) return;
        const waiting = new Set(data.alerts.map((alert) => alert.id));
        const over = ids.split(',').filter((id) => !waiting.has(id));
        if (over.length) forget(over);
    }, [data, ids, forget]);

    if (!hydrated || alerts.length === 0) return null;
    return (
        <section aria-label="Avisos de bus">
            <h2 className="font-signage text-22 font-bold mb-2">Te avisamos cuando venga</h2>
            <ul className="divide-y divide-border rounded-2xl border border-border">
                {alerts.map((alert) => {
                    const next = data?.alerts.find((status) => status.id === alert.id)?.next ?? null;
                    return (
                        <li key={alert.id} className="flex items-center gap-1 pr-2">
                            <Link href={stopHref(alert.stop.code)} prefetch={false} className="flex flex-1 min-w-0 items-center gap-3 py-3 pl-4">
                                <RouteBadge code={alert.route.code} color={alert.route.color} size="md" />
                                <span className="min-w-0">
                                    <span className="block font-signage text-18 font-semibold leading-tight truncate">{alert.stop.name}</span>
                                    <span className="block text-13 text-muted-foreground">
                                        {next !== null ? `Llega en ${next} min` : 'Aún no aparece'} · aviso {alert.lead} min antes
                                    </span>
                                </span>
                            </Link>
                            <button type="button" onClick={() => cancel(alert.id)} className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center hover:bg-accent" aria-label={`Quitar el aviso de la ${alert.route.code} en ${alert.stop.name}`}>
                                <X className="w-4 h-4" />
                            </button>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
