// Mundos y sus estadísticas (marcas por estado y número de marcadores).

import { cleanReference } from '../real-map/format.mjs';
import { normalizeGameVersion } from '../worlds/game-version.mjs';
import { normalizeWorldName } from '../sync/merge.mjs';
import { transaction } from './sql.mjs';
import {
  PLATFORMS,
  STRUCTURE_STATUS,
  WORLD_NAME_MAX,
  bool,
  checkKeys,
  gameVersionText,
  genVersionText,
  isoDate,
  oneOf,
  optionalText,
  requireObject,
  requiredText,
  seedText,
} from './validate.mjs';
import { t } from '../i18n/index.mjs';

const COLUMNS =
  'id, name, seed, platform, game_version, gen_version, source_folder, is_custom_map, created_at, updated_at, last_opened_at';

/**
 * La referencia al mapa real como está en la base. Si no se entiende es como si no hubiera: se vuelve a ligar.
 * @param {string|null|undefined} text
 */
export function storedReference(text) {
  if (!text) return null;
  try {
    return cleanReference(JSON.parse(text));
  } catch {
    return null;
  }
}

function emptyStats() {
  return {
    marks: /** @type {Record<import('../api/contract.mjs').StructureStatus, number>} */ (
      Object.fromEntries(STRUCTURE_STATUS.map((s) => [s, 0]))
    ),
    markers: 0,
  };
}

/** @returns {import('../api/contract.mjs').World} */
function toWorld(row, stats = emptyStats()) {
  return {
    id: row.id,
    name: row.name,
    seed: row.seed,
    platform: row.platform,
    gameVersion: normalizeGameVersion(row.game_version), // un "1.26.60" guardado antes es 26.60
    genVersion: row.gen_version,
    sourceFolder: row.source_folder,
    isCustomMap: row.is_custom_map === 1,
    realMap: storedReference(row.real_map),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastOpenedAt: row.last_opened_at,
    stats,
  };
}

/** Un mundo nuevo, con todos sus campos validados. */
export function parseWorld(input) {
  requireObject(input, t('Mundo'));
  checkKeys(input, ['name', 'seed', 'platform', 'gameVersion', 'genVersion', 'sourceFolder', 'isCustomMap'], t('Mundo'));
  return {
    name: requiredText(input.name, t('Nombre del mundo'), WORLD_NAME_MAX),
    seed: seedText(input.seed),
    platform: oneOf(input.platform, PLATFORMS, t('Plataforma')),
    gameVersion: gameVersionText(input.gameVersion),
    genVersion: genVersionText(input.genVersion),
    sourceFolder: optionalText(input.sourceFolder, t('Carpeta del mundo'), 1024),
    isCustomMap: input.isCustomMap == null ? false : bool(input.isCustomMap, t('Mapa descargado')),
  };
}

/** Lo que se puede cambiar de un mundo y cómo se valida. La seed no: es la identidad del mapa. */
const PATCH_PARSERS = {
  name: (v) => requiredText(v, t('Nombre del mundo'), WORLD_NAME_MAX),
  platform: (v) => oneOf(v, PLATFORMS, t('Plataforma')),
  gameVersion: (v) => gameVersionText(v),
  genVersion: (v) => genVersionText(v),
  isCustomMap: (v) => bool(v, t('Mapa descargado')),
  lastOpenedAt: (v) => (v === null ? null : isoDate(v, t('Fecha de apertura'))),
};

/**
 * Un cambio parcial de un mundo, validado: solo los campos que vienen.
 * `edited`: ¿es una edición? Abrir el mundo no lo es, y no cambia `updatedAt`.
 */
export function parseWorldPatch(patch) {
  requireObject(patch, t('Cambios del mundo'));
  checkKeys(patch, Object.keys(PATCH_PARSERS), t('Mundo'));
  const keys = Object.keys(PATCH_PARSERS).filter((key) => patch[key] !== undefined);
  return {
    changes: Object.fromEntries(keys.map((key) => [key, PATCH_PARSERS[key](patch[key])])),
    edited: keys.some((key) => key !== 'lastOpenedAt'),
  };
}

/**
 * ¿Es el mismo mundo de la PC? Los que llegan de otro dispositivo no traen carpeta, y los de un
 * respaldo de otra PC (o de antes de que el juego moviera sus mundos) traen una que aquí no está.
 * @param {{ name: string, seed: string, platform: string, sourceFolder: string|null }} mine  uno que ya está
 * @param {{ name: string, seed: string, platform: string }} added  el que se agrega con su carpeta
 * @param {(folder: string) => boolean} isFolderGone
 */
export function isSameLocalWorld(mine, added, isFolderGone) {
  return (
    mine.seed === added.seed &&
    mine.platform === added.platform &&
    normalizeWorldName(mine.name) === normalizeWorldName(added.name) &&
    (mine.sourceFolder === null || isFolderGone(mine.sourceFolder))
  );
}

/**
 * @param {(sql: string) => any} q
 * @param {any} db
 * @param {{ now: (...seen: Array<string|null|undefined>) => string, newId: () => string, tombstones: ReturnType<typeof import('./tombstones.mjs').createTombstones> }} ctx
 */
export function createWorldRepository(q, db, { now, newId, tombstones }) {
  /** Estadísticas de un mundo, o de todos si `worldId` es null. */
  function statsFor(worldId) {
    const where = worldId == null ? '' : 'WHERE world_id = ?';
    const args = worldId == null ? [] : [worldId];
    const byWorld = new Map();
    const get = (id) => {
      if (!byWorld.has(id)) byWorld.set(id, emptyStats());
      return byWorld.get(id);
    };
    for (const row of q(`SELECT world_id, status, count(*) AS n FROM structure_mark ${where} GROUP BY world_id, status`).all(
      ...args,
    )) {
      get(row.world_id).marks[row.status] = row.n;
    }
    for (const row of q(`SELECT world_id, count(*) AS n FROM marker ${where} GROUP BY world_id`).all(...args)) {
      get(row.world_id).markers = row.n;
    }
    return byWorld;
  }

  return {
    /** Mundos del más reciente al más viejo (por última vez abierto o por creación). */
    list() {
      const rows = q(`SELECT ${COLUMNS}, real_map FROM world ORDER BY coalesce(last_opened_at, created_at) DESC, name`).all();
      const stats = statsFor(null);
      return rows.map((row) => toWorld(row, stats.get(row.id)));
    },

    get(id) {
      if (typeof id !== 'string') return null;
      const row = q(`SELECT ${COLUMNS}, real_map FROM world WHERE id = ?`).get(id);
      return row ? toWorld(row, statsFor(id).get(id)) : null;
    },

    exists(id) {
      return typeof id === 'string' && !!q('SELECT 1 AS ok FROM world WHERE id = ?').get(id);
    },

    /** Carpetas del juego de los mundos ya agregados. */
    sourceFolders() {
      return q('SELECT source_folder FROM world WHERE source_folder IS NOT NULL')
        .all()
        .map((r) => r.source_folder);
    },

    /**
     * @param {{ name: string, seed: string, platform: string, gameVersion?: string|null, genVersion: string,
     *   sourceFolder?: string|null, isCustomMap?: boolean }} input
     *   `genVersion` es obligatoria aquí: la plataforma la calcula con el motor si el usuario no la eligió.
     * @param {{ isFolderGone?: (folder: string) => boolean }} [options]
     *   isFolderGone: ¿esa carpeta del juego ya no está en este dispositivo? Lo sabe la plataforma.
     */
    add(input, { isFolderGone = () => false } = {}) {
      const world = { id: newId(), ...parseWorld(input) };
      if (
        world.sourceFolder &&
        q('SELECT 1 AS ok FROM world WHERE source_folder = ? COLLATE NOCASE').get(world.sourceFolder)
      ) {
        throw new Error(t('Ese mundo de la PC ya está en tus mundos'));
      }
      if (world.sourceFolder) {
        // Si es el mismo, se le pone esta carpeta: con dos aquí, la sincronización ya nunca los
        // juntaría. Lo demás se queda como está (regla 4).
        const twin = q('SELECT id, name, seed, platform, source_folder AS sourceFolder FROM world WHERE seed = ? AND platform = ? ORDER BY created_at, rowid')
          .all(world.seed, world.platform)
          .find((w) => isSameLocalWorld(w, world, isFolderGone));
        if (twin) {
          q('UPDATE world SET source_folder = ? WHERE id = ?').run(world.sourceFolder, twin.id);
          return this.get(twin.id);
        }
      }
      const at = now();
      q(
        `INSERT INTO world (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      ).run(
        world.id,
        world.name,
        world.seed,
        world.platform,
        world.gameVersion,
        world.genVersion,
        world.sourceFolder,
        world.isCustomMap ? 1 : 0,
        at,
        at,
      );
      return this.get(world.id);
    },

    /**
     * Cambia nombre, plataforma, versiones, "mapa descargado" o la última vez abierto.
     */
    update(id, patch) {
      const { changes, edited } = parseWorldPatch(patch);
      const current = this.get(id);
      if (!current) throw new Error(t('No existe ese mundo'));

      const sets = [];
      const args = [];
      const put = (column, value) => {
        sets.push(`${column} = ?`);
        args.push(value);
      };
      if ('name' in changes) put('name', changes.name);
      if ('platform' in changes) {
        put('platform', changes.platform);
        // Lleva su propia fecha: la versión 0.5.0 no la conoce y repite la plataforma de antes (ADR 0014).
        if (changes.platform !== current.platform) {
          put('platform_at', now(q('SELECT platform_at FROM world WHERE id = ?').get(id).platform_at));
        }
      }
      if ('gameVersion' in changes) put('game_version', changes.gameVersion);
      if ('genVersion' in changes) put('gen_version', changes.genVersion);
      if ('isCustomMap' in changes) put('is_custom_map', changes.isCustomMap ? 1 : 0);
      if ('lastOpenedAt' in changes) put('last_opened_at', changes.lastOpenedAt);
      if (!sets.length) return current;
      // Abrir el mundo no es una edición: no cambia updated_at.
      if (edited) put('updated_at', now(current.updatedAt));
      q(`UPDATE world SET ${sets.join(', ')} WHERE id = ?`).run(...args, id);
      return this.get(id);
    },

    /**
     * Anota la versión del juego que se leyó del level.dat. No es una edición del usuario: conserva
     * `updatedAt`, para que no le gane a un cambio hecho en otro dispositivo ni reviva un mundo que
     * allá se borró (ADR 0023).
     */
    noteGameVersion(id, gameVersion) {
      q('UPDATE world SET game_version = ? WHERE id = ?').run(gameVersionText(gameVersion), id);
    },

    /** Los mapas reales que usa algún mundo. @returns {Set<string>} */
    realMapIds() {
      const rows = q('SELECT real_map FROM world WHERE real_map IS NOT NULL').all();
      return new Set(rows.flatMap((row) => storedReference(row.real_map)?.id ?? []));
    },

    /**
     * Liga un mapa real al mundo, o lo quita con null (ADR 0031). Lleva su propia fecha, como la plataforma: no
     * cuenta como edición del mundo salvo que también cambie `isCustomMap`.
     * @param {string} id
     * @param {import('../api/contract.mjs').WorldRealMap|null} reference
     * @param {{ isCustomMap?: boolean }} [also]
     */
    setRealMap(id, reference, { isCustomMap } = {}) {
      const row = q('SELECT real_map, real_map_at, is_custom_map, updated_at FROM world WHERE id = ?').get(id);
      if (!row) throw new Error(t('No existe ese mundo'));
      const next = cleanReference(reference);
      const text = next && JSON.stringify(next);
      const current = storedReference(row.real_map);
      transaction(db, () => {
        if (text !== (current && JSON.stringify(current))) {
          q('UPDATE world SET real_map = ?, real_map_at = ? WHERE id = ?').run(text, now(row.real_map_at), id);
        }
        if (isCustomMap !== undefined && isCustomMap !== (row.is_custom_map === 1)) {
          q('UPDATE world SET is_custom_map = ?, updated_at = ? WHERE id = ?').run(isCustomMap ? 1 : 0, now(row.updated_at), id);
        }
      });
      return this.get(id);
    },

    /** Otros ids con los que otros dispositivos conocen a este mundo (sincronización). */
    aliases(id) {
      return q('SELECT alias FROM world_alias WHERE world_id = ? ORDER BY alias')
        .all(id)
        .map((r) => r.alias);
    },

    /**
     * Borra el mundo con sus marcas, marcadores y fotos. No toca la carpeta del juego.
     * Deja una lápida con su id y sus alias para que el borrado llegue a los otros dispositivos,
     * con una fecha más nueva que todo lo que se conoce del mundo (también lo borrado adentro).
     */
    remove(id) {
      transaction(db, () => {
        if (!this.exists(id)) return;
        const ids = [id, ...this.aliases(id)];
        const last = q(
          `SELECT updated_at, platform_at, real_map_at,
             (SELECT max(updated_at) FROM structure_mark WHERE world_id = world.id) AS mark_at,
             (SELECT max(updated_at) FROM marker WHERE world_id = world.id) AS marker_at
           FROM world WHERE id = ?`,
        ).get(id);
        const at = now(last.updated_at, last.platform_at, last.real_map_at, last.mark_at, last.marker_at, ...ids.map((w) => tombstones.lastInWorld(w)));
        for (const worldId of ids) tombstones.putWorld(worldId, at);
        q('DELETE FROM world WHERE id = ?').run(id);
      });
    },
  };
}
