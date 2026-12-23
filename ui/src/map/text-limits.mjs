// Largo máximo de lo que se escribe en el mapa. Son los topes que revisa la base de datos
// (core/db/validate.mjs y core/db/markers.mjs): ponerlos en el campo evita escribir algo que
// después no se puede guardar. text-limits.test.mjs revisa que sigan iguales.

/** Nota de una estructura; nota y contenido de un marcador. */
export const NOTE_MAX = 5000;
/** Nombre de un marcador. */
export const NAME_MAX = 100;

const nf = new Intl.NumberFormat('es-MX');

/** Aviso al acercarse al tope, o null si todavía falta. */
export function limitHint(length, max = NOTE_MAX) {
  if (length >= max) return `Llegaste al máximo de ${nf.format(max)} letras.`;
  return length >= max * 0.9 ? `Te quedan ${nf.format(max - length)} letras.` : null;
}
