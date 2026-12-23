// Versión del juego como la escribe la app. Lógica pura: sin DOM ni Node.
//
// Hasta 1.21 el juego y el level.dat usan la misma numeración ("1.21.132"). Desde 26 el juego
// se muestra como "26.60", pero no está confirmado si el level.dat guarda [26, 60, …] o
// [1, 26, 60, …]. Las dos formas son la misma versión: aquí "1.26.60" pasa a "26.60".
// Lo usan el lector de level.dat, la base al leer un mundo y la elección de la generación.

/** Primera versión con la numeración nueva: "1.26.x" se llama "26.x". */
const FIRST_NEW_MAJOR = 26;

/**
 * @param {string|null|undefined} version  "1.21.132", "26.60" o "1.26.60"
 * @returns {string|null}  "1.21.132" o "26.60"; null si no hay versión
 */
export function normalizeGameVersion(version) {
  const text = String(version ?? '').trim();
  const m = /^1\.(\d+(?:\.\d+)*)$/.exec(text);
  if (m && Number.parseInt(m[1], 10) >= FIRST_NEW_MAJOR) return m[1];
  return text || null;
}

/**
 * Versión del juego a partir de la lista de enteros de level.dat.
 * @param {unknown} parts  [1, 21, 132, 1, 0], [1, 26, 60, 1, 0] o [26, 60, 0, 0, 0]
 * @returns {string|null}
 */
export function gameVersionFromParts(parts) {
  if (!Array.isArray(parts) || !parts.length) return null;
  const version = normalizeGameVersion(parts.slice(0, 3).join('.'));
  // Con la numeración nueva el tercer número sobra si es 0: el juego dice "26.60", no "26.60.0".
  return parts[0] >= FIRST_NEW_MAJOR ? version.replace(/^(\d+\.\d+)\.0$/, '$1') : version;
}

/** Compara versiones "1.21.132" y "26.20" como listas de números. */
export function compareVersions(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}
