import assert from 'node:assert/strict';
import test from 'node:test';
import { AREA_OFFSET_MAX, AREA_POINTS_MAX, AREA_RADIUS_MAX } from '../../../core/api/contract.mjs';
import { parseArea, sameArea, zoneBounds, zoneContains, zoneOutline } from '../../../core/zones/area.mjs';
import { MARKER_COLORS } from './marker-style.mjs';
import {
  COLOR_ORDER,
  afterSave,
  applyTemplate,
  beginDrawing,
  canClose,
  canRemoveCorner,
  canUndo,
  cancelZone,
  clearZone,
  closeZone,
  cornersOf,
  dragZone,
  drawsByDragging,
  drop,
  editZone,
  grab,
  insertCorner,
  isChanged,
  isUnsaved,
  letGo,
  lostZone,
  modeOf,
  moveCorner,
  moveEdge,
  moveZone,
  needsMap,
  newZoneMarker,
  nudgeCorner,
  pickCorner,
  placeTemplate,
  pressZone,
  pullSide,
  previewZone,
  releaseZone,
  removeCorner,
  setRadius,
  setSize,
  setSnap,
  setSource,
  setZoneMode,
  sizeText,
  startAt,
  startZone,
  suggestedColor,
  suggestedName,
  tapZone,
  toHand,
  undoStep,
  zoneCorners,
  zoneDraft,
  zoneFocus,
  zoneInDim,
  zonePatch,
  zoneSummaryText,
  whileHeld,
} from './zone-tool.mjs';

const at = (x, z) => ({ x, z });
/** Un trazo completo: baja el puntero, pasa por esos puntos y se suelta en el último. */
const draw = (tool, from, ...points) => releaseZone(points.reduce(dragZone, pressZone(tool, from)), points[points.length - 1]);
const rect = (x0, z0, x1, z1) => draw(startZone(), at(x0, z0), at(x1, z1));
const circle = (x, z, r) => draw(startZone({ mode: 'circle' }), at(x + 0.5, z + 0.5), at(x + 0.5 + r, z + 0.5));
const free = (...points) => closeZone(points.reduce((tool, [x, z]) => tapZone(tool, at(x, z)), startZone({ mode: 'free' })));
const bounds = (tool) => Object.values(zoneBounds(tool.zone));
const saved = (area, extra = {}) => ({ id: 'm1', dim: 'overworld', category: 'base', name: 'Mi base', color: 'blue', x: 100, z: 50, area, ...extra });

test('arrastrar dibuja un rectángulo sobre las líneas entre bloques, en cualquier dirección', () => {
  for (const [from, to] of [[at(0.2, 0.4), at(47.7, 32.3)], [at(47.7, 32.3), at(0.2, 0.4)], [at(0.2, 32.3), at(47.7, 0.4)]]) {
    const tool = draw(startZone(), from, to);
    assert.deepEqual(bounds(tool), [0, 0, 48, 32]);
    assert.equal(tool.waiting, null);
    assert.deepEqual(tool.path, []);
    assert.equal(sizeText(tool.zone), '48 × 32');
  }
});

test('un círculo sale del bloque donde se empezó y pasa por el puntero', () => {
  const tool = draw(startZone({ mode: 'circle' }), at(-240.3, 410.9), at(-240, 420), at(-176.5, 410.5));
  assert.deepEqual([tool.zone.x, tool.zone.z, tool.zone.area], [-241, 410, { shape: 'circle', r: 64 }]);
  assert.equal(sizeText(tool.zone), 'Radio 64');
});

test('un arrastre es un solo paso, aunque pase por muchos puntos', () => {
  let tool = pressZone(startZone(), at(0, 0));
  for (let i = 1; i <= 200; i++) tool = dragZone(tool, at(i, i / 2));
  tool = releaseZone(tool, at(200, 100));
  assert.equal(tool.steps.length, 1);
  tool = undoStep(tool);
  assert.equal(tool.zone, null);
  assert.equal(tool.waiting, 'draw');
  assert.equal(canUndo(tool), false);
});

test('mientras se arrastra se ve la forma, y donde no mide nada no hay zona', () => {
  let tool = pressZone(startZone(), at(10, 10));
  assert.equal(tool.zone, null);
  tool = dragZone(tool, at(10.2, 40));
  assert.equal(tool.zone, null, 'todavía no tiene ancho');
  tool = dragZone(tool, at(12, 40));
  assert.deepEqual(bounds(tool), [10, 10, 12, 40]);
  assert.equal(dragZone(tool, at(10, 10)).zone, null, 'de regreso al principio');
});

test('un arrastre rapidísimo, de un solo salto, también sirve', () => {
  assert.deepEqual(bounds(draw(startZone(), at(0, 0), at(5000, -3000))), [0, -3000, 5000, 0]);
});

test('soltar sin haberse movido deja el primer punto y espera el otro', () => {
  let tool = releaseZone(pressZone(startZone(), at(3, 4)), at(3.1, 4.1));
  assert.equal(tool.zone, null);
  assert.deepEqual(tool.path, [[3, 4]]);
  assert.equal(tool.waiting, 'draw');
  assert.deepEqual(zoneBounds(previewZone(tool, at(19, 20))), { x0: 3, z0: 4, x1: 19, z1: 20 });
  tool = tapZone(tool, at(19, 20));
  assert.deepEqual(bounds(tool), [3, 4, 19, 20]);
  assert.deepEqual(undoStep(tool).path, [[3, 4]], 'deshacer regresa al primer punto');
});

test('dos toques: el centro y hasta dónde llega', () => {
  const first = tapZone(startZone({ mode: 'circle' }), at(5.5, 5.5));
  const tool = tapZone(first, at(5.5, 25.5));
  assert.deepEqual(tool.zone, { x: 5, z: 5, area: { shape: 'circle', r: 20 } });
  assert.equal(tapZone(first, at(5.6, 5.4)), first, 'el mismo lugar otra vez no cuenta');
});

test('un segundo dedo suelta el trazo y todo queda como estaba', () => {
  const before = startZone();
  assert.deepEqual(letGo(dragZone(pressZone(before, at(0, 0)), at(50, 50))), before);
  const done = rect(0, 0, 32, 32);
  const moving = moveZone(grab(done), 40, 0);
  assert.notDeepEqual(moving.zone, done.zone);
  assert.deepEqual(letGo(moving).zone, done.zone);
  assert.equal(letGo(moving).steps.length, done.steps.length);
});

test('con la forma terminada, arrastrar vuelve a mover el mapa', () => {
  assert.equal(drawsByDragging(startZone()), true);
  assert.equal(drawsByDragging(startZone({ mode: 'free' })), false, 'en Libre se pone esquina por esquina');
  const done = rect(0, 0, 16, 16);
  assert.equal(drawsByDragging(done), false);
  assert.equal(pressZone(done, at(5, 5)), done);
  assert.equal(tapZone(done, at(50, 50)), done);
});

test('los topes: un trazo enorme se queda en el máximo en lugar de desaparecer', () => {
  assert.equal(draw(startZone({ mode: 'circle' }), at(0, 0), at(400_000, 0)).zone.area.r, AREA_RADIUS_MAX);
  const big = draw(startZone(), at(-1000, -1000), at(400_000, 900_000));
  assert.deepEqual(bounds(big), [-1000, -1000, -1000 + 2 * AREA_OFFSET_MAX, -1000 + 2 * AREA_OFFSET_MAX]);
  assert.doesNotThrow(() => parseArea(big.zone.area));
  const pulled = moveCorner(rect(0, 0, 16, 16), 2, at(1e7, 1e7));
  assert.deepEqual(bounds(pulled), [0, 0, 2 * AREA_OFFSET_MAX, 2 * AREA_OFFSET_MAX]);
  assert.equal(setSize(startZone(), 9e9, 9e9, at(0, 0)).zone.area.points.length, 4);
});

test('una zona de un solo bloque', () => {
  const tool = rect(7, 7, 8, 8);
  assert.equal(sizeText(tool.zone), '1 × 1');
  assert.equal(zoneSummaryText(tool), '1 × 1 · 1\u00a0bloque · 1 chunk');
  assert.ok(zoneContains(tool.zone, 7, 7));
  assert.equal(setZoneMode(tool, 'circle').zone.area.r, 1);
  assert.equal(moveCorner(tool, 2, at(7, 8)), tool, 'aplastarla no se puede');
});

test('Libre: cada toque pone una esquina y tocar la primera la cierra', () => {
  let tool = startZone({ mode: 'free' });
  for (const p of [at(0, 0), at(40.4, 0), at(40, 30), at(40, 30)]) tool = tapZone(tool, p, 5);
  assert.equal(tool.path.length, 3, 'la repetida no cuenta: un doble clic no deja dos');
  assert.equal(tool.waiting, 'draw');
  assert.equal(canClose(tool), true);
  tool = tapZone(tool, at(3, 3), 5);
  assert.equal(tool.zone.area.points.length, 3);
  assert.equal(tool.waiting, null);
  assert.deepEqual(undoStep(tool).path, [[0, 0], [40, 0], [40, 30]], 'deshacer la vuelve a abrir');
  assert.deepEqual(undoStep(undoStep(tool)).path, [[0, 0], [40, 0]], 'y después quita la última esquina');
});

test('Libre: con menos de tres esquinas, o en línea, no se cierra', () => {
  const two = [[0, 0], [10, 0]].reduce((t, [x, z]) => tapZone(t, at(x, z)), startZone({ mode: 'free' }));
  assert.equal(canClose(two), false);
  assert.equal(closeZone(two), two);
  const line = tapZone(two, at(20, 0));
  assert.equal(canClose(line), false);
  assert.equal(closeZone(line), line);
  assert.equal(tapZone(line, at(0, 0), 5), line, 'tocar la primera tampoco');
});

test('Libre: no pasa del máximo de esquinas', () => {
  let tool = startZone({ mode: 'free' });
  for (let i = 0; i < AREA_POINTS_MAX + 10; i++) tool = tapZone(tool, at(1000 * Math.cos(i / 12), 1000 * Math.sin(i / 12) + i * 20));
  assert.equal(tool.path.length, AREA_POINTS_MAX);
});

test('mover una esquina de un rectángulo: sigue siendo un rectángulo y la de enfrente no se mueve', () => {
  const start = rect(0, 0, 40, 20);
  for (let i = 0; i < 4; i++) {
    const opposite = cornersOf(start.zone)[(i + 2) % 4];
    const tool = moveCorner(start, i, at(100, 90));
    assert.deepEqual(cornersOf(tool.zone)[i], [100, 90]);
    assert.deepEqual(cornersOf(tool.zone)[(i + 2) % 4], opposite);
    assert.equal(modeOf(tool.zone.area), 'rect');
  }
});

test('una esquina se puede cruzar al otro lado sin perder su número, y donde se aplasta se ignora', () => {
  let tool = grab(rect(0, 0, 40, 20));
  tool = moveCorner(tool, 2, at(5, 5));
  const flat = moveCorner(tool, 2, at(0, 5));
  assert.deepEqual(flat.zone, tool.zone, 'sobre la línea de enfrente no mide nada');
  tool = moveCorner(tool, 2, at(-30, -10));
  assert.deepEqual(cornersOf(tool.zone)[2], [-30, -10]);
  assert.deepEqual(bounds(tool), [-30, -10, 0, 0]);
  assert.equal(drop(tool).steps.length, 2, 'todo el arrastre, un paso');
});

test('Libre: una esquina encima de su vecina se ignora', () => {
  const tool = free([0, 0], [40, 0], [40, 40], [0, 40]);
  assert.deepEqual(moveCorner(tool, 1, at(0, 0)).zone, tool.zone);
  assert.deepEqual(cornersOf(moveCorner(tool, 1, at(60, -20)).zone)[1], [60, -20]);
});

test('agregar una esquina en un lado vuelve libre al rectángulo', () => {
  const tool = insertCorner(rect(0, 0, 40, 40), 1, at(20, -15));
  assert.equal(tool.mode, 'free');
  assert.deepEqual(cornersOf(tool.zone), [[0, 0], [20, -15], [40, 0], [40, 40], [0, 40]]);
  assert.equal(tool.corner, 1);
  assert.equal(undoStep(tool).mode, 'rect');
});

test('arrastrar la mitad de un lado agrega una sola esquina, y todo es un paso', () => {
  const start = free([0, 0], [100, 0], [100, 100], [0, 100]);
  let tool = grab(start);
  for (const z of [-1, -5, -20]) tool = pullSide(tool, 1, 4, at(50, z));
  tool = drop(tool);
  assert.deepEqual(cornersOf(tool.zone), [[0, 0], [50, -20], [100, 0], [100, 100], [0, 100]]);
  assert.deepEqual(undoStep(tool).zone, start.zone);
});

test('quitar una esquina: hasta que quedan tres', () => {
  let tool = pickCorner(free([0, 0], [40, 0], [40, 40], [0, 40]), 2);
  assert.equal(canRemoveCorner(tool), true);
  tool = removeCorner(tool, 2);
  assert.deepEqual(cornersOf(tool.zone), [[0, 0], [40, 0], [0, 40]]);
  assert.equal(tool.corner, null);
  assert.equal(canRemoveCorner(pickCorner(tool, 0)), false);
  assert.equal(removeCorner(tool, 0), tool);
});

test('la orilla de un círculo sigue al puntero y nunca llega a cero', () => {
  const tool = circle(0, 0, 10);
  assert.equal(moveEdge(tool, at(0.5, 33.5)).zone.area.r, 33);
  assert.equal(moveEdge(tool, at(0.5, 0.5)).zone.area.r, 1);
  assert.equal(moveEdge(rect(0, 0, 5, 5), at(9, 9)).zone.area.shape, 'polygon');
});

test('mover la zona entera cambia solo x y z', () => {
  const start = rect(0, 0, 40, 20);
  const tool = moveZone(moveZone(grab(start), 3.2, 0), 10.4, -6.6);
  assert.deepEqual([tool.zone.x - start.zone.x, tool.zone.z - start.zone.z], [10, -7], 'cuenta desde donde empezó');
  assert.ok(sameArea(tool.zone.area, start.zone.area));
});

test('con las flechas, una esquina se mueve de a un bloque o de a un chunk', () => {
  assert.deepEqual(bounds(nudgeCorner(rect(0, 0, 16, 16), 2, 1, 0)), [0, 0, 17, 16]);
  assert.deepEqual(bounds(nudgeCorner(setSnap(rect(0, 0, 16, 16), true), 2, 0, 1)), [0, 0, 16, 32]);
});

test('pegado a los chunks, las esquinas caen en sus líneas', () => {
  const tool = draw(startZone({ chunks: true }), at(3, 9), at(50, -20));
  assert.deepEqual(bounds(tool), [0, -16, 48, 16]);
  assert.deepEqual(bounds(draw(startZone({ chunks: true }), at(-3, -3), at(-20, -20))), [-16, -16, 0, 0]);
});

test('las medidas escritas cambian el dibujo desde su centro, y teclearlas es un solo paso', () => {
  let tool = rect(0, 0, 40, 40);
  const steps = tool.steps.length;
  for (const w of [5, 50, 501]) tool = setSize(tool, w, 40, null);
  assert.deepEqual(bounds(tool), [-230, 0, 271, 40]);
  assert.equal(tool.steps.length, steps + 1);
  assert.deepEqual(bounds(undoStep(tool)), [0, 0, 40, 40]);

  let round = setRadius(startZone(), 6, at(100, -100));
  round = setRadius(round, 64, at(0, 0));
  assert.deepEqual(round.zone, { x: 100, z: -100, area: { shape: 'circle', r: 64 } }, 'sin nada dibujado sale en el centro del mapa');
  assert.equal(round.steps.length, 1);
  assert.equal(round.waiting, null);
});

test('una medida que no sirve no cambia nada', () => {
  const tool = rect(0, 0, 40, 40);
  for (const bad of [0, -5, NaN, undefined]) {
    assert.equal(setRadius(tool, bad, at(0, 0)), tool);
    assert.equal(setSize(tool, bad, 10, at(0, 0)), tool);
    assert.equal(setSize(tool, 10, bad, at(0, 0)), tool);
  }
  assert.equal(setRadius(tool, 99_999, at(0, 0)).zone.area.r, AREA_RADIUS_MAX);
});

test('cambiar de forma conserva el lugar y el tamaño', () => {
  const round = circle(10, 20, 30);
  const square = setZoneMode(round, 'rect');
  assert.deepEqual(bounds(square), [-20, -10, 40, 50]);
  assert.deepEqual(setZoneMode(square, 'circle').zone, round.zone, 'de regreso, el mismo círculo');
  const loose = setZoneMode(round, 'free');
  assert.deepEqual(bounds(loose), [-20, -10, 40, 50]);
  assert.equal(cornersOf(loose.zone).length, 16);
  assert.deepEqual(setZoneMode(square, 'free').zone, square.zone);
  assert.equal(setZoneMode(round, 'circle'), round);
  assert.equal(setZoneMode(round, 'estrella'), round);
});

test('cambiar de forma a medio trazo lo quita, y se puede deshacer', () => {
  const half = [[0, 0], [10, 0], [10, 10]].reduce((t, [x, z]) => tapZone(t, at(x, z)), startZone({ mode: 'free' }));
  const tool = setZoneMode(half, 'circle');
  assert.deepEqual(tool.path, []);
  assert.deepEqual([undoStep(tool).mode, undoStep(tool).path], ['free', half.path]);
});

test('en una nueva el marcador queda en medio; en una guardada no se mueve mientras siga adentro', () => {
  assert.deepEqual([rect(0, 0, 40, 20).zone.x, rect(0, 0, 40, 20).zone.z], [20, 10]);
  assert.equal(moveCorner(rect(0, 0, 40, 20), 2, at(80, 20)).zone.x, 40);

  const marker = saved({ shape: 'polygon', points: [[-10, -10], [30, -10], [30, 10], [-10, 10]] });
  const tool = editZone(marker);
  assert.equal(tool.mode, 'rect');
  const wider = moveCorner(tool, 2, at(300, 60));
  assert.deepEqual([wider.zone.x, wider.zone.z], [100, 50]);
  assert.deepEqual(bounds(wider), [90, 40, 300, 60]);
  const away = moveCorner(wider, 0, at(200, 40));
  assert.ok(zoneContains(away.zone, away.zone.x, away.zone.z), 'si queda afuera, pasa adentro');
  assert.notEqual(away.zone.x, 100);
});

test('al cambiar una guardada: qué se manda, si cambió y cómo se cancela', () => {
  const marker = saved({ shape: 'circle', r: 64 });
  const tool = editZone(marker);
  assert.equal(isChanged(tool), false);
  assert.equal(cancelZone(tool), null, 'sin cambios, Esc cierra');
  const bigger = setRadius(tool, 80, null);
  assert.equal(isChanged(bigger), true);
  assert.deepEqual(zonePatch(bigger), { x: 100, z: 50, area: { shape: 'circle', r: 80 } });
  const back = cancelZone(setZoneMode(bigger, 'free'));
  assert.equal(isChanged(back), false);
  assert.equal(back.mode, 'circle');
  assert.equal(editZone(saved(null)), null);
});

test('Esc: suelta el arrastre, después quita el trazo y al final cierra', () => {
  const done = rect(0, 0, 40, 40);
  const dragging = moveZone(grab(done), 5, 5);
  assert.deepEqual(cancelZone(dragging).zone, done.zone);
  const move = (tool) => whileHeld(tool, (current) => moveZone(current, 5, 5));
  assert.notDeepEqual(move(dragging).zone, done.zone);
  const loose = cancelZone(dragging);
  assert.equal(move(loose), loose, 'lo que falta del gesto ya no la mueve');
  const empty = cancelZone(done);
  assert.equal(empty.zone, null);
  assert.deepEqual(undoStep(empty).zone, done.zone, 'quitarlo se puede deshacer');
  assert.equal(cancelZone(startZone()), null);
  assert.equal(cancelZone(null), null);
  assert.equal(clearZone(startZone()).steps.length, 0);
});

test('una plantilla se pone con el centro de lo dibujado, o en el del mapa', () => {
  const beacon = applyTemplate(startZone(), 'beacon-4', at(100, -37));
  assert.deepEqual([beacon.zone.x, beacon.zone.z, beacon.source, beacon.template, beacon.waiting], [100, -37, 'game', 'beacon-4', 'place']);
  const mobs = applyTemplate(beacon, 'mobs-128', at(0, 0));
  assert.deepEqual(mobs.zone, { x: 100, z: -37, area: { shape: 'circle', r: 128 } });
  assert.equal(setRadius(mobs, 100, at(0, 0)).template, null, 'cambiada a mano ya no es la de la plantilla');
  assert.equal(undoStep(mobs).template, 'beacon-4');
  assert.equal(applyTemplate(beacon, 'no-existe', at(0, 0)), beacon);
  assert.equal(applyTemplate(startZone(), 'village-golems', at(0, 0)).category, 'farm');
});

test('una medida del juego solo se cambia de lugar: con un toque, arrastrándola o con las flechas', () => {
  const start = applyTemplate(startZone(), 'simulation-4', at(100, -37));
  assert.deepEqual([start.zone.x, start.zone.z, start.center], [104, -40, { x: 100, z: -37 }], 'se acomoda a su chunk y recuerda dónde se puso');
  const there = tapZone(start, at(300.7, 20.2));
  assert.deepEqual([there.center, there.template, there.steps.length], [{ x: 300, z: 20 }, 'simulation-4', 2]);
  assert.deepEqual(undoStep(there).zone, start.zone);
  assert.equal(drawsByDragging(start), false, 'arrastrar en el mapa lo mueve, como siempre');

  let drag = grab(start);
  for (let i = 1; i <= 40; i++) drag = moveZone(drag, i, 0);
  assert.deepEqual([drag.center, drag.zone.x], [{ x: 140, z: -37 }, 136], 'desde donde estaba al empezar');
  assert.equal(drop(drag).steps.length, 2);
  assert.deepEqual(letGo(drag).center, start.center);
  const nudged = moveZone(start, 1, 0);
  assert.equal(nudged.zone.x - start.zone.x, 16, 'con una flecha, un chunk');
  const beacon = applyTemplate(startZone(), 'beacon-1', at(0, 0));
  assert.equal(moveZone(beacon, 0, -1).zone.z, -1, 'la que no va por chunks, un bloque');
  assert.deepEqual(applyTemplate(there, 'simulation-10', at(0, 0)).center, there.center, 'otra medida, en el mismo lugar');
  assert.equal(placeTemplate(rect(0, 0, 8, 8), at(50, 50)).zone.x, 4, 'lo dibujado a mano no se va con un toque');
  assert.ok(placeTemplate(start, at(900, 900), true).look > start.look);
});

test('a mano o una medida del juego: cambiar de camino no pierde nada', () => {
  const drawn = rect(0, 0, 32, 32);
  const choosing = setSource(drawn, 'game');
  assert.deepEqual([choosing.zone, choosing.waiting], [drawn.zone, null], 'lo dibujado sigue mientras se elige');
  assert.equal(setSource(startZone(), 'game').waiting, null, 'sin elegir una medida, el mapa se usa como siempre');
  const golems = applyTemplate(choosing, 'village-golems', at(900, 900));
  assert.deepEqual([golems.zone.x, golems.zone.z], [16, 16], 'en el centro de lo dibujado');
  assert.deepEqual(undoStep(golems).zone, drawn.zone);
  const empty = setSource(golems, 'hand');
  assert.deepEqual([empty.zone, empty.waiting, empty.mode], [null, 'draw', 'rect'], 'a mano se empieza de cero');
  assert.deepEqual([undoStep(empty).template, undoStep(empty).waiting], ['village-golems', 'place']);

  const steps = toHand(applyTemplate(startZone(), 'simulation-4', at(0, 0)));
  assert.deepEqual([steps.source, steps.mode, steps.template, cornersOf(steps.zone).length], ['hand', 'free', null, 28]);
  assert.equal(undoStep(steps).template, 'simulation-4');
  assert.equal(toHand(drawn), drawn);
});

test('una simulación guardada se abre como medida; con Esc vuelve a la suya', () => {
  const { x, z, area } = applyTemplate(startZone(), 'simulation-6', at(8, 8)).zone;
  const tool = editZone(saved(area, { x, z }));
  assert.deepEqual([tool.source, tool.template, tool.waiting, isChanged(tool)], ['game', 'simulation-6', 'place', false]);
  const bigger = applyTemplate(tool, 'simulation-10', at(0, 0));
  assert.equal(isChanged(bigger), true);
  assert.deepEqual([cancelZone(bigger).template, isChanged(cancelZone(bigger))], ['simulation-6', false]);
  const byHand = setSource(bigger, 'hand');
  assert.equal(byHand.mode, 'free', 'la guardada no se borra: se pasa a mano');
  assert.ok(byHand.zone);
});

test('al cambiar una medida guardada por otra, su nombre sugerido también cambia', () => {
  const { x, z, area } = applyTemplate(startZone(), 'beacon-3', at(8, 8)).zone;
  const open = (name) => editZone(saved(area, { x, z, name }));
  const nameAfter = (tool, id) => zonePatch(applyTemplate(tool, id, at(0, 0))).name;
  assert.equal(nameAfter(open('Faro de nivel 3'), 'beacon-4'), 'Faro de nivel 4');
  assert.equal(nameAfter(open('Faro de nivel 3 2'), 'beacon-1'), 'Faro de nivel 1 2', 'el número de la segunda se queda');
  assert.equal(nameAfter(open('Mi faro'), 'beacon-4'), undefined, 'el que escribiste no se toca');
  assert.equal(zonePatch(placeTemplate(open('Faro de nivel 3'), at(90, 90))).name, undefined, 'solo se movió');
  assert.equal(zonePatch(toHand(open('Faro de nivel 3'))).name, undefined);
});

test('en otra dimensión lo que no se guardó se queda en la suya, y al volver sigue ahí', () => {
  const drawn = rect(0, 0, 32, 32);
  const nether = zoneInDim(drawn, 'nether');
  assert.deepEqual([nether.dim, nether.zone, nether.waiting, Object.keys(nether.away)], ['nether', null, 'draw', ['overworld']]);
  const both = zoneInDim(applyTemplate(nether, 'portal-search', at(0, 0)), 'overworld');
  assert.deepEqual([both.zone, both.steps.length, Object.keys(both.away)], [drawn.zone, drawn.steps.length, ['nether']]);
  assert.equal(zoneInDim(both, 'nether').template, 'portal-search');
  assert.deepEqual(zoneInDim(startZone(), 'end').away, {}, 'sin nada dibujado no hay qué guardar');
  assert.equal(zoneInDim(drawn, 'overworld'), drawn);
  const editing = editZone(saved({ shape: 'circle', r: 64 }));
  assert.equal(zoneInDim(editing, 'nether'), null, 'una guardada sin cambios se cierra');
  assert.ok(zoneInDim(setRadius(editing, 80, null), 'nether').away.overworld.editing);
});

test('lo que se cierra sin guardar se puede regresar', () => {
  const drawn = rect(0, 0, 32, 32);
  assert.deepEqual(lostZone(drawn, null).zone, drawn.zone);
  assert.deepEqual(lostZone(drawn, { id: 'here' }).zone, drawn.zone);
  assert.deepEqual(lostZone(moveZone(grab(drawn), 9, 9), null).zone, drawn.zone, 'el arrastre a medias se suelta');
  assert.equal(lostZone(startZone(), null), null);
  assert.equal(lostZone({ id: 'here' }, null), null);
  assert.equal(lostZone(drawn, clearZone(drawn)), null, 'quitarlo se deshace en el panel');
  assert.equal(lostZone(drawn, zoneInDim(drawn, 'nether')), null, 'en otra dimensión sigue guardado');
  assert.ok(lostZone(drawn, editZone(saved({ shape: 'circle', r: 9 }))), 'se abrió otra en su lugar');
  assert.ok(lostZone(zoneInDim(drawn, 'nether'), null), 'cerrar desde otra dimensión también lo pierde');
});

test('al guardar una, la de otra dimensión no se pierde', () => {
  const both = applyTemplate(zoneInDim(rect(0, 0, 32, 32), 'nether'), 'portal-search', at(0, 0));
  const next = afterSave(both);
  assert.deepEqual([next.dim, next.zone, Object.keys(next.away)], ['nether', null, ['overworld']]);
  assert.equal(afterSave(rect(0, 0, 8, 8)), null);
});

test('al salir del mapa se queda lo dibujado, pero no los cambios a una guardada', () => {
  const drawn = rect(0, 0, 32, 32);
  assert.deepEqual(zoneDraft(drawn).zone, drawn.zone);
  assert.equal(zoneDraft(startZone()), null);
  assert.equal(zoneDraft(null), null);
  assert.equal(zoneDraft(setRadius(editZone(saved({ shape: 'circle', r: 64 })), 80, null)), null);
});

test('en el teléfono el panel se quita hasta que se elige con qué dibujar', () => {
  assert.equal(needsMap(startZone()), false);
  assert.equal(needsMap(beginDrawing(startZone())), true);
  assert.equal(needsMap(pressZone(startZone(), at(0, 0))), true);
  assert.equal(needsMap(clearZone(rect(0, 0, 9, 9))), false);
  assert.equal(needsMap(applyTemplate(startZone(), 'beacon-1', at(0, 0))), false);
  assert.deepEqual([isUnsaved(startZone()), isUnsaved(rect(0, 0, 9, 9)), isUnsaved(null)], [false, true, false]);
});

test('el nombre sugerido sale de la plantilla, de lo que hay adentro o de un número', () => {
  const marker = (name, x, z, extra = {}) => ({ name, x, z, dim: 'overworld', area: null, ...extra });
  const zone = rect(0, 0, 100, 100);
  const world = { markers: [marker('Lejos', 500, 500), marker('Huerto', 10, 10), marker('Almacén', 45, 50)], structures: [{ type: 'village', x: 50, z: 50 }] };
  assert.equal(suggestedName(zone, world), 'Zona de Almacén', 'el marcador más cercano al centro');
  assert.equal(suggestedName(zone, { ...world, markers: [] }), 'Zona de Aldea');
  assert.equal(suggestedName(zone, { markers: [marker('Portal', 50, 50, { dim: 'nether' })], structures: [] }), 'Zona 1', 'lo de otra dimensión no está adentro');
  assert.equal(suggestedName(zone, { markers: [marker('Granja', 50, 50, { area: { shape: 'circle', r: 5 } })], structures: [] }), 'Zona 1', 'otra zona no le da su nombre');
  assert.equal(suggestedName(zone, { markers: [marker('Zona 1', 900, 0), marker('Zona 2', 900, 0)], structures: [] }), 'Zona 3');
  assert.equal(suggestedName(startZone(), world), 'Zona 1');
  const village = applyTemplate(zone, 'village-golems', at(0, 0));
  assert.equal(suggestedName(village, world), 'Gólems de hierro');
  assert.equal(suggestedName(village, { ...world, markers: [marker('Gólems de hierro', 0, 0)] }), 'Gólems de hierro 2');
});

test('el color sugerido es el que menos se repite entre las zonas', () => {
  for (const id of COLOR_ORDER) assert.ok(MARKER_COLORS().some((c) => c.id === id), id);
  const zone = (color) => ({ color, area: { shape: 'circle', r: 4 } });
  assert.equal(suggestedColor([]), COLOR_ORDER[0]);
  assert.equal(suggestedColor([zone(COLOR_ORDER[0]), { color: COLOR_ORDER[1], area: null }]), COLOR_ORDER[1], 'un marcador normal no cuenta');
  assert.equal(suggestedColor([...COLOR_ORDER.map(zone), zone(COLOR_ORDER[0])]), COLOR_ORDER[1]);
});

test('lo que se guarda es un marcador con su área, en la dimensión donde se dibujó', () => {
  const tool = draw(startZone({ dim: 'nether', color: 'pink' }), at(0, 0), at(16, 16));
  assert.deepEqual(newZoneMarker(tool, ' Fortaleza '), {
    dim: 'nether', category: 'other', name: 'Fortaleza', x: 8, y: null, z: 8, color: 'pink', icon: 'fence', note: null, contents: null,
    area: { shape: 'polygon', points: [[-8, -8], [8, -8], [8, 8], [-8, 8]] },
  });
});

test('el renglón del panel dice qué sigue', () => {
  const said = (tool) => zoneSummaryText(tool);
  assert.equal(said(startZone()), 'Zona: arrastra de esquina a esquina');
  assert.equal(said(startZone({ source: 'game' })), 'Zona: elige una medida del juego');
  assert.equal(said(tapZone(startZone(), at(0, 0))), 'Zona: toca la esquina opuesta');
  assert.equal(said(startZone({ mode: 'circle' })), 'Zona: arrastra desde el centro');
  assert.equal(said(startZone({ mode: 'free' })), 'Zona: toca la primera esquina');
  const three = [[0, 0], [10, 0], [10, 10]].reduce((t, [x, z]) => tapZone(t, at(x, z)), startZone({ mode: 'free' }));
  assert.equal(said(three), 'Zona: 3 esquinas. Toca la primera para cerrarla');
  assert.equal(said(rect(0, 0, 48, 32)), '48 × 32 · 1,536\u00a0bloques · 6 chunks');
});

test('en un punto empieza con un cuadrado que se alcanza a ver, listo para ajustar', () => {
  const tool = startAt(startZone(), at(100.5, -20.5), 600);
  assert.deepEqual(bounds(tool), [5, -116, 197, 76]);
  assert.equal(tool.waiting, null);
  assert.equal(sizeText(startAt(startZone(), at(0, 0), 3).zone), '8 × 8');
  assert.equal(sizeText(startAt(startZone(), at(0, 0), 1e6).zone), '8,192 × 8,192');
  assert.deepEqual(bounds(startAt(startZone({ chunks: true }), at(30, 30), 100)), [16, 16, 48, 48]);
  const again = startAt(circle(500, 500, 40), at(0, 0), 200);
  assert.deepEqual(bounds(again), [-32, -32, 32, 32], 'con otra ya dibujada, empieza de nuevo ahí');
});

test('el mapa la muestra al terminar de dibujarla o al escribir su medida, no al arrastrarla', () => {
  const view = { x0: -100, z0: -100, x1: 100, z1: 100 };
  assert.equal(zoneFocus(startZone()), null);
  assert.equal(zoneFocus(dragZone(pressZone(startZone(), at(0, 0)), at(9, 9))), null, 'a medio trazo no');
  const tool = rect(0, 0, 50, 50);
  assert.equal(zoneFocus(tool).fits(view), true);
  assert.equal(zoneFocus(moveCorner(tool, 2, at(500, 500))).key, zoneFocus(tool).key);
  const typed = setSize(tool, 900, 900, null);
  assert.notEqual(zoneFocus(typed).key, zoneFocus(tool).key);
  assert.equal(zoneFocus(typed).fits(view), false);
  assert.equal(zoneFocus(rect(0, 0, 4, 4)).fits(view), false, 'tan chica que no se distingue');
});

test('para verla completa se muestran sus dos orillas', () => {
  assert.deepEqual(zoneCorners(rect(0, 0, 48, 32).zone), [at(0, 0), at(47, 31)]);
});

test('lo dibujado siempre se puede guardar: muchos trazos y cambios al azar', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const spot = (size) => at((random() - 0.5) * size, (random() - 0.5) * size);
  for (let round = 0; round < 300; round++) {
    const size = [4, 60, 3000, 90_000][round % 4];
    let tool = startZone({ mode: ['rect', 'circle', 'free'][round % 3], chunks: round % 5 === 0 });
    if (tool.mode === 'free') {
      for (let i = 0; i < 6; i++) tool = tapZone(tool, spot(size));
      tool = closeZone(tool);
    } else tool = draw(tool, spot(size), spot(size), spot(size));
    for (let i = 0; i < 25; i++) {
      const p = spot(size);
      const n = Math.floor(random() * 6);
      tool = [
        () => moveCorner(tool, n, p),
        () => insertCorner(tool, n, p),
        () => removeCorner(tool, n),
        () => moveZone(tool, p.x, p.z),
        () => setZoneMode(tool, ['rect', 'circle', 'free'][n % 3]),
        () => undoStep(tool),
        () => moveEdge(tool, p),
      ][Math.floor(random() * 7)]();
      if (!tool.zone) continue;
      assert.doesNotThrow(() => parseArea(tool.zone.area));
      assert.equal(tool.waiting, null);
      const outline = zoneOutline(tool.zone);
      if (tool.mode === 'rect') assert.equal(modeOf(tool.zone.area), 'rect');
      if (tool.mode === 'circle') assert.equal(outline, null);
    }
  }
});
