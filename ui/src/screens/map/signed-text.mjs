// i18n: archivo sin textos
// El signo de una coordenada escrita como texto, para el botón «±» (SignedNumberInput.jsx).

/**
 * Le cambia el signo a lo escrito, aunque esté vacío o a medias: "120" ↔ "-120", "" ↔ "-".
 * @param {string} text
 */
export function flipSign(text) {
  const s = String(text ?? '').trim();
  return /^[-\u2212]/.test(s) ? s.slice(1) : `-${s.replace(/^\+/, '')}`;
}

/**
 * Qué queda elegido después de cambiar el signo. Si estaba todo elegido, solo los números: así
 * lo que se escribe encima no borra el signo. Si no, el cursor sigue en el mismo dígito.
 * @param {string} before
 * @param {string} after    lo que dio flipSign
 * @param {number} start    lo que estaba elegido en `before`
 * @param {number} end
 * @returns {[start: number, end: number]}
 */
export function selectionAfterFlip(before, after, start, end) {
  const sign = after.startsWith('-') ? 1 : 0;
  if (before !== '' && start === 0 && end === before.length) return [sign, after.length];
  const move = (at) => Math.min(after.length, Math.max(sign, at + after.length - before.length));
  return [move(start), move(end)];
}
