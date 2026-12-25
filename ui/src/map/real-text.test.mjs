import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mapNotice, seedDoubt } from './real-text.mjs';

const here = { custom: true, real: { status: 'none' }, on: true, canLink: true, canSync: true, sync: null };
const syncing = (realMaps) => ({ state: 'idle', realMaps });

test('un mundo hecho a mano sin mapa real lo explica; en la PC ofrece usar una copia', () => {
  const pc = mapNotice(here);
  assert.match(pc.text, /no salió de su semilla/);
  assert.deepEqual([pc.more, pc.link], [null, true]);
  const phone = mapNotice({ ...here, canLink: false });
  assert.equal(phone.link, false);
  assert.match(phone.more, /app de la PC/);
  assert.equal(mapNotice({ ...here, canLink: false, canSync: false }).more, null, 'a la web no le llega ninguno');
  assert.equal(mapNotice({ ...here, custom: false }), null, 'uno normal no dice nada');
});

test('con el mapa real a la vista no hay aviso', () => {
  for (const status of ['loading', 'ready']) assert.equal(mapNotice({ ...here, real: { status } }), null);
});

test('si el mapa real no está aquí, dice si viene en camino', () => {
  const missing = { ...here, real: { status: 'missing' }, canLink: false };
  assert.match(mapNotice({ ...missing, sync: syncing({ direction: 'down', done: 3, total: 18 }) }).text, /viene en camino: 3 de 18/);
  assert.match(mapNotice({ ...missing, sync: syncing(null) }).text, /lo trae la sincronización/);
  assert.match(mapNotice({ ...missing, sync: syncing({ direction: 'up', done: 1, total: 2 }) }).text, /lo trae la sincronización/, 'mandar otro no es traer este');
  assert.match(mapNotice({ ...missing, sync: { state: 'off' } }).text, /no está en este dispositivo/);
  assert.match(mapNotice(missing).more, /semilla/);
  assert.equal(mapNotice({ ...missing, on: false }), null, 'apagado, no hace falta');
  assert.equal(mapNotice({ ...missing, canLink: true }).link, true, 'en la PC se puede volver a leer');
});

test('si no abre, dice por qué', () => {
  assert.match(mapNotice({ ...here, real: { status: 'error', error: 'El mapa real está dañado.' } }).text, /: El mapa real está dañado\.$/);
});

test('las búsquedas avisan en una sola frase', () => {
  assert.equal(seedDoubt().match(/\./g).length, 1);
});
