// Busca mundos de Bedrock en esta PC (solo lectura). Específico de Node/Electron.

import { existsSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { WORLD_NAME_MAX } from '../../core/db/validate.mjs';
import { readWorldInfo } from '../../core/worlds/leveldat.mjs';
import { t } from '../../core/i18n/index.mjs';

// Un mundo descargado puede traer cualquier cosa, y todos se leen al abrir la app. Un level.dat de
// verdad pesa unos KB y levelname.txt es una línea.
const LEVEL_DAT_MAX_BYTES = 8 * 1024 * 1024;
const LEVEL_NAME_MAX_BYTES = 4 * 1024;

/** El nombre como cabe en la app, sin partir un emoji a la mitad; null si no queda nada. */
function worldName(text) {
  const name = (text ?? '').trim().slice(0, WORLD_NAME_MAX);
  return name.replace(/[\ud800-\udbff]$/, '').trim() || null;
}

/** Carpetas donde Bedrock guarda mundos en Windows, de la más nueva a la más vieja. */
export function bedrockWorldRoots(env = process.env) {
  const roots = [];
  if (env.APPDATA) roots.push({ kind: 'gdk', base: join(env.APPDATA, 'Minecraft Bedrock', 'Users') }); // i18n: no se ve
  if (env.LOCALAPPDATA) {
    roots.push({
      kind: 'uwp',
      // i18n: no se ve
      base: join(env.LOCALAPPDATA, 'Packages', 'Microsoft.MinecraftUWP_8wekyb3d8bbwe', 'LocalState', 'games', 'com.mojang', 'minecraftWorlds'),
    });
  }
  return roots;
}

/** Carpetas `minecraftWorlds` de una raíz (una por usuario en la versión nueva del juego). */
async function worldDirs(root) {
  if (!existsSync(root.base)) return [];
  if (root.kind === 'uwp') return [root.base];
  // GDK: Users\<id de usuario o "Shared">\games\com.mojang\minecraftWorlds
  const users = await readdir(root.base, { withFileTypes: true });
  return users
    .filter((d) => d.isDirectory())
    .map((d) => join(root.base, d.name, 'games', 'com.mojang', 'minecraftWorlds'))
    .filter((p) => existsSync(p));
}

/** Lee un mundo, o null si la carpeta no es de un mundo. Nunca falla: lo que no se pudo leer va en `error`. */
export async function readWorld(folder) {
  const levelDat = join(folder, 'level.dat');
  if (!existsSync(levelDat)) return null;
  let displayName = null;
  try {
    const path = join(folder, 'levelname.txt');
    if ((await stat(path)).size <= LEVEL_NAME_MAX_BYTES) displayName = worldName(await readFile(path, 'utf8'));
  } catch {
    // levelname.txt es opcional; se usa el nombre de level.dat
  }
  let lastPlayed = null;
  try {
    const st = await stat(levelDat);
    lastPlayed = st.mtime;
    if (st.size > LEVEL_DAT_MAX_BYTES) throw new Error(t('El level.dat es demasiado grande para ser de un mundo.'));
    const info = readWorldInfo(new Uint8Array(await readFile(levelDat)));
    return { folder, ...info, name: displayName ?? worldName(info.name), lastPlayed };
  } catch (e) {
    return { folder, name: displayName, lastPlayed, error: e.message };
  }
}

/**
 * Lista los mundos encontrados. Un mundo que no se pueda leer aparece con `error`, y una carpeta
 * que no se pueda abrir (de otro usuario, sin permiso) no esconde los mundos de las demás. Solo
 * falla si no se encontró ninguno y fue porque no se pudo leer.
 * @returns {Promise<Array<{folder: string, name: string|null, seed?: string, gameVersion?: string|null, lastPlayed: Date|null, error?: string}>>}
 */
export async function listBedrockWorlds(env = process.env) {
  const out = [];
  const unreadable = [];
  const tryRead = async (folder, read) => {
    try {
      return await read();
    } catch {
      unreadable.push(folder);
      return [];
    }
  };
  for (const root of bedrockWorldRoots(env)) {
    for (const dir of await tryRead(root.base, () => worldDirs(root))) {
      for (const entry of await tryRead(dir, () => readdir(dir, { withFileTypes: true }))) {
        const world = entry.isDirectory() ? await readWorld(join(dir, entry.name)) : null;
        if (world) out.push(world);
      }
    }
  }
  if (!out.length && unreadable.length) {
    throw new Error(t('No se pudo leer la carpeta de mundos del juego ({unreadable}). Revisa que tengas permiso para abrirla.', { unreadable: unreadable[0] }));
  }
  return out.sort((a, b) => (b.lastPlayed?.getTime() ?? 0) - (a.lastPlayed?.getTime() ?? 0));
}
