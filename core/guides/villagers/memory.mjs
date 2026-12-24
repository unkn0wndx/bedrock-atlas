// Lo que se recuerda de la guía de aldeanos en cada mundo: la vista abierta, lo que buscas, lo
// que te sobra, el oficio y lo que ya palomeaste.

import { CURE_NEEDS, jobNeeds } from './how-to.mjs';
import { JOBS, WANDERING_TRADER, jobInfo } from './jobs.mjs';
import { isSpare, isWant } from './search.mjs';
import { perLanguage } from '../../i18n/index.mjs';

export const VIEWS = Object.freeze(['want', 'have', 'jobs', 'how']);

/** Llave de algo que se palomea: "librarian/bookshelf", "cure/golden_apple". */
export const needId = (list, item) => `${list}/${item}`;

const NEED_IDS = perLanguage(() => new Set([
  ...JOBS().flatMap((j) => jobNeeds(j.id).map((n) => needId(j.id, n.item))),
  ...CURE_NEEDS().map((n) => needId('cure', n.item)),
]));

const strings = (v, ok) => (Array.isArray(v) ? [...new Set(v.filter((s) => typeof s === 'string' && ok(s)))] : []);

/** El comerciante errante también se puede ver en "Por oficio". */
export const isSeller = (id) => id === WANDERING_TRADER().id || jobInfo(id) !== null;

/**
 * Lo guardado, sin lo que ya no existe o está dañado.
 * @param {unknown} saved
 */
export function cleanVillagers(saved) {
  const s = saved && typeof saved === 'object' ? saved : {};
  return {
    view: VIEWS.includes(s.view) ? s.view : 'want',
    want: isWant(s.want) ? s.want : null,
    have: strings(s.have, isSpare),
    job: isSeller(s.job) ? s.job : null,
    done: strings(s.done, (id) => NEED_IDS().has(id)),
  };
}

/**
 * Con lo que se abre la guía: `{ want }` (algo que se busca), `{ job }` (el oficio en inglés) o
 * `{ view }` (una de VIEWS).
 * Lo que no se conoce se ignora.
 */
export function openWith(state, params) {
  if (isWant(params?.want)) return { ...state, view: 'want', want: params.want };
  if (isSeller(params?.job)) return { ...state, view: 'jobs', job: params.job };
  if (VIEWS.includes(params?.view)) return { ...state, view: params.view };
  return state;
}

/** Pone o quita un id de una lista. */
export const toggled = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
