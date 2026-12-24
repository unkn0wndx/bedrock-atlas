// Lo que "¿Dónde consigo…?" y los logros mandan a buscar existe en el mapa, en esa dimensión.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COLLECTIONS, SINGLES } from '../../../../core/guides/achievements/goals.mjs';
import { GROUPS } from '../../../../core/guides/loot/sources.mjs';
import { LOOT_ITEMS } from '../../../../core/guides/loot/items.mjs';
import { whereToGet } from '../../../../core/guides/loot/plan.mjs';
import { BIOMES } from '../../map/biomes.mjs';
import { WANTS } from '../../map/inside.mjs';
import { STRUCTURE_TYPES } from '../../map/structure-types.mjs';
import { targetLabel } from '../../map/nearest-tool.mjs';

test('todo botón de "Buscar en mi mapa" lleva a algo que el mapa busca', () => {
  const places = [
    ...Object.values(GROUPS()).flatMap((g) => g.places),
    ...LOOT_ITEMS().flatMap((i) => whereToGet(i.id, null).groups.flatMap((g) => g.places)),
    ...SINGLES().flatMap((g) => g.places),
    ...COLLECTIONS().flatMap((g) => g.stops.flatMap((s) => (s.place ? [s.place] : []))),
  ];
  assert.ok(places.length > 100);
  for (const p of places) {
    const known = p.kind === 'biome' ? BIOMES()[p.id] : STRUCTURE_TYPES()[p.id];
    assert.ok(known, `${p.kind} ${p.id}`);
    if (p.kind === 'biome') assert.equal(known.dim, p.dim, p.id);
    else assert.ok(!known.dims || known.dims.includes(p.dim), p.id);
    if (p.want) assert.equal(WANTS()[p.want]?.type, p.id, `${p.id} con ${p.want}`);
    assert.notEqual(targetLabel(p), p.id);
  }
});
