// i18n: archivo sin textos
// Lee una lista de lugares pegada de una libreta o de las notas del teléfono, uno por renglón:
// "Base 120 64 -340", "• Portal (Nether): 15, -42", "x=120 z=-340 Granja". Función pura; las
// coordenadas las termina de leer parseCoords (coords.mjs). Las reglas, en docs/tools.md.
//
// Nunca descarta nada en silencio: lo que no se entiende sale en `pending`, y lo que se pudo leer
// de otra forma lleva `doubt`.

import { foldText } from '../guides/search-text.mjs';
import { parseCoords } from './coords.mjs';

/**
 * @typedef {'overworld'|'nether'|'end'} Dim
 * @typedef {'thousands'|'height'|'name'} Doubt
 *   thousands: "1.240" se tomó como 1240; height: esa Y no existe en su dimensión; name: un número junto
 *   al nombre pudo ser parte de él ("Aldea 2 120 -340")
 * @typedef {{ source: string, name: string, note: string|null, x: number, y: number|null, z: number, dim: Dim,
 *   category: 'base'|'storage'|'portal'|'farm'|'other', doubt: Doubt|null }} ListedPlace
 * @typedef {{ text: string, dim: Dim, why: 'no-coords'|'unclear'|'limit' }} PendingLine
 */

const MAX_LINE = 500;
const NAME_MAX = 100;

/** Alturas donde se puede estar. Fuera de aquí la Y se guarda igual, pero se pide revisarla. */
const HEIGHTS = { overworld: [-64, 320], nether: [0, 256], end: [0, 256] };

/** true si esa altura no existe en esa dimensión. */
export const heightOutside = (dim, y) => y !== null && (y < HEIGHTS[dim][0] || y > HEIGHTS[dim][1]);

/** Como se le dice a cada dimensión en los cuatro idiomas de la app (sin acentos). */
const DIM_WORDS = new Map([
  ...['overworld', 'superficie', 'surface', 'mundo normal', 'normal world', 'monde normal', 'mundo superior'].map((w) => [w, 'overworld']),
  ...['nether', 'inframundo', 'infierno', 'inferno', 'enfer'].map((w) => [w, 'nether']),
  ...['end'].map((w) => [w, 'end']),
]);
/** Solo como título de una sección: en medio de un renglón son palabras comunes. */
const END_TITLES = new Set(['fin', 'fim']);
/** Lo que acompaña a la dimensión en un título: "Coordenadas del Nether", "In the End". */
const FILLER = new Set('coordenadas coords coord coordinates coordonnees dimension dim en el la in the del de do du of le l o no na dans d a'.split(' '));

const PORTAL = /\b(portal|portais|portail|portails)/;
const GOES_TO = /\b(al|ao|au|to|to the|hacia|hacia el|para|para o|vers|vers le|pour le) nether\b/;
const IN_END = /\b(en el|in the|at the|del|do|no|dans l|de l) end\b|\bend (city|cities|ship)\b/;

const CATEGORIES = /** @type {const} */ ([
  ['portal', PORTAL],
  ['farm', /\b(granja|farm|ferme|fazenda|huerto|cultivo|horta|plantacao)/],
  ['storage', /\b(almacen|cofre|bodega|deposito|storage|chest|coffre|entrepot|stockage|bau|armazem)/],
  ['base', /\b(base|casa|hogar|refugio|home|house|maison|abri)\b/],
]);

const wordsOf = (text) => foldText(text).replace(/[^a-z0-9]+/g, ' ').trim();

/** La dimensión, si el texto solo dice eso ("== NETHER ==", "En el End"); si no, null. */
function onlyDim(text, asTitle = false) {
  const words = wordsOf(text);
  if (DIM_WORDS.has(words)) return DIM_WORDS.get(words);
  const core = words.split(' ').filter((w) => !FILLER.has(w)).join(' ');
  return DIM_WORDS.get(core) ?? (asTitle && END_TITLES.has(core) ? 'end' : null);
}

/** La dimensión que deja ver un nombre ("Fortaleza del Nether"). Un portal puede estar de los dos lados: no dice nada. */
function dimInName(name) {
  const words = wordsOf(name);
  if (PORTAL.test(words)) return null;
  if (/\bnether\b/.test(words) && !GOES_TO.test(words)) return 'nether';
  return IN_END.test(words) ? 'end' : null;
}

function categoryOf(name) {
  const words = wordsOf(name);
  return CATEGORIES.find(([, re]) => re.test(words))?.[0] ?? 'other';
}

/** Los guiones y espacios raros que se cuelan al copiar, como los del teclado. */
const plain = (line) =>
  line
    .replace(/[\u2010-\u2014\u2212\ufe63\uff0d]/g, '-')
    // "1 240" con el espacio que no se parte es un solo número, como lo escribe el francés.
    .replace(/(?<![\d.,])(\d{1,3})((?:[\u00a0\u202f\u2009]\d{3})+)(?!\d)/g, (whole) => whole.replace(/\D/g, ''))
    .replace(/[\u00a0\u202f\u2009\t]/g, (c) => (c === '\t' ? ' | ' : ' '))
    .replace(/[\u200b-\u200f\ufeff]/g, '');

const BULLET = /^\s*(?:(?:[-*+•·●○▪►▶☐☑✓✔>]|\[[ xX]?\])\s+)+/;
const ENUMERATED = /^\s*#?\(?\d{1,3}(?:[.)]\s*|\s*[-:]\s+)(?=\p{L})|^\s*\(?\d{1,3}[.)]\s+(?=[-+]?\d+\D+\d)/u;

// --- Números -------------------------------------------------------------------------------

const NUMBER = /^[-+]?\d+(?:\.\d+)?$/;
const LABEL_FIRST = /(?<![\p{L}\d])([xyz])\s*[:=]?\s*([-+]?\s?\d[\d.,]*|~)/giu;
const LABEL_LAST = /(?<![\p{L}\d.,])([-+]?\d[\d.,]*)\s*([xyz])(?![\p{L}\d])/giu;
/** Números seguidos, separados por espacios, comas, barras… Un guion solo cuenta pegado a su número. */
const RUN = /(?<![\p{L}\d]|\d[.,])[-+]?\d(?:[\d.,;/|·()~\s]|[-+](?=\d))*(?![\p{L}\d])/gu;
const DATE = /(?<![\d.,/-])(?:(?:[12]?\d|3[01]|0\d)([/.-])(?:[12]?\d|3[01]|0\d)\1(?:20\d\d|\d\d)|20\d\d([/.-])\d{1,2}\2\d{1,2})(?![\d.,/-]\d|\d)/g;

const COMMA_THOUSANDS = /(?<![\d.,])\d{1,3}(?:,\d{3})+(?![\d]|,\d)/g;
const DOT_THOUSANDS = /(?<![\d.,])\d{1,3}(?:\.\d{3})+(?![\d.])/g;

/** Los números de un tramo, como texto para parseCoords. `alone`: es un solo número; `dots`: alguno venía como "1.240". */
function numbersIn(span, alone = false) {
  // Sin nada más que las separe, las comas separan coordenadas y no miles (coords.mjs).
  let text = !alone && /^[-+\d.,]+$/.test(span.trim()) ? span : span.replace(COMMA_THOUSANDS, (n) => n.replaceAll(',', ''));
  let dots = false;
  // "120.537 64.00000 -340.224" son decimales: ahí hay uno que no puede ser de miles.
  if (!/\.(?:\d{1,2}|\d{4,})(?!\d)/.test(text)) {
    text = text.replace(DOT_THOUSANDS, (n) => {
      dots = true;
      return n.replaceAll('.', '');
    });
  }
  return { numbers: text.replace(/~/g, ' ~ ').split(/[\s,;/|·()]+/).filter(Boolean), dots };
}

/**
 * Los tramos con X y Z de un renglón: { at, end, numbers, dots, labeled }. Una fecha solo se toma
 * como coordenadas si no hay otras ("Base 10/12/24") y no trae el año completo.
 */
function findRuns(line) {
  const noDates = runsIn(line.replace(DATE, (d) => 'd'.repeat(d.length)));
  return noDates.length ? noDates : runsIn(line.replace(DATE, (d) => (/20\d\d/.test(d) ? 'd'.repeat(d.length) : d)));
}

function runsIn(line) {
  for (const [pattern, axisAt, valueAt] of [[LABEL_FIRST, 1, 2], [LABEL_LAST, 2, 1]]) {
    const groups = [];
    for (const m of line.matchAll(pattern)) {
      const last = groups.at(-1);
      const axis = m[axisAt].toLowerCase();
      const item = { axis, value: m[valueAt].replace(/\s/g, '').replace(/[.,]+$/, ''), at: m.index, end: m.index + m[0].replace(/[.,]+$/, '').length };
      if (last && !last.some((i) => i.axis === axis) && /^[\s,.;/|·()]*$/.test(line.slice(last.at(-1).end, item.at))) last.push(item);
      else groups.push([item]);
    }
    const runs = groups
      .map((g) => ({ g, of: (axis) => g.find((i) => i.axis === axis)?.value }))
      .filter(({ of }) => of('x') && of('z'))
      .map(({ g, of }) => {
        const read = [of('x'), of('y') ?? '~', of('z')].map((v) => (v === '~' ? { numbers: ['~'], dots: false } : numbersIn(v, true)));
        return { at: g[0].at, end: g.at(-1).end, numbers: read.flatMap((r) => r.numbers), dots: read.some((r) => r.dots), labeled: true };
      });
    if (runs.length) return runs;
  }
  const runs = [];
  for (const m of line.matchAll(RUN)) {
    const body = m[0].replace(/[\s,;/|·(~.]+$/, '');
    const { numbers, dots } = numbersIn(body);
    // "120 64 -340b": el número que sigue quedó pegado a una letra, así que falta uno.
    const cut = numbers.length < 3 && /^[-+]?\d/.test(line.slice(m.index + m[0].length));
    if (numbers.length >= 2) runs.push({ at: m.index, end: m.index + body.length, numbers, dots, labeled: false, cut });
  }
  return runs;
}

// --- Nombres -------------------------------------------------------------------------------

const EDGE_START = /^[\s:;,.|=@>→·/)\]}*_`"“”'«»-]+/;
const EDGE_END = /[\s:;,|=@>→·/([{*_`"“”'«»-]+$/;
/** Lo que se escribe entre el nombre y los números. */
const CONNECTOR = /(?:^|\s)(?:coords?|coordenadas|coordinates|coordonn[ée]es|pos|posici[óo]n|position|posi[çc][ãa]o|ubicaci[óo]n|est[áa]|en|at|em|à|is)\.?$/iu;

function trimName(text) {
  let name = text;
  for (let before = null; before !== name; ) {
    before = name;
    name = name.replace(EDGE_START, '').replace(EDGE_END, '');
  }
  // Un paréntesis que abre el nombre se queda con el suyo: "Casa (vieja)".
  const open = (name.match(/\(/g) ?? []).length - (text.slice(0, text.indexOf(name) + name.length + 1).match(/\)/g) ?? []).length;
  return open > 0 && text.includes(`${name})`) ? `${name})` : name;
}

function nameBefore(text) {
  let name = trimName(text);
  while (CONNECTOR.test(name)) name = trimName(name.replace(CONNECTOR, ''));
  return name;
}

/** Quita del texto la dimensión que va aparte ("Fortaleza (Nether)", "Base, Overworld"). */
function takeDim(text) {
  let dim = null;
  const rest = text
    .replace(/[([{]([^()[\]{}]*)[)\]}]/g, (whole, inside) => {
      const found = onlyDim(inside);
      dim ??= found;
      return found ? ' ' : whole;
    })
    .split(/(\s*[|;,:]\s*|\s+[-/]\s+)/)
    .map((piece, i, all) => {
      if (i % 2) return piece;
      const found = piece.trim() && onlyDim(piece);
      if (!found) return piece;
      dim ??= found;
      if (all[i + 1]) all[i + 1] = ' ';
      return '';
    })
    .join('');
  return { dim, rest };
}

// --- Un renglón ----------------------------------------------------------------------------

/**
 * @returns {{ kind: 'text' }|{ kind: 'unclear' }|{ kind: 'places', places: object[] }}
 */
function readLine(source) {
  if (source.length > MAX_LINE) return { kind: 'unclear' };
  const line = plain(source).replace(BULLET, '').replace(ENUMERATED, '');
  const runs = findRuns(line);
  if (!runs.length) return { kind: 'text' };
  if (runs.length > 1) {
    // Dos lugares en un renglón: solo si está claro dónde termina uno y empieza el otro.
    const parts = line.split(/\s*(?:;|\||→|->|=>)\s*|\s+\/\s+/).filter((p) => p.trim());
    const read = parts.length > 1 ? parts.map((p) => (findRuns(p).length === 1 ? readRun(p, findRuns(p)[0]) : null)) : [null];
    if (read.some((r) => !r)) return { kind: 'unclear' };
    return { kind: 'places', places: read.map((r) => ({ ...r, name: r.name || read[0].name })) };
  }
  const place = readRun(line, runs[0]);
  return place ? { kind: 'places', places: [place] } : { kind: 'unclear' };
}

function readRun(line, run) {
  if (run.cut) return null;
  let before = line.slice(0, run.at);
  let after = line.slice(run.end);
  let { numbers } = run;
  let doubt = run.dots ? 'thousands' : null;
  /** El otro modo de leerlo, si el primer número es del nombre: "Aldea 2 120 -340". */
  let other = null;
  if (!run.labeled) {
    const glued = /\p{L}\s+$/u.test(before) && /^\d{1,2}$/.test(numbers[0]);
    const numbered = /[#º°]\s*$/.test(before); // "Base #2 120 -340"
    const body = line.slice(run.at, run.end);
    if (numbers.length === 4) {
      if (/\p{L}/u.test(before)) {
        // "Base 1,240,64,-340" también puede ser 1240.
        if (/^\d{1,3},\d{3},/.test(body)) doubt = 'thousands';
        before += numbers[0];
        numbers = numbers.slice(1);
      } else if (/^\s*\p{L}/u.test(after)) {
        after = `${numbers[3]}${after}`;
        numbers = numbers.slice(0, 3);
      } else return null;
    } else if (numbers.length === 3 && numbered) {
      before += numbers[0];
      numbers = numbers.slice(1);
    } else if (numbers.length === 3 && glued && numbers[1] !== '~') {
      other = { name: `${before}${numbers[0]}`, numbers: numbers.slice(1) };
    }
  }
  const coords = coordsFrom(numbers);
  if (!coords) return null;
  const head = takeDim(before);
  const tail = takeDim(after);
  const first = nameBefore(head.rest);
  const second = trimName(tail.rest);
  const alternative = other && coordsFrom(other.numbers);
  return {
    name: first || second,
    note: first && second ? second : null,
    ...coords,
    dim: head.dim ?? tail.dim ?? dimInName(`${first} ${second}`),
    doubt,
    other: alternative ? { ...alternative, name: nameBefore(takeDim(other.name).rest) } : null,
  };
}

function coordsFrom(numbers) {
  if (numbers.length !== 2 && numbers.length !== 3) return null;
  if (!numbers.every((n, i) => NUMBER.test(n) || (n === '~' && numbers.length === 3 && i === 1))) return null;
  return parseCoords(numbers.join(' '));
}

// --- La lista ------------------------------------------------------------------------------

/**
 * @param {string} text
 * @param {{ dim?: Dim, max?: number }} [options]  dim: la de lo que no dice otra; max: cuántos lugares como mucho
 * @returns {{ places: ListedPlace[], pending: PendingLine[] }}
 */
export function readPlaceList(text, { dim = 'overworld', max = Infinity } = {}) {
  /** @type {any[]} */
  const places = [];
  /** @type {PendingLine[]} */
  const pending = [];
  let section = dim;
  /** Un renglón sin números puede ser el nombre de lo que sigue: { text, used }. */
  let title = null;
  const dropTitle = () => {
    if (title && !title.used) pending.push({ text: title.text, dim: title.dim, why: 'no-coords' });
    title = null;
  };

  for (const raw of String(text ?? '').split(/\r\n|\r|\n/)) {
    const source = raw.trim();
    if (!/[\p{L}\d]/u.test(source)) {
      if (title?.used) title = null; // un renglón en blanco cierra el grupo
      continue;
    }
    if (places.length >= max) {
      dropTitle();
      pending.push({ text: source, dim: section, why: 'limit' });
      continue;
    }
    const read = readLine(source);
    if (read.kind === 'text') {
      dropTitle();
      const found = onlyDim(source, true);
      if (found) section = found;
      else title = { text: source, dim: section, used: 0 };
      continue;
    }
    if (read.kind === 'unclear' || places.length + read.places.length > max) {
      dropTitle();
      pending.push({ text: source, dim: section, why: read.kind === 'unclear' ? 'unclear' : 'limit' });
      continue;
    }
    for (const place of read.places) {
      let { name } = place;
      if (name) dropTitle();
      else if (title) {
        title.used += 1;
        name = trimName(plain(title.text).replace(BULLET, ''));
        if (title.used > 1) name += ` ${title.used}`;
      }
      places.push({ ...place, name, dim: place.dim ?? dimInName(name) ?? section, source });
    }
  }
  dropTitle();

  // "Aldea 2 120 -340": si los demás renglones traen dos números, el 2 es del nombre; si traen tres,
  // es la X. Con los dos revueltos o casi nada con qué comparar, se pide revisarlo.
  const clear = places.filter((p) => !p.other);
  const pairs = clear.length > 0 && clear.every((p) => p.y === null);
  const sure = clear.every((p) => p.y !== null) ? clear.length > 0 : pairs && clear.length > 1;
  return {
    places: places.map(({ other, ...p }) => {
      const isName = other && (pairs || heightOutside(p.dim, p.y));
      const chosen = isName ? { ...p, ...other } : p;
      const doubt = chosen.doubt ?? (heightOutside(p.dim, chosen.y) ? 'height' : other && !sure && (isName || /^\d$/.test(String(p.x))) ? 'name' : null);
      const long = chosen.name.length > NAME_MAX;
      return {
        source: p.source,
        name: long ? chosen.name.slice(0, NAME_MAX).trim() : chosen.name,
        note: long ? [chosen.name, chosen.note].filter(Boolean).join('\n') : chosen.note,
        x: chosen.x,
        y: chosen.y,
        z: chosen.z,
        dim: chosen.dim,
        category: categoryOf(chosen.name),
        doubt,
      };
    }),
    pending,
  };
}
