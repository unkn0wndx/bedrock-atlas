// "Pegar una lista" (ui/src/screens/map/PasteListDialog.jsx): los renglones de la vista previa, lo
// que se guarda de cada uno y lo que quedó sin entender. Funciones puras; el texto lo lee
// core/tools/coord-list.mjs.

import { MARKER_BATCH_MAX } from '../../../core/api/contract.mjs';
import { heightOutside, readPlaceList } from '../../../core/tools/coord-list.mjs';
import { readCoordinate } from '../../../core/tools/coords.mjs';
import { t, tn } from '../../../core/i18n/index.mjs';
import { DIM_LABELS } from './structure-types.mjs';
import { coordinateProblem } from './tool-text.js';

/** Letras que caben: una libreta larga. Más, y la pantalla se traba. */
export const PASTE_MAX = 20_000;

/**
 * @typedef {'overworld'|'nether'|'end'} Dim
 * @typedef {{ id: string, source: string, read: string, name: string, note: string|null, x: string, y: string, z: string,
 *   dim: Dim, category: string, doubt: 'thousands'|'name'|null, choice: boolean|null }} PasteRow
 *   read: las coordenadas como se leyeron, para saber si ya las cambiaste; choice: si lo marcaste o
 *   lo quitaste a mano (null: los repetidos se quedan fuera)
 */

const coordsOf = ({ x, y, z }) => [x, y, z].join('|');

/** @returns {PasteRow} */
function toRow(place, id) {
  const coords = { x: String(place.x), y: place.y === null ? '' : String(place.y), z: String(place.z) };
  const { source, name, note, dim, category } = place;
  return { id, source, read: coordsOf(coords), name, note, ...coords, dim, category, doubt: place.doubt === 'height' ? null : place.doubt, choice: null };
}

/**
 * Lee el texto y arma los renglones. Los que ya estaban y se leen igual conservan lo que les cambiaste.
 * @param {string} text
 * @param {{ dim: Dim, before?: PasteRow[], keep?: PasteRow[] }} options  before: los de la lectura
 *   anterior del mismo texto; keep: los que se quedan arriba y a los que se suman estos
 * @returns {{ rows: PasteRow[], pending: import('../../../core/tools/coord-list.mjs').PendingLine[] }}
 */
export function readRows(text, { dim, before = [], keep = [] }) {
  const { places, pending } = readPlaceList(text, { dim, max: MARKER_BATCH_MAX - keep.length });
  const known = [...before];
  let next = Math.max(0, ...[...before, ...keep].map((r) => Number(r.id))) + 1;
  const rows = places.map((place) => {
    const row = toRow(place, String(next));
    const at = known.findIndex((r) => r.source === row.source && r.read === row.read);
    if (at >= 0) return known.splice(at, 1)[0];
    next += 1;
    return row;
  });
  return { rows: [...keep, ...rows], pending };
}

/** Lo que no se entendió, para corregirlo ahí mismo: con su título donde cambia la dimensión. */
export function pendingText(pending, dim) {
  let current = dim;
  return pending
    .flatMap((p) => {
      const title = p.dim === current ? [] : [DIM_LABELS()[p.dim]];
      current = p.dim;
      return [...title, p.text];
    })
    .join('\n');
}

/**
 * La lista original con lo que ya se corrigió: sin los renglones que no se entendían y con lo
 * corregido al final. Así, volver al texto y leerlo otra vez no pierde esos lugares.
 */
export function correctedText(text, pending, leftover, dim) {
  const lines = text.split(/\r\n|\r|\n/);
  for (const p of pending) {
    const at = lines.findIndex((line) => line.trim() === p.text.trim());
    if (at >= 0) lines.splice(at, 1);
  }
  if (!leftover.trim()) return lines.join('\n');
  return [...lines, DIM_LABELS()[dim], leftover].join('\n'); // con su título: antes puede haber quedado otra dimensión
}

/** Lo mismo, contado para el resumen de arriba: se ve sin bajar hasta el final de la lista. */
export function pendingSummary(pending) {
  const over = pending.filter((p) => p.why === 'limit').length;
  const unread = pending.length - over;
  return [
    unread && tn(unread, '{n} renglón no se entendió: está al final.', '{n} renglones no se entendieron: están al final.'),
    over && tn(over, '{n} lugar no cupo: está al final.', '{n} lugares no cupieron: están al final.'),
  ].filter(Boolean).join(' ');
}

/** Por qué quedaron renglones fuera. */
export function pendingReason(pending) {
  const over = pending.filter((p) => p.why === 'limit').length;
  if (!over) return t('Escribe cada lugar en su renglón, con dos o tres números, y toca «Leer otra vez».');
  return tn(over, 'Se pueden agregar {max} lugares a la vez y quedó {n} fuera: guarda estos y sigue con ese.', 'Se pueden agregar {max} lugares a la vez y quedaron {n} fuera: guarda estos y sigue con esos.', { max: MARKER_BATCH_MAX });
}

const DOUBTS = {
  thousands: () => t('El punto o la coma se leyó como separador de miles. Revisa X, Y y Z.'),
  name: () => t('No está claro si el primer número es del nombre o es la X. Revísalo.'),
};

/**
 * Revisa cada renglón contra los marcadores que ya hay y contra los de arriba.
 * @param {PasteRow[]} rows
 * @param {{ name: string, dim: string, x: number, z: number }[]} markers  los del mundo
 * @returns {{ id: string, included: boolean, fallbackName: string, errors: { x: string|null, y: string|null, z: string|null },
 *   bad: boolean, warning: string|null, input: object|null }[]}  input: lo que se guarda
 */
export function reviewRows(rows, markers) {
  const saved = new Map(markers.map((m) => [`${m.dim}|${m.x}|${m.z}`, m.name]));
  const listed = new Map();
  let nameless = 0;
  return rows.map((row) => {
    const [x, y, z] = [row.x, row.y, row.z].map(readCoordinate);
    const errors = {
      x: coordinateProblem(x.problem),
      y: y.problem === 'empty' ? null : coordinateProblem(y.problem),
      z: coordinateProblem(z.problem),
    };
    const bad = Boolean(errors.x || errors.y || errors.z);
    if (!row.name.trim()) nameless += 1;
    const fallbackName = t('Lugar {n}', { n: Math.max(1, nameless) });
    const name = row.name.trim() || fallbackName;

    const key = bad ? null : `${row.dim}|${x.value}|${z.value}`;
    const here = key && saved.get(key);
    const above = key && listed.get(key);
    const repeated = here !== undefined && here !== null ? t('Ya tienes “{name}” en este lugar.', { name: here }) : above ? t('Está en el mismo lugar que “{name}”, de esta lista.', { name: above }) : null;
    const included = row.choice ?? !repeated;
    if (key && included && !above) listed.set(key, name);

    let warning = repeated;
    if (!warning && !bad && heightOutside(row.dim, y.value)) warning = t('En esa dimensión no existe la altura {y}. Revisa el orden de X, Y y Z.', { y: y.value });
    if (!warning && row.doubt && row.read === coordsOf(row)) warning = DOUBTS[row.doubt]();
    return {
      id: row.id,
      included,
      fallbackName,
      errors,
      bad,
      warning,
      input: bad ? null : { dim: row.dim, category: row.category, name, x: x.value, y: y.value, z: z.value, note: row.note },
    };
  });
}

/** Lo que se avisa al guardar. `left`: renglones que quedaron sin entender. */
export function pastedNotice(count, left) {
  const saved = tn(count, 'Se guardó {n} marcador.', 'Se guardaron {n} marcadores.');
  return left ? `${saved} ${tn(left, 'Quedó {n} renglón sin leer.', 'Quedaron {n} renglones sin leer.')}` : saved;
}

export const pastedUndoneNotice = (count) => tn(count, 'Se quitó {n} marcador.', 'Se quitaron {n} marcadores.');

/** Lo que alguien pega en un buscador es una lista si trae más de un renglón y al menos dos lugares. */
export function isPlaceList(text) {
  if (!/\S[\r\n]+\s*\S/.test(text) || text.length > PASTE_MAX) return false;
  return readPlaceList(text, { max: 2 }).places.length > 1;
}

/** Para el campo de un buscador (onPaste): si es una lista, la abre en vez de pegarla en un solo renglón. */
export function pasteListHandler(open) {
  return (event) => {
    const text = event.clipboardData?.getData('text') ?? '';
    if (!isPlaceList(text)) return;
    event.preventDefault();
    open(text);
  };
}

/** Lo que quedó sin entender en cada mundo, mientras la app esté abierta. @type {Map<string, string>} */
const leftovers = new Map();
export const leftoverOf = (worldId) => leftovers.get(worldId) ?? '';
export function rememberLeftover(worldId, text) {
  if (text.trim()) leftovers.set(worldId, text);
  else leftovers.delete(worldId);
}
