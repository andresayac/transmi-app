import { ARENA, expect, plan, plannerUrl, PORTAL_NORTE, test } from './app';

const options = (page: import('@playwright/test').Page) => page.getByRole('button', { name: /^Opción de/ });

test('finds the way between two places', async ({ page, api }) => {
    await page.goto('/planear');
    for (const [field, text, place] of [[/^Desde/, 'portal', PORTAL_NORTE], [/^Hasta/, 'arena', ARENA]] as const) {
        await page.getByRole('button', { name: field }).click();
        const search = page.getByRole('dialog');
        await search.getByRole('textbox').fill(text);
        await search.getByRole('button', { name: place.name }).click();
    }

    await expect(options(page)).toHaveCount(2);
    const asked = new URL(api.asked.findLast((url) => url.startsWith('/api/plan'))!, 'http://x').searchParams;
    expect(Number(asked.get('fromLat'))).toBeCloseTo(PORTAL_NORTE.lat, 4);
    expect(Number(asked.get('toLng'))).toBeCloseTo(ARENA.lng, 4);

    // The address can be shared, and "back" returns to the options
    await expect(page).toHaveURL(/toName=Movistar/);
    await options(page).first().click();
    const steps = page.getByRole('list', { name: 'Pasos del recorrido' });
    await expect(steps).toContainText('G12');
    await expect(steps).toContainText('7 de Agosto');
    await expect(page.getByRole('img', { name: 'Mapa del recorrido' }).locator('canvas')).toBeVisible();
    await page.goBack();
    await expect(options(page)).toHaveCount(2);
});

test('leaves at the time that was asked for', async ({ page, api }) => {
    await page.goto(plannerUrl);
    await expect(options(page)).toHaveCount(2);
    await page.getByRole('radio', { name: 'Programar' }).click();
    await page.locator('input[type=time]').fill('18:30');
    await expect.poll(() => api.asked.at(-1)).toContain('time=18%3A30');
});

test('says what went wrong and tries again', async ({ page, api }) => {
    let answer: 'busy' | 'offline' | 'fine' = 'busy';
    api.on(/^\/api\/plan$/, () => (answer === 'offline' ? 'offline'
        : answer === 'busy' ? { status: 429, json: { error: 'Planeaste muchos viajes seguidos. Intenta en 5 minutos.' } }
        : { json: plan }));
    await page.goto(plannerUrl);
    await expect(page.getByText('Planeaste muchos viajes seguidos. Intenta en 5 minutos.')).toBeVisible();

    answer = 'offline';
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByText('No pudimos planear el viaje. Revisa tu conexión e intenta de nuevo.')).toBeVisible();

    answer = 'fine';
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(options(page)).toHaveCount(2);
});

test('admits there is no way', async ({ page, api }) => {
    api.on(/^\/api\/plan$/, () => ({ json: { ...plan, itineraries: [] } }));
    await page.goto(plannerUrl);
    await expect(page.getByText('No encontramos rutas')).toBeVisible();
});
