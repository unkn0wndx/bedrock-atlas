// Dónde te quedaste en un mundo de esta PC, para pedirlo seguido mientras juegas (ADR 0039). Leer la base
// del mundo abre un hilo y varios archivos; mirar si algo cambió, casi nada. Por eso primero se ven el
// tamaño y la fecha de los archivos, y la base solo se lee si hay algo nuevo.
//
// Solo lectura: aquí no se crea, se cambia ni se bloquea nada en la carpeta del juego.

import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

/** El juego anota el terreno en la base a cada rato. Si level.dat no cambió, no hace falta correr. */
export const LOG_READ_EVERY_MS = 10_000;

/**
 * @typedef {import('../../core/api/contract.mjs').WorldPlayer} WorldPlayer
 *
 * @typedef {object} WorldStamp
 * @property {string} level     Tamaño y fecha de level.dat: cambia en cada guardado del juego.
 * @property {string} log       Lo mismo de lo que el juego va anotando en la base.
 * @property {number} loggedAt  Cuándo anotó algo por última vez (ms).
 *
 * @typedef {object} Known      Lo último que se leyó de un mundo.
 * @property {WorldStamp} stamp
 * @property {number} readAt
 * @property {WorldPlayer|null} player
 */

/**
 * ¿Hay que volver a leer la base?
 * @param {Known|undefined} known
 * @param {WorldStamp|null} stamp  null: no se pudo ver
 * @param {number} now
 */
export function shouldRead(known, stamp, now) {
  if (!known || !stamp || known.stamp.level !== stamp.level) return true;
  return known.stamp.log !== stamp.log && now - known.readAt >= LOG_READ_EVERY_MS;
}

/**
 * Cuándo guardó el juego esa posición. Casi siempre lo dice la fecha de level.dat. Si no cambió pero el
 * jugador ya está en otro lado, fue después de la lectura anterior.
 * @param {Known|undefined} known
 * @param {WorldPlayer|null} player
 * @param {WorldStamp|null} stamp
 * @returns {WorldPlayer|null}
 */
export function withSaveTime(known, player, stamp) {
  const before = known?.player;
  if (!player || !before || !stamp) return player;
  if (Date.parse(player.savedAt) > Date.parse(before.savedAt)) return player;
  const same = ['dim', 'x', 'y', 'z'].every((key) => player[key] === before[key]);
  return { ...player, savedAt: same ? before.savedAt : new Date(Math.max(stamp.loggedAt, known.readAt)).toISOString() };
}

const mark = (s) => `${s.size}|${s.mtimeMs}`;

/**
 * Cómo están ahora los archivos que cambian cuando el juego guarda.
 * @param {string} folder
 * @returns {Promise<WorldStamp|null>}
 */
export async function worldStamp(folder) {
  try {
    const db = join(folder, 'db');
    const [level, names] = await Promise.all([stat(join(folder, 'level.dat')), readdir(db)]);
    const logs = names.filter((name) => /^(\d+\.log|MANIFEST-\d+)$/.test(name)).sort();
    // El juego puede borrar uno justo ahora: el que ya no está no cuenta.
    const found = await Promise.all(logs.map((name) => stat(join(db, name)).then((s) => ({ name, s }), () => null)));
    const left = found.filter((f) => f !== null);
    return { level: mark(level), log: left.map(({ name, s }) => `${name}|${mark(s)}`).join(), loggedAt: Math.floor(Math.max(level.mtimeMs, ...left.map(({ s }) => s.mtimeMs))) };
  } catch {
    return null;
  }
}

/**
 * @param {(folder: string) => Promise<WorldPlayer|null>} readWorldPlayer
 * @param {{ now?: () => number, stampOf?: typeof worldStamp }} [options]
 * @returns {(folder: string) => Promise<WorldPlayer|null>}  si nada cambió, da lo mismo de antes
 */
export function createPlayerReader(readWorldPlayer, { now = Date.now, stampOf = worldStamp } = {}) {
  /** @type {Map<string, Known>} */
  const known = new Map();
  /** Las lecturas en curso: si la piden otra vez, es la misma. @type {Map<string, Promise<WorldPlayer|null>>} */
  const reading = new Map();

  async function read(folder) {
    const before = known.get(folder);
    const at = now();
    // Antes de leer: si el juego guarda a media lectura, la siguiente lo nota.
    const stamp = await stampOf(folder);
    if (before && !shouldRead(before, stamp, at)) return before.player;
    const player = withSaveTime(before, await readWorldPlayer(folder), stamp);
    if (stamp) known.set(folder, { stamp, readAt: at, player });
    else known.delete(folder);
    return player;
  }

  return (folder) => {
    let current = reading.get(folder);
    if (!current) {
      current = read(folder).finally(() => reading.delete(folder));
      reading.set(folder, current);
    }
    return current;
  };
}
