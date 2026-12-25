// Lo que decide el diálogo del mapa real (RealMapDialog.jsx): qué copia se sugiere, cómo va la lectura y qué se
// dice de la semilla. Sin DOM.

import { perLanguage, t } from '../../../../core/i18n/index.mjs';

/** @typedef {import('../../../../core/api/contract.mjs').DetectedWorld} DetectedWorld */

export const COPY_FILE_FILTERS = perLanguage(() => [{ name: t('Copia de un mundo de Minecraft'), extensions: ['mcworld', 'zip', 'mctemplate'] }]);

/** ¿Es un archivo, que primero hay que abrir, y no una carpeta? */
export const isCopyFile = (path) => /\.(mcworld|zip|mctemplate)$/i.test(path);

export const sameFolder = (a, b) => Boolean(a && b) && a.toLowerCase() === b.toLowerCase();

/** Salen en el nombre de cualquier mundo: no dicen que dos sean el mismo. */
const COMMON = new Set(['mundo', 'world', 'monde', 'mapa', 'map', 'carte', 'copia', 'copy', 'copie', 'realm', 'minecraft', 'nuevo', 'new', 'novo', 'nouveau', 'the', 'del', 'los', 'las', 'con']);

const fold = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const wordsOf = (name) => new Set(fold(name).split(' ').filter((w) => w.length > 2 && !COMMON.has(w)));

/** ¿Se llaman igual o casi? "Isla del norte" y "Copia de Isla del Norte (2)", sí. */
export function similarNames(a, b) {
  if (!fold(a) || !fold(b)) return false;
  if (fold(a) === fold(b)) return true;
  const [mine, other] = [wordsOf(a), wordsOf(b)];
  const shared = [...mine].filter((w) => other.has(w)).length;
  return shared > 0 && shared / Math.min(mine.size, other.size) > 0.6;
}

/**
 * Por qué una copia parece ser la de este mundo, de la seña más fuerte a la más débil.
 * own: es su propia carpeta; again: de una con ese nombre salió el mapa que ya usa.
 */
const SIGNS = /** @type {const} */ (['own', 'again', 'seed', 'name']);

function signsOf(copy, world) {
  return {
    own: sameFolder(copy.sourceFolder, world.sourceFolder),
    again: Boolean(world.realMap) && copy.name === world.realMap.name,
    seed: Boolean(copy.seed) && copy.seed === world.seed,
    name: similarNames(copy.name, world.name),
  };
}

/**
 * Las copias en el orden en que se ofrecen: primero las que se parecen al mundo, luego las hechas a mano y las
 * que se usaron hace menos; al final, las que no se pudieron leer.
 * @param {DetectedWorld[]} detected
 * @param {import('../../../../core/api/contract.mjs').World} world
 * @returns {Array<DetectedWorld & { sign: 'own'|'again'|'seed'|'name'|null }>}
 */
export function sortCopies(detected, world) {
  const ranked = detected.map((copy) => {
    const signs = signsOf(copy, world);
    const score = SIGNS.reduce((sum, sign) => sum * 2 + Number(signs[sign]), 0);
    return { copy: { ...copy, sign: (!copy.error && SIGNS.find((sign) => signs[sign])) || null }, score };
  });
  const played = ({ copy }) => Date.parse(copy.lastPlayedAt ?? '') || 0;
  ranked.sort(
    (a, b) =>
      Number(Boolean(a.copy.error)) - Number(Boolean(b.copy.error)) ||
      b.score - a.score ||
      Number(Boolean(b.copy.isCustomMap)) - Number(Boolean(a.copy.isCustomMap)) ||
      played(b) - played(a),
  );
  return ranked.map(({ copy }) => copy);
}

/** La que se deja elegida: la primera, si se parece al mundo. */
export const suggestedCopy = (copies) => (copies[0]?.sign ? copies[0] : null);

/** Qué parte del total lleva cada paso, para que la barra avance una sola vez. */
const STEPS = { file: { unpacking: [0, 0.3], reading: [0.3, 0.95], saving: [0.95, 1] }, folder: { reading: [0, 0.95], saving: [0.95, 1] } };

/**
 * De 0 a 100, contando todos los pasos.
 * @param {import('../../../../core/api/contract.mjs').RealMapProgress} progress
 * @param {boolean} file  la copia es un archivo: antes de leer hay que abrirlo
 */
export function readingPercent({ step, done }, file) {
  const [from, to] = STEPS[file ? 'file' : 'folder'][step] ?? [0, 0];
  return Math.round((from + (to - from) * Math.min(1, Math.max(0, done))) * 100);
}

/**
 * Qué decir si la semilla de la copia no es la del mundo. En uno hecho a mano es normal; en uno cuyo terreno sí
 * sale de su semilla, lo más probable es que sea otro mundo.
 * @returns {'normal'|'other-world'|null}
 */
export function seedNote(info, world) {
  if (!info.seed || info.seed === world.seed) return null;
  return info.custom === false ? 'other-world' : 'normal';
}

/**
 * Lee copias de a una, que es lo que acepta el servicio: si la anterior se canceló, espera a que se detenga.
 * @param {() => { read: (path: string) => Promise<any>, cancel: () => Promise<void>, discard: (id: string) => Promise<void> }} api
 */
export function createCopyReader(api) {
  let last = Promise.resolve();
  /**
   * @param {string} path
   * @returns {{ done: Promise<import('../../../../core/api/contract.mjs').RealMapInfo|null>, cancel: () => void }}
   *   done: lo leído, o null si se canceló (lo que se alcanzó a guardar se borra)
   */
  return function read(path) {
    let started = false; // y no ha terminado
    let canceled = false;
    const run = async () => {
      if (canceled) return null;
      started = true;
      try {
        const info = await api().read(path);
        if (!canceled) return info;
        await api().discard(info.id);
      } catch (err) {
        if (!canceled) throw err;
      } finally {
        started = false;
      }
      return null;
    };
    const done = last.then(run);
    last = done.then(
      () => {},
      () => {},
    );
    return {
      done,
      cancel() {
        if (canceled) return;
        canceled = true;
        if (started) api().cancel().catch(() => {}); // si no se detiene, lo que lea se borra al terminar
      },
    };
  };
}
