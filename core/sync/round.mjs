// Una vuelta de sincronización (ADR 0009): lo que hace cada plataforma con los archivos que
// leyó de la carpeta, antes y después de `planSync`. Sin dependencias de plataforma: el
// escritorio y el teléfono leen y escriben la carpeta a su modo, pero deciden igual.

import { genVersionsIn } from './format.mjs';

/**
 * @typedef {object} FolderEntry          Lo que se leyó del archivo de otro dispositivo.
 * @property {string} deviceId
 * @property {import('./format.mjs').SyncFile|null} file   null si no se pudo usar.
 * @property {string|null} problem        Por qué no se pudo usar (en palabras simples).
 */

/**
 * Separa los archivos que se pueden unir de los que no y arma la lista de dispositivos que
 * ve la interfaz. Un archivo con una generación que este motor no conoce se salta: lo
 * escribió una versión más nueva de la app. Si un archivo no se pudo leer esta vez, se
 * muestra el nombre y la fecha que se sabían de la vuelta anterior.
 *
 * @param {FolderEntry[]} entries
 * @param {{ knownGenVersions: Set<string>, previous?: import('../api/contract.mjs').SyncDevice[] }} options
 * @returns {{ remotes: Array<{ deviceId: string, state: import('./format.mjs').SyncState }>, devices: import('../api/contract.mjs').SyncDevice[] }}
 */
export function collectRemotes(entries, { knownGenVersions, previous = [] }) {
  const before = new Map(previous.map((d) => [d.deviceId, d]));
  const remotes = [];
  const devices = [];
  for (const entry of entries) {
    let problem = entry.problem;
    if (entry.file) {
      const unknown = genVersionsIn(entry.file.state).find((v) => !knownGenVersions.has(v));
      if (unknown) {
        problem = `Usa la generación ${unknown}, que esta versión todavía no conoce. Actualiza Bedrock Atlas en este dispositivo.`;
      } else {
        remotes.push({ deviceId: entry.deviceId, state: entry.file.state });
      }
    }
    devices.push({
      deviceId: entry.deviceId,
      name: entry.file?.device.name ?? before.get(entry.deviceId)?.name ?? null,
      updatedAt: entry.file?.writtenAt ?? before.get(entry.deviceId)?.updatedAt ?? null,
      problem,
    });
  }
  return { remotes, devices };
}

/**
 * Qué copia de seguridad hay que hacer antes de aplicar un plan: `pre-sync` si borra un
 * mundo (cubre también los cambios de generación), `pre-gen-change` si solo cambia la
 * generación de alguno (regla 4), o null si no hace falta ninguna.
 * @param {ReturnType<typeof import('./merge.mjs').planSync>} plan
 * @returns {'pre-sync'|'pre-gen-change'|null}
 */
export function safetyKindFor(plan) {
  if (!plan.hasWork) return null;
  if (plan.worlds.remove.length) return 'pre-sync';
  if (plan.genChanges.length) return 'pre-gen-change';
  return null;
}

/** Mensaje cuando no se pudo hacer la copia de seguridad: no se aplica nada. */
export function blockedMessage(error) {
  const text = String(error?.message ?? error ?? '');
  return `No se sincronizó para no arriesgar tus datos: ${text ? text.charAt(0).toLowerCase() + text.slice(1) : 'no se pudo hacer la copia de seguridad.'}`;
}

