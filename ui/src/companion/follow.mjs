// «Seguir mi partida»: en qué mundos está prendido y qué guardado del juego ya se tomó. Va en este equipo
// (localStorage) y empieza apagado (ADR 0039). Funciones puras (follow.test.mjs).

import { formatTimeAgo } from '../components/format.js';
import { t } from '../../../core/i18n/index.mjs';

/** Llave de localStorage. */
export const FOLLOW_KEY = 'atlas.companion.follow';
/** Cada cuánto se pregunta si el juego guardó. Casi siempre es ver la fecha de unos archivos. */
export const ASK_EVERY_MS = 3_000;
/** Si no se pudo leer, con más calma. */
export const RETRY_MS = 10_000;

/** @typedef {{ on: boolean, seen: string|null }} Follow  seen: el savedAt que ya se puso en «Tú» */

const OFF = Object.freeze({ on: false, seen: null });

/** @returns {Record<string, Follow>} */
export function parseFollow(json) {
  try {
    const data = JSON.parse(json ?? '{}');
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    return Object.fromEntries(Object.entries(data).filter(([, f]) => f?.on === true).map(([id, f]) => [id, { on: true, seen: typeof f.seen === 'string' ? f.seen : null }]));
  } catch {
    return {};
  }
}

/** @returns {Follow} */
export const followOf = (all, worldId) => all[worldId] ?? OFF;

/** Prende, apaga o anota lo que ya se tomó. Apagado no se guarda nada de ese mundo. */
export function setFollow(all, worldId, follow) {
  const { [worldId]: _old, ...others } = all;
  return follow.on ? { ...others, [worldId]: { on: true, seen: follow.seen ?? null } } : others;
}

/**
 * ¿Se pone «Tú» donde dice el juego? Cada guardado cuenta una vez: si después escribes otra posición, se
 * queda la tuya hasta que el juego vuelva a guardar. Solo cuenta uno más nuevo que el que ya se tomó: al
 * abrir la app otra vez, la fecha del mismo guardado puede salir un poco antes (withSaveTime).
 * @param {Follow} follow
 * @param {import('../../../core/api/contract.mjs').WorldPlayer|null} player
 */
export const isNewSave = (follow, player) => Boolean(player) && follow.on && !(Date.parse(player.savedAt) <= Date.parse(follow.seen ?? ''));

/** "Guardado hace 40 s". @param {string} savedAt @param {number} now  Date.now() */
export function savedText(savedAt, now) {
  const seconds = Math.max(0, Math.floor((now - Date.parse(savedAt)) / 1000));
  if (seconds < 60) return t('Guardado hace {seconds} s', { seconds });
  return t('Guardado {when}', { when: formatTimeAgo(savedAt, new Date(now)) });
}

/** Cada cuánto cambia ese texto. */
export const savedTextEvery = (savedAt, now) => (now - Date.parse(savedAt) < 60_000 ? 1_000 : 20_000);
