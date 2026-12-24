// Lo que llevas anotado en cada guía ("ya lo tengo"), por mundo y en este equipo (localStorage),
// como "Tú" en el mapa: no va en la base, así que no viaja con la sincronización ni con los
// respaldos. Funciones puras; quien lee y escribe es ui/src/screens/guides/kit/use-guide-memory.js.
//
// { [mundo]: { at, guides: { [guía]: datos } } }. Cada guía revisa los suyos al leerlos.

/** Llave de localStorage. */
export const GUIDES_KEY = 'atlas.guides';
/** Para usar las guías sin un mundo abierto. */
export const NO_WORLD = 'sin-mundo';
/** Para lo que no es de un mundo, como los logros: van con tu cuenta. No cuenta en MAX_WORLDS. */
export const DEVICE = 'este-dispositivo';
/** Mundos que se recuerdan; al pasarse, se olvida el que lleva más tiempo sin cambiar. */
export const MAX_WORLDS = 50;

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** Lee lo guardado. Lo dañado se ignora. */
export function parseGuides(json) {
  let data;
  try {
    data = JSON.parse(json ?? '{}');
  } catch {
    return {};
  }
  if (!isObject(data)) return {};
  const out = {};
  for (const [id, w] of Object.entries(data)) {
    if (isObject(w?.guides)) out[id] = { at: Number.isFinite(w.at) ? w.at : 0, guides: w.guides };
  }
  return out;
}

/** Los datos de una guía en un mundo, o null. */
export function guideData(all, worldId, guideId) {
  const w = Object.hasOwn(all, worldId) ? all[worldId] : null;
  return w && Object.hasOwn(w.guides, guideId) ? w.guides[guideId] : null;
}

/**
 * Anota los datos de una guía sin tocar las demás. Con null, se olvidan.
 * @param {ReturnType<typeof parseGuides>} all
 * @param {number} at  Date.now()
 */
export function rememberGuide(all, worldId, guideId, data, at) {
  const { [worldId]: old, ...others } = all;
  const { [guideId]: _gone, ...guides } = old?.guides ?? {};
  if (data != null) guides[guideId] = data;
  if (!Object.keys(guides).length) return others;
  const entries = [...Object.entries(others), [worldId, { at, guides }]];
  entries.sort((a, b) => b[1].at - a[1].at);
  const worlds = entries.filter(([id]) => id !== DEVICE).slice(0, MAX_WORLDS);
  return Object.fromEntries([...entries.filter(([id]) => id === DEVICE), ...worlds]);
}
