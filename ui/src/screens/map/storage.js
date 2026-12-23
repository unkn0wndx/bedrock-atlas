// Preferencias del mapa que se quedan en este equipo (localStorage). Sin almacenamiento local
// duran solo mientras la app está abierta.

export function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Sin almacenamiento local no hay dónde guardarlo.
  }
}
