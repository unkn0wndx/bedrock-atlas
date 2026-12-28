// i18n: archivo sin textos
// "Deshacer" al borrar un marcador: se vuelve a crear con lo mismo y un id nuevo. El id viejo no se
// puede usar otra vez: ya dejó su lápida (core/db/tombstones.mjs), que puede haber viajado a tus otros
// dispositivos y ahí lo borraría de nuevo. Con el id nuevo, allá se borra el viejo y llega este.
// Funciones puras (marker-undo.test.mjs).

const FIELDS = ['dim', 'category', 'name', 'x', 'y', 'z', 'color', 'icon', 'note', 'contents', 'photos', 'hidden', 'area'];

/** Lo que hay que crear para recuperar un marcador borrado. */
export function markerCopy(marker) {
  return Object.fromEntries(FIELDS.map((f) => [f, marker[f] ?? null]));
}

/**
 * La herramienta (o { me, dest }) que usaba el marcador borrado, ahora con el recuperado.
 * @template {object|null} T
 * @param {T} tool
 * @param {string} oldId
 * @param {string} newId
 * @returns {T}  la misma si no lo usaba
 */
export function withMarkerId(tool, oldId, newId) {
  if (!tool) return tool;
  let next = tool;
  for (const key of ['fromId', 'toId', 'originId']) if (tool[key] === oldId) next = { ...next, [key]: newId };
  if (tool.dest?.markerId === oldId) next = { ...next, dest: { ...tool.dest, markerId: newId } };
  return next;
}
