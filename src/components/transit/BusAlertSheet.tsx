'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { BellOff, BellRing, Loader2, X } from 'lucide-react';
import { usePush } from '@/hooks/usePush';
import { useAppStore } from '@/stores/app';
import { api, whyFailed } from '@/lib/api';
import { type BusAlert, type BusAlertCreated, LEAD_OPTIONS, type Lead } from '@/lib/busAlerts';
import { pushSubscription } from '@/lib/pwa';
import { cn } from '@/lib/utils';
import RouteBadge from './RouteBadge';

interface Props {
    stop: BusAlert['stop'];
    route: BusAlert['route'];
    /** Already asked for this bus at this stop */
    alert?: BusAlert;
    onClose: () => void;
}

const minutes = (n: number) => (n <= 0 ? 'ya está llegando' : `llega en ${n} min`);

/** What to expect from the alert just created. */
function outcome({ next, tooClose }: BusAlertCreated, lead: Lead): string {
    const first = tooClose !== null ? `El más cercano ${minutes(tooClose)}, muy pronto para avisarte. ` : '';
    if (next !== null) return `${first}${first ? 'Te avisamos del siguiente' : `El próximo ${minutes(next)}. Te avisamos`} cuando falten ${lead} min.`;
    return `${first}${first ? 'El siguiente aún' : 'Todavía'} no aparece en el sistema. Apenas falten ${lead} min para que llegue, te avisamos.`;
}

/** "Avísame cuando venga mi bus": how long before, and that's it. TransMi can be closed right after. */
export default function BusAlertSheet({ stop, route, alert, onClose }: Props) {
    const { support, denied, allow } = usePush();
    const saveAlert = useAppStore((s) => s.saveBusAlert);
    const cancelAlert = useAppStore((s) => s.cancelBusAlert);
    const [lead, setLead] = useState<Lead>(alert?.lead ?? 5);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [created, setCreated] = useState<string | null>(null);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const ask = async () => {
        setSending(true);
        setError(null);
        try {
            if (!(await allow())) return;
            const subscription = await pushSubscription().catch(() => null);
            if (!subscription) {
                setError('Tu teléfono no pudo activar las notificaciones. Cierra TransMi, ábrela de nuevo e intenta otra vez.');
                return;
            }
            const answer = await api<BusAlertCreated>('/api/avisos/bus', {
                body: { subscription, stop: { code: stop.code, name: stop.name.slice(0, 80) }, route: { code: route.code, destination: route.name }, lead },
            });
            saveAlert({ id: answer.id, key: answer.key, stop, route, lead, createdAt: Date.now() });
            setCreated(outcome(answer, lead));
        } catch (err) {
            setError(whyFailed(err, 'activar el aviso'));
        } finally {
            setSending(false);
        }
    };

    // Out of wherever it was opened: a fixed panel inside a moving sheet moves with it
    return createPortal(
        <div className="fixed inset-0 z-[60] flex items-end justify-center lg:items-center lg:p-6" role="dialog" aria-modal="true" aria-labelledby="bus-alert-title">
            <button type="button" className="absolute inset-0 bg-black/50 animate-fade-in" onClick={onClose} aria-label="Cerrar" />
            <div className="relative w-full max-w-lg rounded-t-[24px] bg-background text-foreground border-t border-border p-5 pb-[max(env(safe-area-inset-bottom),20px)] animate-slide-up lg:rounded-[24px] lg:border lg:p-6">
                <div className="flex items-start justify-between gap-3">
                    <h2 id="bus-alert-title" className="font-signage text-28 font-bold leading-tight">{created ? 'Listo, te avisamos' : 'Avísame cuando venga'}</h2>
                    <button type="button" onClick={onClose} className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center hover:bg-accent" aria-label="Cerrar">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="mt-3 flex items-center gap-3">
                    <RouteBadge code={route.code} color={route.color} size="md" />
                    <div className="min-w-0">
                        <p className="font-signage text-18 font-semibold leading-tight truncate">{route.name}</p>
                        <p className="text-13 text-muted-foreground truncate">En {stop.name}</p>
                    </div>
                </div>

                {created ? (
                    <>
                        <p className="mt-4 text-15 leading-relaxed" role="status">{created}</p>
                        <p className="mt-2 text-13 text-muted-foreground">Ya puedes cerrar TransMi. El aviso dura hasta 2 horas y lo ves en el inicio.</p>
                        <button type="button" onClick={onClose} className="mt-5 w-full h-12 rounded-full bg-foreground text-background font-signage text-20 font-bold active:scale-[0.98]">Entendido</button>
                    </>
                ) : support !== 'ok' ? (
                    <p className="mt-4 rounded-2xl bg-secondary p-4 text-14 leading-relaxed">
                        {support === 'install'
                            ? <>En iPhone los avisos solo llegan con TransMi en tu pantalla de inicio. <Link href="/instalar" className="font-semibold underline underline-offset-4">Ver cómo instalarla</Link></>
                            : 'Este navegador no permite avisos. Abre TransMi en Chrome, Edge, Firefox o Safari.'}
                    </p>
                ) : denied ? (
                    <p className="mt-4 rounded-2xl bg-secondary p-4 text-14 leading-relaxed flex gap-3">
                        <BellOff className="w-4 h-4 mt-1 shrink-0" />
                        <span>Las notificaciones de TransMi están bloqueadas. Actívalas en los ajustes del teléfono y vuelve a intentarlo.</span>
                    </p>
                ) : (
                    <>
                        <fieldset className="mt-5">
                            <legend className="text-14 font-semibold">¿Cuánto antes de que llegue?</legend>
                            <div className="mt-2 grid grid-cols-3 gap-2">
                                {LEAD_OPTIONS.map((option) => (
                                    <label key={option} className={cn('flex h-14 cursor-pointer items-center justify-center rounded-xl border font-signage text-20 font-bold tabular transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring', lead === option ? 'border-foreground bg-foreground text-background' : 'border-border hover:bg-accent')}>
                                        <input type="radio" name="lead" value={option} checked={lead === option} onChange={() => setLead(option)} className="sr-only" />
                                        {option} min
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                        <p className="mt-3 text-13 leading-snug text-muted-foreground">Te llega una notificación aunque cierres TransMi o bloquees el teléfono. Los minutos se calculan con el tráfico de este momento, así que el bus puede llegar un poco antes o un poco después.</p>
                        {error && <p className="mt-3 text-14 text-warning" role="alert">{error}</p>}
                        <button type="button" onClick={ask} disabled={sending} className="mt-5 w-full h-12 rounded-full bg-foreground text-background font-signage text-20 font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-60">
                            {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <BellRing className="w-5 h-5" />} {alert ? 'Cambiar el aviso' : 'Avisarme'}
                        </button>
                        {alert && (
                            <button type="button" onClick={() => { cancelAlert(alert.id); onClose(); }} className="mt-2 w-full h-11 rounded-full text-14 font-semibold text-muted-foreground hover:bg-accent">
                                Quitar el aviso
                            </button>
                        )}
                    </>
                )}
            </div>
        </div>,
        document.body,
    );
}
