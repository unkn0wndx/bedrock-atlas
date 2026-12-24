// Regla 1 de AGENTS.md: core/ y engine/ corren igual en la PC, en el navegador y en el teléfono, así que
// no importan Node, Electron ni paquetes, ni nada de las capas de arriba. La interfaz tampoco importa
// a quien le da los datos: habla con window.atlas.

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const slashes = (path) => path.replaceAll('\\', '/');

/** Los archivos de código de una carpeta, sin las pruebas. */
const sources = (folder) =>
  readdirSync(resolve(ROOT, folder), { recursive: true, encoding: 'utf8' })
    .map((file) => `${folder}/${slashes(file)}`)
    .filter((file) => /\.(mjs|js|jsx)$/.test(file) && !/\.(test|test-helper)\.mjs$/.test(file));

/** Lo que importa un archivo: `import … from`, `export … from`, `import '…'`, `import('…')` y `require('…')`. */
function importsOf(code) {
  const text = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const found = [
    ...text.matchAll(/^\s*(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]/gm),
    ...text.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm),
    ...text.matchAll(/\b(?:import|require)\s*\(\s*['"`]([^'"`]+)['"`]/g),
  ];
  return found.map((m) => m[1]);
}

/** Los imports de `files` que no llevan a una de las carpetas permitidas, como "archivo → import". */
function outside(files, allowed) {
  const problems = [];
  for (const file of files) {
    for (const target of importsOf(readFileSync(resolve(ROOT, file), 'utf8'))) {
      const path = target.startsWith('.') ? slashes(relative(ROOT, resolve(ROOT, dirname(file), target))) : target;
      if (!allowed(path, target)) problems.push(`${file} → ${target}`);
    }
  }
  return problems;
}

test('se reconocen todas las formas de importar', () => {
  const code = "import a from 'uno';\nimport {\n  b,\n} from \"dos\";\nexport * from 'tres';\nimport 'cuatro';\nawait import('cinco');\nrequire('seis');\n// import x from 'no'\n/* import('no') */";
  assert.deepEqual(importsOf(code).sort(), ['cinco', 'cuatro', 'dos', 'seis', 'tres', 'uno']);
});

test('core/ y engine/ no importan nada de fuera de ellos', () => {
  const files = [...sources('core'), 'engine/index.mjs'];
  assert.ok(files.length > 50, 'se leyeron los archivos');
  assert.deepEqual(outside(files, (path, target) => target.startsWith('.') && /^(core|engine)\//.test(path)), []);
});

test('la interfaz no importa a la app ni a los servicios de cada plataforma', () => {
  // render-preview.mjs es una herramienta de desarrollo que se corre con Node.
  const files = sources('ui/src').filter((file) => !file.endsWith('/render-preview.mjs'));
  assert.ok(files.length > 100, 'se leyeron los archivos');
  assert.deepEqual(outside(files, (path) => !/^(node:|electron$|platform\/|app\/)/.test(path)), []);
});
