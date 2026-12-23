import type { Page } from '@playwright/test';
import { Api, ARENA, expect, PORTAL_NORTE, test } from './app';

const place = (id: string, label: string, at: typeof ARENA) => ({ ...at, id, label, kind: id === 'home' ? 'home' : 'saved' });
const B13 = { id: '282', codigo: 'B13', nombre: 'Portal Norte', tipo: 'TransMilenio', color: '#80BA27', addedAt: '2026-12-01T10:00:00Z' };

/** What this phone has, before TransMi opens: left from a page of the same site that isn't the app. */
async function saved(page: Page, state: object) {
    await page.goto('/manifest.json');
    await page.evaluate((json) => localStorage.setItem('transmi-store', json), JSON.stringify({ state, version: 1 }));
}

test('los datos pasan de un teléfono a otro con un código', async ({ page, api, browser }) => {
    // The transfer goes through TransMi's own server, as in real life
    api.on(/^\/api\/pasar/, () => 'real');
    await saved(page, { home: place('home', 'Casa', PORTAL_NORTE), savedPlaces: [place('p1', 'Conciertos', ARENA)], favorites: [B13], settings: { theme: 'dark' } });
    await page.goto('/ajustes');
    await page.getByRole('link', { name: /^Pasar a otro teléfono/ }).click();
    await expect(page.getByText('1 lugar guardado')).toBeVisible();
    await page.getByRole('button', { name: 'Crear código' }).click();
    await expect(page.getByRole('img', { name: /^Código QR/ })).toBeVisible();
    const code = await page.getByTestId('codigo').innerText();
    expect(code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);

    const other = await browser.newContext({ locale: 'es-CO', serviceWorkers: 'block', baseURL: new URL(page.url()).origin });
    const phone = await other.newPage();
    const its = new Api();
    its.on(/^\/api\/pasar/, () => 'real');
    await its.attach(phone);
    // This one has its own home, and it stays
    await saved(phone, { home: place('home', 'Casa', ARENA) });
    await phone.goto('/pasar');
    await phone.getByLabel(/^Escribe el código/).fill(code.toLowerCase().replaceAll('-', ' '));
    await phone.getByRole('button', { name: 'Buscar mis datos' }).click();
    await expect(phone.getByRole('heading', { name: 'Esto es lo que llega' })).toBeVisible();
    await expect(phone.getByText('De Casa se queda lo que tienes aquí.')).toBeVisible();
    await phone.getByRole('button', { name: 'Traer a este teléfono' }).click();
    await expect(phone.getByRole('heading', { name: 'Listo, ya tienes todo aquí' })).toBeVisible();
    await phone.getByRole('link', { name: 'Ver mis guardados' }).click();
    await expect(phone.getByRole('link', { name: /B13/ })).toBeVisible();
    await expect(phone.getByText('Conciertos')).toBeVisible();
    await expect(phone.locator('html')).toHaveClass(/dark/);

    // The first one hears about it, and the code is worth nothing now
    await page.clock.runFor(4000);
    await expect(page.getByText('Tus datos ya están en el otro teléfono')).toBeVisible();
    await phone.goto(`/pasar#${code}`);
    await expect(phone.getByRole('alert').filter({ hasText: /código/ })).toBeVisible();
    expect(its.errors).toEqual([]);
    await other.close();
});

test('todo se puede borrar del teléfono, y pregunta antes', async ({ page }) => {
    await saved(page, { home: place('home', 'Casa', PORTAL_NORTE), favorites: [B13], cardNumber: '1010000012345678' });
    await page.goto('/ajustes#tus-datos');
    await page.getByRole('button', { name: 'Borrar todo' }).click();
    await expect(page.getByText('¿Borrar todo de este teléfono?')).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await page.getByRole('button', { name: 'Borrar todo' }).click();
    await page.getByRole('button', { name: 'Sí, borrar todo' }).click();
    await expect(page).toHaveURL('/');
    const left = await page.evaluate(() => localStorage.getItem('transmi-store') ?? '');
    expect(left).not.toMatch(/1010000012345678|B13|Portal Norte/);
});

test('sin señal, la página de una ruta muestra los horarios guardados', async ({ page, api }) => {
    // Where the service worker sends /ruta/B13/portal-norte when there's no internet
    await page.route('**/manifest.json', (route) => (route.request().method() === 'HEAD' ? route.abort('internetdisconnected') : route.continue()));
    await page.goto('/offline?de=%2Fruta%2FB13%2Fportal-norte');
    await expect(page.getByRole('heading', { name: 'Ruta B13' })).toBeVisible();
    await expect(page.getByText('Estos son los horarios guardados en tu teléfono')).toBeVisible();
    await expect(page.getByText('5:00 am').first()).toBeVisible();
    await expect(page.getByText('3 paradas.')).toBeVisible();
    expect(api.asked.filter((url) => url.startsWith('/api/routes/detail'))).not.toHaveLength(0);

    // Back online, its own page takes over
    await page.unroute('**/manifest.json');
    await page.clock.runFor(6000);
    await expect(page).toHaveURL('/ruta/B13/portal-norte');
    await expect(page.getByText('Estos son los horarios guardados en tu teléfono')).toBeHidden();
});

test('sin señal, una ruta guardada abre aunque TransMilenio le haya cambiado el nombre', async ({ page }) => {
    await page.route('**/manifest.json', (route) => (route.request().method() === 'HEAD' ? route.abort('internetdisconnected') : route.continue()));
    // Two go by A117: which one it was, only its id tells
    await saved(page, { favorites: [{ ...B13, id: '901', codigo: 'A117', nombre: 'Chapinero Central' }] });
    await page.goto('/offline?de=%2Fruta%2FA117%2Fchapinero-central');
    await expect(page.getByRole('heading', { name: 'Chapinero', exact: true })).toBeVisible();
});

test('sin señal, una ruta que no existe sigue siendo una página sin conexión', async ({ page }) => {
    await page.route('**/manifest.json', (route) => (route.request().method() === 'HEAD' ? route.abort('internetdisconnected') : route.continue()));
    await page.goto('/offline?de=%2Fruta%2FZZ9%2Fninguna-parte');
    await expect(page.getByRole('heading', { name: 'Esta pantalla necesita internet' })).toBeVisible();
});
