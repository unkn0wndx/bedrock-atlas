// Diccionarios de los textos de la app (ADR 0021).
//
//   npm run i18n                          qué falta, qué sobra y qué texto no pasa por t()
//   npm run i18n -- --fix                 ordena los diccionarios y quita lo que ya no se usa
//   npm run i18n -- --missing en          lo que falta en inglés, como JSON { "texto": "" }
//   npm run i18n -- --merge en datos.json agrega esas traducciones y ordena
//
// Cada idioma está en core/i18n/<idioma>/, partido por zona de la app para poder leerlo.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LANGUAGE_IDS, SOURCE_LANGUAGE } from '../core/i18n/languages.mjs';
import { ROOT, scanAll } from './i18n-scan.mjs';

/** Un texto que sale en varias zonas va en la primera de la lista. */
const AREAS = [
  ['app', 'Armazón, Inicio, Mis mundos, Respaldos y Ajustes', /^ui\/src\/(App\.jsx|main\.jsx|components\/|api\/|screens\/(home\/|dialogs\/|settings\/|[A-Z]\w+\.jsx$)(?<!MapScreen\.jsx)(?<!GuideScreen\.jsx))/],
  ['map', 'Mapa y herramientas', /^ui\/src\/(map\/|screens\/(map\/|tools\/|MapScreen\.jsx))/],
  ['guide', 'La Guía: una ficha por función', /^(core\/guide\/|ui\/src\/screens\/(guide\/|GuideScreen\.jsx))/],
  ['guides', 'Las guías del juego', /^(core\/guides\/|ui\/src\/screens\/guides\/)/],
  ['services', 'Datos, respaldos, sincronización y mensajes del sistema', /./],
];
export const TARGETS = LANGUAGE_IDS.filter((id) => id !== SOURCE_LANGUAGE);

const areaOf = (file) => AREAS.find(([, , where]) => where.test(file))[0];
export const placeholders = (text) => [...text.matchAll(/\{(\w+)\}|<\/?(\w+)>/g)].map((m) => m[0]).sort().join(' ');

/** Los textos de la app: Map texto → { area, places: ['archivo:línea'] }, en el orden del código. */
export function collectKeys(files = scanAll()) {
  const keys = new Map();
  for (const { file, keys: found } of files) {
    for (const { key, line } of found) {
      const entry = keys.get(key) ?? { area: areaOf(file), places: [] };
      if (AREAS.findIndex(([a]) => a === areaOf(file)) < AREAS.findIndex(([a]) => a === entry.area)) entry.area = areaOf(file);
      entry.places.push(`${file}:${line}`);
      keys.set(key, entry);
    }
  }
  return keys;
}

export async function readDictionary(lang) {
  return (await import(pathToFileURL(join(ROOT, 'core', 'i18n', lang, 'index.mjs')).href)).default;
}

/** Lo que está mal en un diccionario: faltan, sobran o cambiaron los {datos}. */
export function dictionaryProblems(keys, dictionary) {
  const missing = [...keys.keys()].filter((key) => !dictionary[key]);
  const unused = Object.keys(dictionary).filter((key) => !keys.has(key));
  const broken = [...keys.keys()].filter((key) => dictionary[key] && placeholders(key) !== placeholders(dictionary[key]));
  return { missing, unused, broken };
}

function writeDictionary(lang, keys, dictionary) {
  const dir = join(ROOT, 'core', 'i18n', lang);
  mkdirSync(dir, { recursive: true });
  for (const [area, title] of AREAS) {
    let body = '';
    let from = '';
    for (const [key, { area: own, places }] of keys) {
      if (own !== area || !dictionary[key]) continue;
      const file = places[0].replace(/:\d+$/, '');
      if (file !== from) body += `${body ? '\n' : ''}  // ${file}\n`;
      from = file;
      body += `  ${JSON.stringify(key)}: ${JSON.stringify(dictionary[key])},\n`;
    }
    writeFileSync(join(dir, `${area}.mjs`), `// ${title}. Lo ordena \`npm run i18n -- --fix\`.\n\nexport default {\n${body}};\n`);
  }
  const names = AREAS.map(([area]) => area);
  writeFileSync(join(dir, 'index.mjs'), `${names.map((n) => `import ${n} from './${n}.mjs';`).join('\n')}\n\nexport default { ${names.map((n) => `...${n}`).join(', ')} };\n`);
}

async function main([command, lang, input]) {
  const files = scanAll();
  const keys = collectKeys(files);
  if (command === '--missing') {
    const { missing } = dictionaryProblems(keys, await readDictionary(lang));
    console.log(JSON.stringify(Object.fromEntries(missing.map((key) => [key, ''])), null, 1));
    return;
  }
  /** Lo recién escrito: Node no vuelve a leer un módulo que ya importó. */
  const written = {};
  if (command === '--merge' || command === '--fix') {
    for (const id of command === '--merge' ? [lang] : TARGETS) {
      const added = command === '--merge' ? JSON.parse(readFileSync(input, 'utf8')) : {};
      const all = { ...(await readDictionary(id)), ...added };
      writeDictionary(id, keys, all);
      written[id] = Object.fromEntries(Object.entries(all).filter(([key]) => keys.has(key)));
    }
  }
  let bad = 0;
  for (const { file, problems, loose } of files) {
    for (const p of problems) console.log(`${file}:${p.line}  ${p.message}`);
    for (const l of loose) console.log(`${file}:${l.line}  no pasa por t(): ${l.text.slice(0, 90)}`);
    bad += problems.length + loose.length;
  }
  console.log(`\n${keys.size} textos.${bad ? ` ${bad} por arreglar en el código.` : ''}`);
  for (const id of TARGETS) {
    const { missing, unused, broken } = dictionaryProblems(keys, written[id] ?? (await readDictionary(id)));
    console.log(`${id}: faltan ${missing.length}, sobran ${unused.length}, con los {datos} cambiados ${broken.length}`);
    for (const key of [...missing.slice(0, 10), ...broken]) console.log(`   ${keys.get(key).places[0]}  ${key.slice(0, 90)}`);
    bad += missing.length + broken.length;
  }
  if (bad) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
