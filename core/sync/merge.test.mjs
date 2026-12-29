// Unir el estado de varios dispositivos (planSync + applySyncPlan), sin base ni disco.
// Cada "dispositivo" publica su estado por el mismo camino que el archivo real
// (buildSyncFile → texto → parseSyncFile) y une los de los demás.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildSyncFile, canonicalState, parseSyncFile, serializeSyncFile } from './format.mjs';
import { applySyncPlan, dropReturned, keepRemoved, normalizeWorldName, parseRemoved, parseReviveRecord, planSync, reviveRecord } from './merge.mjs';

const T = (min) => new Date(Date.UTC(2026, 11, 22, 12, 0) + min * 60_000).toISOString();
const ID = { pc: '11111111-1111-4111-8111-111111111111', phone: '22222222-2222-4222-8222-222222222222', tablet: '33333333-3333-4333-8333-333333333333' };

const world = (id, extra = {}) => ({
  id,
  aliases: [],
  name: 'Isla del norte',
  seed: '-1835621934',
  platform: 'xbox',
  gameVersion: '26.60',
  genVersion: '26.60',
  isCustomMap: false,
  createdAt: T(0),
  updatedAt: T(0),
  ...extra,
});
const marker = (id, worldId, extra = {}) => ({
  id,
  worldId,
  dim: 'overworld',
  category: 'base',
  name: 'Casa',
  x: 10,
  y: 64,
  z: -20,
  color: null,
  icon: null,
  note: null,
  contents: null,
  hidden: false,
  createdAt: T(0),
  updatedAt: T(0),
  ...extra,
});
const mark = (worldId, extra = {}) => ({
  worldId,
  dim: 'overworld',
  type: 'village',
  predX: 96,
  predZ: -208,
  status: 'found',
  realX: null,
  realY: null,
  realZ: null,
  note: null,
  added: false,
  genVersion: '26.60',
  updatedAt: T(0),
  ...extra,
});
const state = ({ worlds = [], marks = [], markers = [], deleted = {} } = {}) => ({
  worlds,
  marks,
  markers,
  deleted: { worlds: [], markers: [], marks: [], ...deleted },
});

function device(name, initial = state()) {
  return { name, id: ID[name], state: initial };
}

/** Lo que el dispositivo deja en la carpeta, leído como lo leería otro. */
function published(dev) {
  const file = buildSyncFile({ appVersion: '0.1.0', device: { id: dev.id, name: dev.name }, writtenAt: T(500), state: dev.state });
  return parseSyncFile(serializeSyncFile(file), { expectedDeviceId: dev.id }).state;
}

/** Sincroniza `dev` con lo que publicaron los demás. */
function sync(dev, others, { now = T(1000), revive = null } = {}) {
  const plan = planSync({ local: dev.state, remotes: others.map((o) => ({ deviceId: o.id, state: published(o) })), now, revive });
  dev.state = applySyncPlan(dev.state, plan);
  return plan;
}

/** Lo que ve el usuario, sin ids de mundos (cada dispositivo puede tener el suyo). */
function view(dev) {
  const nameOf = new Map(dev.state.worlds.map((w) => [w.id, `${w.name}|${w.seed}`]));
  const s = canonicalState(dev.state);
  return {
    worlds: s.worlds.map(({ id, aliases, createdAt, ...rest }) => rest).sort((a, b) => a.name.localeCompare(b.name)),
    markers: s.markers.map(({ worldId, createdAt, ...rest }) => ({ ...rest, world: nameOf.get(worldId) })),
    marks: s.marks.map(({ worldId, ...rest }) => ({ ...rest, world: nameOf.get(worldId) })).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  };
}

const noWork = (plan) => assert.equal(plan.hasWork, false, JSON.stringify(plan, null, 1));

describe('dos dispositivos', () => {
  test('un mundo nuevo pasa entero, con el mismo id; sincronizar otra vez no cambia nada', () => {
    const pc = device('pc', state({
      worlds: [world('w1', { platform: 'pc', name: 'Mundo principal' })],
      marks: [mark('w1', { status: 'found', realX: 120, realY: 70, realZ: -190, note: 'Con herrería', genVersion: '1.21.60' })],
      markers: [marker('m1', 'w1', { contents: 'Diamantes' })],
    }));
    const phone = device('phone');

    const plan = sync(phone, [pc]);
    assert.equal(plan.worlds.insert.length, 1);
    assert.equal(plan.changed, true);
    assert.deepEqual(plan.summary, { worlds: 1, marks: 1, markers: 1, removed: 0 });
    assert.equal(phone.state.worlds[0].id, 'w1');
    assert.equal(phone.state.worlds[0].sourceFolder, null);
    // Cada marca conserva su generación y las fechas de quien la escribió.
    assert.equal(phone.state.marks[0].genVersion, '1.21.60');
    assert.equal(phone.state.markers[0].updatedAt, T(0));
    assert.deepEqual(view(phone), view(pc));

    noWork(sync(phone, [pc]));
    noWork(sync(pc, [phone]));
  });

  test('ediciones en conflicto: gana la más nueva, en los dos lados', () => {
    const pc = device('pc', state({ worlds: [world('w1')], markers: [marker('m1', 'w1')], marks: [mark('w1')] }));
    const phone = device('phone');
    sync(phone, [pc]);

    pc.state.markers[0] = { ...pc.state.markers[0], name: 'Casa (PC)', updatedAt: T(5) };
    phone.state.markers[0] = { ...phone.state.markers[0], name: 'Casa (teléfono)', updatedAt: T(6) };
    pc.state.marks[0] = { ...pc.state.marks[0], status: 'completed', note: 'Desde la PC', updatedAt: T(8) };
    phone.state.marks[0] = { ...phone.state.marks[0], status: 'missing', updatedAt: T(7) };

    sync(pc, [phone]);
    sync(phone, [pc]);
    assert.equal(pc.state.markers[0].name, 'Casa (teléfono)');
    assert.equal(pc.state.marks[0].status, 'completed');
    assert.deepEqual(view(pc), view(phone));
    noWork(sync(pc, [phone]));
    noWork(sync(phone, [pc]));
  });

  test('empates: con la misma fecha los dos eligen lo mismo; con el mismo contenido no se toca nada', () => {
    const pc = device('pc', state({ worlds: [world('w1')], markers: [marker('m1', 'w1', { name: 'Alfa', updatedAt: T(3) })] }));
    const phone = device('phone', state({ worlds: [world('w1')], markers: [marker('m1', 'w1', { name: 'Beta', updatedAt: T(3) })] }));
    sync(pc, [phone]);
    sync(phone, [pc]);
    assert.equal(pc.state.markers[0].name, phone.state.markers[0].name);
    assert.equal(pc.state.markers[0].updatedAt, T(3));
    noWork(sync(pc, [phone]));

    const a = device('pc', state({ worlds: [world('w1')], markers: [marker('m1', 'w1')] }));
    const b = device('phone', state({ worlds: [world('w1')], markers: [marker('m1', 'w1')] }));
    noWork(sync(a, [b]));
  });

  test('un borrado viaja; algo editado después del borrado vuelve', () => {
    const pc = device('pc', state({ worlds: [world('w1')], markers: [marker('m1', 'w1'), marker('m2', 'w1', { name: 'Bodega' })] }));
    const phone = device('phone');
    sync(phone, [pc]);

    // La PC borra los dos; el teléfono, sin saberlo, ya había editado m2 después.
    pc.state.markers = [];
    pc.state.deleted.markers = [{ id: 'm1', deletedAt: T(5) }, { id: 'm2', deletedAt: T(5) }];
    phone.state.markers = phone.state.markers.map((m) => (m.id === 'm2' ? { ...m, note: 'La moví', updatedAt: T(6) } : m));

    const onPhone = sync(phone, [pc]);
    assert.deepEqual(onPhone.markers.remove.map((m) => m.id), ['m1']);
    assert.deepEqual(phone.state.markers.map((m) => m.id), ['m2']);
    assert.deepEqual(phone.state.deleted.markers.map((t) => t.id), ['m1']); // la lápida también se queda aquí

    const onPc = sync(pc, [phone]);
    assert.deepEqual(onPc.markers.insert.map((m) => m.id), ['m2']);
    assert.deepEqual(onPc.deleted.markers.remove, ['m2']); // la lápida vieja ya no sirve
    assert.deepEqual(view(pc), view(phone));
    noWork(sync(pc, [phone]));
    noWork(sync(phone, [pc]));
  });

  test('un empate entre borrado y edición lo gana la edición', () => {
    const pc = device('pc', state({ worlds: [world('w1')], deleted: { markers: [{ id: 'm1', deletedAt: T(4) }] } }));
    const phone = device('phone', state({ worlds: [world('w1')], markers: [marker('m1', 'w1', { updatedAt: T(4) })] }));
    sync(phone, [pc]);
    assert.equal(phone.state.markers.length, 1);
  });

  test('quitar una marca viaja, y volver a marcarla después gana', () => {
    const pc = device('pc', state({ worlds: [world('w1')], marks: [mark('w1', { note: 'Revisada' })] }));
    const phone = device('phone');
    sync(phone, [pc]);
    pc.state.marks = [];
    pc.state.deleted.marks = [{ worldId: 'w1', dim: 'overworld', type: 'village', predX: 96, predZ: -208, deletedAt: T(5) }];
    sync(phone, [pc]);
    assert.deepEqual(phone.state.marks, []);

    phone.state.marks = [mark('w1', { status: 'completed', updatedAt: T(9) })];
    phone.state.deleted.marks = [];
    sync(pc, [phone]);
    assert.equal(pc.state.marks[0].status, 'completed');
    assert.deepEqual(pc.state.deleted.marks, []);
    noWork(sync(pc, [phone]));
    noWork(sync(phone, [pc]));
  });

  test('borrar un mundo viaja con todo lo de adentro y avisa para respaldar antes', () => {
    const pc = device('pc', state({ worlds: [world('w1'), world('w2', { name: 'Otro', seed: '1' })], markers: [marker('m1', 'w1')], marks: [mark('w1')] }));
    const phone = device('phone');
    sync(phone, [pc]);
    pc.state.worlds = pc.state.worlds.filter((w) => w.id !== 'w1');
    pc.state.markers = [];
    pc.state.marks = [];
    pc.state.deleted.worlds = [{ id: 'w1', deletedAt: T(5) }];

    const plan = sync(phone, [pc]);
    assert.deepEqual(plan.worlds.remove, [{ id: 'w1', name: 'Isla del norte', deletedAt: T(5) }]);
    assert.deepEqual(phone.state.worlds.map((w) => w.id), ['w2']);
    assert.deepEqual(phone.state.markers, []);
    assert.deepEqual(phone.state.marks, []);
    noWork(sync(phone, [pc]));
    noWork(sync(pc, [phone]));
  });

  test('un mundo borrado en un lado y editado adentro después en el otro se queda y vuelve', () => {
    const pc = device('pc', state({ worlds: [world('w1')], markers: [marker('m1', 'w1')] }));
    const phone = device('phone');
    sync(phone, [pc]);
    pc.state = state({ deleted: { worlds: [{ id: 'w1', deletedAt: T(5) }] } });
    phone.state.markers.push(marker('m2', 'w1', { name: 'Granja nueva', createdAt: T(7), updatedAt: T(7) }));

    const onPhone = sync(phone, [pc]);
    assert.deepEqual(onPhone.worlds.remove, []);
    const onPc = sync(pc, [phone]);
    assert.equal(onPc.worlds.insert.length, 1);
    assert.deepEqual(onPc.deleted.worlds.remove, ['w1']);
    assert.deepEqual(pc.state.markers.map((m) => m.id).sort(), ['m1', 'm2']);
    noWork(sync(pc, [phone]));
    noWork(sync(phone, [pc]));
  });

  test('cambiar la generación en otro dispositivo se avisa para respaldar antes (regla 4)', () => {
    const pc = device('pc', state({ worlds: [world('w1', { genVersion: '1.21.60' })] }));
    const phone = device('phone');
    sync(phone, [pc]);
    pc.state.worlds[0] = { ...pc.state.worlds[0], genVersion: '26.60', updatedAt: T(3) };
    const plan = sync(phone, [pc]);
    assert.deepEqual(plan.genChanges, [{ worldId: 'w1', name: 'Isla del norte', from: '1.21.60', to: '26.60' }]);
    assert.equal(phone.state.worlds[0].genVersion, '26.60');
  });
});

describe('el mismo mundo agregado en dos dispositivos', () => {
  test('se une por seed, plataforma y nombre, guarda el alias y ya no depende del nombre', () => {
    const pc = device('pc', state({ worlds: [world('a', { name: 'Isla del Norte ' })], markers: [marker('m-pc', 'a', { name: 'Faro' })] }));
    const phone = device('phone', state({ worlds: [world('b', { createdAt: T(2), updatedAt: T(2) })], markers: [marker('m-tel', 'b', { name: 'Muelle' })] }));

    const onPc = sync(pc, [phone]);
    assert.deepEqual(onPc.worlds.insert, []);
    assert.deepEqual(onPc.worlds.aliases, [{ alias: 'b', worldId: 'a' }]);
    // El nombre más reciente gana en los dos.
    assert.equal(pc.state.worlds[0].name, 'Isla del norte');
    assert.deepEqual(pc.state.markers.map((m) => [m.name, m.worldId]).sort(), [['Faro', 'a'], ['Muelle', 'a']]);

    sync(phone, [pc]);
    assert.deepEqual(phone.state.worlds.map((w) => [w.id, w.aliases]), [['b', ['a']]]);
    assert.deepEqual(view(pc), view(phone));

    // Cambiar el nombre en un lado ya no los separa.
    pc.state.worlds[0] = { ...pc.state.worlds[0], name: 'Isla grande', updatedAt: T(10) };
    sync(phone, [pc]);
    assert.equal(phone.state.worlds.length, 1);
    assert.equal(phone.state.worlds[0].name, 'Isla grande');
    noWork(sync(pc, [phone]));
    noWork(sync(phone, [pc]));
  });

  test('no se unen si cambia la seed o la plataforma', () => {
    const pc = device('pc', state({ worlds: [world('a'), world('c', { name: 'Casa', platform: 'pc' })] }));
    const phone = device('phone', state({ worlds: [world('b', { seed: '42' }), world('d', { name: 'casa' })] }));
    const plan = sync(pc, [phone]);
    assert.deepEqual(plan.worlds.aliases, []);
    assert.deepEqual(plan.worlds.insert.map((w) => w.id).sort(), ['b', 'd']);
  });

  test('dos mundos distintos de un mismo dispositivo nunca se juntan en uno', () => {
    const pc = device('pc', state({ worlds: [world('a')] }));
    const phone = device('phone', state({ worlds: [world('b'), world('b2', { createdAt: T(1) })] }));
    sync(pc, [phone]);
    assert.equal(pc.state.worlds.length, 2);
    sync(phone, [pc]);
    assert.equal(phone.state.worlds.length, 2);
    noWork(sync(pc, [phone]));
    noWork(sync(phone, [pc]));
  });

  test('un mundo borrado y vuelto a agregar no se une con la copia vieja del otro', () => {
    const pc = device('pc', state({ worlds: [world('a')], markers: [marker('m1', 'a')] }));
    const phone = device('phone');
    sync(phone, [pc]);
    // En la PC se borra y se vuelve a escribir el mismo mundo de Xbox.
    pc.state = state({ worlds: [world('a2', { createdAt: T(6), updatedAt: T(6) })], deleted: { worlds: [{ id: 'a', deletedAt: T(5) }] } });

    sync(pc, [phone]);
    assert.deepEqual(pc.state.worlds.map((w) => w.id), ['a2']);
    assert.deepEqual(pc.state.markers, []);
    sync(phone, [pc]);
    assert.deepEqual(phone.state.worlds.map((w) => w.id), ['a2']);
    assert.deepEqual(phone.state.markers, []);
    noWork(sync(pc, [phone]));
    noWork(sync(phone, [pc]));
  });

  test('el nombre se compara sin mayúsculas ni espacios de más', () => {
    assert.equal(normalizeWorldName('  Isla   del NORTE '), 'isla del norte');
  });
});

describe('tres dispositivos', () => {
  test('cada uno agrega el mismo mundo y edita cosas: todos terminan igual', () => {
    const pc = device('pc', state({ worlds: [world('a')], markers: [marker('m1', 'a', { name: 'Base' })] }));
    const phone = device('phone', state({ worlds: [world('b', { createdAt: T(1) })], marks: [mark('b', { status: 'completed', updatedAt: T(2) })] }));
    const tablet = device('tablet', state({ worlds: [world('c', { createdAt: T(2), name: 'ISLA DEL NORTE' })], markers: [marker('m3', 'c', { name: 'Mina' })] }));
    const all = [pc, phone, tablet];
    for (let round = 0; round < 2; round++) for (const dev of all) sync(dev, all.filter((o) => o !== dev));

    for (const dev of all) assert.equal(dev.state.worlds.length, 1, dev.name);
    assert.deepEqual(view(pc), view(phone));
    assert.deepEqual(view(pc), view(tablet));
    assert.deepEqual(pc.state.markers.map((m) => m.name).sort(), ['Base', 'Mina']);
    for (const dev of all) noWork(sync(dev, all.filter((o) => o !== dev)));
  });

  test('un borrado llega aunque el que borró ya no esté en la carpeta', () => {
    const pc = device('pc', state({ worlds: [world('w1')], markers: [marker('m1', 'w1')] }));
    const phone = device('phone');
    const tablet = device('tablet');
    sync(phone, [pc]);
    sync(tablet, [pc]);
    pc.state.markers = [];
    pc.state.deleted.markers = [{ id: 'm1', deletedAt: T(5) }];
    sync(phone, [pc, tablet]);
    // La PC se va; la tableta solo ve al teléfono, que guardó la lápida.
    sync(tablet, [phone]);
    assert.deepEqual(tablet.state.markers, []);
  });
});

describe('después de restaurar un respaldo', () => {
  test('lo que el respaldo trae y ya estaba borrado vuelve en todos, aunque los relojes no coincidan', () => {
    const pc = device('pc', state({ worlds: [world('w1')], markers: [marker('m1', 'w1')], marks: [mark('w1')] }));
    const phone = device('phone');
    sync(phone, [pc]);
    const backup = structuredClone(pc.state);
    // El teléfono (con el reloj una hora adelantado) borra el mundo y la PC se entera.
    phone.state = state({ deleted: { worlds: [{ id: 'w1', deletedAt: T(60) }] } });
    sync(pc, [phone]);
    assert.deepEqual(pc.state.worlds, []);

    // La PC restaura el respaldo de antes: recuerda las lápidas que ya conocía.
    const revive = reviveRecord(pc.state.deleted);
    pc.state = backup;
    const plan = sync(pc, [phone], { now: T(11), revive });
    assert.deepEqual(plan.worlds.remove, []);
    assert.equal(plan.revived, 1);
    // "Editado" justo después del borrado, porque el reloj del teléfono iba adelantado.
    assert.equal(pc.state.worlds[0].updatedAt, new Date(Date.parse(T(60)) + 1).toISOString());
    assert.deepEqual(pc.state.deleted.worlds, []);
    sync(phone, [pc]);
    assert.equal(phone.state.worlds.length, 1);
    assert.equal(phone.state.markers.length, 1);
    assert.deepEqual(phone.state.deleted.worlds, []);
    noWork(sync(pc, [phone]));
    noWork(sync(phone, [pc]));
  });

  test('un borrado que llega después de restaurar sí se aplica', () => {
    const pc = device('pc', state({ worlds: [world('w1')], markers: [marker('m1', 'w1')] }));
    const phone = device('phone', state({ worlds: [world('w1')], deleted: { markers: [{ id: 'm1', deletedAt: T(1) }] } }));
    // Al restaurar la PC no conocía ese borrado (aunque su fecha sea vieja).
    const plan = sync(pc, [phone], { revive: reviveRecord(state().deleted) });
    assert.deepEqual(plan.markers.remove.map((m) => m.id), ['m1']);
  });

  test('el registro de lo que se conocía se guarda como texto y se lee de vuelta', () => {
    const record = reviveRecord(
      { worlds: [{ id: 'w1', deletedAt: T(1) }], markers: [], marks: [{ worldId: 'w1', dim: 'overworld', type: 'village', predX: 1, predZ: 2, deletedAt: T(2) }] },
      { worlds: { w0: T(0) }, markers: {}, marks: {} },
    );
    assert.deepEqual(record, { worlds: { w0: T(0), w1: T(1) }, markers: {}, marks: { 'w1|overworld|village|1|2': T(2) } });
    assert.deepEqual(parseReviveRecord(JSON.stringify(record)), record);
    assert.equal(parseReviveRecord('{"worlds": 1}'), null);
    assert.equal(parseReviveRecord('no es json'), null);
    assert.equal(parseReviveRecord(null), null);
  });
});

describe('borrar algo de adentro también es tocar el mundo', () => {
  const tomb = (id, worldId, min) => ({ id, worldId, deletedAt: T(min) });

  test('una lápida vieja del mundo no lo borra porque se borró un marcador', () => {
    // El mundo se borró en la PC (T5), pero el teléfono lo había editado adentro después (T6): se queda.
    const pc = device('pc', state({ worlds: [world('w1')] }));
    const phone = device('phone', state({ worlds: [world('w1')], markers: [marker('m1', 'w1', { updatedAt: T(6) })] }));
    const tablet = device('tablet', state({ deleted: { worlds: [{ id: 'w1', deletedAt: T(5) }] } }));
    sync(phone, [tablet]);
    sync(pc, [phone, tablet]);
    // Se borra justo el marcador que lo salvó. La tablet, apagada, sigue publicando su lápida.
    phone.state.markers = [];
    phone.state.deleted.markers = [tomb('m1', 'w1', 9)];
    assert.deepEqual(sync(phone, [pc, tablet]).worlds.remove, []);
    assert.deepEqual(sync(pc, [phone, tablet]).worlds.remove, []);
    assert.deepEqual([pc, phone].map((d) => d.state.worlds.map((w) => w.id)), [['w1'], ['w1']]);
    sync(tablet, [pc, phone]);
    assert.deepEqual(tablet.state.worlds.map((w) => w.id), ['w1']);
    for (const [a, others] of [[pc, [phone, tablet]], [phone, [pc, tablet]], [tablet, [pc, phone]]]) noWork(sync(a, others));
  });

  test('tampoco si el marcador se borró en una versión que no dice de qué mundo era', () => {
    const phone = device('phone', state({ worlds: [world('w1')], markers: [marker('m1', 'w1', { updatedAt: T(6) })] }));
    const pc = device('pc', state({ deleted: { worlds: [{ id: 'w1', deletedAt: T(5) }] } }));
    sync(phone, [pc]);
    // El mundo que gana contra la lápida se queda con una fecha más nueva que ella.
    assert.ok(phone.state.worlds[0].updatedAt > T(5));
    phone.state.markers = [];
    phone.state.deleted.markers = [{ id: 'm1', deletedAt: T(9), worldId: null }];
    sync(phone, [pc]);
    assert.deepEqual(phone.state.worlds.map((w) => w.id), ['w1']);
  });

  test('borrar el mundo después de borrar algo adentro sí lo borra', () => {
    const phone = device('phone', state({ worlds: [world('w1')], deleted: { markers: [tomb('m1', 'w1', 9)] } }));
    const pc = device('pc', state({ deleted: { worlds: [{ id: 'w1', deletedAt: T(10) }] } }));
    sync(phone, [pc]);
    assert.deepEqual(phone.state.worlds, []);
  });

  test('borrar uno de dos mundos iguales no borra el otro, aunque después se unan', () => {
    // La PC tenía dos mundos con la misma seed y borró w2; el teléfono dice que w1 y w2 son el mismo.
    const pc = device('pc', state({ worlds: [world('w1')], deleted: { worlds: [{ id: 'w2', deletedAt: T(9) }] } }));
    const phone = device('phone', state({ worlds: [world('w1', { aliases: ['w2'] })] }));
    sync(phone, [pc]);
    sync(pc, [phone]);
    assert.deepEqual([pc, phone].map((d) => d.state.worlds.map((w) => w.id)), [['w1'], ['w1']]);
    noWork(sync(phone, [pc]));
    noWork(sync(pc, [phone]));
  });
});

describe('la plataforma del mundo', () => {
  test('viaja al cambiarla y el mundo se sigue reconociendo por su id', () => {
    const pc = device('pc', state({ worlds: [world('w1')], markers: [marker('m1', 'w1')] }));
    const phone = device('phone');
    sync(phone, [pc]);
    pc.state.worlds[0] = { ...pc.state.worlds[0], platform: 'playstation', platformAt: T(5), updatedAt: T(5) };
    const plan = sync(phone, [pc]);
    assert.deepEqual([plan.worlds.insert.length, plan.worlds.update.length, plan.conflicts.length], [0, 1, 0]);
    assert.deepEqual(phone.state.worlds.map((w) => [w.id, w.platform]), [['w1', 'playstation']]);
    noWork(sync(phone, [pc]));
    noWork(sync(pc, [phone]));
  });

  test('también por un alias; por seed y nombre se sigue pidiendo la misma', () => {
    const pc = device('pc', state({ worlds: [world('w1', { platform: 'switch', platformAt: T(5) })] }));
    const linked = device('phone', state({ worlds: [world('w2', { aliases: ['w1'] })] }));
    sync(linked, [pc]);
    assert.deepEqual(linked.state.worlds.map((w) => [w.id, w.platform]), [['w2', 'switch']]);
    const apart = device('tablet', state({ worlds: [world('w3')] }));
    sync(apart, [pc]);
    assert.equal(apart.state.worlds.length, 2);
  });

  test('un dispositivo con la 0.5.0 no regresa la de antes, aunque edite el mundo después o en la misma fecha', () => {
    const phone = device('phone', state({ worlds: [world('w1', { platform: 'playstation', platformAt: T(5), updatedAt: T(5) })] }));
    for (const updatedAt of [T(5), T(9)]) {
      // La 0.5.0 no conoce `platformAt` y sigue diciendo la plataforma que ella tiene.
      const old = device('pc', state({ worlds: [world('w1', { name: 'Isla nueva', platform: 'xbox', updatedAt })] }));
      sync(phone, [old]);
      assert.equal(phone.state.worlds[0].platform, 'playstation');
    }
    assert.equal(phone.state.worlds[0].name, 'Isla nueva'); // lo demás sí es lo último
  });

  test('si se cambió en los dos lados gana la última, sin importar quién editó lo demás después', () => {
    const pc = device('pc', state({ worlds: [world('w1', { platform: 'switch', platformAt: T(6), updatedAt: T(6) })] }));
    const phone = device('phone', state({ worlds: [world('w1', { platform: 'mobile', platformAt: T(5), name: 'Otra', updatedAt: T(8) })] }));
    sync(pc, [phone]);
    sync(phone, [pc]);
    for (const d of [pc, phone]) assert.deepEqual(d.state.worlds.map((w) => [w.platform, w.name]), [['switch', 'Otra']]);
    noWork(sync(pc, [phone]));
  });
});

describe('el mapa real del mundo', () => {
  const map = (n, extra = {}) => ({ id: `5a3c1d10-0000-4000-8000-00000000000${n}`, name: `Copia ${n}`, readAt: T(0), parts: 2, sizeBytes: 100, ...extra });
  const has = (dev) => dev.state.worlds.map((w) => w.realMap?.name ?? null);

  test('gana el que se ligó o se quitó al último, sin importar quién editó lo demás después', () => {
    const pc = device('pc', state({ worlds: [world('w1', { realMap: map(1), realMapAt: T(6) })] }));
    const phone = device('phone', state({ worlds: [world('w1', { realMap: map(2), realMapAt: T(5), name: 'Otra', updatedAt: T(8) })] }));
    sync(pc, [phone]);
    sync(phone, [pc]);
    for (const d of [pc, phone]) assert.deepEqual([has(d), d.state.worlds[0].name], [['Copia 1'], 'Otra']);
    noWork(sync(pc, [phone]));
    phone.state.worlds[0] = { ...phone.state.worlds[0], realMap: null, realMapAt: T(7) };
    sync(pc, [phone]);
    assert.deepEqual([has(pc), pc.state.worlds[0].realMapAt], [[null], T(7)]);
    noWork(sync(phone, [pc]));
  });

  test('un dispositivo que no lo conoce no lo quita, aunque edite el mundo después', () => {
    const phone = device('phone', state({ worlds: [world('w1', { realMap: map(1), realMapAt: T(5) })] }));
    sync(phone, [device('pc', state({ worlds: [world('w1', { name: 'Isla nueva', updatedAt: T(9) })] }))]);
    assert.deepEqual([has(phone), phone.state.worlds[0].name], [['Copia 1'], 'Isla nueva']);
  });

  test('con la misma fecha, todos los dispositivos terminan con el mismo', () => {
    const start = () => [map(1), map(2), null].map((realMap, i) => device(['pc', 'phone', 'tablet'][i], state({ worlds: [world('w1', { realMap, realMapAt: T(5) })] })));
    for (const order of [[0, 1, 2], [2, 1, 0], [1, 0, 2]]) {
      const all = start();
      for (const i of [...order, ...order]) sync(all[i], all.filter((d) => d !== all[i]));
      assert.deepEqual(all.map(has), [['Copia 2'], ['Copia 2'], ['Copia 2']]);
      for (const d of all) noWork(sync(d, all.filter((x) => x !== d)));
    }
  });

  test('llega con un mundo nuevo, y al juntar dos se queda el que se ligó al último', () => {
    const pc = device('pc', state({ worlds: [world('w1', { realMap: map(1), realMapAt: T(3) }), world('w2', { name: 'Otra', realMap: map(2), realMapAt: T(4) })] }));
    const phone = device('phone');
    sync(phone, [pc]);
    assert.deepEqual(has(phone).sort(), ['Copia 1', 'Copia 2']);
    const linked = device('tablet', state({ worlds: [world('w1', { aliases: ['w2'] })] }));
    const plan = sync(pc, [linked]);
    assert.equal(plan.worlds.join.length, 1);
    assert.deepEqual(has(pc), ['Copia 2']);
  });

  test('un mundo que se quitó aquí vuelve con su mapa real si otro dispositivo lo trae de vuelta', () => {
    const before = state({ worlds: [world('w1', { realMap: map(1), realMapAt: T(3) })] });
    const plan = planSync({ local: before, remotes: [{ deviceId: ID.phone, state: state({ deleted: { worlds: [{ id: 'w1', deletedAt: T(5) }] } }) }], now: T(6) });
    assert.equal(plan.worlds.remove.length, 1);
    const removed = parseRemoved(JSON.stringify(keepRemoved(before, plan)));
    const pc = applySyncPlan(before, plan);
    const back = planSync({ local: pc, remotes: [{ deviceId: ID.tablet, state: state({ worlds: [world('w1', { updatedAt: T(9) })] }) }], now: T(10), removed });
    assert.deepEqual(applySyncPlan(pc, back).worlds.map((w) => w.realMap.name), ['Copia 1']);
  });
});

describe('las estructuras agregadas', () => {
  const one = (name, extra) => device(name, state({ worlds: [world('w1')], marks: [mark('w1', extra)] }));
  const has = (dev) => dev.state.marks.map((m) => [m.status, Boolean(m.added)]);

  test('pasan a los demás y sincronizar otra vez no cambia nada', () => {
    const pc = one('pc', { added: true });
    const phone = device('phone');
    sync(phone, [pc]);
    assert.deepEqual(has(phone), [['found', true]]);
    noWork(sync(phone, [pc]));
    noWork(sync(pc, [phone]));
  });

  test('una versión que no las conoce las puede editar, pero siguen siendo agregadas', () => {
    const pc = one('pc', { added: true });
    const old = one('phone', { status: 'completed', updatedAt: T(5) });
    const tablet = device('tablet');
    sync(pc, [old]);
    sync(tablet, [old, one('pc', { added: true })]);
    for (const d of [pc, tablet]) assert.deepEqual(has(d), [['completed', true]]);
    noWork(sync(pc, [old]));
    // Aunque no cambie nada más, el que no lo sabía se entera.
    const late = one('phone');
    sync(late, [one('pc', { added: true })]);
    assert.deepEqual(has(late), [['found', true]]);
  });

  test('si se quitó, lo que se marque después en ese lugar ya no es agregado', () => {
    const key = { worldId: 'w1', dim: 'overworld', type: 'village', predX: 96, predZ: -208 };
    const pc = one('pc', { updatedAt: T(9) });
    pc.state.deleted.marks.push({ ...key, deletedAt: T(5) });
    const phone = one('phone', { added: true, updatedAt: T(1) });
    sync(phone, [pc]);
    sync(pc, [phone]);
    for (const d of [pc, phone]) assert.deepEqual(has(d), [['found', false]]);
  });

  test('al juntar dos mundos que eran el mismo no se pierde', () => {
    const two = state({
      worlds: [world('w1'), world('w2', { name: 'Otra', createdAt: T(1) })],
      marks: [mark('w1', { added: true }), mark('w2', { status: 'completed', updatedAt: T(5) })],
    });
    const pc = device('pc', two);
    const phone = device('phone', state({ worlds: [world('w1', { aliases: ['w2'] })] }));
    sync(pc, [phone]);
    assert.deepEqual([pc.state.worlds.length, has(pc)], [1, [['completed', true]]]);
  });
});

describe('lo oculto', () => {
  /** Un dispositivo con una versión que no lo conoce: no lo dice de un marcador y ve la estructura sin revisar. */
  const oldState = (s) => ({ ...s, markers: s.markers.map(({ hidden, ...m }) => m), marks: s.marks.map((m) => (m.status === 'hidden' ? { ...m, status: 'unchecked' } : m)) });
  const one = (name, { mark: m, marker: k } = {}) => device(name, state({ worlds: [world('w1')], marks: [mark('w1', m)], markers: [marker('m1', 'w1', k)] }));
  const has = (dev) => [dev.state.marks[0].status, dev.state.markers[0].hidden];
  const HIDE = { mark: { status: 'hidden', updatedAt: T(5) }, marker: { hidden: true, updatedAt: T(5) } };

  test('pasa a los demás, y volver a mostrarlo también', () => {
    const pc = one('pc', HIDE);
    const phone = one('phone');
    sync(phone, [pc]);
    assert.deepEqual(has(phone), ['hidden', true]);
    noWork(sync(phone, [pc]));
    noWork(sync(pc, [phone]));
    phone.state.markers[0] = { ...phone.state.markers[0], hidden: false, updatedAt: T(8) };
    phone.state.marks[0] = { ...phone.state.marks[0], status: 'found', updatedAt: T(8) };
    sync(pc, [phone]);
    assert.deepEqual(has(pc), ['found', false]);
  });

  test('el archivo lo lee cualquier versión', () => {
    const raw = JSON.parse(serializeSyncFile(buildSyncFile({ appVersion: '0.1.0', device: { id: ID.pc, name: 'PC' }, writtenAt: T(9), state: one('pc', HIDE).state })));
    assert.equal(raw.format, 1);
    assert.deepEqual([raw.marks[0].status, raw.marks[0].hidden, raw.markers[0].hidden], ['unchecked', true, true]);
  });

  test('una versión que no lo conoce no lo vuelve a mostrar', () => {
    const pc = one('pc', HIDE);
    const old = device('phone', oldState(pc.state));
    noWork(sync(pc, [old]));
    const tablet = device('tablet');
    sync(tablet, [old, pc]);
    assert.deepEqual(has(tablet), ['hidden', true]);
    old.state.markers[0] = { ...old.state.markers[0], name: 'Otro nombre', updatedAt: T(9) };
    sync(pc, [old]);
    assert.deepEqual([pc.state.markers[0].name, ...has(pc)], ['Otro nombre', 'hidden', true]);
  });
});

describe('el área de un marcador', () => {
  const circle = (r) => ({ shape: 'circle', r });
  const one = (name, extra) => device(name, state({ worlds: [world('w1')], markers: [marker('m1', 'w1', extra)] }));
  const has = (dev) => dev.state.markers[0].area;
  /** Lo que publica una versión que no la conoce. */
  const old = (dev, extra = {}) => device('phone', { ...dev.state, markers: dev.state.markers.map(({ area, ...m }) => ({ ...m, ...extra })) });

  test('pasa a los demás, y cambiarla o quitarla también', () => {
    const pc = one('pc', { area: circle(10) });
    const phone = device('phone');
    sync(phone, [pc]);
    assert.deepEqual(has(phone), circle(10));
    noWork(sync(phone, [pc]));
    noWork(sync(pc, [phone]));
    phone.state.markers[0] = { ...phone.state.markers[0], area: { shape: 'polygon', points: [[0, 0], [9, 0], [0, 9]] }, updatedAt: T(5) };
    assert.equal(sync(pc, [phone]).summary.markers, 1);
    assert.deepEqual(has(pc), has(phone));
    pc.state.markers[0] = { ...pc.state.markers[0], area: null, updatedAt: T(8) };
    sync(phone, [pc]);
    assert.equal(has(phone), null, 'quitarla no es lo mismo que no saberlo');
    noWork(sync(pc, [phone]));
  });

  test('una versión que no la conoce puede mover el marcador, y la zona se mueve con él', () => {
    const pc = one('pc', { area: circle(10) });
    noWork(sync(pc, [old(pc)]));
    sync(pc, [old(pc, { x: 500, updatedAt: T(9) })]);
    assert.deepEqual([pc.state.markers[0].x, has(pc)], [500, circle(10)]);
    // Quien la recibe de los dos se queda con la que se sabe.
    const tablet = device('tablet');
    sync(tablet, [old(pc), pc]);
    assert.deepEqual(has(tablet), circle(10));
    // Quien solo tiene lo de esa versión no dice que no hay: al editarlo tampoco la borra.
    const late = device('tablet');
    sync(late, [old(pc)]);
    assert.equal('area' in late.state.markers[0], false);
    late.state.markers[0] = { ...late.state.markers[0], name: 'Otro nombre', updatedAt: T(12) };
    sync(pc, [late]);
    assert.deepEqual([pc.state.markers[0].name, has(pc)], ['Otro nombre', circle(10)]);
  });

  test('una forma que esta versión no entiende no borra la de aquí', () => {
    const pc = one('pc', { area: circle(10) });
    const file = JSON.parse(serializeSyncFile(buildSyncFile({ appVersion: '9.0.0', device: { id: ID.phone, name: 'Teléfono' }, writtenAt: T(9), state: one('phone', { name: 'Otra', updatedAt: T(9) }).state })));
    file.markers[0].area = { shape: 'star', arms: 5 };
    const plan = planSync({ local: pc.state, remotes: [{ deviceId: ID.phone, state: parseSyncFile(JSON.stringify(file)).state }], now: T(10) });
    assert.deepEqual(applySyncPlan(pc.state, plan).markers.map((m) => [m.name, m.area]), [['Otra', circle(10)]]);
  });

  test('con la misma fecha todos terminan igual, y el área es la del marcador que dio la posición', () => {
    const start = () => [['pc', 5, 10], ['phone', 90, 20], ['tablet', 40, null]].map(([name, x, r]) => one(name, { x, area: r && circle(r), updatedAt: T(5) }));
    const ends = [[0, 1, 2], [2, 1, 0], [1, 0, 2]].map((order) => {
      const all = start();
      for (const i of [...order, ...order]) sync(all[i], all.filter((d) => d !== all[i]));
      for (const d of all) noWork(sync(d, all.filter((x) => x !== d)));
      const [first, ...rest] = all.map((d) => [d.state.markers[0].x, has(d)]);
      for (const other of rest) assert.deepEqual(other, first);
      return first;
    });
    assert.deepEqual(ends, [ends[0], ends[0], ends[0]]);
    assert.ok(start().some((d) => d.state.markers[0].x === ends[0][0] && JSON.stringify(has(d)) === JSON.stringify(ends[0][1])), 'no mezcla dos');
  });

  test('se guarda con lo de un mundo que otro dispositivo borró', () => {
    const pc = one('pc', { area: circle(10) });
    const plan = planSync({ local: pc.state, remotes: [{ deviceId: ID.phone, state: state({ deleted: { worlds: [{ id: 'w1', deletedAt: T(9) }] } }) }], now: T(10) });
    const removed = parseRemoved(JSON.stringify(keepRemoved(pc.state, plan)));
    assert.deepEqual(removed.markers[0].area, circle(10));
  });
});

describe('las fotos de un marcador', () => {
  const photo = (n) => ({ id: String(n).repeat(32), width: 2560, height: 1440, sizeBytes: 100 });
  const has = (dev) => dev.state.markers.map((m) => m.photos.map((p) => p.id[0]).join(''));
  const one = (name, extra) => device(name, state({ worlds: [world('w1')], markers: [marker('m1', 'w1', extra)] }));

  test('se queda la lista completa que se cambió al último, sin importar quién editó lo demás después', () => {
    const pc = one('pc', { photos: [photo(1), photo(2)], photosAt: T(6) });
    const phone = one('phone', { photos: [photo(3)], photosAt: T(5), name: 'Otra', updatedAt: T(8) });
    sync(pc, [phone]);
    sync(phone, [pc]);
    for (const d of [pc, phone]) assert.deepEqual([has(d), d.state.markers[0].name], [['12'], 'Otra']);
    noWork(sync(pc, [phone]));
    phone.state.markers[0] = { ...phone.state.markers[0], photos: [], photosAt: T(9) };
    sync(pc, [phone]);
    assert.deepEqual([has(pc), pc.state.markers[0].photosAt], [[''], T(9)], 'quitarlas también llega');
    noWork(sync(phone, [pc]));
  });

  test('una versión de antes no las quita, aunque edite el marcador después', () => {
    const phone = one('phone', { photos: [photo(1)], photosAt: T(5) });
    const old = one('pc', { name: 'Casa nueva', updatedAt: T(9) }); // no dice nada de fotos
    sync(phone, [old]);
    assert.deepEqual([has(phone), phone.state.markers[0].name], [['1'], 'Casa nueva']);
    noWork(sync(phone, [old]));
  });

  test('unas que esta versión no entiende tampoco', () => {
    const pc = one('pc', { photos: [photo(1)], photosAt: T(5) });
    const file = JSON.parse(serializeSyncFile(buildSyncFile({ appVersion: '9.0.0', device: { id: ID.phone, name: 'Teléfono' }, writtenAt: T(9), state: one('phone', { name: 'Otra', updatedAt: T(9) }).state })));
    Object.assign(file.markers[0], { photos: [{ ref: 'otro formato' }], photosAt: T(9) });
    const read = parseSyncFile(JSON.stringify(file)).state;
    assert.equal(read.markers[0].photosUnread, true);
    const plan = planSync({ local: pc.state, remotes: [{ deviceId: ID.phone, state: read }], now: T(10) });
    assert.deepEqual(applySyncPlan(pc.state, plan).markers.map((m) => [m.name, m.photos]), [['Otra', [photo(1)]]]);
  });

  test('con la misma fecha, todos los dispositivos terminan con las mismas', () => {
    const start = () => [[photo(1)], [photo(2)], []].map((photos, i) => one(['pc', 'phone', 'tablet'][i], { photos, photosAt: T(5) }));
    for (const order of [[0, 1, 2], [2, 1, 0], [1, 0, 2]]) {
      const all = start();
      for (const i of [...order, ...order]) sync(all[i], all.filter((d) => d !== all[i]));
      assert.deepEqual(all.map(has), [['2'], ['2'], ['2']]);
      for (const d of all) noWork(sync(d, all.filter((x) => x !== d)));
    }
  });
});

describe('las fotos de una estructura', () => {
  const photo = (n) => ({ id: String(n).repeat(32), width: 2560, height: 1440, sizeBytes: 100 });
  const has = (dev) => dev.state.marks.map((m) => (m.photos ?? []).map((p) => p.id[0]).join(''));
  const one = (name, extra) => device(name, state({ worlds: [world('w1')], marks: [mark('w1', extra)] }));

  test('se queda la lista que se cambió al último, sin importar quién cambió el estado después', () => {
    const pc = one('pc', { photos: [photo(1), photo(2)], photosAt: T(6) });
    const phone = one('phone', { photos: [photo(3)], photosAt: T(5), status: 'completed', updatedAt: T(8) });
    sync(pc, [phone]);
    sync(phone, [pc]);
    for (const d of [pc, phone]) assert.deepEqual([has(d), d.state.marks[0].status], [['12'], 'completed']);
    noWork(sync(pc, [phone]));
    phone.state.marks[0] = { ...phone.state.marks[0], photos: [], photosAt: T(9) };
    sync(pc, [phone]);
    assert.deepEqual([has(pc), pc.state.marks[0].photosAt], [[''], T(9)], 'quitarlas también llega');
    noWork(sync(phone, [pc]));
  });

  test('una versión de antes no las quita, aunque cambie la marca después; y su "movida" es encontrada', () => {
    const phone = one('phone', { photos: [photo(1)], photosAt: T(5) });
    const old = one('pc', { status: 'missing', updatedAt: T(9) }); // no dice nada de fotos
    sync(phone, [old]);
    assert.deepEqual([has(phone), phone.state.marks[0].status], [['1'], 'missing']);
    noWork(sync(phone, [old]));
    const moved = one('pc', { status: 'moved', realX: 1, realZ: 2, updatedAt: T(10) });
    sync(phone, [moved]);
    assert.deepEqual([has(phone), phone.state.marks[0].status, phone.state.marks[0].realX], [['1'], 'found', 1]);
    noWork(sync(phone, [moved]));
  });

  test('llegan a un dispositivo sin la marca, y se van con ella', () => {
    const pc = one('pc', { photos: [photo(1)], photosAt: T(5) });
    const phone = device('phone');
    sync(phone, [pc]);
    assert.deepEqual(has(phone), ['1']);
    pc.state = { ...pc.state, marks: [], deleted: { ...pc.state.deleted, marks: [{ worldId: 'w1', dim: 'overworld', type: 'village', predX: 96, predZ: -208, deletedAt: T(9) }] } };
    sync(phone, [pc]);
    assert.deepEqual(has(phone), []);
  });

  test('con la misma fecha, todos los dispositivos terminan con las mismas', () => {
    const start = () => [[photo(1)], [photo(2)], []].map((photos, i) => one(['pc', 'phone', 'tablet'][i], { photos, photosAt: T(5) }));
    for (const order of [[0, 1, 2], [2, 1, 0], [1, 0, 2]]) {
      const all = start();
      for (const i of [...order, ...order]) sync(all[i], all.filter((d) => d !== all[i]));
      assert.deepEqual(all.map(has), [['2'], ['2'], ['2']]);
      for (const d of all) noWork(sync(d, all.filter((x) => x !== d)));
    }
  });

  test('se guardan con lo de un mundo que otro dispositivo borró, y lo que guardó una versión de antes se entiende', () => {
    const pc = one('pc', { photos: [photo(1)], photosAt: T(5) });
    const plan = planSync({ local: pc.state, remotes: [{ deviceId: ID.phone, state: state({ deleted: { worlds: [{ id: 'w1', deletedAt: T(9) }] } }) }], now: T(10) });
    const kept = keepRemoved(pc.state, plan);
    assert.deepEqual(parseRemoved(JSON.stringify(kept)).marks[0].photos, [photo(1)]);
    kept.marks[0] = { ...kept.marks[0], status: 'moved' };
    assert.equal(parseRemoved(JSON.stringify(kept)).marks[0].status, 'found');
  });
});

describe('el mismo id de marcador en dos mundos', () => {
  // El mismo .atlas.json importado como mundo nuevo en dos dispositivos, con otro nombre en uno.
  const both = () => [
    device('pc', state({ worlds: [world('w1')], markers: [marker('m1', 'w1'), marker('m2', 'w1', { name: 'Bodega' })] })),
    device('phone', state({ worlds: [world('w2', { name: 'Isla (importado)', createdAt: T(1) })], markers: [marker('m1', 'w2'), marker('m2', 'w2', { name: 'Bodega' })] })),
  ];
  const inWorld = (dev, id) => dev.state.markers.filter((m) => m.worldId === id).map((m) => m.name).sort();

  test('cada mundo se queda con los suyos, con los mismos ids en los dos', () => {
    const [pc, phone] = both();
    sync(pc, [phone]);
    sync(phone, [pc]);
    sync(pc, [phone]);
    for (const d of [pc, phone]) {
      assert.deepEqual(inWorld(d, 'w1'), ['Bodega', 'Casa']);
      assert.deepEqual(inWorld(d, 'w2'), ['Bodega', 'Casa']);
      assert.equal(new Set(d.state.markers.map((m) => m.id)).size, 4);
    }
    assert.deepEqual(view(pc), view(phone));
    noWork(sync(pc, [phone]));
    noWork(sync(phone, [pc]));
  });

  test('editar o borrar uno no toca al del otro mundo', () => {
    const [pc, phone] = both();
    sync(pc, [phone]);
    sync(phone, [pc]);
    sync(pc, [phone]);
    pc.state.markers = pc.state.markers.map((m) => (m.worldId === 'w1' && m.name === 'Casa' ? { ...m, name: 'Casa vieja', updatedAt: T(20) } : m));
    const gone = phone.state.markers.find((m) => m.worldId === 'w2' && m.name === 'Bodega');
    phone.state.markers = phone.state.markers.filter((m) => m !== gone);
    phone.state.deleted.markers.push({ id: gone.id, worldId: 'w2', deletedAt: T(21) });
    sync(pc, [phone]);
    sync(phone, [pc]);
    for (const d of [pc, phone]) {
      assert.deepEqual(inWorld(d, 'w1'), ['Bodega', 'Casa vieja']);
      assert.deepEqual(inWorld(d, 'w2'), ['Casa']);
    }
  });

  test('borrarlo antes de sincronizar tampoco lo borra en el otro', () => {
    const [pc, phone] = both();
    pc.state.markers = pc.state.markers.filter((m) => m.id !== 'm1');
    pc.state.deleted.markers = [{ id: 'm1', worldId: 'w1', deletedAt: T(30) }];
    sync(phone, [pc]);
    sync(pc, [phone]);
    sync(phone, [pc]);
    for (const d of [pc, phone]) {
      assert.deepEqual(inWorld(d, 'w1'), ['Bodega']);
      assert.deepEqual(inWorld(d, 'w2'), ['Bodega', 'Casa']);
    }
  });
});

describe('mundos con la misma seed y nombres repetidos o cambiados', () => {
  test('dos con el mismo nombre en un dispositivo y uno en otro: ninguno se queda sin unir', () => {
    const pc = device('pc', state({ worlds: [world('w1'), world('w2', { createdAt: T(1) })], markers: [marker('a', 'w1'), marker('b', 'w2')] }));
    const phone = device('phone', state({ worlds: [world('w3', { createdAt: T(2) })], markers: [marker('c', 'w3')] }));
    const plans = [sync(phone, [pc]), sync(pc, [phone]), sync(phone, [pc])];
    assert.ok(plans.every((p) => p.conflicts.length === 0 && p.worlds.remove.length === 0));
    assert.deepEqual([pc, phone].map((d) => [d.state.worlds.length, d.state.markers.length]), [[2, 3], [2, 3]]);
    assert.deepEqual(view(pc), view(phone));
    noWork(sync(pc, [phone]));
    noWork(sync(phone, [pc]));
  });

  test('si los alias dicen que dos de aquí son el mismo, se juntan en uno sin perder nada', () => {
    // La PC renombró su copia antes de unirse; el teléfono sabe que w1 y w2 son el mismo.
    const village = { type: 'village', predX: 96, predZ: -208 };
    const pc = device('pc', state({
      worlds: [world('w1', { updatedAt: T(2), sourceFolder: null }), world('w2', { name: 'Otro nombre', createdAt: T(1), sourceFolder: 'C:\\Mundos\\isla' })],
      marks: [mark('w1', village), mark('w2', { ...village, status: 'completed', updatedAt: T(4) }), mark('w2', { type: 'igloo' })],
      markers: [marker('a', 'w1'), marker('b', 'w2', { name: 'Granja' })],
    }));
    const phone = device('phone', state({ worlds: [world('w1', { aliases: ['w2'] })] }));
    const plan = sync(pc, [phone]);
    assert.deepEqual(plan.worlds.join.map((j) => [j.from, j.into, j.name, j.intoName]), [['w2', 'w1', 'Otro nombre', 'Isla del norte']]);
    assert.equal(plan.changed, true);
    assert.deepEqual(plan.worlds.remove, []);
    assert.deepEqual(pc.state.worlds.map((w) => [w.id, w.aliases, w.sourceFolder]), [['w1', ['w2'], 'C:\\Mundos\\isla']]);
    assert.deepEqual(pc.state.markers.map((m) => [m.id, m.worldId]), [['a', 'w1'], ['b', 'w1']]);
    assert.deepEqual(pc.state.marks.map((m) => [m.worldId, m.type, m.status]).sort(), [['w1', 'igloo', 'found'], ['w1', 'village', 'completed']]);
    assert.deepEqual(pc.state.deleted.worlds, []); // no se borró nada
    sync(phone, [pc]);
    noWork(sync(pc, [phone]));
    noWork(sync(phone, [pc]));
  });

  test('el mismo id con otra seed no se une y se dice de qué dispositivo es', () => {
    const pc = device('pc', state({ worlds: [world('w1')] }));
    const phone = device('phone', state({ worlds: [world('w1', { seed: '77', name: 'Tocado a mano' })], markers: [marker('m1', 'w1')] }));
    const plan = sync(pc, [phone]);
    assert.deepEqual(plan.conflicts, [{ deviceId: ID.phone, worldId: 'w1', name: 'Tocado a mano' }]);
    assert.deepEqual(pc.state.worlds.map((w) => w.seed), ['-1835621934']);
  });
});

test('lo restaurado se queda aunque la lápida vieja llegue mucho después, y borrarlo otra vez sí cuenta', () => {
  const pc = device('pc', state({ worlds: [world('w1')], markers: [marker('m1', 'w1')] }));
  const revive = reviveRecord({ worlds: [], markers: [{ id: 'm1', worldId: 'w1', deletedAt: T(5) }], marks: [] });
  // Primera ronda sin nadie más: el registro se conserva.
  noWork(sync(pc, [], { revive, now: T(10) }));
  // Un dispositivo que estaba apagado trae la lápida de antes de restaurar.
  const late = device('phone', state({ worlds: [world('w1')], deleted: { markers: [{ id: 'm1', worldId: 'w1', deletedAt: T(5) }] } }));
  sync(pc, [late], { revive, now: T(20) });
  assert.deepEqual(pc.state.markers.map((m) => m.id), ['m1']);
  sync(late, [pc], { now: T(21) });
  assert.deepEqual(late.state.markers.map((m) => m.id), ['m1']);
  // Ahora sí se borra de verdad.
  late.state.markers = [];
  late.state.deleted.markers = [{ id: 'm1', worldId: 'w1', deletedAt: T(30) }];
  sync(pc, [late], { revive, now: T(31) });
  assert.deepEqual(pc.state.markers, []);
});

describe('la versión del juego que anota la PC sola', () => {
  test('con la misma fecha gana la más alta en los dos lados, y se quedan quietos', () => {
    const pc = device('pc', state({ worlds: [world('w1', { gameVersion: '1.21.132' })] }));
    const phone = device('phone', state({ worlds: [world('w1', { gameVersion: '1.21.90' })] }));
    noWork(sync(pc, [phone]));
    sync(phone, [pc]);
    assert.equal(phone.state.worlds[0].gameVersion, '1.21.132');
    assert.equal(phone.state.worlds[0].updatedAt, T(0), 'no es una edición');
    noWork(sync(phone, [pc]));
  });

  test('no le gana a una edición de otro dispositivo, aunque baje la versión', () => {
    const pc = device('pc', state({ worlds: [world('w1', { gameVersion: '26.60' })] }));
    const phone = device('phone', state({ worlds: [world('w1', { name: 'Casa', gameVersion: '1.21.120', updatedAt: T(5) })] }));
    sync(pc, [phone]);
    assert.deepEqual([pc.state.worlds[0].name, pc.state.worlds[0].gameVersion], ['Casa', '1.21.120']);
  });
});

test('al restaurar, una marca que se quitó y se volvió a poner no se pierde por la lápida vieja de otro dispositivo', () => {
  const backup = state({ worlds: [world('w1')], marks: [mark('w1')], markers: [marker('m1', 'w1')] });
  // Después del respaldo: se quitó (T5, el teléfono lo supo) y se volvió a poner (T9, el teléfono no lo supo).
  const replaced = state({ worlds: [world('w1')], marks: [mark('w1', { updatedAt: T(9) })], markers: [marker('m1', 'w1', { updatedAt: T(9) })] });
  const tombs = { marks: [{ worldId: 'w1', dim: 'overworld', type: 'village', predX: 96, predZ: -208, deletedAt: T(5) }], markers: [{ id: 'm1', worldId: 'w1', deletedAt: T(5) }] };
  const phone = device('phone', state({ worlds: [world('w1')], deleted: tombs }));
  const pc = device('pc', structuredClone(backup));
  sync(pc, [phone], { revive: reviveRecord(replaced.deleted, null, { replaced, restored: backup }), now: T(20) });
  assert.deepEqual([pc.state.marks.length, pc.state.markers.length], [1, 1]);
  sync(phone, [pc]);
  assert.deepEqual([phone.state.marks.length, phone.state.markers.length], [1, 1]);
  // Lo que era igual en los dos no se anota.
  assert.deepEqual(reviveRecord(backup.deleted, null, { replaced: backup, restored: backup }), { worlds: {}, markers: {}, marks: {} });
});

test('al restaurar un mundo borrado vuelve también lo que se le quitó antes de borrarlo', () => {
  const pc = device('pc', state({ worlds: [world('w1')], marks: [mark('w1')], markers: [marker('m1', 'w1')] }));
  const phone = device('phone', state({ deleted: {
    worlds: [{ id: 'w1', deletedAt: T(6) }],
    marks: [{ worldId: 'w1', dim: 'overworld', type: 'village', predX: 96, predZ: -208, deletedAt: T(5) }],
    markers: [{ id: 'm1', worldId: 'w1', deletedAt: T(5) }],
  } }));
  // Aquí solo se supo que se borró el mundo.
  sync(pc, [phone], { revive: { worlds: { w1: T(6) }, markers: {}, marks: {} }, now: T(20) });
  assert.deepEqual([pc.state.worlds.length, pc.state.marks.length, pc.state.markers.length], [1, 1, 1]);
});

describe('lo que tenía un mundo que otro dispositivo borró', () => {
  const setupRemoved = () => {
    const tablet = state({ worlds: [world('w1')], markers: [marker('m1', 'w1'), marker('secreta', 'w1', { name: 'Base secreta' })], marks: [mark('w1')] });
    const plan = planSync({ local: tablet, remotes: [{ deviceId: ID.pc, state: state({ deleted: { worlds: [{ id: 'w1', deletedAt: T(5) }] } }) }], now: T(6) });
    return { after: applySyncPlan(tablet, plan), removed: parseRemoved(JSON.stringify(keepRemoved(tablet, plan))) };
  };

  test('no lo revive solo, y si vuelve se une con lo que traen los demás', () => {
    const { after, removed } = setupRemoved();
    assert.deepEqual(after.worlds, []);
    noWork(planSync({ local: after, remotes: [], now: T(7), removed }));
    const back = state({ worlds: [world('w1', { updatedAt: T(8) })], markers: [marker('m1', 'w1', { name: 'Casa nueva', updatedAt: T(8) })] });
    const plan = planSync({ local: after, remotes: [{ deviceId: ID.pc, state: back }], now: T(9), removed });
    const out = applySyncPlan(after, plan);
    assert.deepEqual(out.markers.map((m) => m.name).sort(), ['Base secreta', 'Casa nueva']);
    assert.equal(out.marks.length, 1);
  });

  test('se deja de guardar cuando el mundo ya volvió, también con otro id', () => {
    const { removed } = setupRemoved();
    assert.equal(dropReturned(removed, (id) => id === 'w1'), null);
    assert.equal(dropReturned(removed, () => false).markers.length, 2);
    assert.equal(parseRemoved('{"worlds":[]}'), null);
    assert.equal(parseRemoved('no es json'), null);
  });
});
