import type { Occupancy } from '@/types/transit';

const LEVEL: Partial<Record<Occupancy, { bars: number; words: string }>> = {
    VACIO: { bars: 1, words: 'con espacio' },
    MEDIO: { bars: 2, words: 'medio lleno' },
    LLENO: { bars: 3, words: 'lleno' },
};

/** "con espacio", "medio lleno", "lleno"; null when the bus doesn't say. */
export const howFull = (bus?: Occupancy) => (bus && LEVEL[bus]?.words) || null;

/** Is the one after it worth waiting for? Only when the first one isn't empty and that one is emptier. */
export function emptierNext(first?: Occupancy, next?: Occupancy): boolean {
    const a = first && LEVEL[first], b = next && LEVEL[next];
    return !!a && !!b && b.bars < a.bars;
}

/** "el primero viene lleno; el siguiente, con espacio" */
export function fullnessText(first?: Occupancy, next?: Occupancy): string | null {
    const words = howFull(first);
    if (!words) return null;
    return emptierNext(first, next) ? `el primero viene ${words}; el siguiente, ${howFull(next)}` : `viene ${words}`;
}
