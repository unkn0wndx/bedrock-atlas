import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASE_IDEAS } from '../../map/base-tool.mjs';
import { pngBytes } from '../../map/pixel-art.mjs';
import { inSea, seedIdeas } from '../../map/seed-search.mjs';
import { IDEA_GRID, ideaGrid, ideaPins } from './idea-art.mjs';

const COLORS = { plains: '#8DB360', forest: '#056621', beach: '#FADE55', ocean: '#000070', deep_ocean: '#000030', cherry_grove: '#FF91C8', snowy_plains: '#FFFFFF' };
/** Todas las ideas, como si la generación tuviera todo lo que piden. */
const everything = [...new Map([...BASE_IDEAS().flatMap((i) => i.wishes), ...['pillager_outpost', 'shipwreck', 'ancient_city', 'monument', 'trial_chambers', 'village'].map((id) => ({ kind: 'structure', id }))].map((w) => [w.id, w])).values()];
const ideas = [...seedIdeas(everything), ...seedIdeas(everything, 'any').slice(1)];

const share = (grid, color) => grid.flat().filter((c) => c === color).length / grid.flat().length;
const at = (grid, { left, top }) => grid[Math.floor((top / 100) * IDEA_GRID.height)][Math.floor((left / 100) * IDEA_GRID.width)];
const isWater = (c) => c === COLORS.ocean || c === COLORS.deep_ocean;

test('cada idea tiene su dibujo, siempre el mismo', () => {
  assert.equal(ideas.length, 11);
  for (const idea of ideas) {
    const grid = ideaGrid(idea, COLORS);
    assert.deepEqual([grid.length, grid[0].length], [IDEA_GRID.height, IDEA_GRID.width]);
    assert.deepEqual(grid, ideaGrid(idea, COLORS), idea.id);
    assert.doesNotThrow(() => pngBytes(grid), idea.id);
  }
});

test('se ve lo que se pide: el mar, el bioma y la isla rodeada de agua', () => {
  for (const idea of ideas) {
    const grid = ideaGrid(idea, COLORS);
    for (const wish of idea.wishes.filter((w) => w.kind === 'biome' && !inSea(w))) assert.ok(share(grid, COLORS[wish.id]) > 0.15, `${idea.id}: casi no se ve ${wish.id}`);
    const sea = share(grid, COLORS.ocean) + share(grid, COLORS.deep_ocean);
    const wantsSea = Boolean(idea.island) || idea.wishes.some(inSea);
    assert.equal(sea > 0.15, wantsSea, `${idea.id}: ${sea}`);
    if (idea.island) {
      const edge = [...grid[0], ...grid.at(-1), ...grid.map((r) => r[0]), ...grid.map((r) => r.at(-1))];
      assert.ok(edge.every(isWater), `${idea.id}: la isla toca la orilla`);
    }
  }
});

test('cada ícono cae donde va: en la tierra o en el mar, y ninguno sobre otro', () => {
  for (const idea of ideas) {
    const grid = ideaGrid(idea, COLORS);
    const pins = ideaPins(idea);
    for (const pin of pins) assert.equal(isWater(at(grid, pin)), inSea({ kind: 'structure', id: pin.type }), `${idea.id}: ${pin.type}`);
    assert.ok(!isWater(at(grid, { left: 50, top: 50 })), `${idea.id}: el spawn quedó en el agua`);
    assert.equal(new Set(pins.map((p) => `${p.left},${p.top}`)).size, pins.length);
  }
});

test('sin los colores todavía, también se dibuja', () => {
  assert.doesNotThrow(() => pngBytes(ideaGrid(ideas[0], null)));
});
