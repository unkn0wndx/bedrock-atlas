import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMarkSaver } from './mark-saver.mjs';
import { toItem } from './marks.mjs';
import { NOTE_MAX } from './text-limits.mjs';

/** Base de mentira con el mismo tope de la nota que core/db/validate.mjs. */
function fakeDb(initial = []) {
  const rows = new Map(initial.map((m) => [`${m.dim}|${m.type}|${m.predX}|${m.predZ}`, m]));
  const db = { rows, calls: [], down: false };
  const id = (p) => `${p.dim}|${p.type}|${p.predX}|${p.predZ}`;
  db.set = async (p) => {
    db.calls.push(p);
    if (db.down) throw new Error('El disco está lleno');
    if ((p.note ?? '').length > NOTE_MAX) throw new Error('Hay demasiado texto en la nota');
    const row = { ...p, updatedAt: `t${db.calls.length}` };
    rows.set(id(p), row);
    return row;
  };
  db.clear = async (k) => {
    if (db.down) throw new Error('El disco está lleno');
    rows.delete(id(k));
  };
  db.list = (dim) => [...rows.values()].filter((m) => m.dim === dim);
  return db;
}

const mark = (extra = {}) => ({ dim: 'overworld', type: 'village', predX: 8, predZ: 16, status: 'found', realX: null, realY: null, realZ: null, note: null, genVersion: '1.21.60', updatedAt: 't0', ...extra });
const KEY = 'village|8|16';
const item = (saver, dim = 'overworld') => ({ ...toItem('village', 8, 16, saver.getState().dim === dim ? saver.getState().marks.get(KEY) : null), dim });

function start(initial) {
  const db = fakeDb(initial);
  const saver = createMarkSaver({ set: db.set, clear: db.clear, genVersion: '1.21.60' });
  saver.load('overworld', db.list('overworld'));
  return { db, saver };
}

test('un cambio se ve al momento y queda lo que devolvió la base', async () => {
  const { db, saver } = start();
  let events = 0;
  saver.subscribe(() => events++);
  const done = saver.save(item(saver), { status: 'completed' });
  assert.equal(saver.getState().marks.get(KEY).status, 'completed', 'antes de que responda la base');
  assert.equal(await done, true);
  assert.equal(saver.getState().marks.get(KEY).updatedAt, 't1');
  assert.deepEqual(saver.getState().failures, []);
  assert.equal(db.rows.size, 1);
  assert.ok(events >= 2);
});

test('si no se pudo guardar, vuelve a lo último guardado y el cambio queda para reintentar', async () => {
  const { db, saver } = start([mark({ note: 'Con herrero' })]);
  db.down = true;
  assert.equal(await saver.save(item(saver), { status: 'completed' }), false);
  const { marks, failures } = saver.getState();
  assert.equal(marks.get(KEY).status, 'found');
  assert.equal(marks.get(KEY).note, 'Con herrero');
  assert.equal(failures.length, 1);
  assert.deepEqual(failures[0].patch, { status: 'completed' });
  assert.equal(failures[0].error, 'El disco está lleno');
  db.down = false;
  assert.equal(await saver.retry(failures[0].id), true);
  assert.equal(saver.getState().marks.get(KEY).status, 'completed');
  assert.deepEqual(saver.getState().failures, []);
});

test('una estructura sin marca vuelve a "sin revisar" si el primer cambio falla', async () => {
  const { db, saver } = start();
  db.down = true;
  await saver.save(item(saver), { status: 'found' });
  assert.equal(saver.getState().marks.has(KEY), false);
  assert.equal(saver.getState().failures.length, 1);
});

test('una nota que no se puede guardar no arrastra a los demás cambios', async () => {
  const { db, saver } = start([mark()]);
  const long = 'x'.repeat(NOTE_MAX + 1);
  const a = saver.save(item(saver), { note: long });
  const b = saver.save(item(saver), { status: 'completed' });
  assert.deepEqual(await Promise.all([a, b]), [false, true]);
  const m = saver.getState().marks.get(KEY);
  assert.equal(m.status, 'completed');
  assert.equal(m.note, null);
  assert.deepEqual(saver.failureOf('overworld', KEY).patch, { note: long }, 'lo que escribió sigue ahí');
  // Al acortarla se guarda y el aviso se quita.
  assert.equal(await saver.save(item(saver), { note: 'Más corta' }), true);
  assert.equal(saver.failureOf('overworld', KEY), null);
  assert.equal(db.rows.values().next().value.note, 'Más corta');
  assert.equal(db.rows.values().next().value.status, 'completed');
});

test('si fallan varios cambios de la misma estructura, el reintento los manda juntos', async () => {
  const { db, saver } = start([mark()]);
  db.down = true;
  await Promise.all([saver.save(item(saver), { note: 'uno' }), saver.save(item(saver), { status: 'moved', realX: 1, realY: null, realZ: 2 }), saver.save(item(saver), { note: 'dos' })]);
  const [f] = saver.getState().failures;
  assert.equal(saver.getState().failures.length, 1);
  assert.deepEqual(f.patch, { status: 'moved', realX: 1, realY: null, realZ: 2, note: 'dos' });
  db.down = false;
  await saver.retry(f.id);
  const m = saver.getState().marks.get(KEY);
  assert.deepEqual([m.status, m.realX, m.realZ, m.note], ['moved', 1, 2, 'dos']);
});

test('elegir otro estado reemplaza al que no se guardó, pero no la posición corregida', async () => {
  const { db, saver } = start([mark()]);
  db.down = true;
  await saver.save(item(saver), { status: 'moved', realX: 1, realY: 2, realZ: 3 });
  db.down = false;
  await saver.save(item(saver), { status: 'missing' });
  const [f] = saver.getState().failures;
  assert.deepEqual(f.patch, { realX: 1, realY: 2, realZ: 3 });
  assert.equal(await saver.retry(f.id), true);
  const m = saver.getState().marks.get(KEY);
  assert.deepEqual([m.status, m.realX, m.realZ], ['missing', 1, 3]);
});

test('borrar: si falla, la marca sigue y se puede reintentar', async () => {
  const { db, saver } = start([mark()]);
  db.down = true;
  assert.equal(await saver.clear(item(saver)), false);
  assert.ok(saver.getState().marks.has(KEY));
  const [f] = saver.getState().failures;
  assert.equal(f.clear, true);
  db.down = false;
  assert.equal(await saver.retry(f.id), true);
  assert.equal(saver.getState().marks.has(KEY), false);
  assert.deepEqual(saver.getState().failures, []);
});

test('un cambio que termina después de cambiar de dimensión no ensucia la nueva', async () => {
  const { db, saver } = start([mark()]);
  db.down = true;
  const pending = saver.save(item(saver), { note: 'al salir' });
  saver.load('nether', []);
  await pending;
  assert.equal(saver.getState().dim, 'nether');
  assert.equal(saver.getState().marks.size, 0);
  assert.equal(saver.getState().failures.length, 1, 'sigue anotado');
  db.down = false;
  await saver.retry(saver.getState().failures[0].id);
  assert.equal(saver.getState().marks.size, 0);
  assert.deepEqual([db.list('overworld')[0].note, db.list('overworld')[0].status], ['al salir', 'found'], 'sin perder el estado');
});

test('una huérfana conserva la generación con la que se guardó', async () => {
  const { db, saver } = start([mark({ genVersion: '1.20.60' })]);
  const orphan = { ...item(saver), orphan: true };
  await saver.save(orphan, { note: 'la dejo' });
  assert.equal(db.list('overworld')[0].genVersion, '1.20.60');
});
