// Revisa lo que se va a publicar (docs/release.md). Lo corre .github/workflows/release.yml:
//
//   node scripts/release-check.mjs app release/win-unpacked     la app ya armada, antes de probarla
//   node scripts/release-check.mjs files <carpeta> <versión>    los archivos que quedaron en el borrador
//
// Sale con 1 si algo falta o no coincide, y lo dice en una línea que GitHub Actions muestra como error.

import { createHash } from 'node:crypto';
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Los fuses de Electron que se cambian en electron-builder.yml, en el orden en que van en el .exe. */
const FUSES = [
  ['RunAsNode', false],
  ['EnableCookieEncryption', null],
  ['EnableNodeOptionsEnvironmentVariable', false],
  ['EnableNodeCliInspectArguments', false],
  ['EnableEmbeddedAsarIntegrityValidation', true],
  ['OnlyLoadAppFromAsar', true],
];
// La marca que Electron deja en su .exe; siguen la versión (1), cuántos hay y uno por byte: '0' o '1'.
const FUSE_MARK = 'dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX';

/** Lo que está mal en los fuses del .exe. */
export function fuseProblems(exe) {
  const at = exe.indexOf(FUSE_MARK);
  if (at < 0) return ['no encontré los fuses de Electron en el .exe'];
  const start = at + FUSE_MARK.length;
  if (exe[start] !== 1) return ['los fuses de Electron cambiaron de formato: revisa scripts/release-check.mjs'];
  return FUSES.flatMap(([name, wanted], i) => {
    if (wanted === null || exe[start + 2 + i] === (wanted ? '1' : '0').charCodeAt(0)) return [];
    return [`el fuse ${name} debería estar ${wanted ? 'prendido' : 'apagado'} (electronFuses en electron-builder.yml)`];
  });
}

/** Lo que está mal en app-update.yml: sin él, la app instalada no puede actualizarse (pasó en v0.2.0 y v0.3.0). */
export function updateConfigProblems(text) {
  const lines = (text ?? '').split(/\r?\n/);
  const missing = ['provider: github', 'owner: unkn0wndx', 'repo: bedrock-atlas'].filter((line) => !lines.includes(line));
  return missing.map((line) => `resources/app-update.yml no dice "${line}": la app instalada no podría actualizarse`);
}

export const setupName = (version) => `Bedrock-Atlas-Setup-${version}.exe`;
export const apkName = (version) => `Bedrock-Atlas-${version}.apk`;

/** Lo que falta o no coincide entre los archivos de una versión. */
export function filesProblems(folder, version) {
  const setup = setupName(version);
  const found = existsSync(folder) ? readdirSync(folder) : [];
  const problems = [setup, `${setup}.blockmap`, 'latest.yml', apkName(version)].filter((name) => !found.includes(name)).map((name) => `falta ${name}`);
  if (!found.includes(setup) || !found.includes('latest.yml')) return problems;

  // latest.yml es lo que lee la app instalada: si no describe este instalador, no se actualiza nadie.
  const latest = readFileSync(join(folder, 'latest.yml'), 'utf8');
  const field = (name) => latest.match(new RegExp(`^${name}: (.+?)\\r?$`, 'm'))?.[1].replace(/^['"]|['"]$/g, '');
  const sha512 = sha512Of(join(folder, setup));
  if (field('version') !== version) problems.push(`latest.yml es de la versión ${field('version')}, no de la ${version}`);
  if (field('path') !== setup) problems.push(`latest.yml apunta a ${field('path')}, no a ${setup}`);
  if (field('sha512') !== sha512) problems.push('la suma de latest.yml no es la del instalador: la app instalada lo rechazaría');
  return problems;
}

function sha512Of(file) {
  const hash = createHash('sha512');
  const buffer = Buffer.alloc(1 << 20);
  const fd = openSync(file, 'r');
  try {
    for (let n; (n = readSync(fd, buffer)) > 0; ) hash.update(buffer.subarray(0, n));
  } finally {
    closeSync(fd);
  }
  return hash.digest('base64');
}

function appProblems(folder) {
  const config = join(folder, 'resources', 'app-update.yml');
  return [
    ...updateConfigProblems(existsSync(config) ? readFileSync(config, 'utf8') : null),
    ...fuseProblems(readFileSync(join(folder, 'Bedrock Atlas.exe'))),
  ];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [what, folder, version] = process.argv.slice(2);
  if (!folder || !(what === 'app' || (what === 'files' && version))) {
    console.error('Uso: node scripts/release-check.mjs app <carpeta> | files <carpeta> <versión>');
    process.exit(2);
  }
  const problems = what === 'app' ? appProblems(folder) : filesProblems(folder, version);
  for (const problem of problems) console.log(`::error::${problem}`);
  if (problems.length === 0) console.log('Todo en orden.');
  process.exit(problems.length ? 1 : 0);
}
