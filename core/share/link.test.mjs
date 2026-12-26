import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLACE_NAME_MAX, WEB_APP_URL, readShareLink, shareLink, worldForShared } from './link.mjs';

const world = { seed: '-9223372036854775808', genVersion: '1.21.60', gameVersion: '1.21.132' };
const place = (extra = {}) => ({ dim: 'nether', x: -120, z: 48, type: null, name: null, ...extra });

test('lo que se comparte se lee igual, con la semilla completa', () => {
  assert.deepEqual(readShareLink(shareLink(world)), { ...world, place: null });
  assert.deepEqual(readShareLink(shareLink(world, place({ type: 'fortress' }))), { ...world, place: place({ type: 'fortress' }) });
  assert.deepEqual(readShareLink(shareLink(world, place({ name: 'Base & «torre» #2' }))).place, place({ name: 'Base & «torre» #2' }));
  assert.equal(readShareLink(shareLink({ ...world, gameVersion: null })).gameVersion, null);
});

test('todo va después de «#»: la semilla no le llega al servidor', () => {
  const url = new URL(shareLink(world, place({ name: 'Mi base' })));
  assert.equal(`${url.origin}${url.pathname}${url.search}`, WEB_APP_URL);
});

test('un enlace que no es de compartir no se toca, y uno cortado lo dice', () => {
  for (const text of ['', null, WEB_APP_URL, `${WEB_APP_URL}#`, `${WEB_APP_URL}#/mapa`]) assert.equal(readShareLink(text), null);
  for (const hash of ['#seed=', '#seed=4242', '#seed=hola&gen=1.21.60', '#seed=1&gen=<b>', '#seed=9223372036854775808&gen=1.21.60', '#seed=1e5&gen=1.21.60']) {
    assert.equal(readShareLink(hash), 'broken', hash);
  }
});

test('un lugar que no se entiende se ignora: la semilla alcanza para abrir el mapa', () => {
  for (const bad of ['', '&dim=luna&x=1&z=2', '&dim=end&x=1', '&dim=end&x=1.5&z=2', '&dim=end&x=999999999&z=2', '&dim=end&x=NaN&z=2']) {
    assert.equal(readShareLink(`#seed=1&gen=1.21.60${bad}`).place, null, bad);
  }
  const { type } = readShareLink('#seed=1&gen=1.21.60&dim=end&x=1&z=2&type=<img>').place;
  assert.equal(type, null);
});

test('el nombre del lugar viene de otra persona: se limpia y se corta', () => {
  const nameOf = (name) => readShareLink(`#${new URLSearchParams({ seed: '1', gen: '1.21.60', dim: 'end', x: '1', z: '2', name })}`).place.name;
  assert.equal(nameOf('  Casa\n\u202Eroja '), 'Casa  roja');
  assert.equal([...nameOf('🏠'.repeat(200))].length, PLACE_NAME_MAX);
  assert.equal(nameOf('\n \t'), null);
});

test('worldForShared: el mismo mapa que ya tienes, de preferencia el abierto', () => {
  const shared = readShareLink('#seed=5&gen=26.60');
  const w = (id, extra = {}) => ({ id, seed: '5', genVersion: '26.60', isCustomMap: false, ...extra });
  assert.equal(worldForShared([w('a', { genVersion: '1.21.60' }), w('b', { isCustomMap: true }), w('c', { seed: '6' })], shared), null);
  assert.equal(worldForShared([w('a'), w('b')], shared).id, 'a');
  assert.equal(worldForShared([w('a'), w('b')], shared, 'b').id, 'b');
});
