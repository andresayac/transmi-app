import { ARENA, expect, PORTAL_NORTE, test } from './app';

const saved = (state: object) => `localStorage.setItem('transmi-store', JSON.stringify({ state: ${JSON.stringify(state)}, version: 1 }))`;

test('busca rutas y estaciones a la vez, y al volver la búsqueda sigue ahí', async ({ page }) => {
    await page.goto('/explorar');
    await expect(page.getByRole('link', { name: 'Autonorte' })).toBeVisible();
    const search = page.getByRole('textbox', { name: 'Ruta, estación o paradero' });
    await search.fill('portal');
    await expect(page.getByRole('region', { name: 'Estaciones y paraderos' }).getByRole('link')).toHaveText([/Portal Norte/]);
    await expect(page.getByRole('region', { name: /^Rutas/ }).getByRole('link')).toHaveText([/B13.*Portal Norte/, /H13.*Portal Tunal/]);

    await search.fill('117');
    const routes = page.getByRole('region', { name: /^Rutas/ }).getByRole('link');
    // It's a Tuesday afternoon: only one of the three is running
    await expect(routes).toHaveText([/Chapinero.*hasta las 10:00 pm/, /Villa Cindy.*vuelve mañana a las 4:00 am/, /Chapinero Ciclovía.*vuelve el viernes a las 5:00 am/]);
    await routes.first().click();
    await expect(page).toHaveURL(/\/ruta\/A117\/chapinero$/);
    await expect(page.getByRole('heading', { name: 'Chapinero', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Volver' }).click();
    await expect(search).toHaveValue('117');
    await search.fill('');
    await expect(page.getByRole('region', { name: 'Búsquedas recientes' })).toContainText('117');
});

test('la página de una ruta: su servicio, sus paradas y cuánto falta en cada una', async ({ page }) => {
    await page.goto('/ruta/b13/portal-norte');
    await expect(page).toHaveTitle('Ruta B13 · Portal Norte · TransMi');
    await expect(page.getByText('Operando ahora. El último bus sale a las 10:00 pm.')).toBeVisible();
    await page.getByRole('button', { name: /^Calle 72/ }).click();
    const stop = page.getByRole('region', { name: 'Próximos buses en Calle 72' });
    await expect(stop).toContainText('6min');
    await stop.getByRole('button', { name: 'Cerrar parada' }).click();
    await expect(stop).toBeHidden();

    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await page.goto('/favoritos');
    await page.getByRole('link', { name: /Portal Norte/ }).click();
    await expect(page.getByRole('button', { name: 'Guardada' })).toBeVisible();
});

test('una dirección incompleta o de antes lleva a lo que haya', async ({ page }) => {
    await page.goto('/ruta/A117/un-nombre-viejo');
    await expect(page).toHaveURL(/\/ruta\/A117$/);
    await expect(page.getByRole('main').getByRole('link')).toHaveCount(2);
    await page.goto('/ruta/H13');
    await expect(page).toHaveURL(/\/ruta\/H13\/portal-tunal$/);
    await page.goto('/?ruta=282&codigo=B13&nombre=Portal%20Norte');
    await expect(page).toHaveURL(/\/ruta\/B13\/portal-norte$/);
    await page.goto('/ruta/ZZ99');
    await expect(page.getByRole('heading', { name: 'Esta página no existe' })).toBeVisible();
});

test('de la troncal a la estación y de la estación a su ruta', async ({ page, api }) => {
    api.on(/^\/api\/llegadas$/, () => ({ json: { arrivals: [{ code: 'B13', destination: 'P. Norte', minutes: 4, distanceLabel: '1,2 km', color: '#7ab800' }] } }));
    await page.goto('/troncal/b');
    await expect(page.getByText('3 estaciones, en orden (1 cerrada por ahora)')).toBeVisible();
    await expect(page.getByRole('button', { name: /Calle 76.*Cerrada por ahora/ })).toBeDisabled();
    await page.getByRole('link', { name: /^Calle 72/ }).click();
    await expect(page).toHaveURL(/\/estacion\/TM0002$/);
    await page.getByRole('button', { name: /^B13.*4 min/ }).click();
    await expect(page).toHaveURL(/\/ruta\/B13\/portal-norte$/);
});

test('compara rutas elegidas en pantallas distintas', async ({ page }) => {
    await page.goto('/explorar?q=b13');
    await page.getByRole('button', { name: 'Comparar B13' }).click();
    const search = page.getByRole('textbox', { name: 'Ruta, estación o paradero' });
    await search.fill('');
    await page.getByRole('link', { name: 'Autonorte' }).click();
    await expect(page.getByRole('region', { name: 'Comparar rutas' })).toContainText('1 ruta para comparar');
    await page.getByRole('button', { name: 'Volver' }).click();
    await search.fill('h13');
    await page.getByRole('button', { name: 'Comparar H13' }).click();
    await page.getByRole('region', { name: 'Comparar rutas' }).getByRole('button', { name: 'Ver en el mapa' }).click();
    await expect(page).toHaveURL(/\/mapa\?multi=true&t=282-283$/);
    await expect(page.getByRole('heading', { name: 'Comparando 2 rutas' })).toBeVisible();
});

test('edita un lugar guardado y lo pone de primero', async ({ page }) => {
    const place = (id: string, label: string) => ({ ...PORTAL_NORTE, id, label });
    await page.addInitScript(saved({ savedPlaces: [place('a', 'Universidad'), place('b', 'Gym')] }));
    await page.goto('/favoritos');
    const places = page.getByRole('region', { name: 'Tus lugares' });
    await places.getByRole('button', { name: 'Editar Gym' }).click();
    await places.getByRole('button', { name: 'Cambiar' }).click();
    await places.getByRole('textbox').fill('movistar');
    await places.getByRole('button', { name: ARENA.name }).click();
    await places.getByRole('textbox', { name: 'Nombre' }).fill('Conciertos');
    await places.getByRole('button', { name: 'Guardar' }).click();
    await places.getByRole('button', { name: 'Ordenar' }).click();
    await places.getByRole('button', { name: 'Subir Conciertos' }).click();
    await expect(places.getByRole('link')).toHaveText([/Conciertos.*Movistar Arena/, /Universidad.*Portal Norte/]);
});

test('Ajustes tiene su página, también desde los enlaces de antes', async ({ page }) => {
    await page.goto('/favoritos#ajustes');
    await expect(page).toHaveURL(/\/ajustes$/);
    await page.getByRole('radio', { name: 'Oscuro' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
});
