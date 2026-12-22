// Resumen de lo que tiene un respaldo (o la base actual): cuántos mundos, marcadores,
// marcas y fotos. Recibe una conexión abierta (en solo lectura basta).

const TABLES = Object.freeze({ worlds: 'world', markers: 'marker', marks: 'structure_mark', snapshots: 'snapshot' });

/**
 * @param {any} db
 * @returns {import('../api/contract.mjs').Backup['summary']}
 */
export function readBackupSummary(db) {
  const count = (table) => {
    try {
      return Number(db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n);
    } catch {
      return 0; // un respaldo de otra versión puede no tener la tabla
    }
  };
  return /** @type {any} */ (Object.fromEntries(Object.entries(TABLES).map(([key, table]) => [key, count(table)])));
}

/** No hay nada del usuario: no vale la pena respaldarlo automáticamente. */
export function isEmptySummary(summary) {
  return !summary.worlds && !summary.markers && !summary.marks && !summary.snapshots;
}
