import { expect, plan, plannerUrl, test } from './app';

test('an address that does not exist', async ({ page }) => {
    const response = await page.goto('/no-existe');
    expect(response!.status()).toBe(404);
    await expect(page).toHaveTitle('Página no encontrada · TransMi');
    await expect(page.getByRole('heading', { name: 'Esta página no existe' })).toBeVisible();
    await page.getByRole('link', { name: 'Ir al inicio' }).click();
    await expect(page).toHaveURL('/');
});

test('a shared trip that is no longer there', async ({ page }) => {
    await page.goto('/sigue/zzzzzzzzzz');
    await expect(page.getByRole('heading', { name: 'Este enlace ya no está disponible' })).toBeVisible();
});

test('a screen that breaks', async ({ page, api }) => {
    let broken = true;
    api.on(/^\/api\/plan$/, () => ({ json: broken ? { itineraries: [{ id: 'x' }] } : plan }));
    await page.goto(plannerUrl);
    await expect(page.getByRole('heading', { name: 'Algo falló en esta pantalla' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ir al inicio' })).toBeVisible();
    api.errors.length = 0;

    broken = false;
    await page.getByRole('button', { name: 'Volver a cargar' }).click();
    await expect(page.getByRole('button', { name: /^Opción de/ })).toHaveCount(2);
});

test('a map without Mapbox', async ({ page }) => {
    await page.goto('/mapa');
    const canvas = page.locator('canvas.maplibregl-canvas');
    await expect(canvas).toBeVisible();
    // Day and night are different maps there: changing it makes the map again
    for (const light of ['siempre de día', 'siempre de noche']) {
        await page.getByRole('button', { name: /^Luz del mapa/ }).click();
        await expect(page.getByRole('button', { name: `Luz del mapa: ${light}` })).toBeVisible();
        await expect(canvas).toHaveCount(1);
        await expect(page.getByText('1 parada')).toBeVisible();
    }
});
