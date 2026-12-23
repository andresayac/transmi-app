import 'server-only';

import { promises as fs } from 'node:fs';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod/v4';
import { dataPath, readJson, removeOld, writeJson } from './dataDir';

/**
 * Things the server watches for a phone while TransMi is closed: a trip in
 * progress, a bus about to come. One JSON file each in DATA_DIR/<folder>, kept
 * in memory too, and deleted when it's over or after `maxAgeMs`. Only the phone
 * that asked has the key to change it.
 */

export interface Stored {
    id: string;
    keyHash: string;
    createdAt: number;
}

export const WATCH_ID = /^[A-Za-z0-9_-]{10}$/;
export const keySchema = z.string().regex(/^[A-Za-z0-9_-]{32}$/);

const SWEEP_EVERY_MS = 60 * 60 * 1000;

interface Shared {
    items: Map<string, Stored>;
    loaded?: Promise<void>;
    sweptAt: number;
}

// Shared through globalThis: the loops (started from instrumentation) and the API routes are bundled apart
const g = globalThis as typeof globalThis & {
    __watches?: Map<string, Shared>;
    __loops?: Set<string>;
};

const hashKey = (key: string) => createHash('sha256').update(key).digest('hex');

export function watchStore<T extends Stored>(folder: string, { maxAgeMs, max }: { maxAgeMs: number; max: number }) {
    const all = (g.__watches ??= new Map());
    const shared: Shared = all.get(folder) ?? { items: new Map(), sweptAt: 0 };
    all.set(folder, shared);
    const items = shared.items as Map<string, T>;
    const file = (id: string) => dataPath(folder, `${id}.json`);

    /** After a restart, pick up what was still going on. */
    function load(): Promise<void> {
        shared.loaded ??= (async () => {
            let names: string[] = [];
            try { names = await fs.readdir(dataPath(folder)); } catch { return; }
            const now = Date.now();
            await Promise.all(names.filter((name) => name.endsWith('.json')).map(async (name) => {
                const item = await readJson<T>(dataPath(folder, name));
                if (item?.id && !items.has(item.id) && now - item.createdAt < maxAgeMs) items.set(item.id, item);
            }));
        })();
        return shared.loaded;
    }

    const save = (item: T) => writeJson(file(item.id), item);

    async function remove(id: string) {
        items.delete(id);
        await fs.unlink(file(id)).catch(() => undefined);
    }

    async function create(data: Omit<T, keyof Stored>, now: number): Promise<{ item: T; key: string } | 'full'> {
        await load();
        if (items.size >= max) return 'full';
        let id = '';
        do {
            id = randomBytes(8).toString('base64url').slice(0, 10);
        } while (items.has(id));
        const key = randomBytes(24).toString('base64url');
        const item = { ...data, id, keyHash: hashKey(key), createdAt: now } as T;
        await save(item);
        items.set(id, item);
        return { item, key };
    }

    /** The one with this id, for the phone that has its key. */
    async function open(id: string, key: string): Promise<T | 'not_found' | 'forbidden'> {
        await load();
        const item = WATCH_ID.test(id) ? items.get(id) : undefined;
        if (!item) return 'not_found';
        return timingSafeEqual(Buffer.from(hashKey(key), 'hex'), Buffer.from(item.keyHash, 'hex')) ? item : 'forbidden';
    }

    /** Files nobody deleted: left by a server that stopped halfway. */
    async function sweep(now: number) {
        if (now - shared.sweptAt < SWEEP_EVERY_MS) return;
        shared.sweptAt = now;
        await removeOld(dataPath(folder), maxAgeMs, now);
    }

    return { items, load, save, remove, create, open, sweep };
}

/** Repeats a check every so often, once per process and never two at the same time. */
export function keepChecking(name: string, everyMs: number, check: (now: number) => Promise<void>) {
    const loops = (g.__loops ??= new Set());
    if (loops.has(name)) return;
    loops.add(name);
    let busy = false;
    const timer = setInterval(async () => {
        if (busy) return;
        busy = true;
        try {
            await check(Date.now());
        } catch (err) {
            console.error(`[avisos] falló la revisión de ${name}`, err instanceof Error ? err.message : err);
        } finally {
            busy = false;
        }
    }, everyMs);
    timer.unref?.();
}
