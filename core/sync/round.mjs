// Una vuelta de sincronización (ADR 0009): lo que hace cada plataforma con los archivos que
// leyó de la carpeta, antes y después de `planSync`. Sin dependencias de plataforma: el
// escritorio y el teléfono leen y escriben la carpeta a su modo, pero deciden igual.

import { genVersionsIn, isDeviceId } from './format.mjs';
import { listAnd, t } from '../i18n/index.mjs';

/**
 * @typedef {object} FolderEntry          Lo que se leyó del archivo de otro dispositivo.
 * @property {string} deviceId
 * @property {import('./format.mjs').SyncFile|null} file   null si no se pudo usar. Con copias, la que se escribió al último.
 * @property {import('./format.mjs').SyncFile[]} [files]    Todas las copias que sirven, si ya se juntaron (onePerDevice).
 * @property {string|null} problem        Por qué no se pudo usar (en palabras simples).
 * @property {boolean} [copy]             El nombre es de una copia: "atlas-sync-… (1).json".
 */

/**
 * Junta los archivos de cada dispositivo. Google Drive puede guardar dos con el mismo nombre y
 * mostrar uno como "atlas-sync-… (1).json"; no siempre es el viejo. Se unen todos los que sirven
 * (`files`): elegir uno por su fecha deja fuera al bueno si el reloj de ese dispositivo estuvo
 * adelantado (ADR 0023), y uno viejo no estorba, porque cada dato lleva su fecha. `file`, el que se
 * escribió al último, dice el nombre y la fecha. Si el de nombre exacto no se pudo leer se dice,
 * aunque sirva una copia.
 * @param {FolderEntry[]} entries
 * @returns {FolderEntry[]}
 */
export function onePerDevice(entries) {
  const out = new Map();
  for (const entry of entries) {
    const list = out.get(entry.deviceId);
    if (list) list.push(entry);
    else out.set(entry.deviceId, [entry]);
  }
  return [...out].map(([deviceId, list]) => {
    const files = list.flatMap((e) => e.file ?? []).sort((a, b) => Date.parse(b.writtenAt) - Date.parse(a.writtenAt));
    const file = files[0] ?? null;
    const main = list.find((e) => !e.copy);
    const problem = main ? main.problem : file ? null : (list.find((e) => e.problem)?.problem ?? null);
    return { deviceId, file, files, problem };
  });
}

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
    for (const file of entry.files ?? (entry.file ? [entry.file] : [])) {
      const unknown = genVersionsIn(file.state).find((v) => !knownGenVersions.has(v));
      if (unknown) {
        problem = t('Usa la generación {unknown}, que esta versión todavía no conoce. Actualiza Bedrock Atlas en este dispositivo.', { unknown });
      } else {
        remotes.push({ deviceId: entry.deviceId, state: file.state });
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
 * Los dispositivos, con el aviso de los mundos que no se pudieron unir (`plan.conflicts`).
 * @param {import('../api/contract.mjs').SyncDevice[]} devices
 * @param {ReturnType<typeof import('./merge.mjs').planSync>['conflicts']} conflicts
 * @returns {import('../api/contract.mjs').SyncDevice[]}
 */
export function withConflicts(devices, conflicts) {
  if (!conflicts.length) return devices;
  return devices.map((d) => {
    const names = [...new Set(conflicts.filter((c) => c.deviceId === d.deviceId).map((c) => t('«{name}»', { name: c.name })))];
    if (d.problem || !names.length) return d;
    const problem =
      names.length === 1
        ? t('El mundo {name} no se unió: aquí ya hay uno con el mismo id y otra semilla. Lo demás sí se sincroniza.', { name: names[0] })
        : t('Los mundos {names} no se unieron: aquí ya hay otros con los mismos ids y otra semilla. Lo demás sí se sincroniza.', { names: listAnd(names) });
    return { ...d, problem };
  });
}

/** Cuánto tiene que llevar sin cambios un archivo para contar como una instalación anterior. */
export const OLD_INSTALL_MS = 24 * 60 * 60_000;

/**
 * @typedef {{ since: string, gone: string[] }} InstallRecord
 *   since: la primera vuelta de esta instalación. gone: los ids que ya quitó.
 */

/** Lo guardado en `sync.installs`; null si no hay nada o no se entiende. @returns {InstallRecord|null} */
export function parseInstallRecord(text) {
  try {
    const { since, gone } = JSON.parse(text ?? 'null') ?? {};
    return Number.isNaN(Date.parse(since)) || !Array.isArray(gone) ? null : { since, gone: gone.filter(isDeviceId) };
  } catch {
    return null;
  }
}

/**
 * Las instalaciones anteriores de este mismo dispositivo (ADR 0034). Al desinstalar la app se pierde su id
 * y el archivo se queda en la nube para siempre: el dispositivo sale repetido en la lista.
 *
 * No hay cómo saberlo con certeza, porque otro dispositivo se puede llamar igual. Cuenta el que tiene el
 * mismo nombre, se escribió antes de esta instalación y lleva un día sin cambios. Si era otro de verdad no
 * se pierde nada: lo suyo ya se unió aquí y al abrir la app escribe su archivo otra vez. Por eso uno que
 * volvió después de quitarlo (`gone`) no se quita más.
 *
 * Solo salen los que se leyeron completos y sin problemas: lo que no se entendió no se borra.
 * @param {FolderEntry[]} entries
 * @param {import('../api/contract.mjs').SyncDevice[]} devices   con sus problemas (withConflicts)
 * @param {{ deviceName: string, now: Date, record: InstallRecord }} options
 * @returns {FolderEntry[]}
 */
export function oldInstalls(entries, devices, { deviceName, now, record }) {
  const before = Math.min(Date.parse(record.since), now.getTime() - OLD_INSTALL_MS);
  const troubled = new Set(devices.filter((d) => d.problem).map((d) => d.deviceId));
  return entries.filter(
    ({ deviceId, file, files = [] }) =>
      file !== null &&
      file.device.name === deviceName &&
      files.every((f) => Date.parse(f.writtenAt) < before && !f.state.worlds.some((w) => w.realMapUnread)) &&
      !troubled.has(deviceId) &&
      !record.gone.includes(deviceId),
  );
}

/**
 * Qué copia de seguridad hay que hacer antes de aplicar un plan: `pre-sync` si borra un
 * mundo o junta dos en uno (cubre también los cambios de generación), `pre-gen-change` si solo cambia la
 * generación de alguno (regla 4), o null si no hace falta ninguna.
 * @param {ReturnType<typeof import('./merge.mjs').planSync>} plan
 * @returns {'pre-sync'|'pre-gen-change'|null}
 */
export function safetyKindFor(plan) {
  if (!plan.hasWork) return null;
  if (plan.worlds.remove.length || plan.worlds.join.length) return 'pre-sync';
  if (plan.genChanges.length) return 'pre-gen-change';
  return null;
}

/** Mensaje cuando no se pudo hacer la copia de seguridad: no se aplica nada. */
export function blockedMessage(error) {
  const problem = String(error?.message ?? error ?? '') || t('No se pudo hacer la copia de seguridad.');
  return t('No se sincronizó para no arriesgar tus datos. {problem}', { problem });
}

