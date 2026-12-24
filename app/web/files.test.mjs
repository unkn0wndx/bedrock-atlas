import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakeDocument } from './fake-document.test-helper.mjs';
import { createWebFiles } from './files.mjs';

function setup(options = {}) {
  const page = fakeDocument();
  const timers = [];
  const files = createWebFiles({ document: page.document, links: page.links, navigator: {}, setTimer: /** @type {any} */ ((fn) => timers.push(fn)), ...options });
  return { page, timers, ...files };
}

test('elegir un archivo da un nombre con el que se lee; cancelar da null', async () => {
  const { page, own, host } = setup();
  assert.equal(await own['dialog.openFile'](), null);
  page.choose(new File(['uno'], 'mundo.atlas.json'));
  const first = await own['dialog.openFile']();
  assert.equal(new TextDecoder().decode(await host.readFile(first)), 'uno');
  // Otro archivo con el mismo nombre no se confunde con el de antes.
  page.choose(new File(['dos'], 'mundo.atlas.json'));
  const second = await own['dialog.openFile']();
  assert.notEqual(second, first);
  await assert.rejects(host.readFile(first), /Elígelo otra vez/);
  assert.equal(new TextDecoder().decode(await host.readFile(second)), 'dos');
  assert.equal(page.inPage.size, 0, 'no quedan selectores en la página');
});

test('en una computadora se descarga, y el enlace se suelta después', async () => {
  const { page, timers, own, host } = setup();
  const name = await own['dialog.saveFile']({ defaultName: 'Isla.atlas.json' });
  assert.equal(await host.saveFile(name, 'ñandú'), 7, 'el tamaño es en bytes');
  assert.equal(await own['dialog.deliverFile'](name), 'downloaded');
  assert.equal(page.downloads[0].name, 'Isla.atlas.json');
  assert.equal(await page.downloads[0].file.text(), 'ñandú');
  assert.equal(page.openLinks(), 1);
  timers.forEach((fn) => fn());
  assert.equal(page.openLinks(), 0);
  await assert.rejects(own['dialog.deliverFile']('otro.atlas.json'), /Vuelve a exportar/);
});

test('en un teléfono se usa el menú de compartir; cerrarlo no es un error, y si no se puede, se descarga', async () => {
  let fail = null;
  const shared = [];
  const navigator = {
    canShare: ({ files }) => files.length === 1,
    async share(data) {
      if (fail) throw Object.assign(new Error(fail), { name: fail });
      shared.push(data.files[0].name);
    },
  };
  const { page, own, host } = setup({ touch: () => true, navigator });
  await host.saveFile('Isla.atlas.json', '{}');
  assert.equal(await own['dialog.deliverFile']('Isla.atlas.json'), 'shared');
  assert.deepEqual(shared, ['Isla.atlas.json']);
  fail = 'AbortError';
  assert.equal(await own['dialog.deliverFile']('Isla.atlas.json'), null);
  assert.equal(page.downloads.length, 0);
  fail = 'NotAllowedError';
  assert.equal(await own['dialog.deliverFile']('Isla.atlas.json'), 'downloaded');
});
