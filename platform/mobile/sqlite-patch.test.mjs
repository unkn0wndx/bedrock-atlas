// La base de verdad (sqlite-wasm con "opfs-sahpool") sobre un almacenamiento en memoria que, como el del
// navegador, puede cerrar los archivos cuando quiera.

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SQLITE, migrate, sqliteErrorCode } from '../../core/db/index.mjs';
import { createStorageRescue } from '../web/storage.mjs';
import { patchSqlite, sqlitePatch } from './sqlite-patch.mjs';
import { openPersistentDatabase } from './sqlite.mjs';

const DIST = fileURLToPath(new URL('./', import.meta.resolve('@sqlite.org/sqlite-wasm')));
const bundle = readdirSync(DIST).find((name) => /^sqlite3-bundler-friendly.*\.mjs$/.test(name));
const SOURCE = readFileSync(join(DIST, bundle), 'utf8');

const dir = mkdtempSync(join(tmpdir(), 'atlas-sqlite-'));
after(() => rmSync(dir, { recursive: true, force: true }));

/** OPFS en memoria. `closeAll()` hace lo que el sistema: los archivos abiertos dejan de servir. */
function installFakeOpfs() {
  const open = new Set();
  class Handle {
    constructor(file) {
      Object.assign(this, { file, closed: false });
      open.add(this);
    }
    check() {
      if (this.closed) throw new DOMException('The file was already closed', 'InvalidStateError');
      return this.file;
    }
    getSize() {
      return this.check().bytes.length;
    }
    read(target, { at = 0 } = {}) {
      const part = this.check().bytes.subarray(at, at + target.length);
      target.set(part);
      return part.length;
    }
    write(source, { at = 0 } = {}) {
      const file = this.check();
      if (at + source.length > file.bytes.length) this.truncate(at + source.length);
      file.bytes.set(source, at);
      return source.length;
    }
    truncate(size) {
      const bytes = new Uint8Array(size);
      bytes.set(this.check().bytes.subarray(0, size));
      this.file.bytes = bytes;
    }
    flush() {
      this.check();
    }
    close() {
      this.closed = true;
      open.delete(this);
    }
  }
  class FileHandle {
    kind = 'file';
    bytes = new Uint8Array(0);
    async createSyncAccessHandle() {
      return new Handle(this);
    }
  }
  class Directory {
    kind = 'directory';
    entries = new Map();
    get(name, create, Type) {
      if (!this.entries.has(name)) {
        if (!create) throw new DOMException(name, 'NotFoundError');
        this.entries.set(name, Object.assign(new Type(), { name }));
      }
      return this.entries.get(name);
    }
    getDirectoryHandle = async (name, { create = false } = {}) => this.get(name, create, Directory);
    getFileHandle = async (name, { create = false } = {}) => this.get(name, create, FileHandle);
    removeEntry = async (name) => void this.entries.delete(name);
    async *[Symbol.asyncIterator]() {
      yield* this.entries;
    }
  }
  const root = new Directory();
  Object.assign(globalThis, { FileSystemHandle: class {}, FileSystemDirectoryHandle: Directory, FileSystemFileHandle: FileHandle });
  Object.defineProperty(globalThis.navigator, 'storage', { configurable: true, value: { getDirectory: async () => root } });
  return { closeAll: () => [...open].forEach((handle) => handle.close()) };
}

async function openStore() {
  const opfs = installFakeOpfs();
  const file = join(dir, 'sqlite3.mjs');
  writeFileSync(file, patchSqlite(SOURCE));
  const wasm = new WebAssembly.Module(readFileSync(join(DIST, 'sqlite3.wasm')));
  // Los errores de esta prueba son a propósito.
  /** @type {any} */ (globalThis).sqlite3ApiConfig = { error() {}, warn() {} };
  const { t: init } = await import(pathToFileURL(file).href);
  const sqlite3 = await init({ instantiateWasm: (imports, done) => done(new WebAssembly.Instance(wasm, imports)), print() {}, printErr() {} });
  return { opfs, open: () => openPersistentDatabase(sqlite3, { supported: true, retryDelays: [] }) };
}

test('si el sistema cierra los archivos, SQLite lo sabe y la base se vuelve a abrir con todo', async () => {
  const { opfs, open } = await openStore();
  let store = await open();
  migrate(store.conn);
  const add = (id) => store.conn.prepare("INSERT INTO world (id, name, seed, platform, gen_version, created_at, updated_at) VALUES (?, 'Isla', '1', 'xbox', '1.21.60', 'x', 'x')").run(id);
  const count = () => store.conn.prepare('SELECT count(*) AS n FROM world').get().n;
  add('w0');

  let opened = 0;
  const rescue = createStorageRescue(async () => true);
  async function reopen() {
    opened++;
    store.conn.close();
    store.pool.pauseVfs();
    await store.pool.unpauseVfs();
    store = await open();
  }
  // Varias veces: si la excepción cortara a SQLite a la mitad, la segunda ya no abriría.
  for (let i = 1; i <= 3; i++) {
    opfs.closeAll();
    const error = await Promise.resolve().then(count).catch((e) => e);
    assert.equal(sqliteErrorCode(error), SQLITE.IOERR, `un error de SQLite, no ${error?.name}: ${error?.message}`);
    assert.equal(await rescue(error, { method: 'worlds.list', reopen, retry: async () => count() }), i);
    opfs.closeAll();
    const failed = await Promise.resolve().then(() => add(`w${i}`)).catch((e) => e);
    await assert.rejects(rescue(failed, { method: 'worlds.add', reopen, retry: async () => assert.fail('no se repite') }), /quizá no se guardó/);
    assert.equal(count(), i, 'no quedó a medias');
    add(`w${i}`);
  }
  assert.equal(opened, 6);
  assert.equal(count(), 4);
  store.conn.close();
});

test('si sqlite-wasm cambia, la compilación falla y dice qué revisar', () => {
  assert.throws(() => patchSqlite(SOURCE.replace('sah.getSize()', 'sah.size()')), /sqlite-patch\.mjs/);
  assert.throws(() => patchSqlite(patchSqlite(SOURCE)), /sqlite-patch\.mjs/);

  const id = `/x/node_modules/@sqlite.org/sqlite-wasm/dist/${bundle}`;
  const plugin = sqlitePatch();
  assert.equal(plugin.transform(SOURCE, '/x/otro.mjs'), null);
  const chunk = { 'db.js': { type: 'chunk', code: SOURCE } };
  const context = { error: (message) => { throw new Error(message); } };
  assert.throws(() => plugin.generateBundle.call(context, {}, chunk), /sqlite-patch\.mjs/, 'no pasó por el arreglo');
  assert.notEqual(plugin.transform(SOURCE, id).code, SOURCE);
  plugin.generateBundle.call(context, {}, chunk);
});
