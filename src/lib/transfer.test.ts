import { describe, expect, it } from 'vitest';
import { type Backup, backupOf, contentsOf, formatCode, mergeBackup, newCode, parseCode, readBackup, seal, transferId, unseal } from './transfer';
import type { Settings } from '@/stores/app';

const place = (name: string, lat: number) => ({ id: name.toLowerCase(), label: name, name, lat, lng: -74.05, kind: 'saved' as const });
const route = (id: string) => ({ id, codigo: `B${id}`, nombre: 'Portal Norte', tipo: 'TransMilenio', color: '#80BA27', addedAt: '2026-12-01T10:00:00Z' });
const trip = (id: string, startedAt: string) => ({ id, from: 'Casa', to: 'Trabajo', startedAt, endedAt: startedAt, durationMin: 40, distanceM: 9000, lines: ['B13'] });
const settings: Settings = { theme: 'system', voice: true, alarmStops: 2, mapLight: 'auto', ttsVoice: 'ava', shareName: '', dataSaver: 'auto', textSize: 'normal', highContrast: false, nearbySystem: 'auto', lockAlerts: false };
const empty = { favorites: [], searchHistory: [], home: null, work: null, savedPlaces: [], recentPlaces: [], trips: [], pinnedStops: [], trustedContact: null, cardNumber: '', settings };
const old: Backup & { settings: Settings } = {
    ...empty, home: place('Casa', 4.7), savedPlaces: [place('Gimnasio', 4.66)], favorites: [route('13'), route('5')], trips: [trip('t1', '2026-12-20T12:00:00Z')], trustedContact: { name: 'Mamá', phone: '573001234567' }, cardNumber: '1010000012345678',
    settings: { ...settings, theme: 'dark', lockAlerts: true },
};

describe('the code', () => {
    it('is understood however it is written', () => {
        const code = newCode();
        expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{12}$/);
        expect(parseCode(formatCode(code))).toBe(code);
        expect(parseCode(` ${formatCode(code).toLowerCase()} `)).toBe(code);
        expect(parseCode(`https://transmi.example/pasar#${code}`)).toBe(code);
        // Written by hand: an O for a zero, an I or an L for a one
        expect(parseCode('oOiI-lL22-3344')).toBe('001111223344');
    });

    it('is refused when it cannot be one', () => {
        for (const text of ['', 'K7QX', 'K7QX-9M2P-4TRWX', 'UUUU-UUUU-UUUU', 'https://transmi.example/pasar']) expect(parseCode(text), text).toBeNull();
    });
});

describe('encryption', () => {
    it('only opens with its code', async () => {
        const code = newCode(), other = newCode();
        const { id, box } = await seal(backupOf(old), code);
        expect(id).toBe(await transferId(code));
        expect(await transferId(other)).not.toBe(id);
        // What the server keeps says nothing
        expect(id + atob(box)).not.toMatch(/Casa|Gimnasio|1010000012345678/);
        expect(id + box).not.toContain(code);
        expect(await unseal(box, code)).toEqual(backupOf(old));
        await expect(unseal(box, other)).rejects.toThrow();
    });
});

describe('what travels', () => {
    it('leaves out the alerts permission, which each phone gives', () => {
        expect(backupOf(old).settings).toMatchObject({ theme: 'dark' });
        expect(backupOf(old).settings).not.toHaveProperty('lockAlerts');
    });

    it('keeps only what TransMi can read', () => {
        const read = readBackup({ favorites: [route('13'), { id: 7 }, null], home: { name: 'Casa', lat: 'x', lng: 1 }, trips: 'no', trustedContact: { name: 'x', phone: 'javascript:' }, cardNumber: 'DROP', settings: { theme: 'pink', alarmStops: 3, other: 1 }, extra: true });
        expect(read).toEqual({ ...empty, favorites: [route('13')], settings: { alarmStops: 3 } });
        expect(readBackup(null)).toEqual({ ...empty, settings: {} });
    });

    it('adds to what the new phone has, without losing any of it', () => {
        const here = { ...empty, home: place('Casa', 4.6), favorites: [route('5')], trips: [trip('t2', '2026-12-21T12:00:00Z')], settings: { ...settings, lockAlerts: true } };
        const both = mergeBackup(here, backupOf(old));
        expect(both.home?.lat).toBe(4.6);
        expect(both.favorites.map((f) => f.id)).toEqual(['5', '13']);
        expect(both.savedPlaces.map((p) => p.label)).toEqual(['Gimnasio']);
        expect(both.trips.map((t) => t.id)).toEqual(['t2', 't1']);
        expect(both.trustedContact?.name).toBe('Mamá');
        expect(both.cardNumber).toBe('1010000012345678');
        expect(both.settings).toMatchObject({ theme: 'dark', lockAlerts: true });
        // Bringing it twice changes nothing
        expect(mergeBackup(both, backupOf(old))).toEqual(both);
    });

    it('says it in words', () => {
        expect(contentsOf(backupOf(old))).toEqual(['Casa', '1 lugar guardado', '2 rutas guardadas', '1 viaje en tu historial', 'Tu contacto de confianza', 'El número de tu TuLlave', 'Tus ajustes']);
    });
});
