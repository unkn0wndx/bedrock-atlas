import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { apkName, filesProblems, fuseProblems, setupName, updateConfigProblems } from './release-check.mjs';

const VERSION = '1.2.3';

/** Una carpeta con los cuatro archivos de una versión; `change` la altera. */
function withFiles(change, check) {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-release-'));
  try {
    const write = (name, text) => writeFileSync(join(dir, name), text);
    const setup = setupName(VERSION);
    const sha512 = createHash('sha512').update('instalador').digest('base64');
    write(setup, 'instalador');
    write(`${setup}.blockmap`, 'bloques');
    write(apkName(VERSION), 'apk');
    write('latest.yml', `version: ${VERSION}\nfiles:\n  - url: ${setup}\n    sha512: ${sha512}\npath: ${setup}\nsha512: ${sha512}\n`);
    change?.({ dir, write, remove: (name) => rmSync(join(dir, name)) });
    check(filesProblems(dir, VERSION));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('una versión completa pasa', () => withFiles(null, (problems) => assert.deepEqual(problems, [])));

test('dice qué archivo falta', () => {
  for (const name of [setupName(VERSION), `${setupName(VERSION)}.blockmap`, 'latest.yml', apkName(VERSION)]) {
    withFiles(({ remove }) => remove(name), (problems) => assert.deepEqual(problems, [`falta ${name}`]));
  }
  assert.equal(filesProblems(join(tmpdir(), 'no-existe-atlas'), VERSION).length, 4);
});

test('latest.yml tiene que describir ese instalador', () => {
  withFiles(({ write }) => write(setupName(VERSION), 'otro'), ([problem]) => assert.match(problem, /la suma de latest\.yml/));
  withFiles(({ write }) => write('latest.yml', 'version: 1.2.2\npath: Bedrock-Atlas-Setup-1.2.2.exe\nsha512: abc\n'), (problems) => assert.equal(problems.length, 3));
});

test('app-update.yml apunta a este repositorio', () => {
  const good = 'owner: unkn0wndx\nrepo: bedrock-atlas\nprovider: github\n';
  assert.deepEqual(updateConfigProblems(good), []);
  assert.deepEqual(updateConfigProblems(good.replaceAll('\n', '\r\n')), []);
  assert.equal(updateConfigProblems(good.replace('unkn0wndx', 'otro')).length, 1);
  assert.equal(updateConfigProblems(null).length, 3);
});

test('los fuses del .exe', () => {
  const exe = (states) => Buffer.concat([Buffer.from('MZ… dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX'), Buffer.from([1, states.length]), Buffer.from(states)]);
  assert.deepEqual(fuseProblems(exe('000011011')), []);
  assert.deepEqual(fuseProblems(exe('010011')), [], 'el de las cookies da igual');
  assert.match(fuseProblems(exe('100011'))[0], /RunAsNode debería estar apagado/);
  assert.match(fuseProblems(exe('000001'))[0], /EnableEmbeddedAsarIntegrityValidation debería estar prendido/);
  assert.equal(fuseProblems(Buffer.from('MZ')).length, 1);
});

test('electron-builder.yml pide esos mismos fuses', () => {
  const config = readFileSync(new URL('../electron-builder.yml', import.meta.url), 'utf8');
  const wanted = {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
  };
  for (const [name, value] of Object.entries(wanted)) assert.match(config, new RegExp(`^ {2}${name}: ${value}$`, 'm'));
});
