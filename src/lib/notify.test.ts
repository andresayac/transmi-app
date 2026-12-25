import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { notify } from './notify';

interface Options { tag: string; renotify: boolean; data: { url: string; at: number } }

/** What a browser keeps on screen: a new one takes the place of the one with the same tag. */
function screen() {
    const shown = new Map<string, Options & { title: string }>();
    /** Whether each one rang, in order */
    const rang: boolean[] = [];
    return {
        shown, rang,
        registration: {
            getNotifications: async ({ tag }: { tag: string }) => [...shown.values()].filter((n) => n.tag === tag),
            showNotification: async (title: string, options: Options) => {
                rang.push(!shown.has(options.tag) || options.renotify);
                shown.set(options.tag, { title, ...options });
            },
        },
    };
}

/** The real service worker, getting a push from the server. */
function worker(registration: ReturnType<typeof screen>['registration']) {
    const on: Record<string, (event: unknown) => void> = {};
    const self = { registration, location: { origin: 'https://transmi.test' }, addEventListener: (type: string, listener: (event: unknown) => void) => { on[type] = listener; } };
    runInNewContext(readFileSync('src/service-worker.js', 'utf8'), { self, URL, Date, Promise });
    return async (message: object) => {
        let work: Promise<void> | undefined;
        on.push({ data: { json: () => message }, waitUntil: (p: Promise<void>) => { work = p; } });
        await work;
    };
}

describe('avisos que suenan', () => {
    let device: ReturnType<typeof screen>;
    let push: ReturnType<typeof worker>;
    beforeEach(() => {
        vi.useFakeTimers({ now: new Date('2026-12-24T08:00:00-05:00') });
        device = screen();
        push = worker(device.registration);
        vi.stubGlobal('Notification', { permission: 'granted' });
        vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => device.registration } });
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('suena otra vez aunque el aviso anterior de esa ruta siga sin cerrar', async () => {
        const bus = { title: 'Tu B13 llega en unos 5 min', tag: 'bus-TM0110-B13', url: '/estacion/TM0110' };
        await push(bus);
        vi.advanceTimersByTime(30 * 60 * 1000);
        await push(bus);
        expect(device.rang).toEqual([true, true]);
        expect(device.shown.size).toBe(1);
        expect(device.shown.get(bus.tag)?.data.url).toBe('/estacion/TM0110');
    });

    it('una noticia distinta suena, aunque llegue enseguida', async () => {
        await push({ title: 'No podemos ver dónde va tu B13', tag: 'bus-TM0110-B13' });
        vi.advanceTimersByTime(15 * 1000);
        await push({ title: 'Tu B13 llega en unos 5 min', tag: 'bus-TM0110-B13' });
        expect(device.rang).toEqual([true, true]);
    });

    it('el mismo aviso, dado por el teléfono y por el servidor, suena una sola vez', async () => {
        await notify('Bájate aquí', 'Calle 72', 'trip-alight-1');
        vi.advanceTimersByTime(3000);
        await push({ title: 'Bájate aquí', body: 'Calle 72', tag: 'trip-alight-1' });
        expect(device.rang).toEqual([true, false]);

        await push({ title: 'Prepárate para bajarte', tag: 'trip-alarm-2' });
        vi.advanceTimersByTime(3000);
        await notify('Prepárate para bajarte', 'Te bajas en 2 paradas', 'trip-alarm-2');
        expect(device.rang).toEqual([true, false, true, false]);
    });

    it('el aviso de un viaje anterior no calla el de este', async () => {
        await notify('Prepárate para bajarte', 'Te bajas en 2 paradas: Calle 72', 'trip-alarm-1');
        vi.advanceTimersByTime(24 * 60 * 60 * 1000);
        await notify('Prepárate para bajarte', 'Te bajas en 2 paradas: Calle 100', 'trip-alarm-1');
        expect(device.rang).toEqual([true, true]);
    });

    it('el de prueba y los de bus suenan cada vez que se piden', async () => {
        await notify('Así te avisa TransMi', '', 'prueba', '/ajustes');
        vi.advanceTimersByTime(2000);
        await notify('Así te avisa TransMi', '', 'prueba', '/ajustes');
        await push({ title: 'Tu B13 está llegando', tag: 'bus-TM0110-B13' });
        vi.advanceTimersByTime(2000);
        await push({ title: 'Tu B13 está llegando', tag: 'bus-TM0110-B13' });
        expect(device.rang).toEqual([true, true, true, true]);
    });

    it('un aviso sin datos también se muestra', async () => {
        await push({});
        expect(device.shown.get('transmi')).toMatchObject({ title: 'TransMi', data: { url: '/viaje' } });
    });
});
