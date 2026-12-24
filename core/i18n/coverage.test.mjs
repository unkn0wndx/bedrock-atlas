// Revisa que todo lo que ve el usuario se pueda traducir y esté traducido (ADR 0021).
// Si falla: `npm run i18n` dice lo mismo con más detalle.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TARGETS, collectKeys, dictionaryProblems, readDictionary } from '../../scripts/i18n.mjs';
import { scanAll } from '../../scripts/i18n-scan.mjs';

const files = scanAll();
const keys = collectKeys(files);
const list = (items) => `\n  ${items.slice(0, 20).join('\n  ')}`;
const where = (key) => `${keys.get(key)?.places[0] ?? ''}  ${key}`;

test('todo texto visible pasa por t()', () => {
  const loose = files.flatMap(({ file, problems, loose }) => [...problems.map((p) => `${file}:${p.line}  ${p.message}`), ...loose.map((l) => `${file}:${l.line}  ${l.text}`)]);
  assert.deepEqual(loose, [], `Envuélvelos con t(), o pon "// i18n: no se ve" si no se muestran:${list(loose)}`);
});

// En francés, ? ! ; : y » llevan antes un espacio que no se parte; si no, quedan solos en otro renglón.
test('fr: los signos no se separan de su palabra', async () => {
  const split = Object.values(await readDictionary('fr')).filter((text) => / [?!;:»]|« /.test(text));
  assert.equal(split.length, 0, `Cambia el espacio normal por uno que no se parte (U+00A0):${list(split)}`);
});

for (const lang of TARGETS) {
  test(`${lang}: no falta ni sobra nada, y los {datos} son los mismos`, async () => {
    const { missing, unused, broken } = dictionaryProblems(keys, await readDictionary(lang));
    assert.equal(missing.length, 0, `Sin traducir (npm run i18n -- --missing ${lang}):${list(missing.map(where))}`);
    assert.equal(broken.length, 0, `Cambian los {datos} o las <etiquetas>:${list(broken.map(where))}`);
    assert.equal(unused.length, 0, `Ya no se usan (npm run i18n -- --fix):${list(unused)}`);
  });
}
