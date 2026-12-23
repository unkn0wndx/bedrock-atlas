// Rejilla de casillas cuadradas para encontrar puntos cercanos sin comparar todos contra
// todos. Con unos 1200 pines en pantalla, comparar cada uno con los demás se notaba al
// acercar con la rueda. La usan spreadOverlaps (view.mjs) y pin-layout.mjs.

export class PointGrid {
  /** @param {number} cell  lado de la casilla: la distancia más grande que se va a buscar */
  constructor(cell) {
    this.cell = cell;
    /** @type {Map<number, any[]>} */
    this.cells = new Map();
  }

  // Dos casillas muy lejanas podrían compartir llave: solo agregan candidatos de más, y quien
  // busca siempre revisa la distancia real.
  static key(ix, iy) {
    return ix * 2097152 + iy;
  }

  add(x, y, value) {
    const k = PointGrid.key(Math.floor(x / this.cell), Math.floor(y / this.cell));
    const list = this.cells.get(k);
    if (list) list.push(value);
    else this.cells.set(k, [value]);
  }

  /** Llama fn con lo guardado en la casilla del punto y en las 8 de alrededor. */
  near(x, y, fn) {
    const ix = Math.floor(x / this.cell);
    const iy = Math.floor(y / this.cell);
    for (let a = ix - 1; a <= ix + 1; a++) {
      for (let b = iy - 1; b <= iy + 1; b++) {
        const list = this.cells.get(PointGrid.key(a, b));
        if (list) for (const value of list) fn(value);
      }
    }
  }
}
