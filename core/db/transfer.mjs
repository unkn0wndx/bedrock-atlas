// Exportar e importar un mundo completo (archivo .atlas.json, ver core/worlds/atlas-file.mjs).
//
// Aquí solo están los datos: qué se lee para exportar y cómo se aplica un archivo ya
// validado. Al importar se conservan las fechas del archivo (`updatedAt`, `createdAt`):
// son las que deciden qué versión gana al unir y las que hacen que importar dos veces
// el mismo archivo no cambie nada. Por eso no se usan marks.set ni markers.create, que
// ponen la fecha de ahora. La excepción es lo que se había borrado de ese mundo: si el archivo
// lo trae de vuelta es porque el usuario lo quiere recuperar, y con su fecha vieja la próxima
// sincronización lo volvería a borrar (ADR 0014).

import { importedWorldName, isAnnotatedMark, isNewer, planImport } from '../worlds/atlas-file.mjs';
import { photosText, storedPhotos } from '../photos/format.mjs';
import { areaColumn, rowArea } from '../zones/area.mjs';
import { transaction } from './sql.mjs';
import { t } from '../i18n/index.mjs';

const IMPORT_MODES = ['new', 'merge'];

/**
 * @param {(sql: string) => any} q
 * @param {any} db
 * @param {{ now: (...seen: Array<string|null|undefined>) => string, newId: () => string,
 *   tombstones: ReturnType<typeof import('./tombstones.mjs').createTombstones> }} ctx
 * @param {ReturnType<typeof import('./worlds.mjs').createWorldRepository>} worlds
 */
export function createTransferRepository(q, db, { now, newId, tombstones }, worlds) {
  /** Fecha de algo que vuelve: la suya, o ahora si se había borrado después. */
  const returnedAt = (updatedAt, deletedAt) => (deletedAt == null || isNewer(updatedAt, deletedAt) ? updatedAt : now(deletedAt));

  return {
    /**
     * Todo lo de un mundo para armar su archivo: el mundo, sus marcas (de las tres
     * dimensiones), sus marcadores y sus fotos con el PNG.
     */
    exportData(worldId) {
      const world = worlds.get(worldId);
      if (!world) throw new Error(t('No existe ese mundo'));
      const marks = q(
        `SELECT dim, type, pred_x, pred_z, status, real_x, real_y, real_z, note, added, photos, photos_at, gen_version, updated_at
         FROM structure_mark WHERE world_id = ? ORDER BY dim, type, pred_x, pred_z`,
      )
        .all(worldId)
        .map((r) => ({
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
        `SELECT id, dim, category, name, x, y, z, color, icon, note, contents, hidden, photos, photos_at, area, created_at, updated_at
         FROM marker WHERE world_id = ? ORDER BY created_at, seq`,
      )
        .all(worldId)
        .map((r) => ({
          id: r.id,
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
      const snapshots = q(
        `SELECT dim, gen_version, x0, z0, x1, z1, scale, created_at, png
         FROM snapshot WHERE world_id = ? ORDER BY created_at, rowid`,
      )
        .all(worldId)
        .map((r) => ({
          dim: r.dim,
          genVersion: r.gen_version,
          x0: r.x0,
          z0: r.z0,
          x1: r.x1,
          z1: r.z1,
          scale: r.scale,
          createdAt: r.created_at,
          png: r.png,
        }));
      return { world, marks, markers, snapshots };
    },

    /**
     * Aplica un archivo ya validado (`parseWorldFile`). Todo en una transacción: si algo
     * falla, la base queda como estaba.
     * - mode "new": crea un mundo con todo lo del archivo.
     * - mode "merge": une con `targetWorldId`, que debe tener la misma seed. No borra nada.
     * @param {import('../worlds/atlas-file.mjs').WorldFile} file
     * @param {{ mode: 'new'|'merge', targetWorldId?: string|null }} options
     * @returns {{ worldId: string, added: { marks: number, markers: number, snapshots: number }, updated: { marks: number, markers: number } }}
     */
    importFile(file, { mode, targetWorldId = null } = /** @type {any} */ ({})) {
      if (!IMPORT_MODES.includes(mode)) throw new Error(t('Elige si el archivo se agrega como mundo nuevo o se une con uno tuyo'));
      return transaction(db, () => {
        let worldId;
        if (mode === 'merge') {
          const target = worlds.get(targetWorldId);
          if (!target) throw new Error(t('No existe el mundo con el que quieres unir el archivo'));
          if (target.seed !== file.world.seed) {
            throw new Error(t('No se puede unir con «{name}»: tiene otra semilla. Solo se unen mundos con la misma semilla.', { name: target.name }));
          }
          worldId = target.id;
        } else {
          const existing = worlds.list().map((w) => w.name);
          worldId = worlds.add({
            name: importedWorldName(file.world.name, existing),
            seed: file.world.seed,
            platform: file.world.platform,
            gameVersion: file.world.gameVersion,
            genVersion: file.world.genVersion,
            isCustomMap: file.world.isCustomMap,
          }).id;
        }

        const plan = planImport(file, {
          worldId,
          marks: q('SELECT dim, type, pred_x AS predX, pred_z AS predZ, added, photos, photos_at, updated_at AS updatedAt FROM structure_mark WHERE world_id = ?')
            .all(worldId)
            .map(({ photos, photos_at, ...r }) => ({ ...r, ...storedPhotos({ photos, photos_at }) })),
          markers: q('SELECT id, updated_at AS updatedAt, hidden, photos, photos_at, area FROM marker WHERE world_id = ?')
            .all(worldId)
            .map((r) => ({ id: r.id, updatedAt: r.updatedAt, hidden: r.hidden === 1, ...storedPhotos(r), ...rowArea(r.area) })),
          snapshots: q(
            'SELECT dim, gen_version AS genVersion, x0, z0, x1, z1, created_at AS createdAt FROM snapshot WHERE world_id = ?',
          ).all(worldId),
          // Un id que se borró en otro mundo tampoco está libre: su lápida es de allá.
          markerOwner: (id) => q('SELECT world_id FROM marker WHERE id = ?').get(id)?.world_id ?? tombstones.markerAt(id)?.worldId ?? null,
          aliases: worlds.aliases(worldId),
          newId,
        });

        for (const m of plan.marks.insert) {
          const updatedAt = returnedAt(m.updatedAt, tombstones.markAt(worldId, m));
          tombstones.removeMark(worldId, m);
          q(
            `INSERT INTO structure_mark (world_id, dim, type, pred_x, pred_z, status, real_x, real_y, real_z, note, added, photos, photos_at, gen_version, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(worldId, m.dim, m.type, m.predX, m.predZ, m.status, m.realX, m.realY, m.realZ, m.note, m.added ? 1 : 0, photosText(m.photos) || null, m.photosAt ?? null, m.genVersion, updatedAt);
        }
        for (const m of plan.marks.update) {
          q(
            `UPDATE structure_mark SET status = ?, real_x = ?, real_y = ?, real_z = ?, note = ?, added = ?, photos = ?, photos_at = ?, gen_version = ?, updated_at = ?
             WHERE world_id = ? AND dim = ? AND type = ? AND pred_x = ? AND pred_z = ?`,
          ).run(m.status, m.realX, m.realY, m.realZ, m.note, m.added ? 1 : 0, photosText(m.photos) || null, m.photosAt, m.genVersion, m.updatedAt, worldId, m.dim, m.type, m.predX, m.predZ);
        }
        for (const m of plan.marks.photos) {
          q('UPDATE structure_mark SET photos = ?, photos_at = ? WHERE world_id = ? AND dim = ? AND type = ? AND pred_x = ? AND pred_z = ?').run(photosText(m.photos) || null, m.photosAt, worldId, m.dim, m.type, m.predX, m.predZ);
        }
        for (const m of plan.markers.insert) {
          const updatedAt = returnedAt(m.updatedAt, tombstones.markerAt(m.id)?.deletedAt);
          tombstones.removeMarker(m.id);
          q(
            `INSERT INTO marker (id, world_id, dim, category, name, x, y, z, color, icon, note, contents, hidden, photos, photos_at, area, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(m.id, worldId, m.dim, m.category, m.name, m.x, m.y, m.z, m.color, m.icon, m.note, m.contents, m.hidden ? 1 : 0, photosText(m.photos) || null, m.photosAt ?? null, areaColumn(m.area), m.createdAt, updatedAt);
        }
        for (const m of plan.markers.update) {
          // La fecha de creación se queda la de aquí: es el mismo marcador.
          q(
            `UPDATE marker SET dim = ?, category = ?, name = ?, x = ?, y = ?, z = ?, color = ?, icon = ?, note = ?, contents = ?, hidden = ?, photos = ?, photos_at = ?, area = ?, updated_at = ?
             WHERE id = ? AND world_id = ?`,
          ).run(m.dim, m.category, m.name, m.x, m.y, m.z, m.color, m.icon, m.note, m.contents, m.hidden ? 1 : 0, photosText(m.photos) || null, m.photosAt, areaColumn(m.area), m.updatedAt, m.id, worldId);
        }
        for (const m of plan.markers.photos) q('UPDATE marker SET photos = ?, photos_at = ? WHERE id = ? AND world_id = ?').run(photosText(m.photos) || null, m.photosAt, m.id, worldId);
        for (const m of plan.markers.areas) q('UPDATE marker SET area = ? WHERE id = ? AND world_id = ?').run(areaColumn(m.area), m.id, worldId);
        for (const s of plan.snapshots.insert) {
          q(
            `INSERT INTO snapshot (id, world_id, dim, gen_version, x0, z0, x1, z1, scale, created_at, png)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(newId(), worldId, s.dim, s.genVersion, s.x0, s.z0, s.x1, s.z1, s.scale, s.createdAt, s.png);
        }

        return {
          worldId,
          added: { marks: plan.marks.insert.filter(isAnnotatedMark).length, markers: plan.markers.insert.length, snapshots: plan.snapshots.insert.length },
          updated: { marks: plan.marks.update.length + plan.marks.photos.length, markers: plan.markers.update.length + new Set([...plan.markers.photos, ...plan.markers.areas].map((m) => m.id)).size },
        };
      });
    },
  };
}
