import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MARKER_BATCH_MAX } from '../../../core/api/contract.mjs';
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
  db.setMany = async (list) => {
    db.calls.push(list);
    if (db.down) throw new Error('El disco está lleno');
    if (list.length > MARKER_BATCH_MAX) throw new Error('Son demasiadas estructuras juntas');
    return list.map((p) => {
      const row = { ...p, updatedAt: `t${db.calls.length}` };
      rows.set(id(p), row);
      return row;
    });
  };
  db.clearMany = async (keys) => {
    db.calls.push(keys);
    if (db.down) throw new Error('El disco está lleno');
    for (const k of keys) rows.delete(id(k));
  };
  db.list = (dim) => [...rows.values()].filter((m) => m.dim === dim);
  return db;
}

const mark = (extra = {}) => ({ dim: 'overworld', type: 'village', predX: 8, predZ: 16, status: 'found', realX: null, realY: null, realZ: null, note: null, genVersion: '1.21.60', updatedAt: 't0', ...extra });
const KEY = 'village|8|16';
const item = (saver, dim = 'overworld') => ({ ...toItem('village', 8, 16, saver.getState().dim === dim ? saver.getState().marks.get(KEY) : null), dim });

function start(initial) {
  const db = fakeDb(initial);
  const saver = createMarkSaver({ set: db.set, clear: db.clear, list: async (dim) => db.list(dim), setMany: db.setMany, clearMany: db.clearMany, genVersion: '1.21.60' });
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
  await Promise.all([saver.save(item(saver), { note: 'uno' }), saver.save(item(saver), { status: 'found', realX: 1, realY: null, realZ: 2 }), saver.save(item(saver), { note: 'dos' })]);
  const [f] = saver.getState().failures;
  assert.equal(saver.getState().failures.length, 1);
  assert.deepEqual(f.patch, { status: 'found', realX: 1, realY: null, realZ: 2, note: 'dos' });
  db.down = false;
  await saver.retry(f.id);
  const m = saver.getState().marks.get(KEY);
  assert.deepEqual([m.status, m.realX, m.realZ, m.note], ['found', 1, 2, 'dos']);
});

test('elegir otro estado reemplaza al que no se guardó, pero no la posición corregida', async () => {
  const { db, saver } = start([mark()]);
  db.down = true;
  await saver.save(item(saver), { status: 'found', realX: 1, realY: 2, realZ: 3 });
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

// --- Varias a la vez ----------------------------------------------------------------------

/** Las estructuras de estas X, como están ahora. */
const several = (saver, xs) => xs.map((x) => ({ ...toItem('village', x, 16, saver.getState().marks.get(`village|${x}|16`)), dim: 'overworld' }));
const statusOf = (saver, x) => saver.getState().marks.get(`village|${x}|16`)?.status;

test('varias a la vez: se ven al momento, van en una sola llamada y cada una conserva lo suyo', async () => {
  const { db, saver } = start([mark({ note: 'Con herrero', realX: 9, realY: 70, realZ: 17 }), mark({ predX: 24 })]);
  const items = several(saver, [8, 24, 40]);
  const run = saver.saveMany(items, { status: 'completed' });
  assert.deepEqual([8, 24, 40].map((x) => statusOf(saver, x)), ['completed', 'completed', 'completed'], 'antes de que responda la base');
  assert.deepEqual(await run, { done: items, error: null });
  assert.equal(db.calls.length, 1);
  assert.deepEqual([8, 24, 40].map((x) => statusOf(saver, x)), ['completed', 'completed', 'completed']);
  const kept = saver.getState().marks.get(KEY);
  assert.deepEqual([kept.note, kept.realX, kept.realY, kept.realZ], ['Con herrero', 9, 70, 17]);
});

test('un cambio que iba en camino llega antes que el lote, y uno posterior, después', async () => {
  const { db, saver } = start([mark()]);
  let open;
  const gate = new Promise((resolve) => (open = resolve));
  const { set } = db;
  db.calls.length = 0;
  const slow = createMarkSaver({ set: async (p) => (await gate, set(p)), clear: db.clear, setMany: db.setMany, clearMany: db.clearMany, genVersion: '1.21.60' });
  slow.load('overworld', db.list('overworld'));
  const [item8] = several(slow, [8]);
  const before = slow.save(item8, { status: 'missing', note: 'la vi de lejos' });
  const many = slow.saveMany(several(slow, [8, 24]), { status: 'completed' });
  const after = slow.save(item8, { note: 'tiene herrero' });
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(db.calls.length, 0, 'el lote espera al que iba en camino');
  open();
  await Promise.all([before, many, after]);
  assert.deepEqual(db.calls.map((c) => (Array.isArray(c) ? c.map((p) => p.status) : c.status)), ['missing', ['completed', 'completed'], 'completed']);
  const row = db.list('overworld').find((m) => m.predX === 8);
  assert.deepEqual([row.status, row.note], ['completed', 'tiene herrero']);
  assert.deepEqual(slow.getState().marks.get(KEY), row, 'lo que se ve es lo que hay en la base');
});

test('si el lote no se guarda, todas vuelven a como estaban y no deja un aviso por estructura', async () => {
  const { db, saver } = start([mark()]);
  db.down = true;
  const { done, error } = await saver.saveMany(several(saver, [8, 24]), { status: 'completed' });
  assert.deepEqual(done, []);
  assert.equal(error.message, 'El disco está lleno');
  assert.deepEqual([statusOf(saver, 8), statusOf(saver, 24)], ['found', undefined]);
  assert.deepEqual(saver.getState().failures, []);
});

test('más de las que caben van por tandas; si una falla, dice cuáles sí quedaron', async () => {
  const { db, saver } = start();
  const xs = Array.from({ length: MARKER_BATCH_MAX * 2 + 5 }, (_, i) => i * 16);
  const items = several(saver, xs);
  const { setMany } = db;
  let calls = 0;
  db.setMany = async (list) => {
    calls += 1;
    if (calls === 2) throw new Error('El disco está lleno');
    return setMany(list);
  };
  const flaky = createMarkSaver({ set: db.set, clear: db.clear, list: async (dim) => db.list(dim), setMany: (l) => db.setMany(l), clearMany: db.clearMany, genVersion: '1.21.60' });
  flaky.load('overworld', []);
  const first = await flaky.saveMany(items, { status: 'found' });
  assert.equal(first.done.length, MARKER_BATCH_MAX);
  assert.equal(first.error.message, 'El disco está lleno');
  assert.equal(flaky.getState().marks.size, MARKER_BATCH_MAX, 'solo se ven las que se guardaron');
  const left = await flaky.saveMany(items.slice(MARKER_BATCH_MAX), { status: 'found' });
  assert.equal(left.error, null);
  assert.equal(db.rows.size, xs.length);
});

test('deshacer un lote: cada una vuelve a su estado y la que no tenía marca la pierde', async () => {
  const { db, saver } = start([mark({ note: 'Con herrero', genVersion: '1.20.60' }), mark({ predX: 24, status: 'missing' })]);
  const before = several(saver, [8, 24, 40, 56]);
  await saver.saveMany(before, { status: 'completed' });
  await saver.save(several(saver, [56])[0], { note: 'escrita después' });
  const { done, error } = await saver.restoreMany(before);
  assert.equal(error, null);
  assert.equal(done.length, 4);
  assert.deepEqual([8, 24, 40, 56].map((x) => statusOf(saver, x)), ['found', 'missing', undefined, 'unchecked']);
  assert.deepEqual([saver.getState().marks.get(KEY).note, saver.getState().marks.get(KEY).genVersion], ['Con herrero', '1.20.60']);
  assert.equal(saver.getState().marks.get('village|56|16').note, 'escrita después', 'la nota no se pierde');
  assert.equal(db.rows.size, 3);
});

test('deshacer o reintentar desde otra dimensión no borra lo que se escribió después', async () => {
  const { db, saver } = start([mark()]);
  const before = several(saver, [8, 24, 40]);
  await saver.saveMany(before, { status: 'completed' });
  await saver.save(several(saver, [8])[0], { note: 'cofre con diamantes' });
  await saver.save(several(saver, [24])[0], { note: 'falta el sótano' });
  saver.load('nether', []);
  assert.equal((await saver.restoreMany(before)).error, null);
  const rows = () => Object.fromEntries(db.list('overworld').map((m) => [m.predX, [m.status, m.note]]));
  assert.deepEqual(rows(), { 8: ['found', 'cofre con diamantes'], 24: ['unchecked', 'falta el sótano'] });

  // Un lote que falló, una nota después, y el reintento ya en otra dimensión.
  saver.load('overworld', db.list('overworld'));
  const late = several(saver, [8, 40]);
  db.down = true;
  assert.deepEqual((await saver.saveMany(late, { status: 'missing' })).done, []);
  db.down = false;
  await saver.save(several(saver, [40])[0], { note: 'nueva' });
  saver.load('end', []);
  await saver.saveMany(late, { status: 'missing' });
  assert.deepEqual(rows(), { 8: ['missing', 'cofre con diamantes'], 24: ['unchecked', 'falta el sótano'], 40: ['missing', 'nueva'] });
  assert.equal(saver.getState().marks.size, 0, 'la que se ve no se ensucia');
});

test('si de otra dimensión no se puede leer lo guardado, no se cambia nada', async () => {
  const { db, saver } = start([mark({ note: 'Con herrero' })]);
  const [it] = several(saver, [8]);
  saver.load('nether', []);
  const list = db.list;
  db.list = () => {
    throw new Error('No se pudo leer');
  };
  const { done, error } = await saver.saveMany([it], { status: 'missing' });
  assert.deepEqual([done, error.message, db.calls.length], [[], 'No se pudo leer', 0]);
  assert.equal(await saver.save(it, { status: 'missing' }), false);
  db.list = list;
  assert.equal(await saver.retry(saver.getState().failures[0].id), true);
  assert.deepEqual([db.list('overworld')[0].status, db.list('overworld')[0].note], ['missing', 'Con herrero']);
});

test('deshacer un lote no tira la nota que no se pudo guardar', async () => {
  const { db, saver } = start();
  const before = several(saver, [8]);
  await saver.saveMany(before, { status: 'completed' });
  db.down = true;
  await saver.save(item(saver), { note: 'pendiente', status: 'found' });
  db.down = false;
  await saver.restoreMany(before);
  assert.equal(db.rows.size, 0);
  assert.deepEqual(saver.failureOf('overworld', KEY).patch, { note: 'pendiente' });
  await saver.retry(saver.getState().failures[0].id);
  assert.deepEqual([db.list('overworld')[0].status, db.list('overworld')[0].note], ['unchecked', 'pendiente']);
});

test('un estado puesto en lote reemplaza al que no se había guardado, pero no a la nota', async () => {
  const { db, saver } = start([mark()]);
  db.down = true;
  await saver.save(item(saver), { status: 'missing', note: 'pendiente' });
  db.down = false;
  await saver.saveMany(several(saver, [8]), { status: 'completed' });
  assert.deepEqual(saver.failureOf('overworld', KEY).patch, { note: 'pendiente' });
  assert.equal(statusOf(saver, 8), 'completed');
});

test('las fotos se guardan como lo demás: si falla se pueden reintentar, y quitar el estado en grupo no se las lleva', async () => {
  const db = fakeDb();
  const saver = createMarkSaver({ ...db, genVersion: '26.60' });
  saver.load('overworld', []);
  const item = () => ({ ...toItem('village', 1, 2, saver.getState().marks.get('village|1|2') ?? null), dim: 'overworld' });
  const photos = [{ id: 'a'.repeat(32), width: 1, height: 1, sizeBytes: 1 }];
  db.down = true;
  assert.equal(await saver.save(item(), { photos }), false);
  const [failure] = saver.getState().failures;
  assert.deepEqual(failure.patch, { photos });
  db.down = false;
  assert.equal(await saver.retry(failure.id), true);
  assert.deepEqual(item().mark.photos, photos);

  const before = { ...toItem('village', 1, 2, null), dim: 'overworld' };
  const { error } = await saver.restoreMany([before]);
  assert.equal(error, null);
  assert.equal(item().status, 'unchecked');
  assert.ok(db.rows.has('overworld|village|1|2'), 'la marca sigue, con sus fotos');
});
