import { expect, PORTAL_NORTE, test } from './app';

const TOLD = { id: 'aviso-0001', key: 'k'.repeat(32) };
const station = '/mapa?estacion=TM0001';

test('el tablero dice qué tan lleno viene el bus, y si vale la pena esperar el siguiente', async ({ page, api }) => {
    api.on(/^\/api\/llegadas$/, () => ({ json: { arrivals: [{ code: 'B13', destination: 'Portal Norte', minutes: 3, following: 8, distanceLabel: '1,2 km', color: '#7ab800', occupancy: 'LLENO', followingOccupancy: 'VACIO' }] } }));
    await page.goto('/estacion/TM0001');
    await expect(page.getByLabel('Ocupación: Lleno')).toBeVisible();
    await expect(page.getByText('1,2 km · otro en 8 min, con espacio')).toBeVisible();
});
const bell = /^Avísame cuando venga la B13 hacia Portal Norte/;

test.beforeEach(async ({ page, context, api }) => {
    await context.grantPermissions(['notifications']);
    // The tests run without the service worker, and no browser in them has a push service behind
    await page.addInitScript(() => {
        // The reduced Chromium that Playwright downloads says "denied" even with the permission given
        Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
        const subscription = { toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/prueba', keys: { p256dh: 'x', auth: 'y' } }) };
        const ready = Promise.resolve({ pushManager: { getSubscription: async () => null, subscribe: async () => subscription } });
        Object.defineProperty(ServiceWorkerContainer.prototype, 'ready', { get: () => ready });
    });
    api.on(/^\/api\/avisos$/, () => ({ json: { publicKey: 'BPxPrueb' } }));
    api.on(/^\/api\/llegadas$/, () => ({ json: { arrivals: [{ code: 'B13', destination: 'Portal Norte', minutes: 7, distanceLabel: '4,1 km', color: '#7ab800' }] } }));
    api.on(/^\/api\/estaciones/, () => ({ json: { lista_rutas: [] } }));
});

test('"avísame cuando venga mi bus": se pide en la estación, se ve en el inicio y se quita', async ({ page, api }) => {
    const sent: { path: string; body: unknown }[] = [];
    let waiting = true;
    api.on(/^\/api\/avisos\/bus$/, (_, request) => {
        if (request.method() === 'GET') return { json: { alerts: waiting ? [{ id: TOLD.id, next: 12 }] : [] } };
        sent.push({ path: 'POST', body: request.postDataJSON() });
        return { json: { ...TOLD, next: 14, tooClose: 7 } };
    });
    api.on(/^\/api\/avisos\/bus\/.+$/, (url, request) => {
        sent.push({ path: `${request.method()} ${url.pathname}`, body: request.postDataJSON() });
        return { json: { result: 'ok' } };
    });

    await page.goto(station);
    await page.getByRole('button', { name: bell }).click();
    const sheet = page.getByRole('dialog', { name: 'Avísame cuando venga' });
    await sheet.getByText('10 min').click();
    await sheet.getByRole('button', { name: 'Avisarme' }).click();

    await expect(page.getByRole('dialog')).toContainText('El más cercano llega en 7 min, muy pronto para avisarte. Te avisamos del siguiente cuando falten 10 min.');
    expect(sent[0].body).toMatchObject({ stop: { code: 'TM0001', name: PORTAL_NORTE.name }, route: { code: 'B13', destination: 'Portal Norte' }, lead: 10 });
    await page.getByRole('button', { name: 'Entendido' }).click();
    await expect(page.getByRole('button', { name: /^Cambiar el aviso de la B13/ })).toBeVisible();

    await page.goto('/');
    const alerts = page.getByRole('region', { name: 'Avisos de bus' });
    await expect(alerts).toContainText('Llega en 12 min · aviso 10 min antes');
    await alerts.getByRole('button', { name: /^Quitar el aviso/ }).click();
    await expect(alerts).toBeHidden();
    await expect.poll(() => sent.at(-1)).toEqual({ path: `DELETE /api/avisos/bus/${TOLD.id}`, body: { key: TOLD.key } });

    // One that already told is gone by itself
    waiting = false;
    await page.goto(station);
    await page.getByRole('button', { name: bell }).click();
    await page.getByRole('button', { name: 'Avisarme' }).click();
    await page.getByRole('button', { name: 'Entendido' }).click();
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '¿A dónde vas?' }).or(page.getByText('¿A dónde vas?')).first()).toBeVisible();
    await expect(alerts).toBeHidden();
});

test('si el servidor no puede crear el aviso, dice por qué', async ({ page, api }) => {
    api.on(/^\/api\/avisos\/bus$/, () => ({ json: { error: 'Ya tienes 3 avisos de bus. Quita uno para pedir otro.' }, status: 409 }));
    await page.goto(station);
    await page.getByRole('button', { name: bell }).click();
    await page.getByRole('button', { name: 'Avisarme' }).click();
    await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('Ya tienes 3 avisos de bus. Quita uno para pedir otro.');
});

test('si el teléfono no logra suscribirse, no le echa la culpa a la conexión', async ({ page }) => {
    await page.addInitScript(() => {
        const ready = Promise.resolve({ pushManager: { getSubscription: async () => null, subscribe: async () => { throw new Error('push service error'); } } });
        Object.defineProperty(ServiceWorkerContainer.prototype, 'ready', { get: () => ready });
    });
    await page.goto(station);
    await page.getByRole('button', { name: bell }).click();
    await page.getByRole('button', { name: 'Avisarme' }).click();
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('no pudo activar las notificaciones');
});

test('en Ajustes se puede probar un aviso, y dice qué revisar si no suena', async ({ page }) => {
    await page.addInitScript(() => {
        const given: string[] = [];
        class Sample { static permission = 'granted'; constructor(title: string) { given.push(title); } }
        Object.assign(window, { given, Notification: Sample });
    });
    await page.goto('/ajustes');
    await expect(page.getByText('Te llega uno de muestra, para saber si suena')).toBeVisible();
    await page.getByRole('button', { name: 'Probar', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: '¿No sonó?' })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { given: string[] }).given)).toEqual(['Así te avisa TransMi']);
});

test('un desvío en una ruta guardada se ve en el inicio y en Guardados', async ({ page, api }) => {
    api.on(/^\/api\/desvios$/, () => ({ json: { detours: [{ id: '1', since: Date.now(), from: 'Br. El Satélite', to: 'Br. Santa Librada', codes: ['H712'], routes: [{ id: '940', code: 'H712', name: 'El Uval', stops: ['a', 'b', 'c'] }] }] } }));
    await page.addInitScript(() => {
        const route = (id: string, codigo: string, nombre: string) => ({ id, codigo, nombre, tipo: '', color: '#0a7ea4', addedAt: new Date().toISOString() });
        localStorage.setItem('transmi-store', JSON.stringify({ state: { favorites: [route('940', 'H712', 'El Uval'), route('282', 'B13', 'Portal Norte')] }, version: 1 }));
    });
    await page.goto('/');
    const routes = page.getByRole('region', { name: 'Tus rutas' });
    await expect(routes.getByRole('link', { name: /El Uval/ })).toContainText('Con desvío');
    await expect(routes.getByRole('link', { name: /Portal Norte/ })).not.toContainText('Con desvío');
    await page.goto('/favoritos');
    await expect(page.getByText('Desvío entre Br. El Satélite y Br. Santa Librada')).toBeVisible();
});
