// Nombres para un espacio angosto: dónde se puede partir una palabra que no cabe entera.

const SOFT_HYPHEN = '\u00AD';

export function slotLabel(label) {
  return label.replace('resplandeciente', `resplande${SOFT_HYPHEN}ciente`);
}
