// Busca mundos de Bedrock en esta PC (solo lectura). Específico de Node/Electron.

import { existsSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { readWorldInfo } from '../../core/worlds/leveldat.mjs';

/** Carpetas donde Bedrock guarda mundos en Windows, de la más nueva a la más vieja. */
export function bedrockWorldRoots(env = process.env) {
  const roots = [];
  if (env.APPDATA) roots.push({ kind: 'gdk', base: join(env.APPDATA, 'Minecraft Bedrock', 'Users') });
  if (env.LOCALAPPDATA) {
    roots.push({
      kind: 'uwp',
      base: join(env.LOCALAPPDATA, 'Packages', 'Microsoft.MinecraftUWP_8wekyb3d8bbwe', 'LocalState', 'games', 'com.mojang', 'minecraftWorlds'),
    });
  }
  return roots;
}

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

/**
 * Lista los mundos encontrados. Un mundo que no se pueda leer aparece con `error`.
 * @returns {Promise<Array<{folder: string, name: string|null, seed?: string, gameVersion?: string|null, lastPlayed: Date, error?: string}>>}
 */
export async function listBedrockWorlds(env = process.env) {
  const out = [];
  for (const root of bedrockWorldRoots(env)) {
    for (const dir of await worldDirs(root)) {
      for (const entry of await readdir(dir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const folder = join(dir, entry.name);
        const levelDat = join(folder, 'level.dat');
        if (!existsSync(levelDat)) continue;
        const lastPlayed = (await stat(levelDat)).mtime;
        let displayName = null;
        try {
          displayName = (await readFile(join(folder, 'levelname.txt'), 'utf8')).trim() || null;
        } catch {
          // levelname.txt es opcional; se usa el nombre de level.dat
        }
        try {
          const info = readWorldInfo(new Uint8Array(await readFile(levelDat)));
          out.push({ folder, ...info, name: displayName ?? info.name, lastPlayed });
        } catch (e) {
          out.push({ folder, name: displayName, lastPlayed, error: e.message });
        }
      }
    }
  }
  return out.sort((a, b) => b.lastPlayed - a.lastPlayed);
}
