import { describe, expect, it } from 'vitest';
import { atClock, bogotaClock, isActiveNow, operatesToday, type ScheduleEntry } from './schedule';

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
