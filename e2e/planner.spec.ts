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
    await page.getByRole('radio', { name: 'Salir a las' }).click();
    await page.getByLabel('Hora de salida').fill('18:30');
    await expect.poll(() => api.asked.at(-1)).toContain('time=18%3A30');
});

test('gets there by the time that was asked for, or says it cannot', async ({ page, api }) => {
    await page.goto(plannerUrl);
    await page.getByRole('radio', { name: 'Llegar a las' }).click();
    await page.getByLabel('Hora de llegada').fill('18:30');
    await expect.poll(() => api.asked.at(-1)).toMatch(/time=18%3A30&llegar=1/);
    await expect(page.getByText('2 opciones para llegar antes de las 6:30 pm')).toBeVisible();
    await expect(page).toHaveURL(/llegar=1/);

    await page.getByLabel('Hora de llegada').fill('13:15');
    await expect(page.getByText('No hay cómo llegar a la 1:15 pm. Esto es lo más pronto que llegas.')).toBeVisible();
});

test('a long walk can be done by public bike, if it saves time', async ({ page, api }) => {
    const bike = {
        take: { name: 'CL 63 con KR 28', lat: 4.65, lng: -74.075, bikes: 7, electric: 1 }, leave: { name: 'CL 63 con KR 24', lat: 4.649, lng: -74.077, docks: 4 }, minutes: 12,
    };
    api.on(/^\/api\/bicis$/, () => ({ json: { bike } }));
    await page.goto(plannerUrl);
    const steps = page.getByRole('list', { name: 'Pasos del recorrido' });
    // The last walk takes 21 minutes
    await page.getByRole('button', { name: /^Opción de 49 minutos/ }).click();
    await expect(steps).toContainText('En bici pública, unos 12 min');
    await expect(steps).toContainText('Tómala en CL 63 con KR 28 (7 bicis, 1 eléctrica) y déjala en CL 63 con KR 24 (4 espacios libres).');
    await page.goBack();
    // Here it's 8, and the bike would take longer
    await page.getByRole('button', { name: /^Opción de 43 minutos/ }).click();
    await expect(steps).toContainText('G12');
    await expect(steps).not.toContainText('bici');
});

test('puts together the options that start with the same bus, with the fare of each', async ({ page, api }) => {
    const [first, second] = plan.itineraries;
    const twin = { ...first, id: 'it-9', tags: [], durationMin: 77, fare: 3550 };
    api.on(/^\/api\/plan$/, () => ({ json: { ...plan, itineraries: [{ ...first, fare: 3550 }, twin, second] } }));
    await page.goto(plannerUrl);
    await expect(options(page)).toHaveCount(2);
    await expect(options(page).first()).toContainText('$3.550');
    await page.getByRole('button', { name: /^1 opción más que empieza con el/ }).click();
    await page.getByRole('button', { name: /^Opción de 77 minutos/ }).click();
    await expect(page).toHaveURL(/it=it-9/);
});

test('at night, says when service starts again', async ({ page, api }) => {
    const night = Date.parse('2026-12-23T00:30:00-05:00');
    await page.clock.setSystemTime(night);
    const later = night + 3.25 * 3600000 - plan.itineraries[0].departsAt!;
    const itineraries = plan.itineraries.map((it) => ({ ...it, departsAt: it.departsAt! + later, arrivesAt: it.arrivesAt! + later }));
    api.on(/^\/api\/plan$/, () => ({ json: { ...plan, itineraries } }));
    await page.goto(plannerUrl);
    await expect(page.getByText('A esa hora no hay servicio. El primer viaje sale hoy a las 3:45 am.')).toBeVisible();
    await page.getByRole('button', { name: 'Ver salidas más tarde' }).click();
    await expect.poll(() => api.asked.at(-1)).toMatch(/date=2026-12-23&time=0[34]%3A/);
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
