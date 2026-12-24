import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NEWEST_GUIDE_VERSION, guideVersion, inVersion } from '../version.mjs';
import { compareVersions } from '../../worlds/game-version.mjs';
import { ENCHANTMENTS } from '../enchanting/data.mjs';
import { CHEAPER, CURE_NEEDS, EXPERIMENT_BOOKS, cureSteps, experimentNote, jobNeeds, jobSteps, traderFacts } from './how-to.mjs';
import { ITEMS } from './items.mjs';
import { BOOKS_NEVER_SOLD, JOBS, LEVELS, VILLAGER_TYPES, WANDERING_TRADER, jobInfo, sellerName } from './jobs.mjs';
import { VIEWS, cleanVillagers, needId, openWith } from './memory.mjs';
import { COMMON_SPARES, GOALS, MILESTONES, findBuyers, findSellers, isSpare, isWant, jobLevels, searchSpares, searchWants, spareItems, tradesFit, tradesIn, wantInfo } from './search.mjs';
import { amount, levelsText, mergeLevels, partText, priceText, recipeText, tradeNotes, tradeText } from './text.mjs';
import { TRADES, isSale } from './trades.mjs';

const VERSIONS = [NEWEST_GUIDE_VERSION, ...MILESTONES, '26.0', '1.21.60', '1.20.10', '1.18.30', '1.11'];
const inTable = (t) => TRADES().includes(t);
const usable = (id) => Object.hasOwn(ITEMS(), id) && Boolean(ITEMS()[id].name) && Boolean(ITEMS()[id].icon);

test('cada intercambio usa objetos con nombre e ícono, un oficio que existe y cantidades válidas', () => {
  for (const t of TRADES()) {
    const where = `${t.job} ${t.level} ${t.get.item}`;
    assert.ok(sellerName(t.job), where);
    assert.ok(t.job === WANDERING_TRADER().id ? t.level === null : LEVELS().some((l) => l.level === t.level), where);
    for (const part of [...t.give, t.get]) {
      assert.ok(usable(part.item), `${where}: ${part.item}`);
      assert.ok(Number.isInteger(part.n) && part.n > 0 && part.n <= 64, where);
      if (part.max !== undefined) assert.ok(part.max > part.n && part.max <= 64, where);
    }
    assert.ok([...t.give, t.get].some((p) => p.item === 'emerald'), where);
    if (t.odds) assert.ok(t.odds[0] > 0 && t.odds[0] < t.odds[1], where);
    for (const type of t.types ?? []) assert.ok(Object.hasOwn(VILLAGER_TYPES(), type), `${where}: ${type}`);
    for (const v of [t.since, t.until]) if (v !== undefined) assert.ok(guideVersion(v), `${where}: ${v}`);
  }
});

test('hay 13 oficios, cada uno con su bloque y sus cinco niveles en todas las versiones', () => {
  assert.equal(JOBS().length, 13);
  assert.equal(new Set(JOBS().map((j) => j.block.id)).size, 13);
  for (const job of JOBS()) {
    assert.ok(job.outfit && job.block.name, job.id);
    assert.ok(job.block.recipe.length > 0, job.id);
    for (const part of job.block.recipe) assert.ok(usable(part.item) && part.n > 0, `${job.id}: ${part.item}`);
    for (const v of VERSIONS) assert.deepEqual(jobLevels(job.id, v).map((l) => l.level), [1, 2, 3, 4, 5], `${job.id} ${v}`);
    assert.ok(jobLevels(job.id, null).some((l) => l.trades.some((t) => t.best)), `${job.id} no tiene ninguno que convenga`);
  }
});

test('en una versión no sale dos veces el mismo intercambio', () => {
  for (const v of VERSIONS) {
    const keys = tradesIn(v).map((t) => `${t.job}|${t.level}|${t.give[0].item}|${t.get.item}`);
    assert.equal(new Set(keys).size, keys.length, v);
  }
});

test('lo que se busca sale de la tabla y dice quién lo vende', () => {
  for (const v of VERSIONS) {
    for (const id of [...GOALS().map((g) => g.id), ...TRADES().filter(isSale).map((t) => t.get.item)]) {
      for (const seller of findSellers(id, v)) {
        assert.ok(seller.trades.length > 0);
        for (const t of seller.trades) {
          assert.ok(inTable(t) && inVersion(t, v) && t.job === seller.job, `${id} ${v}`);
          assert.equal(isSale(t), id !== 'emerald', id);
        }
      }
    }
  }
});

test('cada meta la vende alguien en la versión más nueva y tiene nombre e ícono', () => {
  for (const g of GOALS()) {
    assert.ok(findSellers(g.id, null).length > 0, g.id);
    assert.ok(g.label && g.icon, g.id);
    for (const item of g.items) assert.ok(usable(item), `${g.id}: ${item}`);
  }
});

test('ejemplos conocidos: libros, perlas y etiquetas', () => {
  const [books] = findSellers('enchanted_book', null);
  assert.equal(books.job, 'librarian');
  assert.deepEqual(books.trades.map((t) => t.level), [1, 2, 3, 4]);
  assert.deepEqual(books.trades[0].give.map((p) => p.item), ['emerald', 'book']);

  const [pearls] = findSellers('ender_pearl', null);
  assert.deepEqual([pearls.job, pearls.trades[0].level, pearls.trades[0].give[0].n], ['cleric', 4, 5]);

  assert.deepEqual(findSellers('name_tag', '26.0').map((s) => s.job), ['librarian']);
  assert.deepEqual(findSellers('name_tag', '26.10').map((s) => s.job), [WANDERING_TRADER().id]);
  assert.deepEqual(findSellers('map_trial_chambers', '1.20.30'), []);
});

test('lo encantado cuesta de 5 a 19 esmeraldas más que su precio de base', () => {
  const [pick] = findSellers('diamond_pickaxe', null);
  assert.deepEqual(pick.trades[0].give[0], { item: 'emerald', n: 18, max: 32 });
});

test('lo que te sobra sale de la tabla, y primero quien compra más cosas', () => {
  for (const v of VERSIONS) {
    const all = spareItems(v);
    assert.ok(all.every((id) => isSpare(id) && usable(id)));
    for (const id of all) {
      const { sellers } = findBuyers([id], v);
      assert.ok(sellers.length > 0, `${id} ${v}`);
      for (const t of sellers.flatMap((s) => s.trades)) assert.ok(inTable(t) && inVersion(t, v) && !isSale(t) && t.give[0].item === id);
    }
  }
  const { sellers } = findBuyers(['stick', 'flint', 'wheat'], null);
  assert.equal(sellers[0].job, 'fletcher');
  assert.deepEqual(findBuyers([], null).sellers, []);
});

test('lo que más sobra sale primero', () => {
  assert.deepEqual(spareItems(null).slice(0, COMMON_SPARES.length), COMMON_SPARES);
});

test('cada intercambio se dice completo', () => {
  for (const t of TRADES()) {
    const text = [priceText(t), tradeText(t), ...tradeNotes(t)].join(' ');
    assert.doesNotMatch(text, /undefined|null|NaN/, text);
  }
  const [book] = findSellers('enchanted_book', null)[0].trades;
  assert.equal(priceText(book), 'Cuesta de 5 a 64 esmeraldas y un libro');
  assert.equal(tradeText(book), 'Das Esmeralda × 5-64 y Libro. Recibes Libro de encantamientos.');
  assert.equal(amount({ item: 'paper', n: 24 }), '24');
  assert.equal(partText({ item: 'bread', n: 6 }), 'Pan × 6');
  assert.equal(recipeText(jobInfo('librarian').block.recipe), 'Losa de madera × 4 y estantería');
  assert.equal(recipeText(jobInfo('cleric').block.recipe), 'Vara de Blaze y adoquín × 3');
});

test('el mismo intercambio en varios niveles sale en un renglón', () => {
  const rows = mergeLevels(findSellers('enchanted_book', null)[0].trades);
  assert.equal(rows.length, 1);
  assert.equal(levelsText(rows[0].levels), 'De Novato a Experto (niveles 1 a 4)');
  assert.ok(tradeNotes(rows[0].trade, rows[0].odds).includes('Le toca a 1 de cada 2 o 3, según el nivel.'));
  assert.equal(levelsText([4]), 'Desde Experto (nivel 4)');
  assert.equal(levelsText([null]), null);
  // La túnica de cuero sale en los niveles 1 y 3: no son seguidos, así que van aparte.
  assert.deepEqual(mergeLevels(findSellers('leather_chestplate', null)[0].trades).map((r) => r.levels), [[1], [3]]);
  // Los tintes son de otros colores en cada nivel: no se juntan.
  assert.equal(mergeLevels(findBuyers(['dye'], null).sellers[0].trades).length, 3);
});

test('el comerciante errante cambia en la 1.21.70', () => {
  assert.match(traderFacts('1.21.60').join(' '), /6 intercambios/);
  assert.match(traderFacts(null).join(' '), /9 intercambios/);
});

test('avisa quién pide menos por cada esmeralda, solo si hay de dónde elegir', () => {
  assert.deepEqual([...findBuyers(['coal'], null).cheapest].map((t) => t.job), ['fisherman']);
  assert.equal(findBuyers(['stick'], null).cheapest.size, 0);
  assert.equal(findBuyers(['paper'], null).cheapest.size, 0, 'todos piden 24');
});

test('la búsqueda entiende acentos, plurales y otros nombres', () => {
  const ids = (q) => searchWants(q, null).map((w) => w.id);
  assert.deepEqual(ids(''), GOALS().map((g) => g.id));
  assert.ok(ids('vidrio').includes('glass'));
  assert.ok(ids('lapislazuli').includes('lapis_lazuli'));
  assert.deepEqual(ids('relojes'), ['clock']);
  assert.ok(ids('flechas').includes('arrow'));
  assert.deepEqual(ids('enc lib'), ['enchanted_book']);
  assert.ok(ids('peto').includes('diamond_chestplate'));
  assert.deepEqual(ids('xyz'), []);
  for (const w of searchWants('de', null)) assert.ok(w.name && w.icon && isWant(w.id));
  assert.deepEqual(searchSpares('patata', null), ['potato', 'baked_potato']);
  assert.equal(searchSpares('', null).length, spareItems(null).length);
});

test('un encantamiento lleva a los libros, si alguien los vende', () => {
  const ids = (q, version = null) => searchWants(q, version).map((w) => w.id);
  for (const q of ['filo', 'Filo V', 'mending', 'reparación', 'silk touch', 'fortuna', 'toque de seda']) assert.equal(ids(q)[0], 'enchanted_book', q);
  for (const e of Object.values(ENCHANTMENTS()).filter((e) => ['common', 'treasure'].includes(e.source))) assert.ok(ids(e.name).includes('enchanted_book'), e.name);
  for (const e of Object.values(ENCHANTMENTS()).filter((e) => ['nether', 'ancient', 'ominous'].includes(e.source))) assert.ok(!ids(e.name).includes('enchanted_book'), e.name);
  // El que ya se llama así va primero.
  assert.equal(ids('flecha')[0], 'arrow');
});

test('las cantidades se dicen en singular o en plural', () => {
  const emerald = (n) => ({ item: 'emerald', n });
  assert.equal(priceText({ give: [emerald(1)], get: { item: 'bread', n: 6 } }), 'Cuesta 1 esmeralda');
  assert.equal(priceText({ give: [emerald(3), { item: 'cod', n: 6 }], get: { item: 'cooked_cod', n: 6 } }), 'Cuesta 3 esmeraldas y 6 bacalaos crudos');
  assert.equal(priceText({ give: [{ item: 'stick', n: 32 }], get: emerald(1) }), 'Te da 1 esmeralda');
});

test('la tabla sirve desde la 1.11 y es exacta desde la 1.18.30', () => {
  assert.equal(tradesFit('1.10'), 'no');
  assert.equal(tradesFit('1.16'), 'approx');
  assert.equal(tradesFit('1.18.30'), 'yes');
  assert.equal(tradesFit(null), 'yes');
  for (const v of MILESTONES) assert.ok(compareVersions(v, NEWEST_GUIDE_VERSION) <= 0);
});

test('los pasos y la lista salen completos para cada oficio', () => {
  for (const { id, block } of JOBS()) {
    const needs = jobNeeds(id);
    assert.deepEqual(needs.map((n) => n.item), ['bed', ...block.recipe.map((r) => r.item)]);
    for (const s of jobSteps(id)) assert.ok(s.title && s.text && !/undefined|null/.test(s.title + s.text), id);
  }
  for (const n of CURE_NEEDS()) assert.ok(usable(n.item), n.item);
  for (const s of CHEAPER()) assert.ok(s.title && s.text);
});

test('la cura cambia con la versión', () => {
  const text = (v) => cureSteps(v).map((s) => `${s.title} ${s.text}`).join(' ');
  assert.match(text(null), /3 a 5 minutos.*Solo cuenta la primera vez/);
  assert.match(text('1.20.30'), /casi 2 minutos.*Solo cuenta la primera vez/);
  assert.match(text('1.20.10'), /casi 2 minutos.*la hace más grande/);
});

test('el experimento sale solo donde toca', () => {
  assert.ok(experimentNote('librarian', null));
  assert.equal(experimentNote('librarian', '1.20.10'), null);
  assert.equal(experimentNote('armorer', '1.20.30'), null);
  assert.ok(experimentNote('cartographer', '1.21'));
  assert.equal(experimentNote('cartographer', '1.21.70'), null);
  assert.equal(experimentNote('farmer', null), null);
  assert.deepEqual(EXPERIMENT_BOOKS().map((b) => b.type).sort(), Object.keys(VILLAGER_TYPES()).sort());
});

test('lo guardado aguanta datos dañados o viejos', () => {
  const first = cleanVillagers(null);
  assert.deepEqual(first, { view: 'want', want: null, have: [], job: null, done: [] });
  for (const bad of [7, 'x', [], { view: 'x', want: 3, have: 'stick', job: {}, done: null }]) assert.deepEqual(cleanVillagers(bad), first);
  const saved = { view: 'have', want: 'ender_pearl', have: ['stick', 'stick', 'dragon_egg', 4], job: 'mason', done: [needId('mason', 'stone'), 'mason/x', needId('cure', 'golden_apple')] };
  assert.deepEqual(cleanVillagers(saved), { view: 'have', want: 'ender_pearl', have: ['stick'], job: 'mason', done: ['mason/stone', 'cure/golden_apple'] });
  assert.ok(VIEWS.includes(first.view));
});

test('se abre con lo que pide otra guía, y lo que no conoce se ignora', () => {
  const start = cleanVillagers(null);
  for (const want of ['enchanted_book', 'ender_pearl', 'emerald']) {
    assert.deepEqual(openWith(start, { want }), { ...start, view: 'want', want });
    assert.ok(wantInfo(want).name);
  }
  assert.deepEqual(openWith(start, { view: 'how' }), { ...start, view: 'how' });
  for (const { id } of JOBS()) assert.deepEqual(openWith(start, { job: id }), { ...start, view: 'jobs', job: id });
  for (const params of [{}, null, { want: 'toString' }, { job: 'nitwit' }, { view: 'x' }]) assert.equal(openWith(start, params), start);
  assert.equal(jobInfo('nitwit'), null);
});

test('los libros que nadie vende son los que solo salen en cofres', () => {
  const chestOnly = Object.values(ENCHANTMENTS()).filter((e) => ['nether', 'ancient', 'ominous'].includes(e.source));
  assert.equal(chestOnly.length, 3);
  for (const e of chestOnly) assert.ok(BOOKS_NEVER_SOLD().includes(e.name), e.name);
});

test('desde la 1.21.70 el marco del cartógrafo no es seguro', () => {
  const frame = (version) => tradesIn(version).filter((t) => t.get.item === 'item_frame');
  assert.deepEqual(frame('1.21.60').map((t) => t.note), [undefined]);
  assert.deepEqual(frame('1.21.70').map((t) => t.note), ['No les toca a todos.']);
});

test('con el experimento, los libros que se quitan son de objetos que existen en esa versión', () => {
  assert.match(experimentNote('librarian', '1.20.40'), /solo para ballesta, caña de pescar ni tridente\./);
  assert.match(experimentNote('librarian', '1.21.60'), /tridente ni maza\./);
  assert.match(experimentNote('librarian', '26.70'), /maza ni lanza\./);
});
