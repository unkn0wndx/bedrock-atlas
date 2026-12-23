// Unir lo de este dispositivo con lo de los demás (ADR 0009). Sin dependencias de plataforma.
//
// `planSync` mira el estado local y los archivos de los otros dispositivos a la vez y dice
// qué hay que cambiar en la base local. No escribe nada: aplicar el plan es trabajo de
// core/db/sync.mjs (o de la API en memoria). Reglas:
//
// - Mundos: el mismo id es el mismo mundo. Si dos dispositivos agregaron por separado el
//   mismo mundo (p. ej. uno de Xbox escrito a mano en los dos), se reconocen por la misma
//   seed, plataforma y nombre (sin distinguir mayúsculas) y quedan unidos con un alias que
//   se guarda y se publica: después ya no depende del nombre. Nombre, versiones y "mapa
//   descargado" se toman del registro con el `updatedAt` más nuevo.
// - Marcas: (mundo, dimensión, tipo, X y Z predichas), como la regla 5. Marcadores: su id.
//   Se queda la versión con el `updatedAt` más nuevo; cada marca conserva su generación.
// - Borrados: una lápida más nueva que lo último que se editó borra; algo editado después
//   del borrado gana y vuelve. Un mundo cuenta como editado si cambió él o algo de adentro.
// - Empates: con la misma fecha y distinto contenido gana siempre el mismo (el de texto
//   "mayor"), en todos los dispositivos, para que todos terminen igual. Con el mismo
//   contenido no se cambia nada. Un borrado y una edición con la misma fecha: gana la edición.
// - Repetir la sincronización sin cambios no cambia nada (ni fechas ni contadores).
// - Después de restaurar un respaldo (`revive`), lo que el respaldo trae y ya estaba borrado
//   aquí antes de restaurar (por este u otro dispositivo) vuelve: se marca como editado ahora
//   (o justo después de la lápida, si un reloj va adelantado), así gana en todos lados.
//   No depende de los relojes: se recuerdan las lápidas que se conocían al restaurar.
//   Un borrado que llega después sí se aplica.

/** Orden de textos que no depende del idioma del sistema (igual en todos los dispositivos). */
const cmpText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Orden y comparación de fechas ISO. */
const time = (iso) => (iso == null ? -Infinity : Date.parse(iso));
const isAfter = (a, b) => time(a) > time(b);
/** `now`, o un milisegundo después de `at` si `now` no es más nuevo (un reloj adelantado). */
const laterThan = (now, at) => (isAfter(now, at) ? now : new Date(time(at) + 1).toISOString());
/** La fecha más nueva de la lista (o null). */
function latest(values) {
  let best = null;
  for (const v of values) if (v != null && (best == null || time(v) > time(best))) best = v;
  return best;
}

/** Nombre de mundo para comparar: sin espacios de más ni mayúsculas. */
export function normalizeWorldName(name) {
  return String(name ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

const worldContent = (w) => JSON.stringify([w.updatedAt, w.name, w.gameVersion ?? null, w.genVersion, !!w.isCustomMap]);
const markContent = (m) =>
  JSON.stringify([m.updatedAt, m.status, m.realX ?? null, m.realY ?? null, m.realZ ?? null, m.note ?? null, m.genVersion]);
const markerContent = (m) =>
  JSON.stringify([m.updatedAt, m.dim, m.category, m.name, m.x, m.y ?? null, m.z, m.color ?? null, m.icon ?? null, m.note ?? null, m.contents ?? null]);

/**
 * El más nuevo por `updatedAt`; con la misma fecha, el de contenido "mayor" (igual en todos
 * los dispositivos). Con todo igual se queda el primero, que es el local.
 */
function pickWinner(items, contentOf, recOf = (x) => x) {
  let best = null;
  let bestKey = '';
  for (const item of items) {
    const rec = recOf(item);
    if (best === null) {
      best = item;
      bestKey = contentOf(rec);
      continue;
    }
    const dt = time(rec.updatedAt) - time(recOf(best).updatedAt);
    if (dt > 0) {
      best = item;
      bestKey = contentOf(rec);
    } else if (dt === 0) {
      const key = contentOf(rec);
      if (key > bestKey) {
        best = item;
        bestKey = key;
      }
    }
  }
  return best;
}

const markKeyText = (m) => `${m.dim}|${m.type}|${m.predX}|${m.predZ}`;
const worldOrder = (a, b) => cmpText(a.createdAt, b.createdAt) || cmpText(a.id, b.id);

function maxBy(list, keyOf) {
  const out = new Map();
  for (const t of list) {
    const key = keyOf(t);
    if (!out.has(key) || isAfter(t.deletedAt, out.get(key))) out.set(key, t.deletedAt);
  }
  return out;
}

function push(map, key, value) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

function emptyPlan() {
  return {
    worlds: {
      insert: /** @type {any[]} */ ([]),
      update: /** @type {any[]} */ ([]),
      remove: /** @type {Array<{ id: string, name: string, deletedAt: string }>} */ ([]),
      aliases: /** @type {Array<{ alias: string, worldId: string }>} */ ([]),
    },
    marks: { insert: /** @type {any[]} */ ([]), update: /** @type {any[]} */ ([]), remove: /** @type {any[]} */ ([]) },
    markers: { insert: /** @type {any[]} */ ([]), update: /** @type {any[]} */ ([]), remove: /** @type {Array<{ id: string, name: string }>} */ ([]) },
    deleted: {
      worlds: { put: /** @type {Array<{ id: string, deletedAt: string }>} */ ([]), remove: /** @type {string[]} */ ([]) },
      markers: { put: /** @type {Array<{ id: string, deletedAt: string }>} */ ([]), remove: /** @type {string[]} */ ([]) },
      marks: { put: /** @type {any[]} */ ([]), remove: /** @type {any[]} */ ([]) },
    },
    /** Mundos a los que les cambia la generación (antes hay que respaldar, regla 4). */
    genChanges: /** @type {Array<{ worldId: string, name: string, from: string, to: string }>} */ ([]),
    /** Mundos de otros dispositivos que no se pudieron unir (mismo id con otra seed, etc.). */
    conflicts: /** @type {Array<{ deviceId: string|null, worldId: string, name: string }>} */ ([]),
    revived: 0,
    summary: { worlds: 0, marks: 0, markers: 0, removed: 0 },
    /** ¿Cambia algo que el usuario ve? */
    changed: false,
    /** ¿Hay algo que escribir en la base (aunque sea solo lápidas o alias)? */
    hasWork: false,
  };
}

/**
 * Decide qué cambia en la base local para quedar al día con los otros dispositivos.
 *
 * @param {{
 *   local: import('./format.mjs').SyncState,
 *   remotes?: Array<{ deviceId: string, state: import('./format.mjs').SyncState }>,
 *   now: string,                 fecha de ahora (ISO), solo para lo que vuelve después de restaurar
 *   revive?: ReviveRecord|null,  lápidas que se conocían al restaurar un respaldo, si todavía no se sincronizó desde entonces
 * }} input
 */
export function planSync({ local, remotes = [], now, revive = null }) {
  const sortedRemotes = [...remotes].sort((a, b) => cmpText(a.deviceId, b.deviceId));
  const docs = [local, ...sortedRemotes.map((r) => r.state)];
  const deviceOf = (d) => (d === 0 ? null : sortedRemotes[d - 1].deviceId);
  const plan = emptyPlan();
  /** ¿Esta lápida ya se conocía al restaurar? Entonces no borra lo que el respaldo trajo. */
  const knownAtRestore = (map, key, deletedAt) => revive != null && map?.[key] != null && !isAfter(deletedAt, map[key]);

  // ---------------------------------------------------------------- mundos

  const worldTomb = maxBy(docs.flatMap((doc) => doc.deleted.worlds), (t) => t.id);
  const localWorldTomb = new Map(local.deleted.worlds.map((t) => [t.id, t.deletedAt]));
  // Lo último que se tocó adentro de cada mundo de cada archivo (marcas y marcadores).
  const contentAt = docs.map((doc) => {
    const at = new Map();
    for (const x of [...doc.marks, ...doc.markers]) {
      if (!at.has(x.worldId) || isAfter(x.updatedAt, at.get(x.worldId))) at.set(x.worldId, x.updatedAt);
    }
    return at;
  });

  /**
   * Un grupo es un mundo: el local (si hay) y los registros de los otros archivos que son
   * ese mismo mundo. Cada archivo aporta a lo más un registro por grupo.
   */
  const groups = [];
  const groupOfId = new Map();
  const docWorldGroup = docs.map(() => new Map());

  function newGroup(rec) {
    const g = { local: null, members: [], ids: new Set(), docs: new Set(), names: new Set(), seed: rec.seed, platform: rec.platform, dead: false, localId: null };
    groups.push(g);
    return g;
  }
  function join(g, d, rec) {
    g.members.push({ d, rec });
    g.docs.add(d);
    g.names.add(normalizeWorldName(rec.name));
    if (d === 0) g.local = rec;
    docWorldGroup[d].set(rec.id, g);
    for (const id of [rec.id, ...(rec.aliases ?? [])]) {
      if (groupOfId.has(id)) continue;
      groupOfId.set(id, g);
      g.ids.add(id);
    }
  }
  const canJoin = (g, d, rec) => !g.docs.has(d) && g.seed === rec.seed && g.platform === rec.platform;
  const tombOf = (g) => latest([...g.ids].map((id) => worldTomb.get(id)));
  const activityOf = (g) => latest(g.members.flatMap(({ d, rec }) => [rec.updatedAt, contentAt[d].get(rec.id)]));
  /** Todas las lápidas del mundo ya se conocían al restaurar: el mundo del respaldo se queda. */
  const revivesWorld = (g) =>
    g.local != null && revive != null && [...g.ids].every((id) => !worldTomb.has(id) || knownAtRestore(revive.worlds, id, worldTomb.get(id)));
  const isDead = (g) => {
    const t = tombOf(g);
    return t != null && isAfter(t, activityOf(g)) && !revivesWorld(g);
  };
  /** Grupo al que ya apunta alguno de sus ids; null si apunta pero no se puede unir; undefined si no se conoce. */
  function linked(d, rec) {
    let known = false;
    for (const id of [rec.id, ...(rec.aliases ?? [])]) {
      const g = groupOfId.get(id);
      if (!g) continue;
      known = true;
      if (canJoin(g, d, rec)) return g;
    }
    return known ? null : undefined;
  }
  const conflict = (d, rec) => plan.conflicts.push({ deviceId: deviceOf(d), worldId: rec.id, name: rec.name });

  for (const w of [...local.worlds].sort(worldOrder)) join(newGroup(w), 0, w);

  // 1. Por id (el mismo id o un alias conocido), hasta que nada cambie: un alias recién
  //    aprendido puede unir el registro de un tercer dispositivo.
  let pending = [];
  for (let d = 1; d < docs.length; d++) for (const rec of [...docs[d].worlds].sort(worldOrder)) pending.push({ d, rec });
  for (let progress = true; progress; ) {
    progress = false;
    pending = pending.filter(({ d, rec }) => {
      const g = linked(d, rec);
      if (g === undefined) return true;
      if (g) join(g, d, rec);
      else conflict(d, rec);
      progress = true;
      return false;
    });
  }

  // 2. Lo que queda: por seed, plataforma y nombre; si no, es un mundo nuevo. Un registro
  //    que su propia lápida ya borró no se une por nombre con otro mundo.
  for (const { d, rec } of pending) {
    const g0 = linked(d, rec);
    if (g0) {
      join(g0, d, rec);
      continue;
    }
    if (g0 === null) {
      conflict(d, rec);
      continue;
    }
    const ownTomb = latest([rec.id, ...(rec.aliases ?? [])].map((id) => worldTomb.get(id)));
    const ownDead = ownTomb != null && isAfter(ownTomb, latest([rec.updatedAt, contentAt[d].get(rec.id)]));
    const name = normalizeWorldName(rec.name);
    const target = ownDead ? null : groups.find((g) => canJoin(g, d, rec) && g.names.has(name) && !isDead(g));
    join(target ?? newGroup(rec), d, rec);
  }

  const putWorldTomb = (id, at) => {
    if (!localWorldTomb.has(id) || isAfter(at, localWorldTomb.get(id))) plan.deleted.worlds.put.push({ id, deletedAt: at });
  };

  for (const g of groups) {
    const tomb = tombOf(g);
    let dead = tomb != null && isAfter(tomb, activityOf(g));
    let revived = false;
    if (dead && revivesWorld(g)) {
      dead = false;
      revived = true;
    }
    g.dead = dead;
    if (dead) {
      if (g.local) plan.worlds.remove.push({ id: g.local.id, name: g.local.name, deletedAt: tomb });
      for (const id of [...g.ids].sort(cmpText)) putWorldTomb(id, tomb);
      continue;
    }

    const winner = pickWinner(g.members, worldContent, (m) => m.rec).rec;
    const meta = {
      name: winner.name,
      gameVersion: winner.gameVersion ?? null,
      genVersion: winner.genVersion,
      isCustomMap: !!winner.isCustomMap,
      updatedAt: revived ? laterThan(now, latest([tomb, winner.updatedAt])) : winner.updatedAt,
    };
    if (g.local) {
      g.localId = g.local.id;
      if (revived || worldContent(g.local) !== worldContent(meta)) {
        plan.worlds.update.push({ id: g.local.id, ...meta });
        if (meta.genVersion !== g.local.genVersion) {
          plan.genChanges.push({ worldId: g.local.id, name: meta.name, from: g.local.genVersion, to: meta.genVersion });
        }
      }
      const known = new Set(g.local.aliases ?? []);
      for (const id of [...g.ids].sort(cmpText)) {
        if (id !== g.local.id && !known.has(id)) plan.worlds.aliases.push({ alias: id, worldId: g.local.id });
      }
    } else {
      const first = g.members[0].rec;
      g.localId = first.id;
      plan.worlds.insert.push({
        id: first.id,
        aliases: [...g.ids].filter((id) => id !== first.id).sort(cmpText),
        seed: first.seed,
        platform: first.platform,
        createdAt: first.createdAt,
        ...meta,
      });
    }
    if (revived) plan.revived++;
    for (const id of [...g.ids].sort(cmpText)) if (localWorldTomb.has(id)) plan.deleted.worlds.remove.push(id);
  }

  // Lápidas de mundos que nadie tiene: se guardan igual, para pasarlas a los demás.
  for (const [id, at] of [...worldTomb].sort((a, b) => cmpText(a[0], b[0]))) if (!groupOfId.has(id)) putWorldTomb(id, at);

  // ---------------------------------------------------------------- marcadores

  const markerTomb = maxBy(docs.flatMap((doc) => doc.deleted.markers), (t) => t.id);
  const localMarkerTomb = new Map(local.deleted.markers.map((t) => [t.id, t.deletedAt]));
  const putMarkerTomb = (id, at) => {
    if (!localMarkerTomb.has(id) || isAfter(at, localMarkerTomb.get(id))) plan.deleted.markers.put.push({ id, deletedAt: at });
  };
  const markerEntries = new Map();
  docs.forEach((doc, d) => {
    for (const m of doc.markers) {
      const g = docWorldGroup[d].get(m.worldId);
      if (g) push(markerEntries, m.id, { d, rec: m, g });
    }
  });

  for (const id of [...new Set([...markerEntries.keys(), ...markerTomb.keys()])].sort(cmpText)) {
    const entries = markerEntries.get(id) ?? [];
    const tomb = markerTomb.get(id) ?? null;
    const own = entries.find((e) => e.d === 0) ?? null;
    // El mundo del marcador: el local si ya está aquí; si no, el de la versión más nueva.
    let home = own?.g ?? null;
    if (!home) {
      const alive = entries.filter((e) => !e.g.dead);
      if (alive.length) home = pickWinner(alive, markerContent, (e) => e.rec).g;
    }
    if (!home) {
      if (tomb) putMarkerTomb(id, tomb);
      continue;
    }
    if (home.dead) continue; // se va con su mundo
    // Un mismo id en otro mundo no se toca (solo pasa con copias hechas a mano).
    const winner = pickWinner(entries.filter((e) => e.g === home), markerContent, (e) => e.rec).rec;
    if (tomb && isAfter(tomb, winner.updatedAt)) {
      if (own && knownAtRestore(revive?.markers, id, tomb)) {
        plan.markers.update.push({ ...markerFields(winner), id, worldId: home.localId, createdAt: own.rec.createdAt, updatedAt: laterThan(now, tomb) });
        plan.revived++;
        if (localMarkerTomb.has(id)) plan.deleted.markers.remove.push(id);
        continue;
      }
      if (own) plan.markers.remove.push({ id, name: own.rec.name });
      putMarkerTomb(id, tomb);
      continue;
    }
    if (own) {
      if (markerContent(own.rec) !== markerContent(winner)) {
        plan.markers.update.push({ ...markerFields(winner), id, worldId: home.localId, createdAt: own.rec.createdAt });
      }
    } else {
      plan.markers.insert.push({ ...markerFields(winner), id, worldId: home.localId, createdAt: winner.createdAt });
    }
    if (localMarkerTomb.has(id)) plan.deleted.markers.remove.push(id);
  }

  // ---------------------------------------------------------------- marcas de estructuras

  const groupIndex = new Map(groups.map((g, i) => [g, i]));
  const keyIn = (g, m) => `${groupIndex.get(g)}|${markKeyText(m)}`;
  const markGroup = new Map();
  const markEntries = new Map();
  docs.forEach((doc, d) => {
    for (const m of doc.marks) {
      const g = docWorldGroup[d].get(m.worldId);
      if (!g || g.dead) continue;
      const key = keyIn(g, m);
      markGroup.set(key, { g, key: m });
      push(markEntries, key, { d, rec: m });
    }
  });
  const markTomb = new Map();
  const localMarkTombs = new Map();
  docs.forEach((doc, d) => {
    for (const t of doc.deleted.marks) {
      const g = docWorldGroup[d].get(t.worldId) ?? groupOfId.get(t.worldId);
      if (!g || g.dead) continue; // de un mundo que no está aquí, o que se va: no sirve
      const key = keyIn(g, t);
      if (!markGroup.has(key)) markGroup.set(key, { g, key: t });
      if (!markTomb.has(key) || isAfter(t.deletedAt, markTomb.get(key))) markTomb.set(key, t.deletedAt);
      if (d === 0) push(localMarkTombs, key, t);
    }
  });

  for (const key of [...markGroup.keys()].sort(cmpText)) {
    const { g, key: k } = markGroup.get(key);
    const ref = { dim: k.dim, type: k.type, predX: k.predX, predZ: k.predZ };
    const entries = markEntries.get(key) ?? [];
    const tomb = markTomb.get(key) ?? null;
    const localTombs = localMarkTombs.get(key) ?? [];
    const own = entries.find((e) => e.d === 0) ?? null;
    const putMarkTomb = () => {
      const have = localTombs.some((t) => t.worldId === g.localId && !isAfter(tomb, t.deletedAt));
      if (!have) plan.deleted.marks.put.push({ worldId: g.localId, ...ref, deletedAt: tomb });
    };
    const dropLocalTombs = () => {
      for (const t of localTombs) plan.deleted.marks.remove.push({ worldId: t.worldId, dim: t.dim, type: t.type, predX: t.predX, predZ: t.predZ });
    };
    if (!entries.length) {
      if (tomb) putMarkTomb();
      continue;
    }
    const winner = pickWinner(entries, markContent, (e) => e.rec).rec;
    if (tomb && isAfter(tomb, winner.updatedAt)) {
      if (own && knownAtRestore(revive?.marks, `${g.localId}|${markKeyText(k)}`, tomb)) {
        plan.marks.update.push({ ...markFields(winner), worldId: g.localId, ...ref, updatedAt: laterThan(now, tomb) });
        plan.revived++;
        dropLocalTombs();
        continue;
      }
      if (own) plan.marks.remove.push({ worldId: g.localId, ...ref });
      putMarkTomb();
      continue;
    }
    if (own) {
      if (markContent(own.rec) !== markContent(winner)) plan.marks.update.push({ ...markFields(winner), worldId: g.localId, ...ref });
    } else {
      plan.marks.insert.push({ ...markFields(winner), worldId: g.localId, ...ref });
    }
    dropLocalTombs();
  }

  // ---------------------------------------------------------------- resumen

  plan.summary = {
    worlds: plan.worlds.insert.length + plan.worlds.update.length,
    marks: plan.marks.insert.length + plan.marks.update.length,
    markers: plan.markers.insert.length + plan.markers.update.length,
    removed: plan.worlds.remove.length + plan.marks.remove.length + plan.markers.remove.length,
  };
  plan.changed = Object.values(plan.summary).some((n) => n > 0);
  plan.hasWork =
    plan.changed ||
    plan.worlds.aliases.length > 0 ||
    Object.values(plan.deleted).some((t) => t.put.length > 0 || t.remove.length > 0);
  return plan;
}

function markerFields(m) {
  return {
    dim: m.dim,
    category: m.category,
    name: m.name,
    x: m.x,
    y: m.y ?? null,
    z: m.z,
    color: m.color ?? null,
    icon: m.icon ?? null,
    note: m.note ?? null,
    contents: m.contents ?? null,
    updatedAt: m.updatedAt,
  };
}

function markFields(m) {
  return {
    status: m.status,
    realX: m.realX ?? null,
    realY: m.realY ?? null,
    realZ: m.realZ ?? null,
    note: m.note ?? null,
    genVersion: m.genVersion,
    updatedAt: m.updatedAt,
  };
}

/**
 * @typedef {{ worlds: Record<string, string>, markers: Record<string, string>, marks: Record<string, string> }} ReviveRecord
 *   Lápidas conocidas al restaurar un respaldo: id (o "mundo|dim|tipo|x|z") → fecha de borrado.
 */

/**
 * Lo que hay que recordar al restaurar un respaldo: las lápidas de la base que se va a
 * reemplazar (y las de una restauración anterior que todavía no se sincronizó).
 * @param {import('./format.mjs').SyncState['deleted']} deleted
 * @param {ReviveRecord|null} [previous]
 * @returns {ReviveRecord}
 */
export function reviveRecord(deleted, previous = null) {
  const out = { worlds: { ...(previous?.worlds ?? {}) }, markers: { ...(previous?.markers ?? {}) }, marks: { ...(previous?.marks ?? {}) } };
  const put = (map, key, at) => {
    if (map[key] == null || isAfter(at, map[key])) map[key] = at;
  };
  for (const t of deleted.worlds) put(out.worlds, t.id, t.deletedAt);
  for (const t of deleted.markers) put(out.markers, t.id, t.deletedAt);
  for (const t of deleted.marks) put(out.marks, `${t.worldId}|${markKeyText(t)}`, t.deletedAt);
  return out;
}

/** Lee un ReviveRecord guardado como texto; null si no hay o no sirve. */
export function parseReviveRecord(text) {
  if (typeof text !== 'string' || !text) return null;
  try {
    const raw = JSON.parse(text);
    const ok = (m) => m !== null && typeof m === 'object' && !Array.isArray(m) && Object.values(m).every((v) => typeof v === 'string');
    return ok(raw?.worlds) && ok(raw?.markers) && ok(raw?.marks) ? raw : null;
  } catch {
    return null;
  }
}

/**
 * Aplica un plan a un estado en memoria y devuelve el estado nuevo (no cambia el que recibe).
 * Es lo mismo que hace core/db/sync.mjs sobre SQLite; lo usan la API en memoria y las pruebas.
 * Los campos que no son de la sincronización (p. ej. `sourceFolder` o `lastOpenedAt` de un
 * mundo) se conservan; un mundo nuevo los trae vacíos.
 * @template {import('./format.mjs').SyncState} S
 * @param {S} state
 * @param {ReturnType<typeof planSync>} plan
 * @returns {S}
 */
export function applySyncPlan(state, plan) {
  if (!plan.hasWork) return state;
  const markId = (m) => `${m.worldId}|${markKeyText(m)}`;
  const removedWorlds = new Set(plan.worlds.remove.map((w) => w.id));
  const worldUpdates = new Map(plan.worlds.update.map((w) => [w.id, w]));
  const newAliases = new Map();
  for (const a of plan.worlds.aliases) push(newAliases, a.worldId, a.alias);

  const worlds = state.worlds
    .filter((w) => !removedWorlds.has(w.id))
    .map((w) => {
      const u = worldUpdates.get(w.id);
      const more = newAliases.get(w.id);
      if (!u && !more) return w;
      const next = { ...w, aliases: [...new Set([...(w.aliases ?? []), ...(more ?? [])])] };
      if (u) Object.assign(next, { name: u.name, gameVersion: u.gameVersion, genVersion: u.genVersion, isCustomMap: u.isCustomMap, updatedAt: u.updatedAt });
      return next;
    });
  for (const w of plan.worlds.insert) worlds.push({ sourceFolder: null, lastOpenedAt: null, ...w, aliases: [...w.aliases] });

  const removedMarkers = new Set(plan.markers.remove.map((m) => m.id));
  const markerUpdates = new Map(plan.markers.update.map((m) => [m.id, m]));
  const markers = state.markers
    .filter((m) => !removedWorlds.has(m.worldId) && !removedMarkers.has(m.id))
    .map((m) => {
      const u = markerUpdates.get(m.id);
      return u ? { ...m, ...markerFields(u) } : m;
    });
  for (const m of plan.markers.insert) markers.push({ ...m });

  const removedMarks = new Set(plan.marks.remove.map(markId));
  const markUpdates = new Map(plan.marks.update.map((m) => [markId(m), m]));
  const marks = state.marks
    .filter((m) => !removedWorlds.has(m.worldId) && !removedMarks.has(markId(m)))
    .map((m) => {
      const u = markUpdates.get(markId(m));
      return u ? { ...m, ...markFields(u) } : m;
    });
  for (const m of plan.marks.insert) marks.push({ ...m });

  const putAll = (list, puts, keyOf) => {
    const out = new Map(list.map((t) => [keyOf(t), t]));
    for (const t of puts) {
      const cur = out.get(keyOf(t));
      if (!cur || isAfter(t.deletedAt, cur.deletedAt)) out.set(keyOf(t), { ...t });
    }
    return [...out.values()];
  };
  const removedWorldTombs = new Set(plan.deleted.worlds.remove);
  const removedMarkerTombs = new Set(plan.deleted.markers.remove);
  const removedMarkTombs = new Set(plan.deleted.marks.remove.map(markId));
  const deleted = {
    worlds: putAll(state.deleted.worlds.filter((t) => !removedWorldTombs.has(t.id)), plan.deleted.worlds.put, (t) => t.id),
    markers: putAll(state.deleted.markers.filter((t) => !removedMarkerTombs.has(t.id)), plan.deleted.markers.put, (t) => t.id),
    marks: putAll(state.deleted.marks.filter((t) => !removedMarkTombs.has(markId(t))), plan.deleted.marks.put, markId),
  };
  return { ...state, worlds, marks, markers, deleted };
}
