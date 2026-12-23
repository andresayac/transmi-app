'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { wipePhone } from '@/lib/wipe';
import { useAppStore } from '@/stores/app';
import { SettingLink } from './SettingRow';

type Erase = 'searches' | 'trips' | 'all';

const QUESTION: Record<Erase, { title: string; detail: React.ReactNode; yes: string }> = {
    searches: { title: '¿Borrar tus búsquedas?', detail: 'Son las que ves en Explorar.', yes: 'Sí, borrarlas' },
    trips: { title: '¿Borrar tu historial de viajes?', detail: 'También se borran tus estadísticas y la rutina que TransMi aprendió de ellos.', yes: 'Sí, borrarlo' },
    all: {
        title: '¿Borrar todo de este teléfono?',
        detail: <>Tus lugares, rutas, viajes, tu contacto de confianza, tu TuLlave y tus ajustes. También se quitan los avisos. No se puede deshacer: si los quieres en otro teléfono, <Link href="/pasar" className="font-medium text-foreground underline underline-offset-4">pásalos primero</Link>.</>,
        yes: 'Sí, borrar todo',
    },
};

/** What TransMi knows about the rider lives only here: taking it to another phone, or erasing it. */
export default function YourData() {
    const toast = useToast();
    const searches = useAppStore((s) => s.searchHistory.length);
    const clearSearches = useAppStore((s) => s.clearSearches);
    const trips = useAppStore((s) => s.trips.length);
    const clearTrips = useAppStore((s) => s.clearTrips);
    const [asking, setAsking] = useState<Erase | null>(null);
    const [erasing, setErasing] = useState(false);

    const erase = async () => {
        if (asking === 'all') {
            setErasing(true);
            return wipePhone();
        }
        if (asking === 'searches') clearSearches();
        else clearTrips();
        toast.show(asking === 'searches' ? 'Búsquedas borradas' : 'Viajes borrados', 'info');
        setAsking(null);
    };

    const chip = 'h-10 rounded-full border border-border px-4 text-13 font-medium transition hover:bg-accent active:scale-95';

    return (
        <section id="tus-datos" aria-labelledby="datos-title" className="scroll-mt-24">
            <h2 id="datos-title" className="font-signage text-24 font-bold">Tus datos</h2>
            <p className="text-14 text-muted-foreground">Tus lugares y viajes se guardan solo en este dispositivo.</p>
            <div className="mt-1 divide-y divide-border">
                <SettingLink href="/pasar" title="Pasar a otro teléfono" hint="Con un código, sin crear una cuenta" />
                {asking ? (
                    <div className="py-4" role="group" aria-labelledby="borrar-title">
                        <p id="borrar-title" className="text-15 font-semibold">{QUESTION[asking].title}</p>
                        <p className="mt-0.5 text-14 text-muted-foreground">{QUESTION[asking].detail}</p>
                        <div className="mt-3 flex gap-2">
                            <button type="button" onClick={erase} disabled={erasing} className="h-11 rounded-full bg-foreground px-5 text-14 font-semibold text-background disabled:opacity-60">{erasing ? 'Borrando…' : QUESTION[asking].yes}</button>
                            <button type="button" onClick={() => setAsking(null)} disabled={erasing} className="h-11 rounded-full bg-secondary px-5 text-14 font-semibold">Cancelar</button>
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-wrap gap-2 py-4">
                        {searches > 0 && <button type="button" onClick={() => setAsking('searches')} className={chip}>Borrar búsquedas</button>}
                        {trips > 0 && <button type="button" onClick={() => setAsking('trips')} className={chip}>Borrar viajes</button>}
                        <button type="button" onClick={() => setAsking('all')} className={`${chip} inline-flex items-center gap-1.5 text-destructive`}><Trash2 className="h-4 w-4" /> Borrar todo</button>
                    </div>
                )}
            </div>
        </section>
    );
}
