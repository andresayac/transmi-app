import { ArrowDown, ArrowUp } from 'lucide-react';

/** Up and down, to put a list in order. */
export default function MoveButtons({ name, first, last, onMove }: { name: string; first: boolean; last: boolean; onMove: (by: -1 | 1) => void }) {
    const button = 'flex h-10 w-10 items-center justify-center rounded-full border border-border transition hover:bg-accent active:scale-90 disabled:opacity-30';
    return (
        <span className="flex shrink-0 gap-1.5">
            <button type="button" disabled={first} onClick={() => onMove(-1)} className={button} aria-label={`Subir ${name}`}><ArrowUp className="h-4 w-4" /></button>
            <button type="button" disabled={last} onClick={() => onMove(1)} className={button} aria-label={`Bajar ${name}`}><ArrowDown className="h-4 w-4" /></button>
        </span>
    );
}
