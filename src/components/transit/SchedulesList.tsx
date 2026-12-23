import { CalendarClock } from 'lucide-react';
import { bogotaNow, CONVENTION_LABELS, conventionAppliesTo, formatTime, parseClock, type ScheduleEntry, serviceDay } from '@/lib/schedule';
import { cn } from '@/lib/utils';

const clock = (time: string) => formatTime(new Date(2000, 0, 1, 0, parseClock(time)));

/** When the first and the last bus leave, per kind of day, with today's marked. */
export default function SchedulesList({ schedules }: { schedules: ScheduleEntry[] }) {
    if (!schedules.length) {
        return (
            <div className="flex items-start gap-3 rounded-2xl bg-secondary p-4 text-14 text-muted-foreground">
                <CalendarClock className="mt-0.5 h-5 w-5 shrink-0" />
                Esta ruta no publica horarios. Revisa las llegadas en vivo de cada parada.
            </div>
        );
    }
    const today = serviceDay(bogotaNow());
    return (
        <div>
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border">
                {schedules.map((h, i) => {
                    const isToday = conventionAppliesTo(h.convencion, today);
                    return (
                        // The server's clock may be on another day than the rider's screen
                        <li key={`${h.convencion}-${i}`} suppressHydrationWarning className={cn('flex items-center justify-between gap-3 px-4 py-3', isToday && 'bg-accent')}>
                            <p className="min-w-0 text-15 font-semibold">{CONVENTION_LABELS[h.convencion?.toUpperCase().trim()] || h.convencion}</p>
                            <p className="shrink-0 font-signage text-19 font-bold tabular">{clock(h.hora_inicio)} – {clock(h.hora_fin)}</p>
                        </li>
                    );
                })}
            </ul>
            <p className="mt-2 text-13 text-muted-foreground">Es la hora en que salen del inicio de la ruta el primer y el último bus. A tu parada llegan después.</p>
        </div>
    );
}
