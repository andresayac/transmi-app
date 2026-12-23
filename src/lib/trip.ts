/** No trip in Bogotá takes this long: a trip still open by then is over, on the phone, in its shared link and for its alerts. */
export const TRIP_MAX_MS = 6 * 60 * 60 * 1000;

/** Is a trip started then (ISO date) still going? */
export function isTripOpen(startedAt: string, now = Date.now()): boolean {
    return now - Date.parse(startedAt) < TRIP_MAX_MS;
}
