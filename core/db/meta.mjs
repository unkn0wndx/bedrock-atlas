// Tabla meta: versión del esquema, contador de cambios y estado de los respaldos.

/** @param {(sql: string) => any} q */
export function createMetaRepository(q) {
  return {
    /** @returns {string|null} */
    get(key) {
      const row = q('SELECT value FROM meta WHERE key = ?').get(key);
      return row ? row.value : null;
    },

    /** Guarda texto; `null` borra la llave. */
    set(key, value) {
      if (value == null) q('DELETE FROM meta WHERE key = ?').run(key);
      else {
        q('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').run(
          key,
          String(value),
        );
      }
    },

    /** @param {string[]} keys @returns {Record<string, string|null>} */
    getMany(keys) {
      return Object.fromEntries(keys.map((key) => [key, this.get(key)]));
    },

    /** @param {Record<string, string|number|null>} values */
    setMany(values) {
      for (const [key, value] of Object.entries(values)) this.set(key, value);
    },

    /** Cuántos cambios del usuario lleva la base (lo suben los triggers). */
    changeSeq() {
      return Number(this.get('change_seq') ?? 0);
    },
  };
}
