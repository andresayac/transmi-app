import type { BrowserContext, Page } from '@playwright/test';
import { ARENA, expect, plan, plannerUrl, PORTAL_NORTE, test } from './app';

const [, trunk] = plan.itineraries[0].legs;
const stop = (name: string) => trunk.stops!.find((s) => s.name.startsWith(name))!;

const goTo = (context: BrowserContext, { lat, lng }: { lat: number; lng: number }) => context.setGeolocation({ latitude: lat, longitude: lng, accuracy: 10 });

async function startTrip(page: Page, context: BrowserContext) {
    await context.grantPermissions(['geolocation']);
    await goTo(context, PORTAL_NORTE);
    await page.goto(plannerUrl);
    await page.getByRole('button', { name: /^Opción de 43 minutos/ }).click();
    await page.getByRole('button', { name: 'Iniciar viaje' }).click();
    await expect(page.getByText('Camina hasta Portal Norte')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
        const calls: unknown[] = [];
        Object.assign(window, { vibrations: calls });
        navigator.vibrate = (pattern) => { calls.push(pattern); return true; };
    });
});
const vibrations = (page: Page) => page.evaluate(() => (window as unknown as { vibrations: unknown[] }).vibrations.length);

test('guides from the first walk to the destination', async ({ page, context }) => {
    await startTrip(page, context);

    await goTo(context, stop('Toberín'));
    await expect(page.getByText('A bordo')).toBeVisible();
    await expect(page.getByText('Dirección P. Sur')).toBeVisible();
    await expect(page.getByText('Te bajas en 7 paradas')).toBeVisible();
    expect(await vibrations(page)).toBe(0);

    // Two stops before, the alarm
    await goTo(context, stop('Castellana'));
    await expect(page.getByRole('alert').filter({ hasText: 'Prepárate para bajarte' })).toBeVisible();
    await expect.poll(() => vibrations(page)).toBe(1);

    // The transfer
    await goTo(context, trunk.to);
    await expect(page.getByText('Dirección San Mateo')).toBeVisible();

    await goTo(context, ARENA);
    await expect(page.getByRole('status').filter({ hasText: 'Llegaste' })).toContainText(ARENA.name);
    await page.getByRole('button', { name: 'Listo' }).click();
    await expect(page).toHaveURL('/');
    const trips = await page.evaluate(() => JSON.parse(localStorage.getItem('transmi-store')!).state.trips);
    expect(trips).toHaveLength(1);
});

test('recognizes the bus the rider is on', async ({ page, context, api }) => {
    const here = stop('Prado');
    api.on(/^\/api\/live$/, () => ({ json: { buses: [{ id: '1', label: 'T10637', lat: here.lat, lng: here.lng, destination: 'P. Sur' }] } }));
    await startTrip(page, context);
    await goTo(context, here);
    await expect(page.getByText('A bordo')).toBeVisible();
    // Two readings in a row, ten seconds apart
    await page.clock.runFor(21000);
    await expect(page.getByText('Vas en el bus T10637')).toBeVisible();
});

test('survives a reload, and ends when the rider says so', async ({ page, context }) => {
    await startTrip(page, context);
    await goTo(context, stop('Prado'));
    await expect(page.getByText('A bordo')).toBeVisible();

    await page.reload();
    await expect(page.getByText('A bordo')).toBeVisible();

    await page.getByRole('button', { name: 'Terminar viaje' }).click();
    await page.getByRole('button', { name: 'Sí, terminar' }).click();
    await expect(page).toHaveURL('/');
    await page.goto('/viaje');
    await expect(page.getByRole('heading', { name: 'No tienes un viaje en curso' })).toBeVisible();
});

test('can be followed by someone else', async ({ page, context, api }) => {
    // The links are kept by TransMi's own server: this one is real
    api.on(/^\/api\/sigue/, () => 'real');
    await startTrip(page, context);
    const created = page.waitForResponse((r) => r.url().endsWith('/api/sigue') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Compartir' }).click();
    const { id } = await (await created).json();

    await page.goto(`/sigue/${id}`);
    await expect(page.getByText(ARENA.name).first()).toBeVisible();
    await expect(page.getByText('Este enlace ya no está disponible')).toBeHidden();
});
