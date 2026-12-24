import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NEWEST_GUIDE_VERSION } from '../../../core/guides/version.mjs';
import { gameUpTo, gameVersionChoices, genForGame, loadGenVersions, newerGenFor } from './generations.js';
import { parseSeed, parseWorldName } from './validate.js';

const GENS = ['1.20', '1.21', '1.21.50', '1.21.60', '26.20', '26.30', '26.40', '26.50', '26.60'];

test('parseSeed acepta enteros de 64 bits con signo y los normaliza', () => {
  assert.deepEqual(parseSeed('4242'), { ok: true, seed: '4242' });
  assert.deepEqual(parseSeed(' -1835621934 '), { ok: true, seed: '-1835621934' });
  assert.deepEqual(parseSeed('+007'), { ok: true, seed: '7' });
  assert.deepEqual(parseSeed('1 234 567'), { ok: true, seed: '1234567' });
  assert.deepEqual(parseSeed('9223372036854775807'), { ok: true, seed: '9223372036854775807' });
  assert.deepEqual(parseSeed('-9223372036854775808'), { ok: true, seed: '-9223372036854775808' });
});

test('parseSeed rechaza lo que no es un entero de 64 bits', () => {
  for (const bad of ['', '   ', 'abc', '12a', '1.5', '--3', '-']) assert.equal(parseSeed(bad).ok, false, bad);
  assert.match(parseSeed('9223372036854775808').error, /demasiado grande/);
  assert.match(parseSeed('-9223372036854775809').error, /demasiado grande/);
});

test('parseWorldName limpia espacios y pide un nombre', () => {
  assert.deepEqual(parseWorldName('  Isla   del norte '), { ok: true, name: 'Isla del norte' });
  assert.equal(parseWorldName('').ok, false);
  assert.equal(parseWorldName('x'.repeat(81)).ok, false);
});

test('genForGame elige la generación más nueva que no pase la versión del juego', () => {
  assert.equal(genForGame(GENS, '1.21.132'), '1.21.60');
  assert.equal(genForGame(GENS, '1.21.120'), '1.21.60');
  assert.equal(genForGame(GENS, '26.60'), '26.60');
  assert.equal(genForGame(GENS, '26.70'), '26.60', 'una versión más nueva usa la última conocida');
  assert.equal(genForGame(GENS, '26.45'), '26.40');
  assert.equal(genForGame(GENS, null), '26.60');
  assert.equal(genForGame(GENS, '1.26.60'), '26.60', 'la misma versión con la numeración vieja');
  assert.equal(genForGame(['Beta 1.7', ...GENS], '1.0'), '1.20');
  assert.equal(genForGame([], '26.60'), null);
});

test('newerGenFor avisa solo si el juego del mundo ya usa una generación más nueva', () => {
  assert.equal(newerGenFor({ gameVersion: '26.60', genVersion: '1.21.60' }, GENS), '26.60');
  assert.equal(newerGenFor({ gameVersion: '1.21.132', genVersion: '1.21.60' }, GENS), null);
  assert.equal(newerGenFor({ gameVersion: '26.60', genVersion: '26.60' }, GENS), null);
  assert.equal(newerGenFor({ gameVersion: '26.40', genVersion: '1.21.60' }, GENS), '26.40');
  assert.equal(newerGenFor({ gameVersion: null, genVersion: '26.50' }, GENS), '26.60');
  assert.equal(newerGenFor({ gameVersion: '1.26.60', genVersion: '1.21.60' }, GENS), '26.60');
});

test('gameVersionChoices pone primero las versiones 26.x del motor', () => {
  const choices = gameVersionChoices(GENS);
  assert.deepEqual(choices.slice(0, 7), ['26.70', '26.60', '26.50', '26.40', '26.30', '26.20', '1.21.132'], 'la 26.70 usa la generación 26.60');
  assert.equal(gameVersionChoices(GENS.filter((v) => v !== '26.60'))[0], '26.50', 'sin una comprobada, la del motor');
  assert.ok(choices.includes('1.21.120'));
  assert.equal(new Set(choices).size, choices.length);
  assert.deepEqual(gameVersionChoices(['Beta 1.7', 'Beta 1.8', ...GENS]), choices, 'sin las versiones Beta de Java');
});

test('la generación más nueva dice hasta qué versión del juego sirve', async () => {
  const newest = (await loadGenVersions()).at(-1);
  assert.equal(gameUpTo(newest), NEWEST_GUIDE_VERSION, 'las guías y el mapa hablan de la misma versión');
  assert.equal(gameUpTo('26.50'), '26.50');
});

test('loadGenVersions trae las generaciones del motor', async () => {
  const versions = await loadGenVersions();
  assert.ok(versions.includes('1.21.60'));
  assert.ok(versions.includes('26.60'));
  assert.deepEqual(await loadGenVersions(), versions, 'el motor se carga una vez y se comparte');
});
