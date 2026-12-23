import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { readJson, writeJson } from './dataDir';

const folder = mkdtempSync(path.join(tmpdir(), 'transmi-datos-'));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

it('writes the same file many times at once, and the last one stays', async () => {
    const file = path.join(folder, 'viaje', 'a.json');
    await Promise.all(Array.from({ length: 30 }, (_, i) => writeJson(file, { leg: i })));
    expect(await readJson(file)).toEqual({ leg: 29 });
    expect(readdirSync(path.dirname(file))).toEqual(['a.json']);
});

it('goes on after a write that fails', async () => {
    const file = path.join(folder, 'b.json');
    await writeJson(file, 1);
    const wrong = writeJson(path.join(file, 'dentro.json'), 2);
    await expect(wrong).rejects.toThrow();
    await writeJson(file, 3);
    expect(await readJson(file)).toBe(3);
});
