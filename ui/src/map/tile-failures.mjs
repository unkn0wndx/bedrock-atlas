// Los cuadros del mapa que el motor no pudo calcular. Cada uno se vuelve a pedir una vez; si falla
// otra vez se deja, para que el mapa no se quede "calculando" ni pida lo mismo a cada movimiento.
// Funciones puras (tile-failures.test.mjs); las usa MapView.jsx.

const MAX_TRIES = 2;

export function createTileFailures(maxTries = MAX_TRIES) {
  /** @type {Map<string, number>} */
  const tries = new Map();
  return {
    /** Anota un fallo. true si ya no se va a pedir más. */
    add(key) {
      const n = (tries.get(key) ?? 0) + 1;
      tries.set(key, n);
      return n >= maxTries;
    },
    /** ¿Ya se dejó de pedir? */
    has: (key) => (tries.get(key) ?? 0) >= maxTries,
    /** "Reintentar": se vuelven a pedir todos. */
    clear: () => tries.clear(),
  };
}

/**
 * De los cuadros de la vista, cuántos faltan (se dibuja lo que haya mientras tanto) y si alguno
 * todavía viene en camino.
 * @param {string[]} keys
 * @param {{ has: (key: string) => boolean }} store
 * @param {{ has: (key: string) => boolean }} failures
 */
export function tileProgress(keys, store, failures) {
  const missing = keys.filter((key) => !store.has(key));
  return { missing: missing.length, loading: missing.some((key) => !failures.has(key)) };
}
