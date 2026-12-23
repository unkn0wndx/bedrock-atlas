import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { LATEST_SCHEMA_VERSION, migrate } from '../../core/db/index.mjs';
import { backupFilePath, defaultBackupFolder, listBackupFiles, removeStaleTemps, writeBackup } from './backups.mjs';
import { inspectDatabaseFile, openDatabase } from './database.mjs';

const roots = [];
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

function tempDir() {
  const root = mkdtempSync(join(tmpdir(), 'atlas-test-'));
  roots.push(root);
  return root;
}

test('carpeta de respaldos por defecto: OneDrive si existe, si no Documentos', () => {
  assert.equal(
    defaultBackupFolder({ OneDrive: join('C:', 'Users', 'test-user', 'OneDrive'), USERPROFILE: join('C:', 'Users', 'test-user') }),
    join('C:', 'Users', 'test-user', 'OneDrive', 'Bedrock Atlas', 'Respaldos'),
  );
  assert.equal(
    defaultBackupFolder({ USERPROFILE: join('C:', 'Users', 'test-user') }),
    join('C:', 'Users', 'test-user', 'Documents', 'Bedrock Atlas', 'Respaldos'),
  );
  assert.equal(defaultBackupFolder({ HOME: '/home/test-user' }), join('/home/test-user', 'Documents', 'Bedrock Atlas', 'Respaldos'));
});

test('escribe el respaldo como un solo archivo y la lista ignora lo demás', async () => {
  const root = tempDir();
  const db = openDatabase(join(root, 'atlas.db'));
  migrate(db);
  const folder = join(root, 'Respaldos');
  const at = new Date(2026, 11, 22, 21, 5, 0);
  const a = await writeBackup(db, folder, 'auto', at);
  const b = await writeBackup(db, folder, 'auto', at);
  db.close();
  assert.equal(a.id, 'atlas-2026-12-22T21-05-00-auto.db');
  assert.equal(b.id, 'atlas-2026-12-22T21-05-00-auto-2.db');

  writeFileSync(join(folder, 'notas.txt'), 'hola');
  writeFileSync(join(folder, 'atlas-2026-12-22T21-06-00-auto.db.tmp'), 'a medias');
  assert.deepEqual(listBackupFiles(folder).map((f) => f.id).sort(), [a.id, b.id].sort());
  assert.deepEqual(listBackupFiles(join(root, 'no-existe')), []);
  assert.equal(readdirSync(folder).filter((f) => f.endsWith('-wal') || f.endsWith('-shm')).length, 0);

  assert.deepEqual(inspectDatabaseFile(a.path, { check: true }), { schemaVersion: LATEST_SCHEMA_VERSION, summary: { worlds: 0, markers: 0, marks: 0, snapshots: 0 } });
  assert.equal(backupFilePath(folder, a.id), a.path);
  assert.throws(() => backupFilePath(folder, 'notas.txt'), /no es válido/);
});

test('borra los .tmp viejos de este dispositivo y nada más', () => {
  const folder = join(tempDir(), 'Respaldos');
  mkdirSync(folder);
  const now = new Date(2026, 11, 22, 21, 5, 0);
  const own = '0b7f6c1e-3d2a-4c5b-9e8f-7a6b5c4d3e2f';
  const put = (name, hours) => {
    writeFileSync(join(folder, name), 'a medias');
    const at = new Date(now.getTime() - hours * 3600_000);
    utimesSync(join(folder, name), at, at);
    return name;
  };
  put('atlas-2026-12-20T21-05-00-auto_PC_0b7f6c1e.db.tmp', 48);
  put('atlas-2026-12-20T21-05-00-auto_PC_0b7f6c1e.db.tmp-journal', 48);
  put('atlas-2026-12-20T21-05-00-auto.db.tmp', 48); // de una versión vieja
  const stay = [
    put('atlas-2026-12-20T21-05-00-auto_PC_0b7f6c1e.db', 48),
    put('atlas-2026-12-20T21-05-00-auto_Laptop_a1b2c3d4.db.tmp', 48), // de otra PC
    put('atlas-2026-12-22T21-04-00-auto_PC_0b7f6c1e.db.tmp', 1), // reciente
    put('notas.db.tmp', 48),
  ];
  removeStaleTemps(folder, { deviceId: own, now });
  assert.deepEqual(readdirSync(folder).sort(), stay.sort());
  removeStaleTemps(join(folder, 'no-existe'), { deviceId: own, now }); // no falla
});
