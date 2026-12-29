// Versión en memoria y mínima de window.atlas, SOLO para la página de desarrollo
// del mapa (ui/map-dev.html). La versión completa para toda la UI vive en
// ui/src/api/mock.js; esta no la reemplaza.
//
// Trae un mundo de ejemplo (seed 4242, generación 1.21.60) con marcas en las
// posiciones reales que predice el motor, una marca huérfana y algunos marcadores.

import { typeInfo } from '../structure-types.mjs';

const now = () => new Date().toISOString();
const clone = (v) => (v === undefined ? undefined : structuredClone(v));
const later = (v) => new Promise((resolve) => setTimeout(() => resolve(clone(v)), 30));
const uid = () => (globalThis.crypto?.randomUUID?.() ?? `id-${Math.random().toString(36).slice(2)}`);

export const SAMPLE_WORLD_ID = 'mundo-de-prueba';

function sampleWorld() {
  const t = '2026-12-20T18:00:00.000Z';
  return {
    id: SAMPLE_WORLD_ID,
    name: 'Mundo principal',
    seed: '4242',
    platform: 'pc',
    gameVersion: '1.21.132',
    genVersion: '1.21.60',
    sourceFolder: null,
    isCustomMap: false,
    createdAt: t,
    updatedAt: t,
    lastOpenedAt: t,
    stats: { marks: { unchecked: 0, found: 0, completed: 0, missing: 0, hidden: 0 }, markers: 0 },
  };
}

function mark(type, predX, predZ, status, extra = {}) {
  return {
    dim: 'overworld',
    type,
    predX,
    predZ,
    status,
    realX: null,
    realY: null,
    realZ: null,
    note: null,
    genVersion: '1.21.60',
    updatedAt: '2026-12-21T12:00:00.000Z',
    ...extra,
  };
}

function sampleMarks() {
  return [
    mark('village', 136, -264, 'completed', { note: 'Herrero con 2 diamantes. Dejé una cama en la casa grande.' }),
    mark('village', -200, -856, 'found', { realX: -168, realY: 71, realZ: -904, note: 'Estaba unos 50 bloques al norte de lo predicho.' }),
    mark('igloo', 72, 152, 'found'),
    mark('igloo', -296, -280, 'missing', { note: 'Solo hay nieve plana.' }),
    mark('trail_ruins', 88, -424, 'found'),
    mark('trial_chambers', -376, -264, 'completed'),
    mark('ruined_portal', 296, -264, 'completed'),
    mark('shipwreck', -664, 168, 'found'),
    // Huérfana: hecha con otra generación, ya no hay aldea predicha aquí.
    mark('village', 152, -248, 'found', { genVersion: '1.21.50', note: 'La marqué con una generación anterior.' }),
  ];
}

function sampleMarkers() {
  const m = (name, category, x, z, extra = {}) => ({
    id: uid(),
    worldId: SAMPLE_WORLD_ID,
    dim: 'overworld',
    category,
    name,
    x,
    y: null,
    z,
    color: null,
    icon: null,
    note: null,
    contents: null,
    createdAt: '2026-12-20T18:00:00.000Z',
    updatedAt: '2026-12-20T18:00:00.000Z',
    ...extra,
  });
  return [
    m('Base principal', 'base', 120, -120, { y: 72, contents: 'Cama, mesa de encantamientos y tres cofres de comida' }),
    m('Portal al Nether', 'portal', -200, 80, { note: 'Sale junto a la fortaleza.' }),
    m('Granja de hierro', 'farm', -60, -420),
    m('Mina de diamantes', 'other', 300, 160, { y: -54, contents: 'Diamantes y redstone' }),
  ];
}

/** Crea el objeto con la forma de window.atlas (core/api/contract.mjs). */
export function createMemoryAtlas() {
  const worlds = [sampleWorld()];
  let marks = sampleMarks().map((m) => ({ worldId: SAMPLE_WORLD_ID, ...m }));
  let markers = sampleMarkers();
  const snapshots = [];
  let settings = {
    theme: 'dark',
    backupFolder: '',
    backupSchedule: 'daily-on-close',
    backupKeep: 30,
    showUnreliable: false,
    showChunkGrid: true,
    showSlimeChunks: false,
    showTerrain: false,
    checkUpdates: true,
  };
  const sameKey = (a, b) => a.worldId === b.worldId && a.dim === b.dim && a.type === b.type && a.predX === b.predX && a.predZ === b.predZ;
  const strip = ({ worldId, ...rest }) => rest;

  return {
    app: { info: () => later({ version: 'dev', newestGenVersion: '26.60', dataDir: '(memoria)' }) },
    worlds: {
      list: () => later(worlds),
      get: (id) => later(worlds.find((w) => w.id === id) ?? null),
      detectLocal: () => later([]),
      add: () => Promise.reject(new Error('No disponible en la página de desarrollo del mapa')),
      update: (id, patch) => {
        const w = worlds.find((x) => x.id === id);
        Object.assign(w, patch, { updatedAt: now() });
        return later(w);
      },
      remove: () => later(undefined),
    },
    marks: {
      list: (worldId, dim) => later(marks.filter((m) => m.worldId === worldId && m.dim === dim).map(strip)),
      set: (worldId, data) => {
        const next = { worldId, realX: null, realY: null, realZ: null, note: null, ...data, updatedAt: now() };
        marks = marks.filter((m) => !sameKey(m, next));
        marks.push(next);
        return later(strip(next));
      },
      clear: (worldId, key) => {
        marks = marks.filter((m) => !sameKey(m, { worldId, ...key }));
        return later(undefined);
      },
    },
    markers: {
      list: (worldId, dim) => later(markers.filter((m) => m.worldId === worldId && (dim == null || m.dim === dim))),
      create: (worldId, data) => {
        const m = { id: uid(), worldId, y: null, color: null, icon: null, note: null, contents: null, ...data, createdAt: now(), updatedAt: now() };
        markers.push(m);
        return later(m);
      },
      update: (id, patch) => {
        const m = markers.find((x) => x.id === id);
        Object.assign(m, patch, { updatedAt: now() });
        return later(m);
      },
      remove: (id) => {
        markers = markers.filter((m) => m.id !== id);
        return later(undefined);
      },
    },
    search: {
      query: (worldId, text) => {
        const q = text.trim().toLowerCase();
        const has = (s) => typeof s === 'string' && s.toLowerCase().includes(q);
        const out = [];
        for (const m of markers) {
          if (m.worldId !== worldId) continue;
          if (has(m.name) || has(m.note) || has(m.contents)) {
            out.push({ kind: 'marker', dim: m.dim, x: m.x, z: m.z, title: m.name, snippet: m.contents ?? m.note ?? null, markerId: m.id });
          }
        }
        for (const m of marks) {
          if (m.worldId !== worldId || !has(m.note)) continue;
          out.push({ kind: 'mark', dim: m.dim, x: m.predX, z: m.predZ, title: typeInfo(m.type).label, snippet: m.note, type: m.type });
        }
        return later(out);
      },
    },
    snapshots: {
      list: (worldId) => later(snapshots.filter((s) => s.worldId === worldId).map(({ png, ...s }) => s)),
      save: (worldId, { png, ...data }) => {
        const s = { id: uid(), worldId, ...data, createdAt: now() };
        snapshots.push({ ...s, png });
        return later(s);
      },
      read: (id) => later(snapshots.find((s) => s.id === id)?.png ?? null),
    },
    backups: {
      status: () => later({ lastBackupAt: null, lastResult: null, lastError: null, folder: '' }),
      list: () => later([]),
      create: () => Promise.reject(new Error('No disponible en la página de desarrollo del mapa')),
      restore: () => Promise.reject(new Error('No disponible en la página de desarrollo del mapa')),
    },
    settings: {
      get: () => later(settings),
      set: (patch) => {
        settings = { ...settings, ...patch };
        return later(settings);
      },
    },
    dialog: { pickFolder: () => later(null) },
  };
}

export function installMemoryAtlas() {
  window.atlas = createMemoryAtlas();
  return window.atlas;
}
