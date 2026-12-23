import type { AppState, FavoriteRoute, PinnedStop, SavedPlace, Settings, TripLog } from '@/stores/app';
import type { PlanPlace } from '@/types/transit';
import type { TrustedContact } from '@/lib/contact';
import { sameSpot } from '@/lib/geo';

/**
 * "Pasar mis datos a otro teléfono". Everything lives in the browser, so it
 * travels encrypted: the old phone makes up a code, encrypts its data with it
 * and leaves it on TransMi's server, which can't read it. The new phone writes
 * the code (or scans it) and picks it up. The server never sees the code: it
 * gets a name derived from it.
 *
 * The code is 60 random bits, good for 15 minutes.
 */

/** Without I, L, O and U, which look like others when written by hand (Crockford's base 32) */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_LENGTH = 12;
const ROUNDS = 310000;
export const TRANSFER_MS = 15 * 60 * 1000;

export const newCode = () => [...crypto.getRandomValues(new Uint8Array(CODE_LENGTH))].map((byte) => ALPHABET[byte % 32]).join('');

/** "K7QX-9M2P-4TRW" */
export const formatCode = (code: string) => code.match(/.{1,4}/g)?.join('-') ?? '';

/** The code in whatever was written or pasted: with or without hyphens, in lower case, or the whole link. */
export function parseCode(text: string): string | null {
    const code = (text.split('#').pop() ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
    return code.length === CODE_LENGTH && [...code].every((c) => ALPHABET.includes(c)) ? code : null;
}

// ─── Encryption ─────────────────────────────────────────

/** From the code, the name it's kept under and the key that opens it: knowing one doesn't give the other. */
async function secretsOf(code: string): Promise<{ id: string; key: CryptoKey }> {
    const text = new TextEncoder();
    const base = await crypto.subtle.importKey('raw', text.encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode('transmi/pasar'), iterations: ROUNDS }, base, 384));
    return {
        id: [...bits.slice(0, 16)].map((byte) => byte.toString(16).padStart(2, '0')).join(''),
        key: await crypto.subtle.importKey('raw', bits.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']),
    };
}

function toBase64(bytes: Uint8Array): string {
    let text = '';
    // In pieces: a call takes only so many arguments
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(text);
}

export const transferId = async (code: string) => (await secretsOf(code)).id;

export async function seal(data: Backup, code: string): Promise<{ id: string; box: string }> {
    const { id, key } = await secretsOf(code);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(data))));
    const box = new Uint8Array(iv.length + sealed.length);
    box.set(iv);
    box.set(sealed, iv.length);
    return { id, box: toBase64(box) };
}

/** Rejects when the code isn't the one it was closed with. */
export async function unseal(box: string, code: string): Promise<Backup> {
    const { key } = await secretsOf(code);
    const bytes = Uint8Array.from(atob(box), (c) => c.charCodeAt(0));
    const open = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12));
    return readBackup(JSON.parse(new TextDecoder().decode(open)));
}

// ─── What travels ───────────────────────────────────────

/** Not the trip under way nor the alerts, which belong to the phone that asked for them. */
export type Backup = Pick<AppState, 'favorites' | 'searchHistory' | 'home' | 'work' | 'savedPlaces' | 'recentPlaces' | 'trips' | 'pinnedStops' | 'trustedContact' | 'cardNumber'>
    & { settings: Partial<Settings> };

export function backupOf(state: Backup & { settings: Settings }): Backup {
    const { favorites, searchHistory, home, work, savedPlaces, recentPlaces, trips, pinnedStops, trustedContact, cardNumber } = state;
    const settings: Partial<Settings> = { ...state.settings };
    // It goes with the permission to notify, which each phone gives
    delete settings.lockAlerts;
    return { favorites, searchHistory, home, work, savedPlaces, recentPlaces, trips, pinnedStops, trustedContact, cardNumber, settings };
}

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= 300;
const isPlace = (value: unknown): value is Loose => isObject(value) && isText(value.name) && Number.isFinite(value.lat) && Number.isFinite(value.lng);
const texts = (item: unknown, ...keys: string[]): item is Loose => isObject(item) && keys.every((key) => isText(item[key]));
const listOf = <T>(value: unknown, isOne: (item: unknown) => boolean, most: number) => (Array.isArray(value) ? value.filter(isOne).slice(0, most) as T[] : []);

const SETTING_VALUES: { [K in keyof Settings]?: (value: unknown) => boolean } = {
    theme: (v) => ['system', 'light', 'dark'].includes(v as string),
    voice: (v) => typeof v === 'boolean',
    alarmStops: (v) => [1, 2, 3].includes(v as number),
    mapLight: (v) => ['auto', 'day', 'night'].includes(v as string),
    ttsVoice: isText,
    shareName: isText,
    dataSaver: (v) => ['auto', 'on', 'off'].includes(v as string),
    textSize: (v) => ['normal', 'large', 'xlarge'].includes(v as string),
    highContrast: (v) => typeof v === 'boolean',
    nearbySystem: (v) => ['auto', 'TransMilenio', 'TransMiZonal'].includes(v as string),
};

/** Only what has the expected shape: something odd saved here would break TransMi every time it opens. */
export function readBackup(raw: unknown): Backup {
    const data = isObject(raw) ? raw : {};
    const settings = isObject(data.settings) ? data.settings : {};
    return {
        favorites: listOf<FavoriteRoute>(data.favorites, (f) => texts(f, 'id', 'codigo', 'nombre', 'tipo', 'color', 'addedAt'), 200),
        searchHistory: listOf<string>(data.searchHistory, isText, 10),
        home: isPlace(data.home) ? data.home as unknown as SavedPlace : null,
        work: isPlace(data.work) ? data.work as unknown as SavedPlace : null,
        savedPlaces: listOf<SavedPlace>(data.savedPlaces, (p) => isPlace(p) && texts(p, 'id', 'label'), 20),
        recentPlaces: listOf<PlanPlace>(data.recentPlaces, isPlace, 8),
        trips: listOf<TripLog>(data.trips, (t) => texts(t, 'id', 'from', 'to', 'startedAt', 'endedAt') && Number.isFinite(t.durationMin) && Number.isFinite(t.distanceM) && Array.isArray(t.lines) && t.lines.every(isText), 500),
        pinnedStops: listOf<PinnedStop>(data.pinnedStops, (s) => texts(s, 'codigo', 'nombre', 'sistema') && Number.isFinite(s.lat) && Number.isFinite(s.lng), 4),
        trustedContact: texts(data.trustedContact, 'name', 'phone') && /^\d{8,15}$/.test(data.trustedContact.phone as string) ? data.trustedContact as unknown as TrustedContact : null,
        cardNumber: isText(data.cardNumber) && /^\d{0,20}$/.test(data.cardNumber) ? data.cardNumber : '',
        settings: Object.fromEntries(Object.entries(SETTING_VALUES).flatMap(([key, ok]) => (ok(settings[key]) ? [[key, settings[key]]] : []))),
    };
}

/** The ones here, and after them the ones that weren't. */
function joined<T>(here: T[], coming: T[], same: (a: T, b: T) => boolean, most: number): T[] {
    return coming.reduce((list, item) => (list.some((one) => same(one, item)) ? list : [...list, item]), here).slice(0, most);
}

/**
 * What came, added to what this phone already has. Nothing here is lost: where
 * there's room for only one (Casa, Trabajo, the card), the one here stays.
 */
export function mergeBackup(here: Backup & { settings: Settings }, coming: Backup): Backup & { settings: Settings } {
    return {
        favorites: joined(here.favorites, coming.favorites, (a, b) => a.id === b.id, 200),
        searchHistory: joined(here.searchHistory, coming.searchHistory, (a, b) => a.toLowerCase() === b.toLowerCase(), 10),
        home: here.home ?? coming.home,
        work: here.work ?? coming.work,
        savedPlaces: joined(here.savedPlaces, coming.savedPlaces, (a, b) => a.id === b.id || (a.label === b.label && sameSpot(a, b)), 20),
        recentPlaces: joined(here.recentPlaces, coming.recentPlaces, sameSpot, 8),
        trips: joined(here.trips, coming.trips, (a, b) => a.id === b.id, 1000).sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 500),
        pinnedStops: joined(here.pinnedStops, coming.pinnedStops, (a, b) => a.codigo === b.codigo, 4),
        trustedContact: here.trustedContact ?? coming.trustedContact,
        cardNumber: here.cardNumber || coming.cardNumber,
        settings: { ...here.settings, ...coming.settings },
    };
}

const count = (n: number, one: string, many: string) => (n ? [`${n} ${n === 1 ? one : many}`] : []);

/** What a backup has, in words: ["Casa y Trabajo", "3 lugares", "5 rutas"]. */
export function contentsOf({ home, work, savedPlaces, favorites, pinnedStops, trips, trustedContact, cardNumber }: Backup): string[] {
    return [
        ...(home || work ? [[home && 'Casa', work && 'Trabajo'].filter(Boolean).join(' y ')] : []),
        ...count(savedPlaces.length, 'lugar guardado', 'lugares guardados'),
        ...count(favorites.length, 'ruta guardada', 'rutas guardadas'),
        ...count(pinnedStops.length, 'parada fija en el inicio', 'paradas fijas en el inicio'),
        ...count(trips.length, 'viaje en tu historial', 'viajes en tu historial'),
        ...(trustedContact ? ['Tu contacto de confianza'] : []),
        ...(cardNumber ? ['El número de tu TuLlave'] : []),
        'Tus ajustes',
    ];
}
