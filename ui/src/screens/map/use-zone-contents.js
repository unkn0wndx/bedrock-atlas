// Lo que hay dentro de una zona: las estructuras de los tipos que tienes prendidos, con su estado, y tus
// marcadores. Se le pregunta al motor aparte de lo que se ve en el mapa: la zona puede salirse de la pantalla.

import { useEffect, useMemo, useState } from 'react';
import { zoneBounds, zoneContains } from '../../../../core/zones/area.mjs';
import { buildItems, filterByStatus } from '../../map/marks.mjs';
import { LruCache } from '../../map/tile-cache.mjs';
import { activeTypesFor } from '../../map/type-filter.mjs';
import { useStructurePredictions } from '../../map/use-structures.mjs';
import { distance } from '../../map/view.mjs';

/** Mientras se arrastra una esquina no se pregunta en cada cuadro. */
const SETTLE_MS = 250;
/** Como si la zona se viera completa en un mapa de este ancho: en una enorme no se cuentan los tipos que de lejos no se calculan. */
const AS_WIDE_AS = 800;
const TILES = 600;
const NO_TYPES = new Set();

/** El último valor, cuando deja de cambiar. El primero llega de inmediato. */
function useQuiet(value, ms) {
  const [quiet, setQuiet] = useState(value);
  const first = !quiet && value;
  useEffect(() => {
    if (first) {
      setQuiet(value);
      return undefined;
    }
    const timer = setTimeout(() => setQuiet(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms, first]);
  return quiet;
}

/**
 * @param {object} opts
 * @param {import('../../map/engine-client.mjs').EngineClient|null} opts.client
 * @param {{ seed: string, genVersion: string }} opts.world
 * @param {string} opts.dim
 * @param {import('../../map/zone-templates.mjs').Zone|null} opts.zone
 * @param {string|null} [opts.zoneId]  su marcador, que no cuenta como algo de adentro
 * @param {string[]} opts.typesHere
 * @param {Set<string>} opts.enabled
 * @param {boolean} opts.mine  también las que ya marcaste de los tipos apagados
 * @param {string[]} opts.kept  los tipos de los que se ven las que marcaste aunque estén apagados (keptTypes)
 * @param {boolean} opts.onlyMarked  un mundo hecho a mano: solo cuentan las que ya marcaste
 * @param {Map<string, object>} opts.marks
 * @param {Set<string>} opts.orphanKeys
 * @param {Set<string>} opts.hidden  los estados apagados en Filtros
 * @param {import('../../../../core/api/contract.mjs').Marker[]} opts.markers  los que se ven en esta dimensión
 * @returns {{ items: import('../../map/marks.mjs').StructureItem[], markers: object[], farTypes: Set<string> }}
 *   de lo más cercano al centro a lo más lejano. farTypes: los que no se contaron, por ser una zona enorme
 */
export function useZoneContents({ client, world, dim, zone, zoneId = null, typesHere, enabled, mine, kept, onlyMarked, marks, orphanKeys, hidden, markers }) {
  const [cache] = useState(() => new LruCache(TILES));
  const quiet = useQuiet(zone, SETTLE_MS);
  const rect = useMemo(() => (quiet ? zoneBounds(quiet) : null), [quiet]);
  const bpp = rect ? Math.max(rect.x1 - rect.x0, rect.z1 - rect.z0) / AS_WIDE_AS : 1;
  const active = useMemo(() => activeTypesFor(typesHere, enabled, bpp, mine, kept), [typesHere, enabled, bpp, mine, kept]);
  const predicted = onlyMarked ? NO_TYPES : active.predicted;
  const predictions = useStructurePredictions(client, world, dim, predicted, rect, bpp, cache);

  return useMemo(() => {
    if (!quiet) return { items: [], markers: [], farTypes: NO_TYPES };
    const inside = (p) => zoneContains(quiet, p.x, p.z);
    const near = (a, b) => distance(a.x, a.z, quiet.x, quiet.z) - distance(b.x, b.z, quiet.x, quiet.z);
    const items = buildItems({ predictions, marks, orphanKeys, predictedTypes: predicted, markedTypes: active.marked, rect });
    return {
      items: filterByStatus(items, hidden).filter((it) => !it.orphan && inside(it)).sort(near),
      markers: markers.filter((m) => m.dim === dim && m.id !== zoneId && inside(m)).sort(near),
      farTypes: onlyMarked ? NO_TYPES : active.farTypes,
    };
  }, [quiet, rect, dim, zoneId, predictions, marks, orphanKeys, predicted, active, hidden, markers, onlyMarked]);
}
