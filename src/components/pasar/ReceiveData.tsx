'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CircleCheck, Download, Loader2 } from 'lucide-react';
import { api, ApiError, whyFailed } from '@/lib/api';
import { currentDevice, isStandalone } from '@/lib/pwa';
import { type Backup, contentsOf, formatCode, mergeBackup, parseCode, transferId, unseal } from '@/lib/transfer';
import { useAppStore } from '@/stores/app';

/** What this phone keeps instead of what comes: there's room for only one. */
function staying(coming: Backup): string[] {
    const { home, work, trustedContact, cardNumber } = useAppStore.getState();
    return [home && coming.home && 'Casa', work && coming.work && 'Trabajo', trustedContact && coming.trustedContact && 'tu contacto de confianza', cardNumber && coming.cardNumber && 'tu TuLlave'].filter((name): name is string => !!name);
}

/** The new phone: with the code, shows what's coming and adds it to what's here. `scanned` comes in the address. */
export default function ReceiveData({ scanned }: { scanned: string | null }) {
    const [text, setText] = useState(scanned ? formatCode(scanned) : '');
    const [step, setStep] = useState<'code' | 'looking' | 'preview' | 'done'>('code');
    const [found, setFound] = useState<{ id: string; backup: Backup } | null>(null);
    const [error, setError] = useState<string | null>(null);

    const look = async (written: string) => {
        const code = parseCode(written);
        if (!code) return setError('El código tiene 12 letras y números. Revísalo en el otro teléfono.');
        setStep('looking');
        setError(null);
        try {
            const id = await transferId(code);
            const { box } = await api<{ box: string }>(`/api/pasar/${id}`, { cache: 'no-store' });
            setFound({ id, backup: await unseal(box, code) });
            setStep('preview');
        } catch (err) {
            setError(err instanceof ApiError ? whyFailed(err, 'traer tus datos') : 'No pudimos abrir esos datos. Crea otro código en el teléfono de antes.');
            setStep('code');
        }
    };

    // Scanned: the rider already gave the code
    const started = useRef(false);
    useEffect(() => {
        if (!scanned || started.current) return;
        started.current = true;
        void look(scanned);
    });

    const bring = () => {
        if (!found) return;
        useAppStore.setState(mergeBackup(useAppStore.getState(), found.backup));
        void api(`/api/pasar/${found.id}`, { method: 'DELETE', keepalive: true }).catch(() => undefined);
        setStep('done');
    };

    const button = 'inline-flex h-12 items-center justify-center gap-2 rounded-full bg-foreground px-6 text-15 font-semibold text-background transition active:scale-[0.98] disabled:opacity-60';

    if (step === 'done') {
        return (
            <div className="rounded-2xl border border-border p-5" role="status">
                <CircleCheck className="h-8 w-8 text-success" aria-hidden />
                <h2 className="mt-3 font-signage text-24 font-bold leading-tight">Listo, ya tienes todo aquí</h2>
                <p className="mt-1 text-14 text-muted-foreground">Los avisos con la app cerrada se activan aparte en cada teléfono.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                    <Link href="/" className="inline-flex h-11 items-center rounded-full bg-foreground px-5 text-14 font-semibold text-background">Ir al inicio</Link>
                    <Link href="/favoritos" className="inline-flex h-11 items-center rounded-full border border-border px-5 text-14 font-semibold hover:bg-accent">Ver mis guardados</Link>
                </div>
            </div>
        );
    }

    if (step === 'preview' && found) {
        const kept = staying(found.backup);
        return (
            <div className="rounded-2xl border border-border p-5">
                <h2 className="font-signage text-24 font-bold leading-tight">Esto es lo que llega</h2>
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-15 marker:text-muted-foreground">
                    {contentsOf(found.backup).map((line) => <li key={line}>{line}</li>)}
                </ul>
                <p className="mt-2 text-13 text-muted-foreground">
                    Se suma a lo que ya hay en este teléfono, sin borrar nada.
                    {kept.length > 0 && ` De ${new Intl.ListFormat('es').format(kept)} se queda lo que tienes aquí.`}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" onClick={bring} className={button}><Download className="h-4 w-4" /> Traer a este teléfono</button>
                    <button type="button" onClick={() => { setFound(null); setStep('code'); }} className="h-12 rounded-full px-5 text-15 font-semibold hover:bg-accent">Cancelar</button>
                </div>
            </div>
        );
    }

    // Safari and the installed app don't share what they store
    const wrongPlace = scanned !== null && currentDevice().os === 'ios' && !isStandalone();

    return (
        <form onSubmit={(e) => { e.preventDefault(); void look(text); }}>
            <h2 className="font-signage text-24 font-bold leading-tight">Este es el teléfono nuevo</h2>
            <label className="mt-2 block text-15">
                Escribe el código que muestra el otro teléfono
                <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="XXXX-XXXX-XXXX"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    className="mt-2 block h-12 w-full max-w-xs rounded-xl bg-secondary px-3.5 font-signage text-24 font-semibold uppercase tracking-wide outline-none placeholder:text-muted-foreground/50 focus:ring-2 focus:ring-ring"
                />
            </label>
            {wrongPlace && <p className="mt-3 rounded-xl bg-secondary px-3.5 py-3 text-14">¿Ya instalaste TransMi en este iPhone? Ábrela desde su ícono y escribe el código ahí: Safari y la app instalada guardan sus datos por separado.</p>}
            {error && <p className="mt-3 text-14 text-warning" role="alert">{error}</p>}
            <button type="submit" disabled={step === 'looking' || !text.trim()} className={`mt-4 ${button}`}>
                {step === 'looking' && <Loader2 className="h-4 w-4 animate-spin" />} {step === 'looking' ? 'Buscando tus datos…' : 'Buscar mis datos'}
            </button>
        </form>
    );
}
