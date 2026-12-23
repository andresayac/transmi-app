import { describe, expect, it } from 'vitest';
import { atClock, bogotaClock, isActiveNow, isAmongLast, operatesToday, type ScheduleEntry, serviceLabel, serviceNow, serviceText } from './schedule';

// October 2026: the 26th is a Monday, the 30th a Friday. Monday, November 2 is a festivo.
const at = (month: number, day: number, hour: number, minute = 0) => new Date(2026, month - 1, day, hour, minute);
const row = (convencion: string, hora_inicio: string, hora_fin: string): ScheduleEntry[] => [{ convencion, hora_inicio, hora_fin }];

describe('service that ends after midnight', () => {
    const weekdays = row('L-V', '4:30 AM', '12:30 AM');

    it('belongs to the day it started', () => {
        expect(isActiveNow(weekdays, at(10, 30, 23, 50))).toBe(true); // Friday night
        expect(isActiveNow(weekdays, at(10, 31, 0, 10))).toBe(true); // still Friday's service
        expect(isActiveNow(weekdays, at(10, 31, 0, 31))).toBe(false); // over
        expect(isActiveNow(weekdays, at(10, 31, 10))).toBe(false); // Saturday morning
    });

    it("doesn't start before its first day", () => {
        expect(isActiveNow(weekdays, at(10, 26, 0, 10))).toBe(false); // Monday 00:10: Sunday had no L-V service
        expect(isActiveNow(weekdays, at(10, 27, 0, 10))).toBe(true); // Tuesday 00:10: Monday's
    });

    it('covers Saturday night into Sunday for L-S', () => {
        const mondayToSaturday = row('L-S', '4:00 AM', '12:30 AM');
        expect(isActiveNow(mondayToSaturday, at(11, 1, 0, 20))).toBe(true);
        expect(isActiveNow(mondayToSaturday, at(11, 1, 5))).toBe(false);
    });

    it('follows festivos on both sides of midnight', () => {
        expect(isActiveNow(weekdays, at(11, 2, 10))).toBe(false); // festivo: Sunday service
        expect(isActiveNow(weekdays, at(11, 3, 0, 10))).toBe(false); // the festivo had no L-V service to finish
        expect(isActiveNow(row('D-F', '5:00 AM', '12:30 AM'), at(11, 3, 0, 10))).toBe(true);
    });

    it('reads an end written past 24 h and midnight itself', () => {
        expect(isActiveNow(row('L-V', '04:30', '24:30'), at(10, 31, 0, 10))).toBe(true);
        expect(isActiveNow(row('L-V', '4:30 AM', '12:00 AM'), at(10, 30, 23, 59))).toBe(true);
        expect(isActiveNow(row('L-V', '4:30 AM', '12:00 AM'), at(10, 31, 0, 1))).toBe(false);
    });
});

describe('isActiveNow', () => {
    it('follows a daytime timetable', () => {
        const peak = row('L-V', '5:00 AM', '8:30 AM');
        expect(isActiveNow(peak, at(10, 28, 4, 59))).toBe(false);
        expect(isActiveNow(peak, at(10, 28, 7))).toBe(true);
        expect(isActiveNow(peak, at(10, 28, 9))).toBe(false);
        expect(isActiveNow([...peak, ...row('S', '6:00 AM', '3:00 PM')], at(10, 31, 14))).toBe(true);
    });

    it("doesn't guess without a timetable", () => {
        expect(isActiveNow([])).toBeNull();
        expect(isActiveNow(undefined)).toBeNull();
    });
});

describe('operatesToday', () => {
    it("counts last night's service until it ends", () => {
        const weekdays = row('L-V', '4:30 AM', '12:30 AM');
        expect(operatesToday(weekdays, at(10, 31, 0, 10))).toBe(true);
        expect(operatesToday(weekdays, at(10, 31, 10))).toBe(false);
        expect(operatesToday(weekdays, at(10, 28, 2))).toBe(true); // runs later today
    });
});

describe('first and last bus', () => {
    const daily = [...row('L-S', '4:00 AM', '11:00 PM'), ...row('D-F', '5:00 AM', '10:00 PM')];
    const says = (horarios: ScheduleEntry[], now: Date) => serviceText(serviceNow(horarios, now)!, now);

    it('says when the last one leaves, and warns when it is near', () => {
        expect(says(daily, at(10, 28, 14))).toBe('Operando ahora. El último bus sale a las 11:00 pm.');
        expect(says(daily, at(10, 28, 22, 35))).toBe('El último bus sale a las 11:00 pm, en 25 min.');
        expect(says(daily, at(10, 28, 23, 0))).toBe('El último bus está saliendo ahora.');
        expect(serviceLabel(serviceNow(daily, at(10, 28, 22, 35))!, at(10, 28, 22, 35))).toBe('último bus a las 11:00 pm');
    });

    it("doesn't close the route while the last bus is still on its way", () => {
        expect(says(daily, at(10, 28, 23, 40))).toBe('El último bus salió a las 11:00 pm. Puede que aún venga en camino.');
        expect(says(daily, at(10, 29, 0, 50))).toBe('El último bus salió a las 11:00 pm. Puede que aún venga en camino.');
        expect(says(daily, at(10, 29, 1, 30))).toBe('Fuera de horario. El primer bus sale hoy a las 4:00 am.');
    });

    it('knows the day it comes back, festivos included', () => {
        expect(says(row('L-V', '4:00 AM', '8:30 AM'), at(10, 28, 12))).toBe('Fuera de horario. El primer bus sale mañana a las 4:00 am.');
        // Friday October 30; Monday November 2 is a festivo
        expect(says(row('L-V', '4:00 AM', '8:30 AM'), at(10, 30, 12))).toBe('Fuera de horario. El primer bus sale el martes a las 4:00 am.');
        expect(serviceLabel(serviceNow(daily, at(11, 1, 3))!, at(11, 1, 3))).toBe('vuelve hoy a las 5:00 am');
    });

    it('explains the routes that only run at peak hours', () => {
        const peak = [...row('L-V', '4:00 AM', '8:30 AM'), ...row('L-V', '1:00 PM', '7:00 PM')];
        expect(says(peak, at(10, 28, 7))).toBe('Operando hasta las 8:30 am, y otra vez desde la 1:00 pm.');
        expect(says(peak, at(10, 28, 15))).toBe('Operando ahora. El último bus sale a las 7:00 pm.');
        expect(serviceNow([])).toBeNull();
    });
});

describe('isAmongLast', () => {
    it('is for the end of the day, not for the end of the morning peak', () => {
        const allDay = row('L-S', '4:30 AM', '11:00 PM');
        expect([at(10, 26, 20), at(10, 26, 22, 50), at(10, 26, 23, 40), at(10, 27, 3)].map((moment) => isAmongLast(allDay, moment))).toEqual([false, true, true, false]);
        const peaks = [...row('L-V', '5:00 AM', '8:30 AM'), ...row('L-V', '4:00 PM', '7:30 PM')];
        expect([at(10, 26, 8, 25), at(10, 26, 19, 25)].map((moment) => isAmongLast(peaks, moment))).toEqual([false, true]);
        expect(isAmongLast(null, at(10, 26, 23))).toBe(false);
    });
});

describe('bogotaClock', () => {
    it('is Bogotá time wherever the phone is', () => {
        expect(bogotaClock(Date.UTC(2026, 9, 28, 23, 40))).toBe('6:40 pm');
        expect(bogotaClock(Date.UTC(2026, 9, 29, 5, 5))).toBe('12:05 am');
    });

    it('fits in a sentence', () => {
        expect(atClock('1:28 pm')).toBe('a la 1:28 pm');
        expect(atClock('2:32 pm')).toBe('a las 2:32 pm');
        expect(atClock('12:05 am')).toBe('a las 12:05 am');
    });
});
