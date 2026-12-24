import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MARKER_BATCH_MAX } from '../../../core/api/contract.mjs';
import { parseMarkers } from '../../../core/db/markers.mjs';
import { correctedText, isPlaceList, leftoverOf, pasteListHandler, pendingReason, pendingSummary, pendingText, readRows, rememberLeftover, reviewRows } from './paste-list.mjs';

const dim = 'overworld';
const edit = (rows, i, patch) => rows.map((r, n) => (n === i ? { ...r, ...patch } : r));

test('lo que se guarda pasa la revisión de la base, y lo que no tiene nombre recibe uno', () => {
  const { rows } = readRows('Base 120 64 -340\n10 20\nNether\n1 2 3', { dim });
  const inputs = reviewRows(rows, []).map((r) => r.input);
  assert.deepEqual(parseMarkers(inputs).map((m) => [m.name, m.dim, m.x, m.y, m.z, m.category]), [
    ['Base', 'overworld', 120, 64, -340, 'base'],
    ['Lugar 1', 'overworld', 10, null, 20, 'other'],
    ['Lugar 2', 'nether', 1, 2, 3, 'other'],
  ]);
});

test('lo que ya existe o se repite queda fuera, salvo que lo marques', () => {
  const { rows } = readRows('Casa 100 2\nCasa vieja 100 70 2\nGranja 5 6\nNether\nPortal 100 2', { dim });
  const markers = [{ name: 'Mi granja', dim, x: 5, z: 6 }];
  let r = reviewRows(rows, markers);
  assert.deepEqual(r.map((x) => x.included), [true, false, false, true]);
  assert.match(r[1].warning, /Casa/);
  assert.match(r[2].warning, /Mi granja/);
  r = reviewRows(edit(rows, 2, { choice: true }), markers);
  assert.equal(r[2].included, true);
  r = reviewRows(edit(rows, 0, { choice: false }), markers);
  assert.deepEqual([r[0].included, r[1].included], [false, true], 'si quitas el primero, el repetido entra');
  assert.equal(reviewRows(edit(rows, 1, { x: '9' }), markers)[1].included, true, 'al corregirlo deja de repetirse');
});

test('las coordenadas malas y las dudas se avisan, y la duda se quita al corregir', () => {
  const { rows } = readRows('Base 1.240 64 -500\nCueva: 10 900 20', { dim });
  const [dots, high] = reviewRows(rows, []);
  assert.match(dots.warning, /miles/);
  assert.match(high.warning, /900/);
  assert.equal(reviewRows(edit(rows, 0, { x: '1' }), [])[0].warning, null);
  const bad = reviewRows(edit(rows, 0, { x: 'uno' }), [])[0];
  assert.ok(bad.bad && bad.errors.x && bad.input === null);
  assert.equal(reviewRows(edit(rows, 0, { y: '' }), [])[0].errors.y, null, 'Y es opcional');
});

test('al volver a leer se conserva lo que ya habías corregido', () => {
  const first = readRows('Base 1 2\nMina 3 4', { dim }).rows;
  const fixed = edit(first, 0, { name: 'Casa' });
  const { rows } = readRows('Nueva 9 9\nBase 1 2', { dim, before: fixed });
  assert.deepEqual(rows.map((r) => r.name), ['Nueva', 'Casa']);
  assert.equal(new Set(rows.map((r) => r.id)).size, 2);
});

test('lo que no se entendió se corrige aparte, con su dimensión, y se suma a la lista', () => {
  const { rows, pending } = readRows('Base 1 2\nMina\nNether\nFortaleza 70', { dim });
  const text = pendingText(pending, dim);
  assert.equal(text, 'Mina\nNether\nFortaleza 70');
  const next = readRows(text.replace('70', '70 80'), { dim, keep: rows });
  assert.deepEqual(next.rows.map((r) => [r.name, r.dim]), [['Base', dim], ['Fortaleza', 'nether']]);
  assert.deepEqual(next.pending.map((p) => p.text), ['Mina']);
});

test('pasado el límite, lo demás espera su turno', () => {
  const list = Array.from({ length: MARKER_BATCH_MAX + 3 }, (_, i) => `Lugar ${i}: ${i} 0`).join('\n');
  const { rows, pending } = readRows(list, { dim });
  assert.deepEqual([rows.length, pending.length], [MARKER_BATCH_MAX, 3]);
  assert.match(pendingReason(pending), /3/);
});

test('en un buscador, solo lo que es una lista abre la lista', () => {
  assert.ok(isPlaceList('Base 1 2\nMina 3 4'));
  assert.ok(!isPlaceList('Base 1 2'));
  assert.ok(!isPlaceList('120\n64\n-340'));
  assert.ok(!isPlaceList('hierro\noro'));
  let opened = null;
  let stopped = 0;
  const paste = pasteListHandler((text) => (opened = text));
  const event = (text) => ({ clipboardData: { getData: () => text }, preventDefault: () => (stopped += 1) });
  paste(event('184 -96'));
  assert.deepEqual([opened, stopped], [null, 0]);
  paste(event('A 1 2\nB 3 4'));
  assert.deepEqual([opened, stopped], ['A 1 2\nB 3 4', 1]);
});

test('lo pendiente se recuerda por mundo hasta que se termina', () => {
  rememberLeftover('m1', 'Mina');
  assert.deepEqual([leftoverOf('m1'), leftoverOf('m2')], ['Mina', '']);
  rememberLeftover('m1', ' ');
  assert.equal(leftoverOf('m1'), '');
});

test('el ejemplo del campo se entiende en los cuatro idiomas', async () => {
  const { useLanguage, t } = await import('../../../core/i18n/index.mjs');
  for (const lang of ['es', 'en', 'pt-BR', 'fr']) {
    await useLanguage(lang);
    const { rows, pending } = readRows([t('Base 120 64 -340'), 'Nether', t('Portal: 15, 64, -42')].join('\n'), { dim });
    assert.deepEqual([rows.map((r) => [r.dim, r.category]), pending], [[['overworld', 'base'], ['nether', 'portal']], []], lang);
  }
  await useLanguage('es');
});

test('correctedText: volver al texto conserva lo que ya se corrigió, en su dimensión', () => {
  const text = 'Faro 15 sesenta\nBase 1 2\nNether\nFortaleza 70\nPortal 3 4';
  const first = readRows(text, { dim });
  const leftover = pendingText(first.pending, dim).replace('sesenta', '60').replace('70', '70 80');
  const fixed = readRows(leftover, { dim, keep: first.rows });
  assert.equal(fixed.pending.length, 0);
  const again = readRows(correctedText(text, first.pending, leftover, dim), { dim, before: fixed.rows });
  assert.deepEqual(again.pending, []);
  const view = (rows) => rows.map((r) => `${r.name} ${r.dim} ${r.x} ${r.z}`).sort();
  assert.deepEqual(view(again.rows), view(fixed.rows));
  assert.equal(again.rows.length, 4);
});

test('el resumen de arriba dice cuántos renglones no se entendieron', () => {
  const { pending } = readRows('Base 120 64 -340\nMina 1 2 3 4 5\n10 20\nGranja 7', { dim });
  assert.equal(pendingSummary(pending), '2 renglones no se entendieron: están al final.');
  assert.equal(pendingSummary([{ why: 'limit' }]), '1 lugar no cupo: está al final.');
  assert.equal(pendingSummary([]), '');
});
