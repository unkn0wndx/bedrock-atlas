// Lo que elegiste en "Lo más cercano" y "Dónde hacer mi base", en cada mundo y mientras la app esté
// abierta: cambiar de dimensión o ir a Inicio cierra la herramienta, pero al abrirla otra vez sigue
// como estaba. Si la cierras tú, se queda lo que buscabas y "Desde" empieza otra vez donde estás o en
// lo que se ve (nearestStart).
//
// De "Zonas" se queda lo que dibujaste y no guardaste, si te vas a otra pantalla.

import { ME_ID } from './map-tools.mjs';
import { zoneDraft } from './zone-tool.mjs';

/** @type {Map<string, object>} */
const choices = new Map();
/** @type {Map<string, import('./zone-tool.mjs').ZoneTool|null>} */
const drafts = new Map();
/** Lo que se busca es de su dimensión: en el Nether no hay aldeas. */
const keyOf = (worldKey, id, dim) => `${worldKey}|${id}|${dim}`;

const CHOSEN = {
  nearest: ({ target, onlyUnchecked }) => ({ target, onlyUnchecked }),
  base: ({ wishes, near }) => ({ wishes, near }),
};

/**
 * @param {string} worldKey  mundo, generación y semilla: si cambian, lo elegido puede ya no existir
 * @param {import('./map-tools.mjs').MapTool|null} tool
 * @param {'overworld'|'nether'|'end'} dim
 */
export function rememberTool(worldKey, tool, dim) {
  // Sin herramienta no se borra: así se abre el mapa, antes de volver a entrar a "Zonas".
  if (tool?.id === 'zone') drafts.set(worldKey, zoneDraft(tool));
  const chosen = tool && CHOSEN[tool.id];
  if (!chosen) return;
  // "Tú" cambia de lugar: siempre se pregunta otra vez dónde estás.
  const from = tool.origin && tool.originId !== ME_ID ? { origin: tool.origin, originId: tool.originId } : {};
  choices.set(keyOf(worldKey, tool.id, dim), { ...chosen(tool), ...from });
}

/** Al cerrarla, o si otra pantalla pide buscar algo: "Desde" empieza de nuevo. */
export function forgetOrigin(worldKey, id, dim) {
  const { origin, originId, ...rest } = toolChoice(worldKey, id, dim);
  choices.set(keyOf(worldKey, id, dim), rest);
}

/** La zona que se quedó a medias en ese mundo, o null. */
export const unsavedZone = (worldKey) => drafts.get(worldKey) ?? null;

/** Se guardó o la cerraste tú: la próxima empieza de cero. */
export const forgetZone = (worldKey) => void drafts.delete(worldKey);

/** Lo elegido la última vez, para startTool. {} si no hay nada. */
export const toolChoice = (worldKey, id, dim) => choices.get(keyOf(worldKey, id, dim)) ?? {};
