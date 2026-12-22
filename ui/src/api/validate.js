// Validaciones de lo que escribe el usuario. Sin DOM ni Node.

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
  if (!s) return { ok: false, error: 'Escribe la semilla del mundo.' };
  if (!/^[-+]?\d+$/.test(s)) {
    return { ok: false, error: 'La semilla solo lleva números (puede empezar con -).' };
  }
  const value = BigInt(s);
  if (value < MIN_SEED || value > MAX_SEED) {
    return { ok: false, error: 'La semilla es demasiado grande. Revisa que la copiaste completa y sin números de más.' };
  }
  return { ok: true, seed: value.toString() };
}

/**
 * Revisa el nombre de un mundo.
 * @param {string} input
 * @returns {{ ok: true, name: string } | { ok: false, error: string }}
 */
export function parseWorldName(input) {
  const name = String(input ?? '').trim().replace(/\s+/g, ' ');
  if (!name) return { ok: false, error: 'Escribe un nombre para el mundo.' };
  if (name.length > 80) return { ok: false, error: 'El nombre es muy largo (máximo 80 letras).' };
  return { ok: true, name };
}
