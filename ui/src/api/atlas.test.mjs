// La app publicada no trae los datos de ejemplo (ADR 0005): se compila atlas.js como lo hacen la de
// PC y la del teléfono, y se revisa lo que sale.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const input = fileURLToPath(new URL('./atlas.js', import.meta.url));

for (const [name, config] of [['PC', '../../vite.config.mjs'], ['teléfono', '../../../app/mobile/vite.config.mjs']]) {
  test(`la compilación de ${name} no trae la API en memoria`, async () => {
    const { output } = await build({
      configFile: fileURLToPath(new URL(config, import.meta.url)),
      logLevel: 'silent',
      build: { write: false, rollupOptions: { input, preserveEntrySignatures: 'strict' } },
    });
    const modules = output.flatMap((chunk) => chunk.moduleIds ?? []);
    assert.ok(modules.some((id) => id.endsWith('atlas.js')), 'se compiló atlas.js');
    assert.deepEqual(modules.filter((id) => id.includes('mock')), []);
  });
}

test('sin window.atlas ni servidor de desarrollo, no hay API', async () => {
  assert.equal((await import('./atlas.js')).atlas, undefined);
});
