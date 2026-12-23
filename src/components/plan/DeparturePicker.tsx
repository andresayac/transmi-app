'use client';

import type { Departure } from './utils';
import { cn } from '@/lib/utils';

interface DeparturePickerProps {
    value: Departure;
    /** Today in Bogotá, yyyy-MM-dd: the default and the earliest date */
    today: string;
    nowTime: string;
    onChange: (value: Departure) => void;
}

const MODES: [Departure['mode'], string][] = [['now', 'Salir ahora'], ['at', 'Salir a las'], ['by', 'Llegar a las']];
const input = 'h-9 px-2 rounded-lg bg-secondary text-16 text-foreground outline-none focus:ring-2 focus:ring-ring tabular';

/** Now, or a day and an hour (Bogotá time) to leave or to be there. */
export default function DeparturePicker({ value, today, nowTime, onChange }: DeparturePickerProps) {
    const what = value.mode === 'by' ? 'llegada' : 'salida';
    return (
        <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-secondary p-1" role="radiogroup" aria-label="Cuándo viajas">
                {MODES.map(([mode, label]) => (
                    <button
                        key={mode}
                        type="button"
                        role="radio"
                        aria-checked={value.mode === mode}
                        onClick={() => onChange(mode === 'now' ? { ...value, mode } : { mode, date: value.date || today, time: value.time || nowTime })}
                        className={cn('h-8 rounded-full px-3 text-13 font-semibold transition-colors', value.mode === mode ? 'bg-foreground text-background' : 'text-muted-foreground')}
                    >
                        {label}
                    </button>
                ))}
            </div>
            {value.mode !== 'now' && (
                <div className="flex items-center gap-2">
                    <input
                        type="date"
                        value={value.date}
                        min={today}
                        onChange={(e) => e.target.value && onChange({ ...value, date: e.target.value })}
                        className={input}
                        aria-label={`Día de ${what}`}
                    />
                    <input
                        type="time"
                        value={value.time}
                        onChange={(e) => e.target.value && onChange({ ...value, time: e.target.value })}
                        className={input}
                        aria-label={`Hora de ${what}`}
                    />
                </div>
            )}
        </div>
    );
}
