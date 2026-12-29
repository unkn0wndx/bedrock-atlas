// Sincronización por carpeta (ADR 0009): qué se lee de la base para el archivo de este
// dispositivo y cómo se aplica lo que decidió `planSync` (core/sync/merge.mjs).
//
// Al aplicar se conservan las fechas de los otros dispositivos (`updatedAt`): son las que
// deciden qué versión gana y las que hacen que sincronizar dos veces no cambie nada. Por
// eso no se usan marks.set ni markers.update, que ponen la fecha de ahora.

import { dropReturned, keepRemoved, parseRemoved } from '../sync/merge.mjs';
import { photosText, storedPhotos } from '../photos/format.mjs';
import { areaColumn, rowArea } from '../zones/area.mjs';
import { createMetaRepository } from './meta.mjs';
import { transaction } from './sql.mjs';
import { storedReference } from './worlds.mjs';

/**
 * Llave de meta: lápidas que se conocían al restaurar un respaldo (JSON, ver reviveRecord en
 * core/sync/merge.mjs). Se queda para siempre: un dispositivo que estuvo apagado puede traer esas
 * lápidas mucho después (ADR 0014).
 */
export const SYNC_REVIVE_KEY = 'sync.revive';

/**
 * Llave de meta: la base se dañó y se recuperó (platform/desktop/recovery.mjs), o es nueva en un
 * teléfono (platform/mobile/services.mjs), que pudo perder la suya. El archivo propio que quedó en la
 * carpeta puede tener cambios que aquí no están: la primera sincronización lo une como si fuera de otro dispositivo antes de volver a escribirlo, y borra esta llave.
 */
export const SYNC_RECOVERED_KEY = 'sync.recovered';

/**
 * Llave de meta: lo que tenían los mundos que se quitaron porque otro dispositivo los borró (JSON, ver
 * keepRemoved en core/sync/merge.mjs). Si el mundo vuelve, vuelve con lo de aquí que no se había
 * enviado (ADR 0023).
 */
export const SYNC_REMOVED_KEY = 'sync.removed';

/**
 * Llave de meta: desde cuándo sincroniza esta instalación y qué instalaciones anteriores de este mismo
 * dispositivo ya quitó de la nube (JSON, ver parseInstallRecord en core/sync/round.mjs; ADR 0034).
 */
export const SYNC_INSTALLS_KEY = 'sync.installs';

/** El mapa real de un mundo y su fecha. Si la referencia no se entiende tampoco va la fecha: no debe borrar la de los demás. */
function realMapOf(row) {
  const realMap = storedReference(row.real_map);
  return { realMap, realMapAt: row.real_map && !realMap ? null : row.real_map_at };
}

/**
 * @param {(sql: string) => any} q
 * @param {any} db
 * @param {{ tombstones: ReturnType<typeof import('./tombstones.mjs').createTombstones> }} ctx
 */
export function createSyncRepository(q, db, { tombstones }) {
  const meta = createMetaRepository(q);
  /** ¿Hay aquí un mundo con ese id, o con ese alias? */
  const isHere = (id) => !!q('SELECT 1 AS ok FROM world WHERE id = ? UNION ALL SELECT 1 FROM world_alias WHERE alias = ?').get(id, id);

  return {
    /** Lo que tenían los mundos que otro dispositivo borró, para `planSync`; null si no hay nada. */
    removedState: () => parseRemoved(meta.get(SYNC_REMOVED_KEY)),

    /**
     * Todo lo que se sincroniza: mundos (con sus alias), marcas, marcadores y lápidas.
     * @returns {import('../sync/format.mjs').SyncState}
     */
    exportState() {
      const aliases = new Map();
      for (const r of q('SELECT alias, world_id FROM world_alias ORDER BY alias').all()) {
        if (!aliases.has(r.world_id)) aliases.set(r.world_id, []);
        aliases.get(r.world_id).push(r.alias);
      }
      const worlds = q(
        'SELECT id, name, seed, platform, platform_at, game_version, gen_version, is_custom_map, real_map, real_map_at, created_at, updated_at FROM world ORDER BY id',
      )
        .all()
        .map((r) => ({
          id: r.id,
          aliases: aliases.get(r.id) ?? [],
          name: r.name,
          seed: r.seed,
          platform: r.platform,
          platformAt: r.platform_at,
          gameVersion: r.game_version,
          genVersion: r.gen_version,
          isCustomMap: r.is_custom_map === 1,
          ...realMapOf(r),
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }));
      const marks = q(
        `SELECT world_id, dim, type, pred_x, pred_z, status, real_x, real_y, real_z, note, added, photos, photos_at, gen_version, updated_at
         FROM structure_mark ORDER BY world_id, dim, type, pred_x, pred_z`,
      )
        .all()
        .map((r) => ({
          worldId: r.world_id,
          dim: r.dim,
          type: r.type,
          predX: r.pred_x,
          predZ: r.pred_z,
          status: r.status,
          realX: r.real_x,
          realY: r.real_y,
          realZ: r.real_z,
          note: r.note,
          added: r.added === 1,
          ...storedPhotos(r),
          genVersion: r.gen_version,
          updatedAt: r.updated_at,
        }));
      const markers = q(
        `SELECT id, world_id, dim, category, name, x, y, z, color, icon, note, contents, hidden, photos, photos_at, area, created_at, updated_at
         FROM marker ORDER BY id`,
      )
        .all()
        .map((r) => ({
          id: r.id,
          worldId: r.world_id,
          dim: r.dim,
          category: r.category,
          name: r.name,
          x: r.x,
          y: r.y,
          z: r.z,
          color: r.color,
          icon: r.icon,
          note: r.note,
          contents: r.contents,
          hidden: r.hidden === 1,
          ...storedPhotos(r),
          ...rowArea(r.area),
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }));
      return { worlds, marks, markers, deleted: tombstones.list() };
    },

    /**
     * Aplica un plan de `planSync` en una sola transacción: si algo falla, la base queda
     * como estaba. Solo escribe lo que el plan dice; un plan vacío no toca nada.
     * @param {ReturnType<typeof import('../sync/merge.mjs').planSync>} plan
     */
    applyPlan(plan) {
      if (!plan.hasWork) return;
      const markWhere = 'world_id = ? AND dim = ? AND type = ? AND pred_x = ? AND pred_z = ?';
      transaction(db, () => {
        const before = this.removedState();
        const removed = plan.worlds.remove.length ? keepRemoved(this.exportState(), plan, before) : before;
        for (const j of plan.worlds.join) {
          for (const m of j.dropMarks) q(`DELETE FROM structure_mark WHERE ${markWhere}`).run(m.worldId, m.dim, m.type, m.predX, m.predZ);
          for (const table of ['structure_mark', 'marker', 'snapshot', 'world_alias']) {
            q(`UPDATE ${table} SET world_id = ? WHERE world_id = ?`).run(j.into, j.from);
          }
          tombstones.moveWorld(j.from, j.into);
          // La carpeta del juego no se puede repetir: primero se va el mundo que sobra.
          const folder = q('SELECT source_folder FROM world WHERE id = ?').get(j.from)?.source_folder ?? null;
          q('DELETE FROM world WHERE id = ?').run(j.from);
          q('UPDATE world SET source_folder = coalesce(source_folder, ?) WHERE id = ?').run(folder, j.into);
        }
        for (const w of plan.worlds.remove) q('DELETE FROM world WHERE id = ?').run(w.id);
        for (const w of plan.worlds.insert) {
          q(
            `INSERT INTO world (id, name, seed, platform, platform_at, game_version, gen_version, source_folder, is_custom_map, real_map, real_map_at, created_at, updated_at, last_opened_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, NULL)`,
          ).run(w.id, w.name, w.seed, w.platform, w.platformAt, w.gameVersion, w.genVersion, w.isCustomMap ? 1 : 0, w.realMap && JSON.stringify(w.realMap), w.realMapAt, w.createdAt, w.updatedAt);
          for (const alias of w.aliases) q('INSERT INTO world_alias (alias, world_id) VALUES (?, ?) ON CONFLICT (alias) DO NOTHING').run(alias, w.id);
        }
        for (const w of plan.worlds.update) {
          q(
            'UPDATE world SET name = ?, platform = ?, platform_at = ?, game_version = ?, gen_version = ?, is_custom_map = ?, real_map = ?, real_map_at = ?, updated_at = ? WHERE id = ?',
          ).run(
            w.name,
            w.platform,
            w.platformAt,
            w.gameVersion,
            w.genVersion,
            w.isCustomMap ? 1 : 0,
            w.realMap && JSON.stringify(w.realMap),
            w.realMapAt,
            w.updatedAt,
            w.id,
          );
        }
        for (const a of plan.worlds.aliases) {
          q('INSERT INTO world_alias (alias, world_id) VALUES (?, ?) ON CONFLICT (alias) DO NOTHING').run(a.alias, a.worldId);
        }

        for (const id of plan.markers.drop) q('DELETE FROM marker WHERE id = ?').run(id);
        for (const m of plan.markers.rename) q('UPDATE marker SET id = ? WHERE id = ?').run(m.to, m.from);
        for (const m of plan.markers.remove) q('DELETE FROM marker WHERE id = ?').run(m.id);
        for (const m of plan.markers.insert) {
          q(
            `INSERT INTO marker (id, world_id, dim, category, name, x, y, z, color, icon, note, contents, hidden, photos, photos_at, area, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(m.id, m.worldId, m.dim, m.category, m.name, m.x, m.y, m.z, m.color, m.icon, m.note, m.contents, m.hidden ? 1 : 0, photosText(m.photos) || null, m.photosAt, areaColumn(m.area), m.createdAt, m.updatedAt);
        }
        for (const m of plan.markers.update) {
          q(
            `UPDATE marker SET dim = ?, category = ?, name = ?, x = ?, y = ?, z = ?, color = ?, icon = ?, note = ?, contents = ?, hidden = ?, photos = ?, photos_at = ?, area = ?, updated_at = ?
             WHERE id = ?`,
          ).run(m.dim, m.category, m.name, m.x, m.y, m.z, m.color, m.icon, m.note, m.contents, m.hidden ? 1 : 0, photosText(m.photos) || null, m.photosAt, areaColumn(m.area), m.updatedAt, m.id);
        }

        for (const m of plan.marks.remove) q(`DELETE FROM structure_mark WHERE ${markWhere}`).run(m.worldId, m.dim, m.type, m.predX, m.predZ);
        for (const m of plan.marks.insert) {
          q(
            `INSERT INTO structure_mark (world_id, dim, type, pred_x, pred_z, status, real_x, real_y, real_z, note, added, photos, photos_at, gen_version, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(m.worldId, m.dim, m.type, m.predX, m.predZ, m.status, m.realX, m.realY, m.realZ, m.note, m.added ? 1 : 0, photosText(m.photos) || null, m.photosAt, m.genVersion, m.updatedAt);
        }
        for (const m of plan.marks.update) {
          q(
            `UPDATE structure_mark SET status = ?, real_x = ?, real_y = ?, real_z = ?, note = ?, added = ?, photos = ?, photos_at = ?, gen_version = ?, updated_at = ?
             WHERE ${markWhere}`,
          ).run(m.status, m.realX, m.realY, m.realZ, m.note, m.added ? 1 : 0, photosText(m.photos) || null, m.photosAt, m.genVersion, m.updatedAt, m.worldId, m.dim, m.type, m.predX, m.predZ);
        }

        for (const t of plan.deleted.worlds.put) tombstones.putWorld(t.id, t.deletedAt);
        for (const id of plan.deleted.worlds.remove) tombstones.removeWorld(id);
        for (const t of plan.deleted.markers.put) tombstones.putMarker(t.id, t.deletedAt, t.worldId);
        for (const id of plan.deleted.markers.remove) tombstones.removeMarker(id);
        for (const t of plan.deleted.marks.put) tombstones.putMark(t.worldId, t, t.deletedAt);
        for (const t of plan.deleted.marks.remove) tombstones.removeMark(t.worldId, t);

        if (removed) {
          const rest = dropReturned(removed, isHere);
          meta.set(SYNC_REMOVED_KEY, rest && JSON.stringify(rest));
        }
      });
    },
  };
}
