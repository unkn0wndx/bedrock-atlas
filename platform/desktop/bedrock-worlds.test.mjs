import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { listBedrockWorlds } from './bedrock-worlds.mjs';

const roots = [];
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

/** Carpeta de datos del juego de mentira, con una carpeta de mundos por usuario. */
function game() {
  const root = mkdtempSync(join(tmpdir(), 'atlas-test-'));
  roots.push(root);
  const comMojang = (user) => {
    const dir = join(root, 'Minecraft Bedrock', 'Users', user, 'games', 'com.mojang');
    mkdirSync(dir, { recursive: true });
    return dir;
  };
  return { env: { APPDATA: root }, comMojang };
}

test('una carpeta que no se puede leer no esconde los mundos de las demás', async () => {
  const { env, comMojang } = game();
  // Un archivo donde iba la carpeta falla al listarla, igual que una carpeta sin permiso.
  writeFileSync(join(comMojang('111'), 'minecraftWorlds'), 'no soy una carpeta');
  const good = join(comMojang('222'), 'minecraftWorlds', 'Ab3dE+f=');
  mkdirSync(good, { recursive: true });
  writeFileSync(join(good, 'level.dat'), Uint8Array.of(1, 2, 3));
  writeFileSync(join(good, 'levelname.txt'), 'Supervivencia');
  // Un mundo con un level.dat que no se puede leer aparece con su error.
  const odd = join(comMojang('222'), 'minecraftWorlds', 'raro');
  mkdirSync(join(odd, 'level.dat'), { recursive: true });

  const found = await listBedrockWorlds(env);
  assert.deepEqual(found.map((w) => w.folder).sort(), [good, odd].sort());
  assert.equal(found.find((w) => w.folder === good).name, 'Supervivencia');
  assert.ok(found.every((w) => w.error));
});

test('si no hay ningún mundo porque no se pudo leer la carpeta, lo dice', async () => {
  const { env, comMojang } = game();
  assert.deepEqual(await listBedrockWorlds(env), [], 'sin mundos y sin problemas: lista vacía');
  writeFileSync(join(comMojang('111'), 'minecraftWorlds'), 'no soy una carpeta');
  await assert.rejects(listBedrockWorlds(env), /No se pudo leer la carpeta de mundos/);
});

test('un mundo descargado con archivos enormes o un nombre larguísimo no tumba la búsqueda', async () => {
  const { env, comMojang } = game();
  const world = (name) => {
    const dir = join(comMojang('111'), 'minecraftWorlds', name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'level.dat'), Uint8Array.of(1, 2, 3));
    return dir;
  };
  const huge = world('enorme');
  truncateSync(join(huge, 'level.dat'), 9 * 1024 * 1024);
  writeFileSync(join(huge, 'levelname.txt'), 'x'.repeat(5000));
  const long = world('largo');
  writeFileSync(join(long, 'levelname.txt'), `${'a'.repeat(99)}\u{1F600}${'b'.repeat(40)}`);
  const worlds = await listBedrockWorlds(env);
  const found = (dir) => worlds.find((w) => w.folder === dir);
  assert.match(found(huge).error, /demasiado grande/);
  assert.equal(found(huge).name, null);
  assert.equal(found(long).name, 'a'.repeat(99), 'cabe en la app y no parte el emoji');
});
