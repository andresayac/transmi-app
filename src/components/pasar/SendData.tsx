'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CircleCheck, Copy, KeyRound, Loader2 } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { api, whyFailed } from '@/lib/api';
import { backupOf, contentsOf, formatCode, newCode, seal, TRANSFER_MS } from '@/lib/transfer';
import { useAppStore } from '@/stores/app';
import QrCode from './QrCode';

const ASK_EVERY_MS = 3000;

interface Offer {
    id: string;
    code: string;
    until: number;
}

/** The phone the data is on: makes a code, and waits for the other phone to use it. */
export default function SendData() {
    const toast = useToast();
    const [offer, setOffer] = useState<Offer | null>(null);
    const [step, setStep] = useState<'idle' | 'creating' | 'waiting' | 'done' | 'expired'>('idle');
    const [error, setError] = useState<string | null>(null);

    const create = async () => {
        setStep('creating');
        setError(null);
        try {
            const code = newCode();
            const { id, box } = await seal(backupOf(useAppStore.getState()), code);
            await api('/api/pasar', { body: { id, box } });
            setOffer({ id, code, until: Date.now() + TRANSFER_MS });
            setStep('waiting');
        } catch (err) {
            setError(whyFailed(err, 'crear el código'));
            setStep('idle');
        }
    };

    useEffect(() => {
        if (step !== 'waiting' || !offer) return;
        const timer = setInterval(() => {
            if (Date.now() > offer.until) return setStep('expired');
            if (document.hidden) return;
            void api<{ taken: boolean | null }>(`/api/pasar/${offer.id}?estado=1`, { cache: 'no-store' })
                .then(({ taken }) => { if (taken !== false) setStep(taken ? 'done' : 'expired'); })
                .catch(() => undefined);
        }, ASK_EVERY_MS);
        return () => clearInterval(timer);
    }, [step, offer]);

    const button = 'inline-flex h-12 items-center justify-center gap-2 rounded-full bg-foreground px-6 text-15 font-semibold text-background transition active:scale-[0.98] disabled:opacity-60';

    if (step === 'done') {
        return (
            <div className="rounded-2xl border border-border p-5" role="status">
                <CircleCheck className="h-8 w-8 text-success" aria-hidden />
                <h2 className="mt-3 font-signage text-24 font-bold leading-tight">Tus datos ya están en el otro teléfono</h2>
                <p className="mt-1 text-14 text-muted-foreground">Aquí también siguen. Si ya no vas a usar este teléfono, bórralos.</p>
                <Link href="/ajustes#tus-datos" className="mt-4 inline-flex h-11 items-center rounded-full border border-border px-5 text-14 font-semibold hover:bg-accent">Borrarlos de este teléfono</Link>
            </div>
        );
    }

    if (step === 'waiting' && offer) {
        const link = `${window.location.origin}/pasar#${offer.code}`;
        const copy = () => navigator.clipboard.writeText(link).then(() => toast.show('Enlace copiado', 'success'), () => toast.show('No se pudo copiar: escribe el código', 'error'));
        return (
            <div className="rounded-2xl border border-border p-5">
                <h2 className="font-signage text-24 font-bold leading-tight">En el otro teléfono</h2>
                <p className="mt-1 text-15">Escanea este código con la cámara, o abre TransMi en <b className="font-semibold">Ajustes → Pasar a otro teléfono</b> y escríbelo.</p>
                <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-center">
                    <QrCode text={link} label="Código QR para abrir en el otro teléfono" className="w-52 shrink-0 rounded-xl border border-border" />
                    <div className="text-center sm:text-left">
                        <p className="font-signage tabular text-34 font-bold leading-none tracking-wide" data-testid="codigo">{formatCode(offer.code)}</p>
                        <button type="button" onClick={copy} className="mt-3 inline-flex h-10 items-center gap-2 rounded-full border border-border px-4 text-14 font-medium hover:bg-accent"><Copy className="h-4 w-4" /> Copiar enlace</button>
                    </div>
                </div>
                <p className="mt-4 flex items-center gap-2 text-14 text-muted-foreground" role="status"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Esperando al otro teléfono. El código sirve 15 minutos y una sola vez.</p>
                <p className="mt-2 text-13 text-muted-foreground">No lo compartas con nadie más: quien lo tenga puede ver tus lugares y tus viajes.</p>
            </div>
        );
    }

    return (
        <div>
            <h2 className="font-signage text-24 font-bold leading-tight">Este teléfono tiene los datos</h2>
            <ul className="mt-2 list-disc space-y-0.5 pl-5 text-15 marker:text-muted-foreground">
                {contentsOf(backupOf(useAppStore.getState())).map((line) => <li key={line}>{line}</li>)}
            </ul>
            <p className="mt-2 text-13 text-muted-foreground">Se cifran aquí antes de salir: el servidor de TransMi los guarda unos minutos y no puede leerlos.</p>
            {step === 'expired' && <p className="mt-3 text-14 text-warning" role="status">El código venció sin usarse. Crea otro cuando tengas el teléfono nuevo a la mano.</p>}
            {error && <p className="mt-3 text-14 text-warning" role="alert">{error}</p>}
            <button type="button" onClick={create} disabled={step === 'creating'} className={`mt-4 ${button}`}>
                {step === 'creating' ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} Crear código
            </button>
        </div>
    );
}
