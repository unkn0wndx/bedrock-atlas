// Compila el motor (C) a WebAssembly con Emscripten.
//
// Uso: npm run build:engine
// Requiere `emcc` en el PATH. En Windows, antes de correrlo:
//   & "$env:USERPROFILE\emsdk\emsdk_env.ps1"
// Ver docs/engine-update.md para instalar Emscripten.

import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const vendor = join(here, 'vendor', 'cubiomes-bedrock');
const out = join(here, 'dist');
mkdirSync(out, { recursive: true });

const sources = [
  join(here, 'src', 'bridge.c'),
  ...readdirSync(vendor)
    .filter((f) => f.endsWith('.c'))
    .map((f) => join(vendor, f)),
];

const exported = [
  ...readFileSync(join(here, 'src', 'bridge.c'), 'utf8').matchAll(/^API [^(]*?\b(eng_\w+)\(/gm),
].map((m) => '_' + m[1]);

const args = [
  ...sources,
  '-I', vendor,
  '-O3',
  '-fwrapv', // el motor imita el desbordamiento de enteros de Java
  // El motor usa INT_MIN sin incluir limits.h (con gcc llega por otro lado).
  // Se fuerza aquí para no tocar el código de vendor/.
  '-include', 'limits.h',
  '-Wno-unused-function',
  '-sMODULARIZE=1',
  '-sEXPORT_ES6=1',
  '-sEXPORT_NAME=createEngineModule',
  '-sENVIRONMENT=node,web,worker',
  '-sALLOW_MEMORY_GROWTH=1',
  '-sSTACK_SIZE=1048576',
  `-sEXPORTED_FUNCTIONS=${[...exported, '_malloc', '_free'].join(',')}`,
  '-sEXPORTED_RUNTIME_METHODS=UTF8ToString,stringToNewUTF8,HEAP32,HEAPF32,HEAPU8',
  '-o', join(out, 'cubiomes.mjs'),
];

// En Windows, según la versión de Emscripten, emcc es .exe o .bat: el shell lo resuelve.
const isWin = process.platform === 'win32';
const quote = (a) => (isWin && /[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
console.log(`Compilando ${sources.length} archivos, ${exported.length} funciones exportadas…`);
execFileSync('emcc', isWin ? args.map(quote) : args, { stdio: 'inherit', shell: isWin });
console.log(`Listo: ${join(out, 'cubiomes.mjs')} y cubiomes.wasm`);
