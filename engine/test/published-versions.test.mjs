// Cada mundo guarda con qué generación se calcula su mapa (regla 4 de AGENTS.md). Si el motor deja de
// tener una, esos mundos no abren su mapa y los otros dispositivos saltan su archivo al sincronizar.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEngine } from '../index.mjs';

/** Las que ya salieron en una versión de la app. La lista solo crece: al actualizar el motor se agregan las nuevas. */
const PUBLISHED = [
  'Beta 1.7', 'Beta 1.8', '1.0', '1.1', '1.2', '1.4', '1.5', '1.6', '1.7', '1.8', '1.9', '1.10', '1.11', '1.12', '1.13', '1.14',
  '1.16', '1.17', '1.17.30', '1.18', '1.19', '1.20', '1.21', '1.21.50', '1.21.60', '26.20', '26.30', '26.40', '26.50', '26.60',
];
/** Los tipos de estructura también se guardan por su nombre, en cada marca. */
const PUBLISHED_TYPES = [
  'desert_pyramid', 'jungle_pyramid', 'swamp_hut', 'igloo', 'village', 'ocean_ruin', 'shipwreck', 'monument', 'mansion',
  'pillager_outpost', 'ruined_portal', 'ruined_portal_nether', 'ancient_city', 'buried_treasure', 'mineshaft', 'ravine', 'lavalake',
  'stronghold', 'desert_well', 'amethyst_geode', 'dungeon', 'fortress', 'bastion_remnant', 'end_city', 'end_gateway', 'trail_ruins',
  'trial_chambers', 'abandoned_camp',
];

const engine = await loadEngine();

test('el motor conserva todas las generaciones publicadas', () => {
  const names = engine.versions.map((v) => v.name);
  const missing = PUBLISHED.filter((name) => !names.includes(name));
  assert.deepEqual(missing, [], 'hay mundos fijados a estas generaciones: el motor las tiene que seguir teniendo');
  const added = names.filter((name) => !PUBLISHED.includes(name));
  assert.deepEqual(added, [], 'generaciones nuevas: agrégalas a PUBLISHED');
});

test('el motor conserva los nombres de las estructuras', () => {
  const missing = PUBLISHED_TYPES.filter((name) => engine.structureId(name) < 0);
  assert.deepEqual(missing, [], 'hay marcas guardadas con estos nombres');
});
