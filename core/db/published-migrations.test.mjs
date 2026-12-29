// Una migración publicada no se edita nunca: quien ya tiene la app no la vuelve a correr, y su base
// se quedaría sin el cambio (ADR 0004). Aquí va la huella del SQL de cada una.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { MIGRATIONS } from './migrations.mjs';

/**
 * Versión → huella del SQL que corre. La lista solo crece: al agregar una migración se agrega la suya,
 * y desde que sale en una versión de la app ya no se cambia.
 */
const FINGERPRINTS = {
  1: '1ebb93ae9081798f2662e4e87eb795f02b0abae5bbe2f48da1d67cc2f3420be1', // 0.1.0
  2: 'c981dea8b602ea0ad48814eee4085f2168b7df43b7ae89995fc1ab73eff3a496', // 0.4.0
  3: 'c2aeeac236a386eaabd746494085a33bb1c39e2f787dac423a9716064c798ad8', // 0.6.0
  4: '2b26e13cb0066eae3951b3e05f95a7b64081ce6c564e992506a0111301c9996f', // 0.6.0
  5: 'a55319cef696fd8df838ed81eb1727d51abefe1c2c39f8139e9026b7be3136cd', // 0.11.0
  6: 'e54d2498382a8b2707f4cfeca2ce70ed2125436ebd77e137fa1db6852f4975d9', // 0.15.0
  7: 'ab70aaabc108f2fb1f57f2107f2f33b88b1fe5e275166185f3bc33382eff53da', // 0.16.0
  8: '04c30ef748a2ccaa72585a42fb0ec943fc7a2e5e16545d9efd8bdf9b7309be24', // 0.17.0
  9: '7b9a29ab9a478da71140ad21ff312f36d4e3e0e3373b309c4c0dce43d1cbff64', // sin publicar
};

/** Todo el SQL que le manda a la base, en orden. */
function fingerprint(migration) {
  const hash = createHash('sha256');
  const note = (sql) => void hash.update(sql);
  migration.up({
    exec: note,
    prepare: (sql) => {
      note(sql);
      return { run: () => ({}), get: () => undefined, all: () => [], iterate: () => [] };
    },
  });
  return hash.digest('hex');
}

test('las migraciones publicadas no cambian', () => {
  for (const [version, expected] of Object.entries(FINGERPRINTS)) {
    const migration = MIGRATIONS.find((m) => m.version === Number(version));
    assert.ok(migration, `falta la migración ${version}, que ya está en las bases de los usuarios`);
    assert.equal(
      fingerprint(migration),
      expected,
      `cambió la migración ${version}, que ya se publicó: quien tiene la app no la vuelve a correr. Déjala como estaba y agrega otra al final.`,
    );
  }
});

test('cada migración tiene su huella y van en orden', () => {
  assert.deepEqual(MIGRATIONS.map((m) => m.version), MIGRATIONS.map((_, i) => i + 1));
  for (const m of MIGRATIONS) {
    assert.ok(FINGERPRINTS[m.version], `Agrega la migración nueva a FINGERPRINTS (core/db/published-migrations.test.mjs):\n  ${m.version}: '${fingerprint(m)}',`);
  }
});
