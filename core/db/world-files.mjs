// Exportar e importar un mundo como archivo .atlas.json (ADR 0006), lo que es igual en todas las
// plataformas. De dónde sale el archivo y a dónde va, y la copia de seguridad de antes, lo pone cada
// una: la PC con rutas del disco (platform/desktop/services.mjs) y la web con los archivos que le
// pasa la ventana (platform/mobile/services.mjs, ADR 0028).

import { buildWorldFile, serializeWorldFile, worldFileCounts } from '../worlds/atlas-file.mjs';
import { t } from '../i18n/index.mjs';

/** @typedef {import('./repositories.mjs').Repositories} Repositories */
/** @typedef {import('../worlds/atlas-file.mjs').WorldFile} WorldFile */

/**
 * El archivo de un mundo, listo para escribirlo.
 * @param {Repositories} repos
 * @param {string} worldId
 * @param {{ appVersion: string, exportedAt: string }} about
 */
export function worldFileText(repos, worldId, { appVersion, exportedAt }) {
  const file = buildWorldFile({ appVersion, exportedAt, ...repos.transfer.exportData(worldId) });
  return { text: serializeWorldFile(file), counts: worldFileCounts(file) };
}

/**
 * Falla si el archivo usa una generación que esta versión de la app no sabe calcular.
 * @param {WorldFile} file
 * @param {Set<string>} known
 */
export function assertKnownGenVersions(file, known) {
  const used = [file.world.genVersion, ...file.marks.map((m) => m.genVersion), ...file.snapshots.map((s) => s.genVersion)];
  const unknown = used.find((v) => !known.has(v));
  if (unknown) {
    throw new Error(
      t('Lo hizo una versión más nueva de la app: usa la generación {unknown}, que esta versión todavía no conoce. Actualiza Bedrock Atlas para importarlo.', { unknown }),
    );
  }
}

/** Lo que trae un archivo ya validado (WorldFilePreview del contrato). */
export function previewWorldFile(repos, file) {
  const { name, seed, platform, gameVersion, genVersion } = file.world;
  return {
    format: file.format,
    exportedAt: file.exportedAt,
    world: { name, seed, platform, gameVersion, genVersion },
    counts: worldFileCounts(file),
    sameSeed: repos.worlds
      .list()
      .filter((w) => w.seed === seed)
      .map((w) => ({ id: w.id, name: w.name })),
  };
}

/** Lo que se puede revisar antes de leer el archivo. */
export function checkImportOptions(options) {
  if (options === null || typeof options !== 'object' || !['new', 'merge'].includes(options.mode)) {
    throw new Error(t('Elige si el archivo se agrega como mundo nuevo o se une con uno tuyo'));
  }
}

/**
 * Importa un archivo ya validado. Primero lo que puede fallar sin tocar nada (el mundo destino),
 * después la copia de seguridad y al final los datos, en una sola transacción.
 * @param {Repositories} repos
 * @param {WorldFile} file
 * @param {{ mode: 'new'|'merge', targetWorldId?: string|null }} options
 * @param {() => Promise<string|null>} makeSafetyCopy  devuelve el id del respaldo, o null si no se puede abrir desde la app
 */
export async function importWorldFile(repos, file, options, makeSafetyCopy) {
  if (options.mode === 'merge') {
    const target = repos.worlds.get(options.targetWorldId);
    if (!target) throw new Error(t('No existe el mundo con el que quieres unir el archivo'));
    if (target.seed !== file.world.seed) {
      throw new Error(t('No se puede unir con «{name}»: tiene otra semilla. Solo se unen mundos con la misma semilla.', { name: target.name }));
    }
  }
  const safetyBackupId = await makeSafetyCopy();
  let result;
  try {
    result = repos.transfer.importFile(file, { mode: options.mode, targetWorldId: options.targetWorldId ?? null });
  } catch (error) {
    throw new Error(t('No se pudo importar el archivo ({message}). Tus datos quedaron como estaban.', { message: error.message }), { cause: error });
  }
  return { world: repos.worlds.get(result.worldId), mode: options.mode, added: result.added, updated: result.updated, safetyBackupId };
}
