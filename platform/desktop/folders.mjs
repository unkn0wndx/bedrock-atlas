// Dónde puede escribir la app. La carpeta de mundos del juego solo se lee (AGENTS.md): exportar,
// respaldar y sincronizar pasan por aquí antes de usar una carpeta que eligió el usuario.

import { isAbsolute, relative, resolve } from 'node:path';
import { bedrockWorldRoots } from './bedrock-worlds.mjs';
import { t } from '../../core/i18n/index.mjs';

/** ¿`path` está dentro de `folder` (o es esa carpeta)? Sin distinguir mayúsculas, como Windows. */
export function isInside(path, folder) {
  const rel = relative(folder.toLowerCase(), path.toLowerCase());
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

/**
 * Falla si `path` (completa) está dentro de la carpeta de mundos del juego.
 * @param {string} path
 * @param {Record<string, string|undefined>} env
 */
export function assertOutsideGameFolder(path, env) {
  const target = resolve(path);
  if (bedrockWorldRoots(env).some((root) => isInside(target, root.base))) {
    throw new Error(t('No guardamos archivos en la carpeta de mundos del juego. Elige otra, por ejemplo una de OneDrive o Documentos.'));
  }
}
