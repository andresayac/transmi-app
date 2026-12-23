'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BusFront, Check, Copy, Loader2, Share2, ShieldCheck, X } from 'lucide-react';
import type { ActiveTrip } from '@/stores/app';
import { useAppStore } from '@/stores/app';
import RouteBadge from '@/components/transit/RouteBadge';
import type { MyBus } from './useMyBus';
import type { ShareLink } from './useShareLink';
import { reportShare } from './useShareRelay';

interface ShareTripSheetProps {
    trip: ActiveTrip;
    currentLeg: number;
    /** Expected arrival, epoch ms */
    etaMs: number | null;
    /** The bus the rider is on, when it's known */
    bus: MyBus | null;
    link: ShareLink;
    onClose: () => void;
}

/**
 * "Sigue mi viaje": a short link anyone can open to watch the bus the rider is
 * on (and the next one after a transfer) and the expected arrival.
 */
export default function ShareTripSheet({ trip, currentLeg, etaMs, bus, link, onClose }: ShareTripSheetProps) {
    const shareName = useAppStore((s) => s.settings.shareName);
    const updateSettings = useAppStore((s) => s.updateSettings);
    const hasContact = useAppStore((s) => s.trustedContact !== null);
    const [name, setName] = useState(shareName);
    const [copied, setCopied] = useState(false);

    const leg = trip.itinerary.legs[currentLeg];
    const { creating, long, message } = link;

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    /** Save the name, and send it with the link if it changed after the link was made. */
    const remember = () => {
        const clean = name.trim();
        if (clean === shareName) return;
        updateSettings({ shareName: clean });
        if (trip.share) reportShare(trip.share, { leg: currentLeg, bus: bus?.label ?? null, eta: etaMs, by: clean });
    };

    const share = async () => {
        const url = link.url(name);
        if (!url) return;
        remember();
        try {
            if (navigator.share) {
                await navigator.share({ title: 'Sigue mi viaje', text: message, url });
                onClose();
                return;
            }
        } catch (err) {
            if ((err as Error).name === 'AbortError') return;
        }
        await copy();
    };

    const copy = async () => {
        const url = link.url(name);
        if (!url) return;
        remember();
        try {
            await navigator.clipboard.writeText(`${message} ${url}`);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        } catch { /* clipboard blocked: the link is visible to copy by hand */ }
    };

    return (
        <div className="fixed inset-0 z-[60] flex items-end justify-center lg:items-center lg:p-6" role="dialog" aria-modal="true" aria-labelledby="share-title">
            <button type="button" className="absolute inset-0 bg-black/50 animate-fade-in" onClick={onClose} aria-label="Cerrar" />
            <div className="relative w-full max-w-lg rounded-t-[24px] bg-background border-t border-border p-5 pb-[max(env(safe-area-inset-bottom),20px)] animate-slide-up lg:rounded-[24px] lg:border lg:p-6">
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <h2 id="share-title" className="font-signage text-28 font-bold leading-tight">Sigue mi viaje</h2>
                        <p className="text-14 text-muted-foreground">Envía un enlace para que vean tu bus y a qué hora llegas.</p>
                    </div>
                    <button type="button" onClick={onClose} className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center hover:bg-accent" aria-label="Cerrar">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* What the other person will see */}
                <div className="mt-4 rounded-2xl border border-border p-4">
                    {leg?.line && bus ? (
                        <div className="flex items-center gap-3">
                            <span className="relative w-10 h-10 shrink-0 rounded-full flex items-center justify-center bg-foreground text-background">
                                <BusFront className="w-5 h-5" />
                                <span className="absolute -right-0.5 -top-0.5 live-dot" />
                            </span>
                            <div className="min-w-0">
                                <p className="text-15 font-semibold flex items-center gap-2">Vas en el bus {bus.label} <RouteBadge code={leg.line.code} color={leg.line.color} size="xs" /></p>
                                <p className="text-13 text-muted-foreground">
                                    {long ? 'Quien abra el enlace verá este bus moverse en vivo.' : 'Verán este bus en vivo, y el siguiente si haces transbordo.'}
                                </p>
                            </div>
                        </div>
                    ) : (
                        <div className="flex items-center gap-3">
                            <span className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center bg-secondary">
                                <BusFront className="w-5 h-5 text-muted-foreground" />
                            </span>
                            <p className="text-13 text-muted-foreground">
                                {long
                                    ? 'Verán tu ruta y la hora estimada de llegada.'
                                    : 'Verán tu ruta y la hora estimada. Cuando TransMi reconozca tu bus, también en los transbordos, lo verán moverse en vivo.'}
                            </p>
                        </div>
                    )}
                </div>

                <label className="mt-4 block">
                    <span className="text-13 text-muted-foreground">Tu nombre (opcional)</span>
                    <input
                        value={name}
                        onChange={(e) => setName(e.target.value.slice(0, 40))}
                        onBlur={remember}
                        placeholder="Para que sepan quién comparte"
                        autoComplete="given-name"
                        className="mt-1 w-full h-11 rounded-xl bg-secondary px-3.5 text-16 outline-none focus:ring-2 focus:ring-ring"
                    />
                </label>

                <p className="mt-4 rounded-xl bg-secondary px-3.5 py-3 text-14 leading-snug">
                    {message}{' '}
                    <span className="text-muted-foreground break-all">
                        {creating ? 'creando enlace…' : long ? `${window.location.host}/sigue#…` : link.url(name).replace(/^https?:\/\//, '')}
                    </span>
                </p>

                <div className="mt-4 flex gap-2">
                    <button
                        type="button"
                        onClick={share}
                        disabled={creating}
                        className="flex-1 h-12 rounded-full bg-foreground text-background font-signage text-20 font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-60"
                    >
                        {creating ? <Loader2 className="w-5 h-5 animate-spin" /> : <Share2 className="w-5 h-5" />} Compartir
                    </button>
                    <button
                        type="button"
                        onClick={copy}
                        disabled={creating}
                        className="h-12 px-4 rounded-full border border-border inline-flex items-center gap-2 text-14 font-semibold active:scale-[0.98] disabled:opacity-60"
                    >
                        {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        {copied ? 'Copiado' : 'Copiar'}
                    </button>
                </div>

                <p className="mt-3 flex items-start gap-1.5 text-12 text-muted-foreground">
                    <ShieldCheck className="w-3.5 h-3.5 mt-px shrink-0" />
                    {long
                        ? 'El enlace muestra el bus y tu destino, nunca de dónde saliste ni la ubicación de tu celular. No se guarda en ningún servidor.'
                        : 'El enlace muestra el bus y tu destino, nunca de dónde saliste ni la ubicación de tu celular. Para seguir tus transbordos, TransMi solo recibe en qué bus vas, y borra el viaje a los 3 días.'}
                </p>
                {!hasContact && (
                    <p className="mt-3 text-13 text-muted-foreground">
                        ¿Siempre le avisas a la misma persona? <Link href="/ajustes#contacto" className="font-semibold text-foreground underline underline-offset-4">Guárdala como contacto de confianza</Link>
                    </p>
                )}
            </div>
        </div>
    );
}
