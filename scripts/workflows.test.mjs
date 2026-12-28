// Los flujos de GitHub Actions: lo que protege el repositorio y las versiones (docs/release.md). Aquí solo
// se lee el texto; que funcionen se ve al correrlos en GitHub.

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { LANGUAGES } from '../core/i18n/languages.mjs';

const DIR = new URL('../.github/workflows/', import.meta.url);
const workflows = readdirSync(DIR).map((file) => ({ file, text: readFileSync(new URL(file, DIR), 'utf8').replaceAll('\r\n', '\n') }));
const release = workflows.find((w) => w.file === 'release.yml').text;

/** El texto de cada trabajo: { draft: '…', windows: '…' }. */
const jobsOf = (text) =>
  Object.fromEntries(
    text
      .slice(text.indexOf('\njobs:\n') + 7)
      .split(/^(?= {2}[\w-]+:\n)/m)
      .filter((job) => /^ {2}[\w-]+:/.test(job))
      .map((job) => [job.match(/^ {2}([\w-]+):/)[1], job]),
  );

test('cada acción va fijada por SHA, con su versión al lado', () => {
  for (const { file, text } of workflows) {
    const uses = text.match(/^\s*(?:- )?uses:.*$/gm) ?? [];
    assert.ok(uses.length > 0, file);
    for (const line of uses) assert.match(line, /uses: [\w-]+\/[\w-]+@[0-9a-f]{40} # v\d/, `${file}: ${line.trim()}`);
  }
});

test('todo empieza con permiso de solo lectura y sin dejar el token a mano', () => {
  for (const { file, text } of workflows) {
    assert.match(text, /^permissions:\n {2}contents: read\n\n/m, `${file}: los permisos van en el trabajo que los necesita`);
    const checkouts = text.match(/uses: actions\/checkout@/g) ?? [];
    const without = text.match(/uses: actions\/checkout@.*\n(?: {8}if: .*\n)? {8}with:\n {10}persist-credentials: false\n/g) ?? [];
    assert.equal(without.length, checkouts.length, `${file}: checkout con persist-credentials: false`);
  }
});

test('al publicar, quien puede escribir no corre dependencias ni recibe otros secretos', () => {
  const jobs = jobsOf(release);
  assert.deepEqual(Object.keys(jobs), ['draft', 'windows', 'publish-windows', 'android', 'publish-android', 'check']);
  for (const [name, job] of Object.entries(jobs)) {
    if (/^ {6}contents: write$/m.test(job)) {
      assert.doesNotMatch(job, /\bnpm (ci|install|test|run)\b|\bnpx\b|gradlew/, name);
      assert.deepEqual([...new Set(job.match(/secrets\.\w+/g) ?? [])], ['secrets.GITHUB_TOKEN'], name);
    } else {
      assert.doesNotMatch(job, /GITHUB_TOKEN|gh release/, name);
    }
  }
});

test('al publicar no se pierde ninguna revisión', () => {
  const { draft, windows, android, check } = jobsOf(release);
  assert.match(draft, /no coincide con la versión de package\.json/);
  assert.match(draft, /--draft [\s\S]*--notes-file "docs\/release-notes\//);
  assert.match(windows, /npm test[\s\S]*electron-builder --win --publish never[\s\S]*release-check\.mjs app[\s\S]*--smoke[\s\S]*upload-artifact/);
  assert.match(android, /npm test[\s\S]*assembleRelease[\s\S]*CN=Android Debug[\s\S]*ANDROID_CERT_SHA256[\s\S]*upload-artifact/);
  assert.match(check, /needs: \[draft, windows, publish-windows, android, publish-android\]/);
  assert.match(check, /if: always\(\) && needs\.draft\.result == 'success'/);
  assert.match(check, /release-check\.mjs files/);
});

test('la versión web está apagada sin su variable, y publica una versión y no una rama', () => {
  const pages = workflows.find((w) => w.file === 'pages.yml').text;
  const { 'web-app': app, pages: publish } = jobsOf(pages);
  assert.match(app, /^ {4}if: vars\.WEB_APP_VERSION != ''$/m);
  assert.match(app, /ref: refs\/tags\/\$\{\{ vars\.WEB_APP_VERSION \}\}/);
  assert.match(app, /npm test[\s\S]*npm run build:web/);
  assert.doesNotMatch(app, /permissions:|secrets\./, 'corre dependencias: solo lectura y sin secretos');
  assert.doesNotMatch(publish, /\bnpm\b|\bnpx\b/, 'quien publica no corre dependencias');
  assert.match(publish, /needs\.web-app\.result == 'success' \|\| needs\.web-app\.result == 'skipped'/);
  assert.match(publish, /download-artifact@.*\n {8}if: needs\.web-app\.result == 'success'\n/);
});

test('las notas de esta versión nombran sus archivos y están en todos los idiomas', () => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const notes = readFileSync(new URL(`../docs/release-notes/${version}.md`, import.meta.url), 'utf8');
  const [english, ...others] = notes.split('<details>');
  assert.match(english, /^## What's new\r?\n[\s\S]*^## How to install or update\r?$/m);
  assert.deepEqual(
    others.map((part) => LANGUAGES.find((l) => part.includes(`<b>${l.name}`))?.id).sort(),
    LANGUAGES.map((l) => l.id).filter((id) => id !== 'en').sort(),
  );
  // Al copiar las de la versión anterior es fácil dejar su número.
  for (const [i, part] of [english, ...others].entries()) {
    const files = part.match(/Bedrock-Atlas-[\w.-]+\.(?:exe|apk)/g) ?? [];
    assert.deepEqual([...new Set(files)].sort(), [`Bedrock-Atlas-${version}.apk`, `Bedrock-Atlas-Setup-${version}.exe`], `parte ${i + 1}`);
  }
});
