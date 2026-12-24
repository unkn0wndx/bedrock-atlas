// Lo que se recuerda de "¿Dónde consigo…?" en cada mundo: la vista, lo que buscas y las
// plantillas que ya tienes.

import { TRIM_IDS, lootItem } from './items.mjs';

export const LOOT_VIEWS = Object.freeze(['find', 'trims']);

/** @param {unknown} saved  lo guardado, sin lo dañado ni lo que ya no existe */
export function cleanLoot(saved) {
  const s = saved && typeof saved === 'object' ? saved : {};
  return {
    view: LOOT_VIEWS.includes(s.view) ? s.view : 'find',
    item: lootItem(s.item) ? s.item : null,
    trims: Array.isArray(s.trims) ? TRIM_IDS.filter((id) => s.trims.includes(id)) : [],
  };
}

/** Con lo que se abre: `{ item }` (de LOOT_ITEMS) o `{ view }` (de LOOT_VIEWS). */
export function openLoot(state, params) {
  if (lootItem(params?.item)) return { ...state, view: 'find', item: params.item };
  return LOOT_VIEWS.includes(params?.view) ? { ...state, view: params.view } : state;
}
