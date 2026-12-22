'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Download, Loader2, Share2 } from 'lucide-react';
import AppHeader from '@/components/layout/AppHeader';
import { installGuide } from '@/components/pwa/installSteps';
import Segmented from '@/components/ui/Segmented';
import Steps from '@/components/ui/Steps';
import { useToast } from '@/components/ui/Toast';
import { useInstall } from '@/hooks/useInstall';
import type { Device } from '@/lib/pwa';

const BENEFITS = [
    ['Abre sin señal', 'Tu viaje en curso, tus lugares y tus rutas guardadas siguen ahí dentro de la estación.'],
    ['Te avisa con el teléfono bloqueado', 'Antes de tu parada, aunque uses otra app. En iPhone solo funciona instalada.'],
    ['Casi no ocupa espacio', 'No pasa por ninguna tienda y se actualiza sola.'],
];

type System = Device['os'];

/** What each system uses most, to show its steps to someone on another device */
const TYPICAL: Record<System, Device> = {
    android: { os: 'android', browser: 'chrome' },
    ios: { os: 'ios', browser: 'safari' },
    desktop: { os: 'desktop', browser: 'chrome' },
};

/** Installing TransMi on this device, or on someone else's: a page to share. */
export default function InstalarPage() {
    const toast = useToast();
    const { state, device, install } = useInstall();
    const [chosen, setChosen] = useState<System | null>(null);
    const [installing, setInstalling] = useState(false);

    const system = chosen ?? device?.os ?? 'android';
    const guide = installGuide(device?.os === system ? device : TYPICAL[system]);
    const here = device?.os === system;

    const start = async () => {
        setInstalling(true);
        const accepted = await install();
        setInstalling(false);
        if (accepted) toast.show('Listo: busca TransMi en tu pantalla de inicio', 'success');
    };

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            toast.show('Enlace copiado', 'success');
        } catch {
            toast.show('No se pudo copiar: cópialo desde la barra de direcciones', 'error');
        }
    };

    const share = async () => {
        if (!navigator.share) return copy();
        // Closing the share sheet isn't an error
        await navigator.share({ title: 'TransMi', text: 'Instala TransMi: buses en vivo y viajes por Bogotá', url: window.location.href }).catch(() => undefined);
    };

    return (
        <div className="safe-bottom">
            <AppHeader title="Instala TransMi" width="narrow" />

            <main className="px-4 pt-5 space-y-9 lg:max-w-3xl lg:mx-auto lg:px-8 lg:pt-4">
                <section>
                    <div className="flex items-center gap-4">
                        {/* eslint-disable-next-line @next/next/no-img-element -- the same small icon the phone will show */}
                        <img src="/icon-192.png" alt="" width={72} height={72} className="w-[72px] h-[72px] shrink-0" />
                        <p className="text-15 text-muted-foreground">Queda en tu pantalla de inicio como cualquier app. Es gratis y no necesitas cuenta.</p>
                    </div>

                    {state === 'installed' && (
                        <p className="mt-4 flex items-center gap-3 rounded-2xl bg-secondary p-4 text-15 font-semibold">
                            <Check className="h-5 w-5 shrink-0" /> Ya la tienes instalada en este dispositivo
                        </p>
                    )}
                    {state === 'offer' && (
                        <button type="button" onClick={start} className="mt-4 h-12 w-full rounded-full bg-foreground text-background text-16 font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.99] transition sm:w-auto sm:px-8">
                            <Download className="h-5 w-5" /> Instalar ahora
                        </button>
                    )}
                    {installing && (
                        <p className="mt-3 inline-flex items-center gap-2 text-13 text-muted-foreground" role="status">
                            <Loader2 className="h-4 w-4 animate-spin" /> Confirma en la ventana de tu navegador
                        </p>
                    )}
                </section>

                <section aria-labelledby="pasos-title">
                    <h2 id="pasos-title" className="font-signage text-24 font-bold mb-3">Paso a paso</h2>
                    <Segmented<System>
                        label="Dispositivo"
                        value={system}
                        onChange={setChosen}
                        options={[{ value: 'android', label: 'Android' }, { value: 'ios', label: 'iPhone y iPad' }, { value: 'desktop', label: 'Computador' }]}
                        className="w-full sm:w-auto mb-4"
                    />
                    {device && (
                        <>
                            <p className="text-14 text-muted-foreground mb-3">{guide.where}{here || guide.elsewhere ? '' : ', con TransMi abierta'}:</p>
                            <Steps steps={guide.steps} />
                            {guide.note && <p className="mt-3 text-13 text-muted-foreground">{guide.note}</p>}
                            {guide.elsewhere && (
                                <button type="button" onClick={copy} className="mt-4 h-11 px-5 rounded-full border border-border text-14 font-semibold inline-flex items-center gap-2 hover:bg-accent active:scale-95 transition">
                                    <Copy className="h-4 w-4" /> Copiar el enlace
                                </button>
                            )}
                        </>
                    )}
                </section>

                <section aria-labelledby="ventajas-title">
                    <h2 id="ventajas-title" className="font-signage text-24 font-bold mb-3">Qué ganas</h2>
                    <ul className="divide-y divide-border rounded-2xl border border-border px-4">
                        {BENEFITS.map(([title, text]) => (
                            <li key={title} className="py-3">
                                <p className="text-15 font-semibold">{title}</p>
                                <p className="text-14 text-muted-foreground">{text}</p>
                            </li>
                        ))}
                    </ul>
                    <p className="mt-3 text-13 text-muted-foreground">
                        Sin internet no hay buses en vivo, mapa ni viajes nuevos. Los avisos se encienden en <Link href="/favoritos#ajustes" className="underline underline-offset-4 text-foreground">Ajustes</Link>.
                    </p>
                </section>

                <section aria-labelledby="compartir-title">
                    <h2 id="compartir-title" className="font-signage text-24 font-bold mb-1">¿Le sirve a alguien más?</h2>
                    <p className="text-14 text-muted-foreground mb-3">Esta página le muestra los pasos de su propio teléfono.</p>
                    <button type="button" onClick={share} className="h-11 px-5 rounded-full border border-border text-14 font-semibold inline-flex items-center gap-2 hover:bg-accent active:scale-95 transition">
                        <Share2 className="h-4 w-4" /> Compartir
                    </button>
                </section>
            </main>
        </div>
    );
}
