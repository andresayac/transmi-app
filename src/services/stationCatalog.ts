import { api } from '@/lib/api';
import { isDataSaver } from '@/lib/dataSaver';
import type { StationMapEntry } from '@/types/station';

const KEY = 'tm_stations_cache';
const DAY = 24 * 60 * 60 * 1000;

// The catalog (~7,400 stops, over 1 MB) barely changes: keep it a month and
// refresh it quietly once a day (once a week under data saver)
const MAX_AGE = 30 * DAY;
const freshFor = () => (isDataSaver() ? 7 * DAY : DAY);

interface Kept {
    stations: StationMapEntry[];
    timestamp: number;
}

function readKept(): Kept | null {
    try {
        const kept: Kept | null = JSON.parse(localStorage.getItem(KEY) ?? 'null');
        if (kept?.stations?.length && Date.now() - kept.timestamp < MAX_AGE) return kept;
        localStorage.removeItem(KEY);
    } catch { /* unreadable: the same as not having it */ }
    return null;
}

async function download(): Promise<StationMapEntry[]> {
    const { stations, complete } = await api<{ stations: StationMapEntry[]; complete?: boolean }>('/api/stations', { timeoutMs: 60000 });
    // An incomplete catalog is good enough for now, but the copy kept for weeks has to be whole
    if (complete !== false) {
        try {
            localStorage.setItem(KEY, JSON.stringify({ stations, timestamp: Date.now() }));
        } catch { /* no room: it will be downloaded again next time */ }
    }
    return stations;
}

let refreshing = false;

/** Every station and stop. The copy kept on the phone is served at once and refreshed in the background when it's old. */
export async function getStationCatalog(force = false): Promise<StationMapEntry[]> {
    const kept = force ? null : readKept();
    if (!kept) return download();
    if (Date.now() - kept.timestamp > freshFor() && !refreshing) {
        refreshing = true;
        download().catch(() => undefined).finally(() => { refreshing = false; });
    }
    return kept.stations;
}
