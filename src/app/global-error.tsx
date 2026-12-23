'use client';

// Replaces the whole document when the shell itself breaks: no layout, no fonts, no styles but these
const css = `
body { margin: 0; min-height: 100dvh; display: grid; place-items: center; font-family: system-ui, sans-serif; background: #fff; color: #0a0a0a; text-align: center; }
main { max-width: 20rem; padding: 2rem; }
h1 { margin: 0; font-size: 1.75rem; font-weight: 700; line-height: 1.15; }
p { margin: .75rem 0 1.5rem; color: #525252; line-height: 1.45; }
button { font: inherit; font-weight: 700; border: 0; border-radius: 99px; padding: .85rem 1.5rem; background: #0a0a0a; color: #fff; cursor: pointer; }
@media (prefers-color-scheme: dark) { body { background: #000; color: #fafafa; } p { color: #a3a3a3; } button { background: #fafafa; color: #0a0a0a; } }
`;

export default function GlobalError() {
    return (
        <html lang="es-CO">
            <head>
                <meta name="viewport" content="width=device-width, initial-scale=1" />
                <title>Algo falló · TransMi</title>
                <style dangerouslySetInnerHTML={{ __html: css }} />
            </head>
            <body>
                <main>
                    <h1>TransMi no pudo abrir</h1>
                    <p>Fue un error nuestro. Tus lugares, tus rutas y tu viaje siguen guardados en este dispositivo.</p>
                    <button type="button" onClick={() => window.location.reload()}>Volver a cargar</button>
                </main>
            </body>
        </html>
    );
}
