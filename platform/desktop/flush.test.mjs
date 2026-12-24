// Antes de cambiarle el nombre a un archivo recién escrito, se pide que llegue al disco.

import assert from 'node:assert/strict';
import fs, { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { replaceDatabase } from './database.mjs';
import { flushToDisk } from './flush.mjs';
import { createRecovery } from './recovery.mjs';
import { writeTextAtomic } from './sync-folder.mjs';

let root;
let calls;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'atlas-test-'));
  calls = [];
  for (const name of ['fsyncSync', 'renameSync']) {
    const real = fs[name];
    mock.method(fs, name, (...args) => {
      calls.push(name);
      return real(...args);
    });
  }
  syncBuiltinESMExports();
});
afterEach(() => {
  mock.restoreAll();
  syncBuiltinESMExports();
  rmSync(root, { recursive: true, force: true });
});

test('el archivo de sincronización llega al disco antes de tomar su nombre', async () => {
  await writeTextAtomic(join(root, 'a.json'), '{}');
  assert.deepEqual(calls, ['fsyncSync', 'renameSync']);
  assert.equal(readFileSync(join(root, 'a.json'), 'utf8'), '{}');
});

test('la base que se restaura llega al disco antes de tomar su nombre', async () => {
  const source = join(root, 'respaldo.db');
  writeFileSync(source, 'datos');
  await replaceDatabase(join(root, 'atlas.db'), source);
  assert.equal(calls[0], 'fsyncSync');
  assert.ok(calls.includes('renameSync'));
});

test('la base que se recupera llega al disco antes de tomar su nombre', () => {
  const recovery = createRecovery({ dataDir: root, env: { OneDrive: root }, now: () => new Date() });
  recovery.recover({ backup: null, aside: join(root, 'aparte') });
  assert.deepEqual(calls.slice(0, 2), ['fsyncSync', 'renameSync']);
});

test('si la carpeta no lo permite se sigue; si el disco falla, no', () => {
  const path = join(root, 'x');
  writeFileSync(path, 'x');
  const fail = (code) => {
    mock.method(fs, 'fsyncSync', () => {
      throw Object.assign(new Error(code), { code });
    });
    syncBuiltinESMExports();
  };
  fail('EINVAL');
  flushToDisk(path);
  fail('EIO');
  assert.throws(() => flushToDisk(path), /EIO/);
});
