// Lo que el usuario escribe en "Semilla" al crear un mundo → la seed numérica
// que usa Bedrock. Lógica pura: sin DOM ni Node.
//
// Desde Bedrock 1.18.30 (beta 1.18.20.21: "Non-numeric seed UI inputs now produce
// the same seeds as Java Edition") el campo funciona como en Java:
//  1. Se quitan del principio y del final los espacios y caracteres de control
//     (lo que quita String.trim() de Java: todo lo que sea <= U+0020).
//  2. Vacío: el juego elige una seed al azar. No hay número que calcular.
//  3. Un entero que cabe en 64 bits con signo es la seed tal cual
//     ("+7" y "007" → 7, "0" → 0, "-12" → -12).
//  4. Cualquier otra cosa, incluido un número que no cabe en 64 bits, se convierte
//     con String.hashCode() de Java: h = 31·h + c por cada unidad UTF-16 del texto,
//     con desborde de entero de 32 bits con signo ("hola" → 3208380). La seed es
//     ese int32 extendido a 64 bits, así que siempre queda entre -2³¹ y 2³¹-1.
//
// Los mundos creados antes de 1.18.30 pueden haber convertido el texto de otra
// forma. Detalles y fuentes: docs/decisions/0008-seeds-de-texto.md.

const INT64_MIN = -(2n ** 63n);
const INT64_MAX = 2n ** 63n - 1n;

/** String.trim() de Java: quita del principio y del final todo lo que sea <= U+0020. */
export function javaTrim(text) {
  let a = 0;
  let b = text.length;
  while (a < b && text.charCodeAt(a) <= 0x20) a++;
  while (b > a && text.charCodeAt(b - 1) <= 0x20) b--;
  return text.slice(a, b);
}

/** String.hashCode() de Java: entero de 32 bits con signo (Number). */
export function javaStringHash(text) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
  return h;
}

/**
 * Convierte lo que se escribió en el campo "Semilla" en la seed numérica del mundo.
 * @param {string} text
 * @returns {{ seed: string, kind: 'number'|'text', text: string } | null}
 *   seed: entero de 64 bits con signo como texto (regla 2 de AGENTS.md).
 *   kind: 'number' si se usó tal cual, 'text' si se convirtió con hashCode().
 *   text: lo que se usó, ya sin espacios al principio ni al final.
 *   null si queda vacío (el juego usaría una seed al azar).
 */
export function seedFromInput(text) {
  const s = javaTrim(String(text ?? ''));
  if (!s) return null;
  if (/^[+-]?[0-9]+$/.test(s)) {
    const n = BigInt(s);
    if (n >= INT64_MIN && n <= INT64_MAX) return { seed: n.toString(), kind: 'number', text: s };
  }
  return { seed: String(javaStringHash(s)), kind: 'text', text: s };
}
