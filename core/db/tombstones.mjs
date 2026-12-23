// Lápidas: qué se borró y cuándo (tablas deleted_world, deleted_marker y deleted_mark).
//
// Sirven para la sincronización (ADR 0009): un borrado tiene que llegar a los otros
// dispositivos, y sin lápida el otro dispositivo volvería a traer lo borrado. Se guardan
// siempre, aunque la sincronización esté apagada, para que al prenderla los borrados
// de antes también viajen.

/** @param {(sql: string) => any} q */
export function createTombstones(q) {
  return {
    /** Guarda (o mueve a una fecha más nueva) la lápida de un mundo o de uno de sus alias. */
    putWorld(id, deletedAt) {
      q(
        `INSERT INTO deleted_world (id, deleted_at) VALUES (?, ?)
         ON CONFLICT (id) DO UPDATE SET deleted_at = excluded.deleted_at WHERE excluded.deleted_at > deleted_at`,
      ).run(id, deletedAt);
    },

    putMarker(id, deletedAt) {
      q(
        `INSERT INTO deleted_marker (id, deleted_at) VALUES (?, ?)
         ON CONFLICT (id) DO UPDATE SET deleted_at = excluded.deleted_at WHERE excluded.deleted_at > deleted_at`,
      ).run(id, deletedAt);
    },

    /** `key` es la llave de la estructura: { dim, type, predX, predZ }. */
    putMark(worldId, key, deletedAt) {
      q(
        `INSERT INTO deleted_mark (world_id, dim, type, pred_x, pred_z, deleted_at) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (world_id, dim, type, pred_x, pred_z) DO UPDATE SET deleted_at = excluded.deleted_at
         WHERE excluded.deleted_at > deleted_at`,
      ).run(worldId, key.dim, key.type, key.predX, key.predZ, deletedAt);
    },

    removeWorld(id) {
      q('DELETE FROM deleted_world WHERE id = ?').run(id);
    },

    removeMarker(id) {
      q('DELETE FROM deleted_marker WHERE id = ?').run(id);
    },

    removeMark(worldId, key) {
      q('DELETE FROM deleted_mark WHERE world_id = ? AND dim = ? AND type = ? AND pred_x = ? AND pred_z = ?').run(
        worldId,
        key.dim,
        key.type,
        key.predX,
        key.predZ,
      );
    },

    /** Todas las lápidas, en el orden en que van al archivo de sincronización. */
    list() {
      return {
        worlds: q('SELECT id, deleted_at FROM deleted_world ORDER BY id')
          .all()
          .map((r) => ({ id: r.id, deletedAt: r.deleted_at })),
        markers: q('SELECT id, deleted_at FROM deleted_marker ORDER BY id')
          .all()
          .map((r) => ({ id: r.id, deletedAt: r.deleted_at })),
        marks: q('SELECT world_id, dim, type, pred_x, pred_z, deleted_at FROM deleted_mark ORDER BY world_id, dim, type, pred_x, pred_z')
          .all()
          .map((r) => ({ worldId: r.world_id, dim: r.dim, type: r.type, predX: r.pred_x, predZ: r.pred_z, deletedAt: r.deleted_at })),
      };
    },
  };
}
