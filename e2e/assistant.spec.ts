import { ARENA, expect, test } from './app';

const place = { name: ARENA.name, lat: ARENA.lat, lng: ARENA.lng };
const reply = (...events: object[]) => ({ body: [...events, { type: 'done' }].map((event) => JSON.stringify(event)).join('\n') });

test('lo que el asistente deja listo solo pasa cuando la persona lo toca', async ({ page, api }) => {
    const asked: { context: { places?: unknown } }[] = [];
    api.on(/^\/api\/asistente$/, (_, request) => {
        asked.push(request.postDataJSON());
        return asked.length === 1
            ? reply({ type: 'card', card: { kind: 'save-place', place, as: 'place', label: 'Conciertos' } }, { type: 'text', delta: 'Toca **Guardar este lugar**.' })
            : reply({ type: 'card', card: { kind: 'bus-alert', stop: { code: 'TM0002', name: 'Calle 72' }, route: { code: 'B13', name: 'Portal Norte', color: '#80BA27' } } }, { type: 'text', delta: 'Elige con cuánta anticipación.' });
    });
    const ask = async (text: string) => {
        await page.getByRole('textbox').fill(text);
        await page.keyboard.press('Enter');
    };
    const places = () => page.evaluate(() => JSON.parse(localStorage.getItem('transmi-store') ?? '{"state":{}}').state.savedPlaces ?? []);

    await page.goto('/asistente');
    await ask('Guarda el Movistar Arena como Conciertos');
    const save = page.getByRole('button', { name: 'Guardar este lugar' });
    await expect(save).toBeVisible();
    expect(await places()).toEqual([]);
    await save.click();
    await expect(page.getByText('Guardado en tus lugares')).toBeVisible();
    expect(await places()).toMatchObject([{ label: 'Conciertos', name: ARENA.name }]);

    // From here the conversation names a saved place, and it goes along
    await ask('Avísame cuando venga el B13 en la 72, voy a conciertos');
    await page.getByRole('button', { name: 'Avísame cuando venga' }).click();
    await expect(page.getByRole('dialog', { name: 'Avísame cuando venga' })).toContainText('En Calle 72');
    expect(asked[0].context.places).toEqual([]);
    expect(asked[1].context.places).toEqual([{ label: 'Conciertos', place }]);
});
