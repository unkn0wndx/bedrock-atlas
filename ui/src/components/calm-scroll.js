// Desplazamiento animado, salvo que la persona haya pedido menos movimiento en su dispositivo.

/** Para `behavior` de scrollIntoView. */
export const calmBehavior = () => (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
