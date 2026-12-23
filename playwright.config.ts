import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const PORT = 3100;
const CI = !!process.env.CI;

/**
 * End-to-end tests of the built app (`pnpm build` first). The browser's requests
 * to /api are answered by e2e/app.ts, and the server's to TransMilenio by
 * e2e/server.mjs, so nothing depends on live services.
 * PLAYWRIGHT_CHANNEL=msedge (or chrome) uses that browser instead of downloading one.
 */
export default defineConfig({
    testDir: './e2e',
    fullyParallel: true,
    forbidOnly: CI,
    retries: CI ? 1 : 0,
    // Each one draws maps without a graphics card: more at a time and they starve each other
    workers: CI ? 2 : 3,
    // A busy computer can take over five seconds, the default, to open a screen
    timeout: 60_000,
    expect: { timeout: 15_000 },
    reporter: CI ? [['github'], ['html', { open: 'never' }]] : 'list',
    use: {
        baseURL: `http://localhost:${PORT}`,
        channel: process.env.PLAYWRIGHT_CHANNEL,
        locale: 'es-CO',
        timezoneId: 'America/Bogota',
        // It would answer before the tests do
        serviceWorkers: 'block',
        trace: 'retain-on-failure',
        // The maps need WebGL, also on machines without a graphics card
        launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
    },
    projects: [
        { name: 'phone', use: { ...devices['Pixel 7'] } },
        { name: 'computer', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    ],
    webServer: {
        command: `node e2e/server.mjs ${PORT}`,
        url: `http://localhost:${PORT}/manifest.json`,
        env: {
            DATA_DIR: mkdtempSync(path.join(tmpdir(), 'transmi-e2e-')),
            // Should anything reach the server's own connections, it finds nobody there
            PROXY_BASE: 'http://127.0.0.1:9/',
            TM_DEVICE_UUID: '',
            BUS_API_TOKEN: '',
            AI_BASE_URL: '',
            AI_API_KEY: '',
        },
    },
});
