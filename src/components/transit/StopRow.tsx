import Link from 'next/link';
import { stopHref } from '@/lib/routes';
import type { StationMapEntry } from '@/types/station';
import { cn } from '@/lib/utils';

/** A station (square) or an SITP stop (round) in a list: opens its page. `aside`: how far it is, for example. */
export default function StopRow({ stop, aside }: { stop: Pick<StationMapEntry, 'codigo' | 'nombre' | 'direccion' | 'sistema'>; aside?: string }) {
    const station = stop.sistema === 'TransMilenio';
    return (
        <Link href={stopHref(stop.codigo)} prefetch={false} className="flex items-center gap-3 border-b border-border py-3 transition last:border-0 hover:bg-accent/40 active:bg-accent">
            <span className="flex w-11 shrink-0 justify-center" aria-hidden>
                <span className={cn('border-[3px] bg-background', station ? 'h-5 w-5 rounded-[5px] border-foreground' : 'h-4 w-4 rounded-full border-muted-foreground')} />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block truncate font-signage text-18 font-semibold leading-tight">{stop.nombre}</span>
                <span className="block truncate text-12 text-muted-foreground">{station ? 'Estación TransMilenio' : 'Paradero SITP'} · {stop.direccion}</span>
            </span>
            {aside && <span className="shrink-0 text-13 text-muted-foreground tabular">{aside}</span>}
        </Link>
    );
}
