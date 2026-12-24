// Validaciones de lo que escribe el usuario. Sin DOM ni Node.

import { normalizeGameVersion } from '../../../core/worlds/game-version.mjs';
import { seedFromInput } from '../../../core/worlds/seed.mjs';
import { t } from '../../../core/i18n/index.mjs';

const MIN_SEED = -(2n ** 63n);
const MAX_SEED = 2n ** 63n - 1n;

/**
 * Revisa una seed escrita a mano. Debe ser un entero de 64 bits con signo.
 * @param {string} input
 * @returns {{ ok: true, seed: string } | { ok: false, error: string }}
 *   seed va normalizada como texto ("-0012" → "-12"); nunca como Number.
 */
export function parseSeed(input) {
  const s = String(input ?? '').trim().replace(/\s+/g, '');
  if (!s) return { ok: false, error: t('Escribe la semilla del mundo.') };
  if (!/^[-+]?\d+$/.test(s)) {
    return { ok: false, error: t('La semilla solo lleva números (puede empezar con -).') };
  }
  const value = BigInt(s);
  if (value < MIN_SEED || value > MAX_SEED) {
    return { ok: false, error: t('La semilla es demasiado grande. Revisa que la copiaste completa y sin números de más.') };
  }
  return { ok: true, seed: value.toString() };
}

/**
 * Revisa la semilla del mundo tal como la escribe el usuario: el número que muestra
 * el juego o el texto con que se creó el mundo. Bedrock convierte el texto en número
 * igual que Java (core/worlds/seed.mjs); aquí se hace lo mismo.
 * Lo que parece un número sigue las reglas de parseSeed(): se le quitan los espacios
 * de en medio y, si no cabe en 64 bits, es un error (lo más probable es que esté mal copiado).
 * @param {string} input
 * @returns {{ ok: true, seed: string, kind: 'number'|'text', text?: string } | { ok: false, error: string }}
 *   text: el texto que se convirtió (solo si kind es 'text').
 */
export function parseSeedInput(input) {
  const raw = String(input ?? '');
  if (/^[-+]?\d+$/.test(raw.replace(/\s+/g, ''))) {
    const n = parseSeed(raw);
    return n.ok ? { ...n, kind: 'number' } : n;
  }
  const r = seedFromInput(raw);
  if (!r) return { ok: false, error: t('Escribe la semilla del mundo.') };
  return { ok: true, seed: r.seed, kind: r.kind, text: r.text };
}

/**
 * Revisa una versión del juego escrita a mano. Vacía vale: no todos saben cuál tienen.
 * @param {string} input
 * @returns {{ ok: true, version: string|null } | { ok: false, error: string }}
 *   version va con la numeración que muestra el juego ("1.26.60" → "26.60").
 */
export function parseGameVersion(input) {
  const s = String(input ?? '').trim().replace(/^v\s*(?=\d)/i, '').replace(/,/g, '.');
  if (!s) return { ok: true, version: null };
  if (!/^\d{1,4}(\.\d{1,4}){1,3}$/.test(s)) {
    return { ok: false, error: t('Escribe la versión como sale en el juego, por ejemplo 26.60 o 1.21.132.') };
  }
  return { ok: true, version: normalizeGameVersion(s) };
}

/**
 * Revisa el nombre de un mundo.
 * @param {string} input
 * @returns {{ ok: true, name: string } | { ok: false, error: string }}
 */
export function parseWorldName(input) {
  const name = String(input ?? '').trim().replace(/\s+/g, ' ');
  if (!name) return { ok: false, error: t('Escribe un nombre para el mundo.') };
  if (name.length > 80) return { ok: false, error: t('El nombre es muy largo (máximo 80 letras).') };
  return { ok: true, name };
}
