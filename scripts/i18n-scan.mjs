// Lee el código y encuentra los textos que ve el usuario: los que ya pasan por t() o tn() y los
// que se quedaron fuera (ADR 0021). Lo usan `npm run i18n` y core/i18n/coverage.test.mjs.

import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSync } from 'vite';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));

const FOLDERS = ['core', 'platform', 'ui/src', 'app/electron', 'app/mobile', 'app/web'];
/** Lo que no ve quien usa la app: pruebas, desarrollo, compilación y los datos de ejemplo. */
const SKIP = [/\.test\.mjs$/, /\.test-helper\.mjs$/, /^core\/i18n\//, /^ui\/src\/map\/dev\//, /^ui\/src\/api\/mock\.js$/, /render-preview\.mjs$/, /^app\/mobile\/(android|vite\.config)\.mjs$/, /^platform\/mobile\/sqlite-patch\.mjs$/, /^app\/web\/(serve|sw|vite\.config)\.m?js$/, /^app\/electron\/dev\.mjs$/];

/** Las funciones que reciben un texto, y en qué argumentos: desde, hasta. */
const TEXT_CALLS = { t: [0, 1], tRich: [0, 1], tn: [1, 3], tnRich: [1, 3] };

export function sourceFiles() {
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.(mjs|js|jsx|cjs)$/.test(entry.name)) out.push(relative(ROOT, path).split(sep).join('/'));
    }
  };
  for (const folder of FOLDERS) walk(join(ROOT, folder));
  return out.filter((file) => !SKIP.some((re) => re.test(file))).sort();
}

const CODE_PROPS = /^(className|class|style|id|key|role|type|name|href|src|htmlFor|d|viewBox|fill|stroke|transform|rel|target|method|lang|icon|aria-(labelledby|describedby|controls|hidden|live|haspopup|expanded|current|pressed|selected|invalid|autocomplete)|data-.*|autoComplete|inputMode|enterKeyHint)$/;
const TEXT_PROPS = /^(aria-label|title|placeholder|alt|label|aria-valuetext|aria-roledescription)$/;
/** En los datos (fichas, guías, listas), estas llaves siempre llevan texto, aunque no parezca una frase. */
const TEXT_KEYS = /^(where|words|label|title|short|summary|text|note|hint|help|detail|description|placeholder|notice)$/;
const BRANDS = /^(Bedrock Atlas|Bedrock|Minecraft|Xbox|PlayStation|Nintendo Switch|PC|OneDrive|Google Drive|Dropbox|iCloud Drive|Google|Windows|Android|Mojang|Chunkbase|GitHub|Nether|End|Spawn|X|Y|Z)$/;
const KEYS = /^(Escape|Enter|Tab|Backspace|Delete|Home|End|PageUp|PageDown|Shift|Control|Alt|Meta|Arrow\w+|Space\w*|Key[A-Z]|Digit\d|Error|Object|Array|String|Number|GET|POST|PUT|DELETE|PATCH|Bearer|Authorization)$/;
const SPANISH = /[áéíóúñ¿¡«»]|(^|[^\p{L}])(de|del|la|el|los|las|un|una|que|no|se|con|por|para|en|tu|tus|su|sin|más|al|es|hay|ya|y|o|a|lo|esta|este|desde|hasta|cada|otro|otra|hace|entre|sobre|bloques)([^\p{L}]|$)/iu;

/** ¿Parece un texto que ve el usuario? Se equivoca a veces: lo que no lo es lleva `// i18n: no se ve`. */
export function looksVisible(text) {
  const s = text.trim();
  if (!/\p{L}{2}/u.test(s) || BRANDS.test(s) || KEYS.test(s)) return false;
  if (/^(SELECT|INSERT|UPDATE|DELETE|CREATE|DROP|PRAGMA|BEGIN|COMMIT|ROLLBACK|ALTER|SAVEPOINT|RELEASE|WITH|ATTACH|DETACH|VACUUM)\b/.test(s)) return false;
  if (/^(https?|file|app|data|blob|content|node):/.test(s) || /^[./#@]/.test(s)) return false;
  // Los colores de un dibujo: 'FEE489 CBE6ED …'.
  if (/^[0-9A-F]{6}( [0-9A-F]{6})*$/.test(s)) return false;
  // Dibujos SVG, selectores CSS, firmas de métodos y columnas de la base.
  if (/^M[\d\s.,a-zA-Z-]+$/.test(s) && /\d/.test(s) && !/[a-z]{3}/.test(s)) return false;
  if (/^(a|button|input)[,[]/.test(s) || /^\(.*\) => /.test(s) || /\b[a-z]+_[a-z_]+, /.test(s) || /^\(\?:/.test(s)) return false;
  if (/[áéíóúñ¿¡«»]/i.test(s)) return true;
  if (/\s/.test(s)) return SPANISH.test(s) || /^\p{Lu}\p{Ll}+\s/u.test(s);
  return /^\p{Lu}\p{Ll}+[….:,]?$/u.test(s);
}

export function parse(file, code) {
  const result = parseSync(file, code, { lang: file.endsWith('x') ? 'jsx' : 'js', sourceType: file.endsWith('.cjs') ? 'commonjs' : 'module' });
  if (result.errors.length) throw new Error(`${file}: ${result.errors[0].message}`);
  return result;
}

const isNode = (v) => v && typeof v === 'object' && typeof v.type === 'string';

/** Recorre el árbol; `visit` recibe el nodo y sus padres, del más cercano al más lejano. */
export function walkTree(node, visit, parents = []) {
  if (visit(node, parents) === false) return;
  const next = [node, ...parents];
  for (const [key, value] of Object.entries(node)) {
    if (key === 'type' || key === 'start' || key === 'end') continue;
    if (Array.isArray(value)) for (const v of value) isNode(v) && walkTree(v, visit, next);
    else if (isNode(value)) walkTree(value, visit, next);
  }
}

const isFunction = (n) => n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression';
export const calleeName = (n) => (n.type === 'CallExpression' && n.callee.type === 'Identifier' ? n.callee.name : null);

/** El texto fijo de un nodo ('…' o `…` sin datos), o null. */
export const literalOf = (n) => (n.type === 'Literal' && typeof n.value === 'string' ? n.value : n.type === 'TemplateLiteral' && !n.expressions.length ? n.quasis[0].value.cooked : null);

/** ¿Este texto está en un lugar que nunca se muestra? (imports, llaves, comparaciones, consola, clases…) */
export function isCodePlace(node, parents) {
  const [parent, grand] = parents;
  if (!parent) return true;
  if (/^(Import|Export)\w*/.test(parent.type) && parent.source === node) return true;
  if (parent.type === 'ImportExpression' || parent.type === 'ExpressionStatement') return true;
  if (parent.type === 'Property' && (parent.key === node || (!parent.computed && CODE_PROPS.test(parent.key.name ?? parent.key.value ?? '')))) return true;
  if (parent.type === 'MemberExpression' && parent.property === node) return true;
  if (parent.type === 'BinaryExpression' && /^(===|!==|==|!=|in)$/.test(parent.operator)) return true;
  if (parent.type === 'SwitchCase' && parent.test === node) return true;
  if (parent.type === 'TaggedTemplateExpression') return true;
  if (parent.type === 'CallExpression' && parent.callee.type === 'Identifier' && /^(q|require|matchMedia)$/.test(parent.callee.name)) return true;
  if (parents.some((p) => p.type === 'CallExpression' && p.callee.type === 'MemberExpression' && /^(console|log|logger)$/.test(p.callee.object.name))) return true;
  const attribute = parent.type === 'JSXAttribute' ? parent : parents.find((p) => p.type === 'JSXAttribute' || p.type === 'JSXElement' || isFunction(p));
  if (attribute?.type === 'JSXAttribute') return !TEXT_PROPS.test(attributeName(attribute)) && CODE_PROPS.test(attributeName(attribute));
  return grand?.type === 'CallExpression' && calleeName(grand) === 'q';
}

const attributeName = (a) => (a.name.type === 'JSXNamespacedName' ? `${a.name.namespace.name}:${a.name.name.name}` : a.name.name);

export const lineOf = (code, at) => code.slice(0, at).split('\n').length;

/** En la misma línea o en la de arriba: `// i18n: no se ve`, el texto es para el código, o `// i18n: no se traduce`, es un nombre que va igual en todos los idiomas. */
function ignored(lines, line) {
  return /i18n: no se (ve|traduce)/.test(lines[line - 1] ?? '') || /^\s*(\/\/|\{?\/\*).*i18n: no se (ve|traduce)/.test(lines[line - 2] ?? '');
}

/**
 * @param {string} file
 * @param {string} code
 * @returns {{ keys: { key: string, line: number }[], problems: { line: number, message: string }[], loose: { node: any, parents: any[], line: number, text: string }[] }}
 *   keys: los textos que ya pasan por t(); loose: los que no.
 */
export function scan(file, code) {
  const keys = [];
  const problems = [];
  const loose = [];
  const lines = code.split('\n');
  if (/i18n: archivo sin textos/.test(lines.slice(0, 40).join('\n'))) return { keys, problems, loose };
  walkTree(parse(file, code).program, (node, parents) => {
    const texts = TEXT_CALLS[calleeName(node)];
    if (texts) {
      const line = lineOf(code, node.start);
      if (!parents.some(isFunction)) problems.push({ line, message: 'el texto está en una constante del módulo: envuélvela con perLanguage(() => …)' });
      for (const arg of node.arguments.slice(...texts)) {
        const key = literalOf(arg);
        if (key === null) problems.push({ line, message: 'el texto tiene que ir escrito ahí mismo, no en una variable' });
        else keys.push({ key, line });
      }
      // Los datos pueden llevar otros textos; las llaves, no.
      for (const arg of node.arguments) if (literalOf(arg) === null) walkTree(arg, visitLoose, [node, ...parents]);
      return false;
    }
    return visitLoose(node, parents);
  });

  function visitLoose(node, parents) {
    if (TEXT_CALLS[calleeName(node)] && parents.length && calleeName(node)) {
      const inner = scanCall(node, parents);
      if (inner) return false;
    }
    const line = () => lineOf(code, node.start);
    if (node.type === 'JSXText') {
      const text = node.value.replace(/\s+/g, ' ').trim();
      if (/\p{L}{2}/u.test(text) && !BRANDS.test(text) && !ignored(lines, line())) loose.push({ node, parents, line: line(), text });
      return undefined;
    }
    const text = literalOf(node) ?? (node.type === 'TemplateLiteral' ? node.quasis.map((q) => q.value.cooked).join('{}') : null);
    const parent = parents[0];
    const labelled = parent?.type === 'Property' && parent.value === node && TEXT_KEYS.test(parent.key.name ?? parent.key.value ?? '') && /\p{L}{2}\S*\s+\S*\p{L}{2}/u.test(text ?? '') && !BRANDS.test(text);
    if (text !== null && (labelled || looksVisible(text.replaceAll('{}', ' '))) && !isCodePlace(node, parents) && !ignored(lines, line())) {
      loose.push({ node, parents, line: line(), text });
    }
    return undefined;
  }

  function scanCall(node, parents) {
    const name = calleeName(node);
    const line = lineOf(code, node.start);
    if (!parents.some(isFunction)) problems.push({ line, message: 'el texto está en una constante del módulo: envuélvela con perLanguage(() => …)' });
    for (const arg of node.arguments.slice(...TEXT_CALLS[name])) {
      const key = literalOf(arg);
      if (key === null) problems.push({ line, message: 'el texto tiene que ir escrito ahí mismo, no en una variable' });
      else keys.push({ key, line });
    }
    for (const arg of node.arguments) if (literalOf(arg) === null) walkTree(arg, visitLoose, [node, ...parents]);
    return true;
  }

  return { keys, problems, loose };
}

export function scanAll() {
  return sourceFiles().map((file) => ({ file, ...scan(file, readFileSync(join(ROOT, file), 'utf8')) }));
}
