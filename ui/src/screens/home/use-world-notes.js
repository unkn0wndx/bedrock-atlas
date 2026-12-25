// Los marcadores y las marcas de un mundo, de todas sus dimensiones, y dónde quedó su mapa.

import { useEffect, useLayoutEffect, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { firstView } from '../../components/map-image.js';
import { HERE_KEY, parseHere } from '../../map/here-memory.mjs';
import { VIEWS_KEY, parseViews, seenView } from '../../map/view-memory.mjs';
import { readStorage } from '../map/storage.js';

const DIMS = ['overworld', 'nether', 'end'];
/** Lo que se ve en un teléfono: en una tarjeta más grande queda más mapa alrededor. */
const FIRST_SIZE = { width: 360, height: 300 };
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
 * Dónde se quedó el mapa de un mundo en este equipo. Si nunca se ha abierto, lo que se verá al abrirlo (en
 * cuanto se calcula).
 * @returns {{ view: { dim: string, cx: number, cz: number, bpp: number }|null, at: number|null, opened: boolean, start: 'spawn'|'map'|'origin', me: import('../../map/map-tools.mjs').Place|null }}
 */
export function useLastPlace(world) {
  // Se lee ya montado (y antes de pintar): el mapa guarda dónde quedó justo al cerrarse, después
  // de que esta pantalla se dibuja por primera vez.
  const [saved, setSaved] = useState(null);
  useLayoutEffect(() => {
    const w = parseViews(readStorage(VIEWS_KEY))[world.id];
    setSaved({
      place: w ? { view: { dim: w.dim, ...seenView(w.views[w.dim]) }, at: w.at || null } : null,
      sawReal: Boolean(w?.sawReal),
      me: parseHere(readStorage(HERE_KEY))[world.id]?.me ?? null,
    });
  }, [world.id]);
  const [first, setFirst] = useState(null);
  // Uno hecho a mano que todavía no se ve con su mapa real: el mapa lo va a mostrar todo, y no donde estaba.
  const newMap = Boolean(world.isCustomMap && world.realMap && !saved?.sawReal);
  const place = newMap && first?.start === 'map' ? null : (saved?.place ?? null);
  useEffect(() => {
    if (!saved || (saved.place && !newMap)) return undefined;
    let alive = true;
    firstView(world, FIRST_SIZE)
      .then((found) => alive && setFirst(found))
      .catch(() => {}); // sin motor, el pedazo de mapa se queda vacío
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved, newMap, world.seed, world.genVersion, world.isCustomMap, world.realMap?.id]);
  return { view: place?.view ?? first?.view ?? null, at: place?.at ?? null, opened: Boolean(place), start: first?.start ?? 'spawn', me: saved?.me ?? null };
}
