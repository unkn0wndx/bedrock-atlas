// Lo que otra pantalla (Inicio, la guía) le pide al mapa al abrirlo: una herramienta, un lugar,
// un diálogo, los filtros, una capa… MapScreen lo hace una sola vez, cuando ya cargó. Funciones
// puras (map-intent.test.mjs).

import { biomesFor } from './biomes.mjs';
import { deathName, DEATH_STYLE } from './here-tool.mjs';
import { setNearest, toolAvailable, toolDef } from './map-tools.mjs';
import { insideKnown } from './inside.mjs';
import { targetLabel } from './nearest-tool.mjs';
import { perLanguage, t } from '../../../core/i18n/index.mjs';

/**
 * @typedef {'overworld'|'nether'|'end'} Dim
 * @typedef {{ type: 'tool', tool: string, dim?: Dim, target?: import('./map-tools.mjs').NearestTarget }} ToolIntent
 *   target: solo con 'nearest', lo que se busca
 * @typedef {{ type: 'pick', pick: object, dim?: Dim }} PickIntent
 *   pick: un resultado como los de la búsqueda del mapa (map-search.mjs, `kind`)
 * @typedef {{ type: 'marker', initial?: object, dim?: Dim }} MarkerIntent
 * @typedef {{ type: 'layer', layer: keyof typeof INTENT_LAYERS, dim?: Dim }} LayerIntent
 * @typedef {{ type: 'death'|'goto'|'filters'|'unchecked'|'zone'|'point-menu'|'spawn', dim?: Dim }} PlainIntent
 *   death: el marcador de "Morí aquí", con el camino de regreso al guardarlo; goto: "Ir a
 *   coordenadas"; zone: el panel "En esta zona"; point-menu: el menú del centro del mapa; spawn:
 *   lo centra
 * @typedef {{ type: 'search', text?: string, dim?: Dim }} SearchIntent
 * @typedef {{ type: 'paste-list', text?: string, dim?: Dim }} PasteListIntent  text: la lista, si ya se pegó
 * @typedef {{ type: 'place', place: import('../../../core/share/link.mjs').SharedPlace, dim?: Dim }} PlaceIntent  el de un enlace compartido
 * @typedef {PlaceIntent|ToolIntent|PickIntent|MarkerIntent|LayerIntent|PlainIntent|SearchIntent|PasteListIntent} MapIntent
 */

/** Todo lo que se le puede pedir al mapa. */
export const INTENT_TYPES = Object.freeze(['tool', 'pick', 'place', 'marker', 'paste-list', 'death', 'goto', 'search', 'filters', 'layer', 'unchecked', 'zone', 'point-menu', 'spawn']);

/** Las capas que se prenden desde otra pantalla: en qué dimensión y qué se avisa. */
export const INTENT_LAYERS = perLanguage(() => Object.freeze({
  grid: { dim: null, notice: t('La cuadrícula ya se ve. Se quita en Filtros.') },
  terrain: { dim: 'overworld', notice: t('El relieve ya se ve. Se quita en Filtros.') },
  real: { dim: 'overworld', notice: t('El mapa real ya se ve. Se cambia en Filtros.') },
  slimes: { dim: 'overworld', notice: t('Los chunks de slimes ya se ven. Se quitan en Filtros.') },
}));

/** true si pide una condición que con esa generación no se puede saber: se busca cualquiera. */
const wantLost = (intent, genVersion) => Boolean(intent.target?.want) && !insideKnown(genVersion);

/**
 * Lo que se avisa al abrir, si no salta a la vista qué cambió o qué sigue.
 * @param {MapIntent} intent
 * @param {string} genVersion  la del mundo
 */
export function intentNotice(intent, genVersion) {
  if (wantLost(intent, genVersion)) return t('Con la generación {genVersion} no se sabe qué hay adentro: se busca cualquiera.', { genVersion });
  if (intent.type === 'layer') return INTENT_LAYERS()[intent.layer]?.notice ?? null;
  if (intent.type === 'unchecked') return t('Solo se ve lo que falta revisar. Para ver lo demás, toca «Mostrar todas» abajo del mapa.');
  if (intent.type === 'zone') return t('Toca una estructura del mapa o de la lista.');
  return null;
}

/**
 * Con qué abre el diálogo de "Morí aquí". X y Z son tu última posición de "Estoy aquí", si hay
 * una: puede ser vieja, así que `hint` pide revisarla. Con `point` (del menú del punto) son las suyas.
 * @param {import('./map-tools.mjs').Place|null} me
 * @param {Dim} dim  la que se ve
 * @param {Date} now
 * @param {{ x: number, z: number }|null} [point]  bloque de `dim`
 */
export function deathDraft(me, dim, now, point = null) {
  if (point) return { ...DEATH_STYLE, death: true, dim, name: deathName(now), x: point.x, y: null, z: point.z, hint: null };
  return {
    ...DEATH_STYLE,
    death: true,
    dim: me?.dim ?? dim,
    name: deathName(now),
    x: me?.x ?? null,
    y: null,
    z: me?.z ?? null,
    hint: me ? t('X y Z son tu última posición en «Estoy aquí»: cámbialas si moriste en otro lado.') : t('Si no recuerdas el punto exacto, pon uno cercano.'),
  };
}

/** "Buscar en mi mapa": lo más cercano de una estructura (con `want`, una que lo tenga) o un bioma. */
export function findIntent({ kind, id, dim, want }) {
  return { type: 'tool', tool: 'nearest', dim, target: { kind, id, ...(want ? { want } : {}) } };
}

/**
 * La dimensión donde hay que hacerlo: la que pide, la que se ve o, si la herramienta no sirve
 * ahí, la primera donde sí.
 * @param {MapIntent} intent
 * @param {Dim} dim  la que se ve
 * @returns {Dim}
 */
export function intentDim(intent, dim) {
  if (intent.dim) return intent.dim;
  if (intent.type === 'layer') return INTENT_LAYERS()[intent.layer]?.dim ?? dim;
  if (intent.type === 'tool' && !toolAvailable(intent.tool, dim)) return toolDef(intent.tool)?.dims[0] ?? dim;
  return dim;
}

/**
 * Por qué no se puede buscar eso en este mundo, o null si se puede.
 * @param {import('./map-tools.mjs').NearestTarget} target
 * @param {{ dim: Dim, genVersion: string, types: string[] }} here  types: los que calcula el motor aquí
 */
export function targetProblem(target, { dim, genVersion, types }) {
  const known = target.kind === 'biome' ? biomesFor(dim, genVersion).includes(target.id) : types.includes(target.id);
  return known ? null : t('El mapa de este mundo es de la generación {genVersion} y ahí no hay “{target}”.', { genVersion, target: targetLabel(target) });
}

/**
 * Cómo abre la herramienta: "Lo más cercano", con lo que se busca ya elegido.
 * @param {ToolIntent} intent
 * @param {string} genVersion  la del mundo
 * @returns {((tool: import('./map-tools.mjs').MapTool) => import('./map-tools.mjs').MapTool)|undefined}
 */
export function intentStart(intent, genVersion) {
  if (intent.tool !== 'nearest' || !intent.target) return undefined;
  const { kind, id } = intent.target;
  const target = wantLost(intent, genVersion) ? { kind, id } : intent.target;
  return (tool) => setNearest(tool, { target, onlyUnchecked: false });
}
