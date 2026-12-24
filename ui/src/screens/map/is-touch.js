/** ¿Se usa con el dedo? Para los textos ("toca" en vez de "haz clic") y el teclado en pantalla. */
export const isTouch = () => window.matchMedia?.('(pointer: coarse)').matches ?? false;
