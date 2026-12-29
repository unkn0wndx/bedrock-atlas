// Unir lo de este dispositivo con lo de los demás (ADR 0009 y 0014). Sin dependencias de plataforma.
//
// `planSync` mira el estado local y los archivos de los otros dispositivos a la vez y dice
// qué hay que cambiar en la base local. No escribe nada: aplicar el plan es trabajo de
// core/db/sync.mjs (o de la API en memoria). Reglas:
//
// - Mundos: el mismo id (o un alias conocido) es el mismo mundo, aunque le hayan cambiado el
//   nombre o la plataforma. Si dos dispositivos agregaron por separado el mismo mundo (p. ej.
//   uno de consola escrito a mano en los dos), se reconocen por la misma seed, plataforma y
//   nombre (sin distinguir mayúsculas) y quedan unidos con un alias que se guarda y se publica:
//   después ya no depende del nombre. Dos mundos que algún dispositivo tiene por separado
//   nunca se unen por el nombre. Si aun así los alias dicen que dos de aquí son el mismo (se
//   renombraron mientras no había conexión), se juntan en uno (`worlds.join`).
// - Nombre, versiones y "mapa descargado" se toman del registro con el `updatedAt` más nuevo.
//   Entre registros con la misma fecha (la misma edición) se queda la versión del juego más alta:
//   la PC la anota sola al leer el level.dat, sin contar como edición (ADR 0023).
//   La plataforma lleva su propia fecha (`platformAt`): la versión 0.5.0 no la conoce, y sin
//   ella regresaría la de antes cada vez que edita el mundo. El mapa real igual (`realMapAt`, ADR 0031), y
//   las fotos de un marcador o de una estructura también (`photosAt`, ADR 0036 y 0042): se queda la lista completa que se cambió al último.
// - Marcas: (mundo, dimensión, tipo, X y Z predichas), como la regla 5. Marcadores: su mundo y
//   su id. Se queda la versión con el `updatedAt` más nuevo; cada marca conserva su generación.
//   Una estructura que agregó el usuario (`added`, ADR 0037) lo sigue siendo aunque la edición más nueva
//   no lo diga: puede venir de una versión que no lo conoce. Lo oculto igual: en un marcador se queda lo último que
//   se dijo, y una marca que con la misma fecha está oculta y sin revisar está oculta (así la guardan esas versiones).
//   El área de un marcador (ADR 0038) es la del registro más nuevo que la sepa.
// - Un mismo id de marcador en dos mundos distintos (el mismo .atlas.json importado en dos PC)
//   son dos marcadores: uno de los mundos les cambia el id, el mismo en todos los dispositivos.
// - Borrados: una lápida más nueva que lo último que se editó borra; algo editado después
//   del borrado gana y vuelve. Un mundo cuenta como editado si cambió él, o si se editó o se
//   borró algo de adentro. El que gana contra una lápida se queda con una fecha más nueva que
//   ella: así la lápida ya no lo borra después, cuando se quite lo que lo salvó.
// - Empates: con la misma fecha y distinto contenido gana siempre el mismo (el de texto
//   "mayor"), en todos los dispositivos, para que todos terminen igual. Con el mismo
//   contenido no se cambia nada. Un borrado y una edición con la misma fecha: gana la edición.
// - Repetir la sincronización sin cambios no cambia nada (ni fechas ni contadores).
// - Después de restaurar un respaldo (`revive`), lo que el respaldo trae y ya estaba borrado
//   aquí antes de restaurar (por este u otro dispositivo) vuelve: se marca como editado ahora
//   (o justo después de la lápida, si un reloj va adelantado), así gana en todos lados.
//   No depende de los relojes: se recuerdan las lápidas que se conocían al restaurar, para
//   siempre, porque un dispositivo apagado puede traerlas mucho después. Borrarlo otra vez sí
//   se respeta: esa lápida es más nueva que la que se recuerda.
// - Lo que tenía un mundo que se quitó porque otro dispositivo lo borró se guarda aparte
//   (`removed`). Es una fuente más: si el mundo vuelve, se une con lo que traigan los demás; si no,
//   su lápida le gana siempre (ADR 0023).

import { currentStatus } from '../api/contract.mjs';
import { deriveMarkerId } from '../worlds/atlas-file.mjs';
import { photosText } from '../photos/format.mjs';
import { areaText } from '../zones/area.mjs';
import { compareVersions, normalizeGameVersion } from '../worlds/game-version.mjs';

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
  JSON.stringify([m.updatedAt, m.status, m.realX ?? null, m.realY ?? null, m.realZ ?? null, m.note ?? null, m.genVersion, !!m.added]);
const markerContent = (m) =>
  JSON.stringify([m.updatedAt, m.dim, m.category, m.name, m.x, m.y ?? null, m.z, m.color ?? null, m.icon ?? null, m.note ?? null, m.contents ?? null, !!m.hidden, areaText(m.area)]);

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

/** La versión del juego más alta de estos registros; null si ninguno la dice. */
function newestGameVersion(records) {
  const versions = records.map((r) => normalizeGameVersion(r.gameVersion)).filter((v) => v !== null);
  return versions.reduce((best, v) => (best === null || compareVersions(v, best) > 0 ? v : best), /** @type {string|null} */ (null));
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

const overlaps = (a, b) => [...a].some((x) => b.has(x));

/** La plataforma que se cambió al último; si nunca se cambió, la de texto "mayor" (igual en todos). */
function pickPlatform(records) {
  const best = records.reduce((a, b) => {
    const dt = time(b.platformAt) - time(a.platformAt) || 0; // los dos sin fecha: -Infinity - -Infinity
    return dt > 0 || (dt === 0 && b.platform > a.platform) ? b : a;
  });
  return { platform: best.platform, platformAt: best.platformAt ?? null };
}

/** Para comparar mapas reales; vacío si no hay. */
const realMapText = ({ realMap: m }) => (m ? JSON.stringify([m.id, m.name, m.readAt, m.parts, m.sizeBytes]) : '');

/** El mapa real que se ligó o se quitó al último; con la misma fecha, el de texto "mayor" (igual en todos). */
function pickRealMap(records) {
  const best = records.reduce((a, b) => {
    const dt = time(b.realMapAt) - time(a.realMapAt) || 0;
    return dt > 0 || (dt === 0 && realMapText(b) > realMapText(a)) ? b : a;
  });
  return { realMap: best.realMap ?? null, realMapAt: best.realMapAt ?? null };
}

/** Las fotos de un marcador, o de una estructura, que se cambiaron al último; con la misma fecha, las de texto "mayor" (igual en todos). */
function pickPhotos(records) {
  const best = records.reduce((a, b) => {
    const dt = time(b.photosAt) - time(a.photosAt) || 0;
    return dt > 0 || (dt === 0 && photosText(b.photos) > photosText(a.photos)) ? b : a;
  });
  return { photos: best.photos ?? [], photosAt: best.photosAt ?? null };
}
/** ¿Está oculto un marcador? Lo dice el registro más nuevo que lo sepa: una versión de antes no lo conoce. */
function pickHidden(records) {
  const known = records.filter((r) => typeof r.hidden === 'boolean');
  const last = latest(known.map((r) => r.updatedAt));
  return known.some((r) => r.hidden && time(r.updatedAt) === time(last));
}

/**
 * El área de un marcador, para ponerla con `...`: la del registro más nuevo que la sepa, o vacío si ninguno la sabe.
 * Con la misma fecha gana el mismo registro que da la posición: el área se cuenta desde ahí.
 */
function pickArea(records) {
  const known = pickWinner(records.filter((r) => r.area !== undefined), markerContent);
  return known ? { area: known.area } : {};
}

const samePhotos = (a, b) => (a.photosAt ?? null) === (b.photosAt ?? null) && photosText(a.photos) === photosText(b.photos);

/**
 * Pasa todo lo de un mundo a otro que resultó ser el mismo. Si los dos tienen la misma marca se
 * queda la más nueva; las que sobran vuelven en `dropMarks`.
 */
function joinWorld(state, { from, into }) {
  const best = new Map();
  const extra = new Set();
  for (const m of state.marks) {
    if (m.worldId !== from && m.worldId !== into) continue;
    const key = markKeyText(m);
    const other = best.get(key);
    const winner = other ? pickWinner([other, m], markContent) : m;
    if (other) extra.add(winner === m ? other : m);
    best.set(key, winner);
  }
  const move = (x) => (x.worldId === from ? { ...x, worldId: into } : x);
  const markTombs = new Map();
  for (const t of state.deleted.marks.map(move)) {
    const key = `${t.worldId}|${markKeyText(t)}`;
    if (!markTombs.has(key) || isAfter(t.deletedAt, markTombs.get(key).deletedAt)) markTombs.set(key, t);
  }
  return {
    state: {
      ...state,
      marks: state.marks.filter((m) => !extra.has(m)).map(move),
      markers: state.markers.map(move),
      deleted: { ...state.deleted, markers: state.deleted.markers.map(move), marks: [...markTombs.values()] },
    },
    dropMarks: [...extra].map((m) => ({ worldId: m.worldId, dim: m.dim, type: m.type, predX: m.predX, predZ: m.predZ })),
  };
}

/**
 * Decide con qué id queda cada marcador (`g.finalId`), para que ninguno se repita entre mundos.
 *
 * Normalmente es el suyo. Si el mismo id está en dos mundos (el mismo archivo importado como dos
 * mundos distintos), el mundo más viejo lo conserva y en el otro pasa a `deriveMarkerId(id, mundo)`:
 * todos los dispositivos llegan al mismo id sin ponerse de acuerdo. Y al revés: si un mundo tiene
 * un marcador y también el derivado de ese (porque dos mundos resultaron el mismo, o porque un
 * dispositivo trae el id de antes), son el mismo marcador y se quedan con el derivado.
 */
function nameMarkers(groups) {
  const idsIn = (g) => new Set([...g.markers.keys(), ...g.markerTombs.keys()]);
  const everywhere = new Set(groups.flatMap((g) => [...idsIn(g)]));
  const users = new Map();
  for (const g of groups) {
    const ids = idsIn(g);
    const copies = new Map(); // id → otros ids del mismo marcador en este mundo
    const derived = new Set();
    for (const id of g.ids.size > 1 ? everywhere : ids) {
      const found = [...g.ids].map((worldId) => deriveMarkerId(id, worldId)).filter((x) => ids.has(x));
      if (!found.length) continue;
      for (const x of found) derived.add(x);
      const same = ids.has(id) ? [id, ...found] : found;
      for (const x of same) for (const y of same) if (x !== y) push(copies, x, y);
    }
    for (const id of ids) {
      if (g.finalId.has(id)) continue;
      const same = [id];
      const seen = new Set(same);
      for (const x of same) for (const y of copies.get(x) ?? []) if (!seen.has(y)) seen.add(y) && same.push(y);
      const name = same.filter((x) => derived.has(x)).sort(cmpText)[0] ?? id;
      for (const x of same) g.finalId.set(x, name);
    }
    for (const name of new Set(g.finalId.values())) push(users, name, g);
  }
  for (const [name, list] of users) {
    if (list.length < 2) continue;
    // Los mundos ya vienen del más viejo al más nuevo; uno donde ya se borró no se queda con el id.
    const lives = (g) => [...g.finalId].some(([id, final]) => final === name && g.markers.has(id));
    const [, ...others] = [...list].sort((a, b) => Number(lives(b)) - Number(lives(a)));
    for (const g of others) {
      const other = deriveMarkerId(name, [...g.ids].sort(cmpText)[0]);
      for (const [id, final] of [...g.finalId]) if (final === name) g.finalId.set(id, other);
    }
  }
}

function emptyPlan() {
  return {
    worlds: {
      insert: /** @type {any[]} */ ([]),
      update: /** @type {any[]} */ ([]),
      remove: /** @type {Array<{ id: string, name: string, deletedAt: string }>} */ ([]),
      aliases: /** @type {Array<{ alias: string, worldId: string }>} */ ([]),
      /** Dos mundos de aquí que resultaron el mismo: lo de `from` pasa a `into`. `dropMarks`: marcas repetidas que sobran. */
      join: /** @type {Array<{ from: string, into: string, name: string, intoName: string, dropMarks: any[] }>} */ ([]),
    },
    marks: { insert: /** @type {any[]} */ ([]), update: /** @type {any[]} */ ([]), remove: /** @type {any[]} */ ([]) },
    markers: {
      insert: /** @type {any[]} */ ([]),
      update: /** @type {any[]} */ ([]),
      remove: /** @type {Array<{ id: string, name: string }>} */ ([]),
      /** Marcadores que cambian de id porque otro mundo usa el mismo. */
      rename: /** @type {Array<{ from: string, to: string }>} */ ([]),
      /** Filas repetidas del mismo marcador: se quitan sin lápida, su contenido queda en la otra. */
      drop: /** @type {string[]} */ ([]),
    },
    deleted: {
      worlds: { put: /** @type {Array<{ id: string, deletedAt: string }>} */ ([]), remove: /** @type {string[]} */ ([]) },
      markers: { put: /** @type {Array<{ id: string, worldId: string|null, deletedAt: string }>} */ ([]), remove: /** @type {string[]} */ ([]) },
      marks: { put: /** @type {any[]} */ ([]), remove: /** @type {any[]} */ ([]) },
    },
    /** Mundos a los que les cambia la generación (antes hay que respaldar, regla 4). */
    genChanges: /** @type {Array<{ worldId: string, name: string, from: string, to: string }>} */ ([]),
    /** Mundos de otros dispositivos que no se pudieron unir: mismo id con otra seed (un archivo tocado a mano). */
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
 *   revive?: ReviveRecord|null,  lápidas que se conocían al restaurar un respaldo, si alguna vez se restauró
 *   removed?: import('./format.mjs').SyncState|null,  lo que tenían los mundos que otro dispositivo borró (keepRemoved)
 * }} input
 */
export function planSync({ local, remotes = [], now, revive = null, removed = null }) {
  const sortedRemotes = [...remotes].sort((a, b) => cmpText(a.deviceId, b.deviceId));
  const docs = [local, ...sortedRemotes.map((r) => r.state), ...(removed ? [removed] : [])];
  const plan = emptyPlan();
  /** ¿Esta lápida ya se conocía al restaurar? Entonces no borra lo que el respaldo trajo. */
  const knownAtRestore = (map, key, deletedAt) => revive != null && map?.[key] != null && !isAfter(deletedAt, map[key]);

  // ---------------------------------------------------------------- qué mundos son el mismo

  const worldTomb = maxBy(docs.flatMap((doc) => doc.deleted.worlds), (t) => t.id);
  const localWorldTomb = new Map(local.deleted.worlds.map((t) => [t.id, t.deletedAt]));
  const tombIds = docs.map((doc) => new Set(doc.deleted.worlds.map((t) => t.id)));
  // Lo último que se tocó adentro de cada mundo: marcas y marcadores, editados o borrados.
  const insideAt = new Map();
  const touch = (worldId, at) => {
    if (worldId != null && (!insideAt.has(worldId) || isAfter(at, insideAt.get(worldId)))) insideAt.set(worldId, at);
  };
  for (const doc of docs) {
    for (const x of [...doc.marks, ...doc.markers]) touch(x.worldId, x.updatedAt);
    for (const t of [...doc.deleted.marks, ...doc.deleted.markers]) touch(t.worldId, t.deletedAt);
  }

  /**
   * Un grupo es un mundo: todos los registros, de aquí y de los otros archivos, que son ese
   * mismo mundo. `ids` junta los de todos, con sus alias.
   */
  const groups = new Set();
  const groupOfId = new Map();
  const groupOfRecord = docs.map(() => new Map());
  const idsOf = (rec) => [rec.id, ...(rec.aliases ?? [])];

  function newGroup(seed) {
    const g = {
      seed,
      ids: new Set(),
      members: /** @type {Array<{ d: number, rec: any }>} */ ([]),
      local: null,
      localId: /** @type {string|null} */ (null),
      dead: false,
      revivedFrom: /** @type {string|null} */ (null),
      markers: new Map(),
      markerTombs: new Map(),
      localTombIds: new Set(),
      finalId: new Map(),
    };
    groups.add(g);
    return g;
  }
  function addIds(g, ids) {
    for (const id of ids) {
      g.ids.add(id);
      groupOfId.set(id, g);
    }
  }
  function addRecord(g, d, rec) {
    g.members.push({ d, rec });
    groupOfRecord[d].set(rec.id, g);
    addIds(g, idsOf(rec));
  }
  function absorb(g, other) {
    for (const { d, rec } of other.members) addRecord(g, d, rec);
    groups.delete(other);
  }
  const oldest = (g) => g.members.reduce((best, m) => (worldOrder(m.rec, best) < 0 ? m.rec : best), g.members[0].rec);

  const allTombs = (g) => latest([...g.ids].map((id) => worldTomb.get(id)));
  /**
   * La lápida que puede borrar al mundo. No cuenta la de un id que algún dispositivo borró
   * teniendo a este por separado: ahí se borró el otro, no este.
   */
  const tombOf = (g) =>
    latest(
      [...g.ids]
        .filter((id) => !g.members.some(({ d, rec }) => tombIds[d].has(id) && !idsOf(rec).includes(id)))
        .map((id) => worldTomb.get(id)),
    );
  const activityOf = (g) =>
    latest([...g.members.flatMap(({ rec }) => [rec.updatedAt, rec.platformAt, rec.realMapAt]), ...[...g.ids].map((id) => insideAt.get(id))]);
  /** Todas las lápidas del mundo ya se conocían al restaurar: el mundo del respaldo se queda. */
  const revivesWorld = (g) =>
    revive != null &&
    g.members.some((m) => m.d === 0) &&
    [...g.ids].every((id) => !worldTomb.has(id) || knownAtRestore(revive.worlds, id, worldTomb.get(id)));
  /**
   * Lo que se quitó de un mundo antes de borrarlo entero: si al restaurar vuelve el mundo, vuelve
   * también. De eso puede no haber lápida aquí, porque de un mundo que ya no está no se guardan.
   */
  const goneBeforeRevival = (g, deletedAt) => g.revivedFrom != null && !isAfter(deletedAt, g.revivedFrom);
  const isBeaten = (g) => {
    const tomb = tombOf(g);
    return tomb != null && isAfter(tomb, activityOf(g));
  };

  // 1. Por id o alias. Un alias aprendido en un tercer dispositivo también une.
  const seedOf = new Map();
  docs.forEach((doc, d) => {
    for (const rec of [...doc.worlds].sort(worldOrder)) {
      const ids = idsOf(rec);
      if (ids.some((id) => seedOf.has(id) && seedOf.get(id) !== rec.seed)) {
        plan.conflicts.push({ deviceId: sortedRemotes[d - 1]?.deviceId ?? null, worldId: rec.id, name: rec.name });
        continue;
      }
      for (const id of ids) seedOf.set(id, rec.seed);
      const [first, ...rest] = new Set(ids.map((id) => groupOfId.get(id)).filter(Boolean));
      const g = first ?? newGroup(rec.seed);
      for (const other of rest) absorb(g, other);
      addRecord(g, d, rec);
    }
  });

  // 2. Por seed, plataforma y nombre, si ningún dispositivo los tiene por separado. El orden es
  //    el mismo en todos los dispositivos. Un mundo ya borrado no se une con otro por el nombre.
  const byAge = (a, b) => worldOrder(oldest(a), oldest(b));
  const labels = (g) => new Set(g.members.map(({ rec }) => `${rec.platform}|${normalizeWorldName(rec.name)}`));
  const linkable = [];
  for (const g of [...groups].sort(byAge)) {
    if (isBeaten(g) && !revivesWorld(g)) continue;
    const mine = { g, docs: new Set(g.members.map((m) => m.d)), labels: labels(g) };
    const twin = linkable.find((x) => x.g.seed === g.seed && overlaps(x.labels, mine.labels) && !overlaps(x.docs, mine.docs));
    if (!twin) {
      linkable.push(mine);
      continue;
    }
    absorb(twin.g, g);
    for (const d of mine.docs) twin.docs.add(d);
    for (const label of mine.labels) twin.labels.add(label);
  }
  const worlds = [...groups].sort(byAge);

  // ---------------------------------------------------------------- mundos

  const putWorldTomb = (id, at) => {
    if (!localWorldTomb.has(id) || isAfter(at, localWorldTomb.get(id))) plan.deleted.worlds.put.push({ id, deletedAt: at });
  };

  let base = local; // lo de aquí, ya con los mundos que se juntan en uno
  for (const g of worlds) {
    const here = g.members.filter((m) => m.d === 0).map((m) => m.rec).sort(worldOrder);
    const beaten = isBeaten(g);
    const revived = beaten && revivesWorld(g);
    g.dead = beaten && !revived;
    if (revived) g.revivedFrom = tombOf(g);
    if (g.dead) {
      const tomb = tombOf(g);
      for (const w of here) plan.worlds.remove.push({ id: w.id, name: w.name, deletedAt: tomb });
      for (const id of [...g.ids].sort(cmpText)) putWorldTomb(id, tomb);
      continue;
    }

    const tomb = allTombs(g);
    const winner = pickWinner(g.members, worldContent, (m) => m.rec).rec;
    const { platform, platformAt } = pickPlatform(g.members.map((m) => m.rec));
    const { realMap, realMapAt } = pickRealMap(g.members.map((m) => m.rec));
    const sameEdit = g.members.map((m) => m.rec).filter((rec) => time(rec.updatedAt) === time(winner.updatedAt));
    let updatedAt = winner.updatedAt;
    if (revived) updatedAt = laterThan(now, latest([tomb, updatedAt]));
    else if (tomb != null) updatedAt = laterThan(updatedAt, tomb);
    const meta = {
      name: winner.name,
      platform,
      platformAt,
      gameVersion: newestGameVersion(sameEdit),
      genVersion: winner.genVersion,
      isCustomMap: !!winner.isCustomMap,
      realMap,
      realMapAt,
      updatedAt,
    };
    const [own, ...extra] = here;
    if (own) {
      g.local = own;
      g.localId = own.id;
      for (const w of extra) {
        const joined = joinWorld(base, { from: w.id, into: own.id });
        base = joined.state;
        plan.worlds.join.push({ from: w.id, into: own.id, name: w.name, intoName: meta.name, dropMarks: joined.dropMarks });
      }
      const samePlatform = own.platform === platform && (own.platformAt ?? null) === platformAt;
      const sameRealMap = realMapText(own) === realMapText(meta) && (own.realMapAt ?? null) === realMapAt;
      if (worldContent(own) !== worldContent(meta) || !samePlatform || !sameRealMap) {
        plan.worlds.update.push({ id: own.id, ...meta });
        if (meta.genVersion !== own.genVersion) {
          plan.genChanges.push({ worldId: own.id, name: meta.name, from: own.genVersion, to: meta.genVersion });
        }
      }
      const known = new Set(own.aliases ?? []);
      for (const id of [...g.ids].sort(cmpText)) {
        if (id !== own.id && !known.has(id)) plan.worlds.aliases.push({ alias: id, worldId: own.id });
      }
    } else {
      const first = oldest(g);
      g.localId = first.id;
      plan.worlds.insert.push({
        id: first.id,
        aliases: [...g.ids].filter((id) => id !== first.id).sort(cmpText),
        seed: first.seed,
        createdAt: first.createdAt,
        ...meta,
      });
    }
    if (revived) plan.revived++;
    for (const id of [...g.ids].sort(cmpText)) if (localWorldTomb.has(id)) plan.deleted.worlds.remove.push(id);
  }

  // Lápidas de mundos que nadie tiene: se guardan igual, para pasarlas a los demás.
  for (const [id, at] of [...worldTomb].sort((a, b) => cmpText(a[0], b[0]))) if (!groupOfId.has(id)) putWorldTomb(id, at);

  const alive = worlds.filter((g) => !g.dead);
  const states = [base, ...docs.slice(1)];
  /** El mundo de aquí de una marca, un marcador o una lápida del archivo `d` (undefined si no se conoce). */
  const groupIn = (d, worldId) => groupOfRecord[d].get(worldId) ?? groupOfId.get(worldId);

  // ---------------------------------------------------------------- marcadores

  states.forEach((doc, d) => {
    for (const m of doc.markers) {
      const g = groupOfRecord[d].get(m.worldId);
      if (g && !g.dead) push(g.markers, m.id, { d, rec: m });
    }
  });

  // Cada lápida borra solo en su mundo. Las que no se sabe de qué mundo son (de una versión
  // vieja) borran donde esté ese id, y las de mundos que no están aquí solo se pasan a los demás.
  const localMarkerTomb = new Map(base.deleted.markers.map((t) => [t.id, t.deletedAt]));
  const looseTombs = new Map();
  const addMarkerTomb = (g, d, t) => {
    if (!g.markerTombs.has(t.id) || isAfter(t.deletedAt, g.markerTombs.get(t.id))) g.markerTombs.set(t.id, t.deletedAt);
    if (d === 0) g.localTombIds.add(t.id);
  };
  states.forEach((doc, d) => {
    for (const t of doc.deleted.markers) {
      const g = t.worldId == null ? null : groupIn(d, t.worldId);
      const holders = t.worldId == null ? alive.filter((x) => x.markers.has(t.id)) : g && !g.dead ? [g] : [];
      for (const x of holders) addMarkerTomb(x, d, t);
      if (!holders.length && (!looseTombs.has(t.id) || isAfter(t.deletedAt, looseTombs.get(t.id).deletedAt))) {
        looseTombs.set(t.id, { id: t.id, worldId: t.worldId ?? null, deletedAt: t.deletedAt });
      }
    }
  });
  nameMarkers(alive);

  const wantedTombs = new Map();
  const uselessTombs = new Set();
  const liveMarkers = new Set();
  for (const g of alive) {
    const byId = new Map();
    for (const id of [...new Set([...g.markers.keys(), ...g.markerTombs.keys()])].sort(cmpText)) push(byId, g.finalId.get(id) ?? id, id);
    for (const [id, names] of [...byId].sort((a, b) => cmpText(a[0], b[0]))) {
      const entries = names.flatMap((n) => g.markers.get(n) ?? []);
      const tomb = latest(names.map((n) => g.markerTombs.get(n)));
      const own = entries.filter((e) => e.d === 0).map((e) => e.rec);
      const row = own.find((m) => m.id === id) ?? own[0] ?? null;
      for (const n of names) if (g.localTombIds.has(n)) uselessTombs.add(n); // salvo que se vuelva a pedir abajo
      if (!entries.length) {
        wantedTombs.set(id, { id, worldId: g.localId, deletedAt: tomb });
        continue;
      }
      const winner = pickWinner(entries, markerContent, (e) => e.rec).rec;
      const beaten = tomb != null && isAfter(tomb, winner.updatedAt);
      const revived = beaten && row != null && (goneBeforeRevival(g, tomb) || names.some((n) => knownAtRestore(revive?.markers, n, tomb)));
      for (const m of own) if (m !== row) plan.markers.drop.push(m.id);
      if (beaten && !revived) {
        if (row) plan.markers.remove.push({ id: row.id, name: row.name });
        wantedTombs.set(id, { id, worldId: g.localId, deletedAt: tomb });
        continue;
      }
      liveMarkers.add(id);
      const records = entries.map((e) => e.rec);
      const next = { ...markerFields(winner), hidden: pickHidden(records), ...pickPhotos(records), ...pickArea(records), id, worldId: g.localId };
      if (!row) {
        plan.markers.insert.push({ ...next, createdAt: winner.createdAt });
        continue;
      }
      if (row.id !== id) plan.markers.rename.push({ from: row.id, to: id });
      if (revived) {
        next.updatedAt = laterThan(now, tomb);
        plan.revived++;
      }
      if (revived || markerContent(row) !== markerContent({ ...winner, hidden: next.hidden, area: next.area }) || !samePhotos(row, next)) plan.markers.update.push({ ...next, createdAt: row.createdAt });
    }
  }
  for (const [id, t] of looseTombs) if (!wantedTombs.has(id) && !liveMarkers.has(id)) wantedTombs.set(id, t);
  for (const t of [...wantedTombs.values()].sort((a, b) => cmpText(a.id, b.id))) {
    if (!localMarkerTomb.has(t.id) || isAfter(t.deletedAt, localMarkerTomb.get(t.id))) plan.deleted.markers.put.push(t);
  }
  for (const id of [...uselessTombs].sort(cmpText)) if (!wantedTombs.has(id)) plan.deleted.markers.remove.push(id);

  // ---------------------------------------------------------------- marcas de estructuras

  const groupIndex = new Map(worlds.map((g, i) => [g, i]));
  const keyIn = (g, m) => `${groupIndex.get(g)}|${markKeyText(m)}`;
  const markGroup = new Map();
  const markEntries = new Map();
  states.forEach((doc, d) => {
    for (const m of doc.marks) {
      const g = groupOfRecord[d].get(m.worldId);
      if (!g || g.dead) continue;
      const key = keyIn(g, m);
      markGroup.set(key, { g, key: m });
      push(markEntries, key, { d, rec: m });
    }
  });
  const markTomb = new Map();
  // De `docs`: cuentan también las que sobran al juntar dos mundos.
  /** Las que alguien agregó, y la última vez que lo dijo. */
  const addedAt = new Map();
  /** Las que tienen o tuvieron fotos: quién sabe cuáles son. */
  const withPhotos = new Map();
  docs.forEach((doc, d) => {
    for (const m of doc.marks) {
      const g = m.added || m.photosAt != null ? groupOfRecord[d].get(m.worldId) : null;
      if (!g || g.dead) continue;
      const key = keyIn(g, m);
      if (m.added && (!addedAt.has(key) || isAfter(m.updatedAt, addedAt.get(key)))) addedAt.set(key, m.updatedAt);
      if (m.photosAt != null) push(withPhotos, key, m);
    }
  });
  const localMarkTombs = new Map();
  states.forEach((doc, d) => {
    for (const t of doc.deleted.marks) {
      const g = groupIn(d, t.worldId);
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
    // Si se borró después de agregarla, lo que haya ahora en ese lugar es otra marca.
    const added = addedAt.has(key) && !(tomb && isAfter(tomb, addedAt.get(key)));
    const newest = pickWinner(entries, markContent, (e) => e.rec).rec;
    const hidden = newest.status === 'unchecked' && entries.some((e) => e.rec.status === 'hidden' && time(e.rec.updatedAt) === time(newest.updatedAt));
    const winner = { ...newest, ...(hidden && { status: 'hidden' }), added: Boolean(newest.added) || added, ...pickPhotos(withPhotos.get(key) ?? [{}]) };
    if (tomb && isAfter(tomb, winner.updatedAt)) {
      if (own && (goneBeforeRevival(g, tomb) || [...g.ids].some((id) => knownAtRestore(revive?.marks, `${id}|${markKeyText(k)}`, tomb)))) {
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
      if (markContent(own.rec) !== markContent(winner) || !samePhotos(own.rec, winner)) plan.marks.update.push({ ...markFields(winner), worldId: g.localId, ...ref });
    } else {
      plan.marks.insert.push({ ...markFields(winner), worldId: g.localId, ...ref });
    }
    dropLocalTombs();
  }

  // ---------------------------------------------------------------- resumen

  plan.summary = {
    worlds: plan.worlds.insert.length + plan.worlds.update.length + plan.worlds.join.length,
    marks: plan.marks.insert.length + plan.marks.update.length,
    markers: plan.markers.insert.length + plan.markers.update.length,
    removed: plan.worlds.remove.length + plan.marks.remove.length + plan.markers.remove.length,
  };
  // Un cambio de id no se cuenta, pero la interfaz tiene que volver a leer los marcadores.
  plan.changed = Object.values(plan.summary).some((n) => n > 0) || plan.markers.rename.length > 0 || plan.markers.drop.length > 0;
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
    hidden: Boolean(m.hidden),
    photos: m.photos ?? [],
    photosAt: m.photosAt ?? null,
    ...(m.area !== undefined && { area: m.area }),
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
    added: Boolean(m.added),
    photos: m.photos ?? [],
    photosAt: m.photosAt ?? null,
    genVersion: m.genVersion,
    updatedAt: m.updatedAt,
  };
}

const noTombs = () => ({ worlds: [], markers: [], marks: [] });

/**
 * Lo que hay que guardar aparte al aplicar un plan que quita mundos: lo que tenían aquí, junto con
 * lo de otras veces. Puede traer algo que este dispositivo todavía no había enviado (ADR 0023).
 * @param {import('./format.mjs').SyncState} state   lo de aquí, antes de aplicar el plan
 * @param {ReturnType<typeof planSync>} plan
 * @param {import('./format.mjs').SyncState|null} [previous]
 * @returns {import('./format.mjs').SyncState}
 */
export function keepRemoved(state, plan, previous = null) {
  const ids = new Set(plan.worlds.remove.map((w) => w.id));
  const inside = (x) => ids.has(x.worldId);
  const outside = (x) => !inside(x);
  return {
    worlds: [...(previous?.worlds ?? []).filter((w) => !ids.has(w.id)), ...state.worlds.filter((w) => ids.has(w.id))],
    marks: [...(previous?.marks ?? []).filter(outside), ...state.marks.filter(inside)],
    markers: [...(previous?.markers ?? []).filter(outside), ...state.markers.filter(inside)],
    deleted: noTombs(),
  };
}

/**
 * Lo guardado aparte sin los mundos que ya volvieron: lo suyo ya se unió. Null si no queda nada.
 * @param {import('./format.mjs').SyncState} removed
 * @param {(id: string) => boolean} isHere  ¿hay aquí un mundo con ese id o ese alias?
 * @returns {import('./format.mjs').SyncState|null}
 */
export function dropReturned(removed, isHere) {
  const worlds = removed.worlds.filter((w) => ![w.id, ...(w.aliases ?? [])].some(isHere));
  if (!worlds.length) return null;
  const ids = new Set(worlds.map((w) => w.id));
  const inside = (x) => ids.has(x.worldId);
  return { worlds, marks: removed.marks.filter(inside), markers: removed.markers.filter(inside), deleted: noTombs() };
}

/** Lee lo que se guardó con keepRemoved, quizá con una versión anterior; null si no hay o no sirve. */
export function parseRemoved(text) {
  if (typeof text !== 'string' || !text) return null;
  try {
    const raw = JSON.parse(text);
    if (![raw?.worlds, raw?.marks, raw?.markers].every(Array.isArray)) return null;
    const marks = raw.marks.map((m) => (currentStatus(m.status) === m.status ? m : { ...m, status: currentStatus(m.status) }));
    return { worlds: raw.worlds, marks, markers: raw.markers, deleted: noTombs() };
  } catch {
    return null;
  }
}

/**
 * @typedef {{ worlds: Record<string, string>, markers: Record<string, string>, marks: Record<string, string> }} ReviveRecord
 *   Lápidas conocidas al restaurar un respaldo: id (o "mundo|dim|tipo|x|z") → fecha de borrado.
 */

/**
 * Lo que hay que recordar al restaurar un respaldo: las lápidas de la base que se va a
 * reemplazar y las de las restauraciones anteriores.
 *
 * Con los dos estados, también la fecha de lo que el respaldo trae en una versión más vieja que la que
 * había: la base que se reemplaza le ganó a cualquier borrado anterior a esa fecha y ya no tiene su
 * lápida, pero otro dispositivo sí puede tenerla (ADR 0023).
 * @param {import('./format.mjs').SyncState['deleted']} deleted
 * @param {ReviveRecord|null} [previous]
 * @param {{ replaced: import('./format.mjs').SyncState, restored: import('./format.mjs').SyncState }|null} [states]
 * @returns {ReviveRecord}
 */
export function reviveRecord(deleted, previous = null, states = null) {
  const out = { worlds: { ...(previous?.worlds ?? {}) }, markers: { ...(previous?.markers ?? {}) }, marks: { ...(previous?.marks ?? {}) } };
  const put = (map, key, at) => {
    if (map[key] == null || isAfter(at, map[key])) map[key] = at;
  };
  for (const t of deleted.worlds) put(out.worlds, t.id, t.deletedAt);
  for (const t of deleted.markers) put(out.markers, t.id, t.deletedAt);
  for (const t of deleted.marks) put(out.marks, `${t.worldId}|${markKeyText(t)}`, t.deletedAt);
  if (states) putReplaced(states, (kind, key, at) => put(out[kind], key, at));
  return out;
}

/** Llama a `put(tipo, llave, fecha)` con lo que está en los dos estados y era más nuevo en el que se reemplaza. */
function putReplaced({ replaced, restored }, put) {
  const idsOf = (w) => [w.id, ...(w.aliases ?? [])];
  const owner = new Map(replaced.worlds.flatMap((w) => idsOf(w).map((id) => [id, w.id])));
  // Un mundo del respaldo pudo juntarse después con otro: se compara con el que quedó.
  const nowIs = new Map(restored.worlds.map((w) => [w.id, idsOf(w).map((id) => owner.get(id)).find(Boolean) ?? w.id]));
  const inNow = (x) => ({ ...x, worldId: nowIs.get(x.worldId) ?? x.worldId });
  const newerNow = (before, after, keyOf) => {
    const old = latestBy(before, keyOf);
    return [...latestBy(after, keyOf)].filter(([key, at]) => old.has(key) && isAfter(at, old.get(key)));
  };

  for (const [key, at] of newerNow(restored.marks.map(inNow), replaced.marks, (m) => `${m.worldId}|${markKeyText(m)}`)) put('marks', key, at);
  for (const [id, at] of newerNow(restored.markers, replaced.markers, (m) => m.id)) put('markers', id, at);
  // Un mundo cuenta como editado también por lo de adentro, y se recuerda con todos sus ids.
  const activity = (state) => [
    ...state.worlds.flatMap((w) => [w.updatedAt, w.platformAt, w.realMapAt].map((updatedAt) => ({ worldId: w.id, updatedAt }))),
    ...state.marks,
    ...state.markers,
    ...[...state.deleted.marks, ...state.deleted.markers].map((t) => ({ worldId: t.worldId, updatedAt: t.deletedAt })),
  ];
  const worlds = new Map(newerNow(activity(restored).map(inNow), activity(replaced), (x) => x.worldId));
  for (const w of replaced.worlds) if (worlds.has(w.id)) for (const id of idsOf(w)) put('worlds', id, worlds.get(w.id));
}

/** La fecha más nueva (`updatedAt`) de cada llave. */
function latestBy(list, keyOf) {
  const out = new Map();
  for (const x of list) if (!out.has(keyOf(x)) || isAfter(x.updatedAt, out.get(keyOf(x)))) out.set(keyOf(x), x.updatedAt);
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
  const joinedInto = new Map(plan.worlds.join.map((j) => [j.from, j.into]));
  for (const j of plan.worlds.join) state = /** @type {any} */ (joinWorld(state, j).state);
  /** Lo que es solo de este dispositivo también pasa al mundo que queda. */
  const inherited = (w, field) => w[field] ?? state.worlds.find((x) => joinedInto.get(x.id) === w.id && x[field] != null)?.[field] ?? null;
  const markId = (m) => `${m.worldId}|${markKeyText(m)}`;
  const removedWorlds = new Set(plan.worlds.remove.map((w) => w.id));
  const worldUpdates = new Map(plan.worlds.update.map((w) => [w.id, w]));
  const newAliases = new Map();
  for (const a of plan.worlds.aliases) push(newAliases, a.worldId, a.alias);

  const worlds = state.worlds
    .filter((w) => !removedWorlds.has(w.id) && !joinedInto.has(w.id))
    .map((w) => {
      const u = worldUpdates.get(w.id);
      const more = newAliases.get(w.id);
      if (!u && !more) return w;
      const next = { ...w, aliases: [...new Set([...(w.aliases ?? []), ...(more ?? [])])] };
      if ('sourceFolder' in w) next.sourceFolder = inherited(w, 'sourceFolder');
      if (u) Object.assign(next, { name: u.name, platform: u.platform, platformAt: u.platformAt, gameVersion: u.gameVersion, genVersion: u.genVersion, isCustomMap: u.isCustomMap, realMap: u.realMap, realMapAt: u.realMapAt, updatedAt: u.updatedAt });
      return next;
    });
  for (const w of plan.worlds.insert) worlds.push({ sourceFolder: null, lastOpenedAt: null, ...w, aliases: [...w.aliases] });

  const removedMarkers = new Set([...plan.markers.remove.map((m) => m.id), ...plan.markers.drop]);
  const markerRenames = new Map(plan.markers.rename.map((m) => [m.from, m.to]));
  const markerUpdates = new Map(plan.markers.update.map((m) => [m.id, m]));
  const markers = state.markers
    .filter((m) => !removedWorlds.has(m.worldId) && !removedMarkers.has(m.id))
    .map((m) => {
      const id = markerRenames.get(m.id) ?? m.id;
      const u = markerUpdates.get(id);
      return u || id !== m.id ? { ...m, ...(u ? markerFields(u) : {}), id } : m;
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
  const snapshots = /** @type {any} */ (state).snapshots?.map((x) => (joinedInto.has(x.worldId) ? { ...x, worldId: joinedInto.get(x.worldId) } : x));
  return { ...state, worlds, marks, markers, deleted, ...(snapshots ? { snapshots } : {}) };
}
