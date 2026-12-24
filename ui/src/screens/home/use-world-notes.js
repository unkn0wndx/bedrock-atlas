// Los marcadores y las marcas de un mundo, de todas sus dimensiones, y dónde quedó su mapa.

import { useEffect, useLayoutEffect, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { estimateSpawn } from '../../components/map-image.js';
import { HERE_KEY, parseHere } from '../../map/here-memory.mjs';
import { VIEWS_KEY, parseViews, seenView } from '../../map/view-memory.mjs';
import { readStorage } from '../map/storage.js';

const DIMS = ['overworld', 'nether', 'end'];
/** Cómo se ve el spawn de un mundo que todavía no se abre: lo mismo que al abrir su mapa. */
const FIRST_BPP = 2;
const EMPTY = { ready: false, marks: [], markers: [], error: null };

/**
 * @param {string} worldId
 * @param {number} dataVersion
 * @returns {{ ready: boolean, marks: import('../../../../core/api/contract.mjs').StructureMark[], markers: import('../../../../core/api/contract.mjs').Marker[], error: string|null }}
 */
export function useWorldNotes(worldId, dataVersion) {
  const [notes, setNotes] = useState(EMPTY);
  useEffect(() => {
    let alive = true;
    Promise.all([atlas.markers.list(worldId), ...DIMS.map((dim) => atlas.marks.list(worldId, dim))])
      .then(([markers, ...marks]) => alive && setNotes({ ready: true, markers, marks: marks.flat(), error: null }))
      .catch((err) => alive && setNotes({ ...EMPTY, ready: true, error: String(err?.message ?? err) }));
    return () => {
      alive = false;
    };
  }, [worldId, dataVersion]);
  return notes;
}

/**
 * Dónde se quedó el mapa de un mundo en este equipo. Si nunca se ha abierto, el spawn (en cuanto
 * el motor lo calcula).
 * @returns {{ view: { dim: string, cx: number, cz: number, bpp: number }|null, at: number|null, opened: boolean, me: import('../../map/map-tools.mjs').Place|null }}
 */
export function useLastPlace(world) {
  // Se lee ya montado (y antes de pintar): el mapa guarda dónde quedó justo al cerrarse, después
  // de que esta pantalla se dibuja por primera vez.
  const [saved, setSaved] = useState(null);
  useLayoutEffect(() => {
    const w = parseViews(readStorage(VIEWS_KEY))[world.id];
    setSaved({
      place: w ? { view: { dim: w.dim, ...seenView(w.views[w.dim]) }, at: w.at || null } : null,
      me: parseHere(readStorage(HERE_KEY))[world.id]?.me ?? null,
    });
  }, [world.id]);
  const place = saved?.place ?? null;
  const [spawn, setSpawn] = useState(null);
  useEffect(() => {
    if (!saved || place) return undefined;
    let alive = true;
    estimateSpawn(world)
      .then((p) => alive && setSpawn({ dim: 'overworld', cx: p.x + 0.5, cz: p.z + 0.5, bpp: FIRST_BPP }))
      .catch(() => {}); // sin motor, el pedazo de mapa se queda vacío
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved, world.seed, world.genVersion]);
  return { view: place?.view ?? spawn, at: place?.at ?? null, opened: Boolean(place), me: saved?.me ?? null };
}
