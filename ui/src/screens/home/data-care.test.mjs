import assert from 'node:assert/strict';
import { test } from 'node:test';
import { needsDataCare } from './data-care.js';

const mark = (status, note = null) => ({ status, note, realX: null, realY: null, realZ: null });
const some = { phone: true, syncFolder: null, seen: false, marks: [mark('found'), mark('unchecked', 'volver')], markers: [{}, {}, {}] };

test('avisa en el teléfono, sin sincronización y con algo que perder', () => {
  assert.equal(needsDataCare(some), true);
});

test('no molesta si no hace falta', () => {
  assert.equal(needsDataCare({ ...some, phone: false }), false, 'la PC tiene respaldos');
  assert.equal(needsDataCare({ ...some, syncFolder: 'google-drive:' }), false, 'ya hay una copia fuera');
  assert.equal(needsDataCare({ ...some, seen: true }), false, 'ya lo vio');
  assert.equal(needsDataCare({ ...some, markers: [] }), false, 'apenas empieza');
  assert.equal(needsDataCare({ ...some, marks: [mark('unchecked'), mark('unchecked')] }), false, 'las marcas vacías no cuentan');
});
