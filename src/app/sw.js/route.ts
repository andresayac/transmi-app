import { readFile } from 'node:fs/promises';
import path from 'node:path';

// Written once per build: a new build changes the file, and that's how phones find out there's a new version
export const dynamic = 'force-static';

// GET /sw.js — src/service-worker.js for this build
export async function GET() {
    const source = await readFile(path.join(process.cwd(), 'src/service-worker.js'), 'utf8');
    return new Response(source.replace('__BUILD__', process.env.APP_BUILD ?? 'dev'), {
        headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' },
    });
}
