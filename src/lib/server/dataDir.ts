import 'server-only';

import { promises as fs } from 'node:fs';
import path from 'node:path';

/**
 * TransMi keeps its little server-side state (shared trips, trip alerts) as JSON
 * files under DATA_DIR (default ./.data): nothing to install, survives restarts.
 *
 * Where that is gets decided when it runs: without the marks, the build takes the
 * whole project for data and packs it with the server.
 */
const dataDir = () => process.env.DATA_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), '.data');

export const dataPath = (...parts: string[]) => path.join(/*turbopackIgnore: true*/ dataDir(), ...parts);

/** The last write under way of each file. Shared by every copy of this module that the server loads */
const g = globalThis as typeof globalThis & { __writing?: Map<string, Promise<void>> };
const writing = (g.__writing ??= new Map());

/**
 * Write atomically (temp file + rename), so a crash never leaves half a file.
 * One at a time per file: two at once would take each other's temp file, and
 * the older one could land last.
 */
export function writeJson(file: string, value: unknown): Promise<void> {
    const text = JSON.stringify(value);
    const before = writing.get(file) ?? Promise.resolve();
    const turn = before.catch(() => undefined).then(async () => {
        await fs.mkdir(path.dirname(file), { recursive: true });
        const temp = `${file}.${process.pid}.tmp`;
        await fs.writeFile(temp, text);
        await fs.rename(temp, file);
    });
    writing.set(file, turn);
    const leave = () => { if (writing.get(file) === turn) writing.delete(file); };
    turn.then(leave, leave);
    return turn;
}

export async function readJson<T>(file: string): Promise<T | null> {
    try {
        return JSON.parse(await fs.readFile(file, 'utf8')) as T;
    } catch {
        return null;
    }
}

/** Delete the files in a folder not touched for maxAgeMs. */
export async function removeOld(folder: string, maxAgeMs: number, now: number) {
    let names: string[] = [];
    try { names = await fs.readdir(folder); } catch { return; }
    await Promise.all(names.map(async (name) => {
        const full = path.join(folder, name);
        try {
            const { mtimeMs } = await fs.stat(full);
            if (now - mtimeMs > maxAgeMs) await fs.unlink(full);
        } catch { /* already gone */ }
    }));
}
