// Caché LRU pequeña (la menos usada se va primero), basada en el orden de inserción de Map.
// Se usa para los cuadros del mapa (ImageBitmap) y para las estructuras por cuadro.

export class LruCache {
  /**
   * @param {number} capacity  cuántos caben o, con `weigh`, cuánto pueden pesar entre todos
   * @param {(value: any, key: string) => void} [onEvict]  p. ej. para cerrar un ImageBitmap
   * @param {(value: any) => number} [weigh]  lo que pesa cada uno, si no todos miden lo mismo
   */
  constructor(capacity, onEvict, weigh = () => 1) {
    this.capacity = capacity;
    this.onEvict = onEvict;
    this.weigh = weigh;
    this.weight = 0;
    /** @type {Map<string, any>} */
    this.map = new Map();
  }

  get size() {
    return this.map.size;
  }

  has(key) {
    return this.map.has(key);
  }

  /** Devuelve el valor y lo marca como recién usado. */
  get(key) {
    if (!this.map.has(key)) return undefined;
    const v = this.map.get(key);
    this.map.delete(key);
    this.map.set(key, v);
    return v;
  }

  /** Lee sin cambiar el orden (para dibujar respaldos sin "salvarlos" de la expulsión). */
  peek(key) {
    return this.map.get(key);
  }

  set(key, value) {
    if (this.map.has(key)) {
      const old = this.map.get(key);
      this.map.delete(key);
      this.weight -= this.weigh(old);
      if (old !== value) this.onEvict?.(old, key);
    }
    this.map.set(key, value);
    this.weight += this.weigh(value);
    while (this.weight > this.capacity) {
      const [k, v] = this.map.entries().next().value;
      this.map.delete(k);
      this.weight -= this.weigh(v); // antes de cerrarlo: un ImageBitmap cerrado mide cero
      this.onEvict?.(v, k);
    }
  }

  delete(key) {
    if (!this.map.has(key)) return false;
    const v = this.map.get(key);
    this.map.delete(key);
    this.weight -= this.weigh(v);
    this.onEvict?.(v, key);
    return true;
  }

  clear() {
    for (const [k, v] of this.map) this.onEvict?.(v, k);
    this.map.clear();
    this.weight = 0;
  }
}
