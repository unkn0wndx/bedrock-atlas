import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DESKTOP_CAPABILITIES } from '../../../../core/api/capabilities.mjs';
import { foldText, splitWords } from '../../../../core/guides/search-text.mjs';
import { LANGUAGE_IDS, SOURCE_LANGUAGE, useLanguage } from '../../../../core/i18n/index.mjs';
import { BIOMES } from '../../map/biomes.mjs';
import { STRUCTURE_TYPES, isListedType } from '../../map/structure-types.mjs';
import { nearestTargets, searchHome } from '../home/home-search.mjs';
import { searchGuide } from './feature-search.mjs';
import { guessAnywhere, guessInGuide } from './typo-guess.mjs';

const NEW = { id: 'w', genVersion: '26.60', gameVersion: '26.70' };
const OLD = { id: 'w', genVersion: '1.16', gameVersion: '1.16' };
const inHome = (world) => (text) => {
  const { nearest, topics, features } = searchHome(text, { world, caps: DESKTOP_CAPABILITIES });
  return nearest.length + topics.length + features.length > 0;
};
const inGuide = (text) => {
  const { topics, features } = searchGuide(text, DESKTOP_CAPABILITIES, 6, NEW.gameVersion);
  return topics.length + features.length > 0;
};
const guess = (text, world = NEW) => guessAnywhere(text, inHome(world));

test('un error de dedo encuentra lo que se quiso escribir', () => {
  const cases = [
    ['aldeaa', 'aldea'],
    ['adea', 'aldea'],
    ['aldae', 'aldea'],
    ['naufrajio', 'naufragio'],
    ['Naufragoi', 'naufragio'],
    ['naufrajios', 'naufragio'],
    ['naufraj', 'naufragio'],
    ['fortalesa', 'fortaleza'],
    ['bastoin', 'bastión'],
    ['aldea nevda', 'aldea nevada'],
    ['pueto de saqueadores', 'puesto de saqueadores'],
    ['cuidad antiuga', 'ciudad antigua'],
    ['bosqe oscuro', 'bosque oscuro'],
    ['serezos', 'cerezos'],
    ['diamnte', 'diamante'],
  ];
  for (const [written, meant] of cases) assert.equal(guess(written), meant, written);
  assert.equal(guessInGuide('naufrajio', inGuide), 'naufragio');
  assert.equal(guessInGuide('encantr', inGuide), 'encantar');
});

test('lo propuesto lleva sus acentos', () => {
  assert.equal(guessAnywhere('almasen', () => true), 'almacén');
});

test('no se propone nada si está bien escrito, no se parece a nada o tampoco da nada', () => {
  for (const text of ['aldea', 'naufragio', 'me morí', 'dónde guardé mi hierro', 'minecraft', 'gema', 'zzzz', 'xxxx aldeaa', '184 -96', '', 'al']) assert.equal(guess(text), null, text);
  // Las cuevas de hielo no existen en una 1.16: escribirlas mal no las trae.
  assert.equal(guess('cuevas de hielo', OLD), null);
});

const names = () => [...Object.values(STRUCTURE_TYPES()), ...Object.values(BIOMES())].map((info) => info.label);

test('ningún nombre de estructura o de bioma, en ningún idioma, parece un error', async () => {
  const wrong = [];
  for (const id of LANGUAGE_IDS) {
    await useLanguage(id);
    for (const name of names()) {
      for (const text of [name, foldText(name), ...splitWords(name)]) {
        // Como si no diera nada y cualquier otra cosa sí: aun así no hay qué corregir.
        const finds = (other) => other !== text;
        for (const meant of [guessAnywhere(text, finds), guessInGuide(text, finds)]) if (meant) wrong.push(`${id}: «${text}» → «${meant}»`);
      }
    }
  }
  await useLanguage(SOURCE_LANGUAGE);
  assert.deepEqual(wrong, []);
});

/** El nombre con un error en medio de su palabra más larga: de más, de menos, cambiada y volteada. */
function withTypos(name) {
  const words = splitWords(name);
  const word = [...words].sort((a, b) => b.length - a.length)[0];
  const i = Math.floor(word.length / 2);
  const swapped = word[i] === word[i - 1] ? word : word.slice(0, i - 1) + word[i] + word[i - 1] + word.slice(i + 1);
  return [`${word.slice(0, i)}${word[i]}${word.slice(i)}`, word.slice(0, i) + word.slice(i + 1), `${word.slice(0, i)}w${word.slice(i + 1)}`, swapped]
    .filter((typo) => typo !== word)
    .map((typo) => words.map((w) => (w === word ? typo : w)).join(' '));
}

test('las estructuras se encuentran con un error en su palabra más larga, en los cuatro idiomas', async () => {
  let total = 0;
  const missed = [];
  for (const id of LANGUAGE_IDS) {
    await useLanguage(id);
    for (const [type, { label }] of Object.entries(STRUCTURE_TYPES())) {
      if (!isListedType(type) || Math.max(...splitWords(label).map((w) => w.length)) < 5) continue;
      for (const typo of withTypos(label)) {
        total += 1;
        const meant = guess(typo) ?? typo;
        if (!nearestTargets(meant, NEW.genVersion).some((n) => foldText(n.label).includes(foldText(label).split(' ')[0]))) missed.push(`${id}: «${typo}» → ${meant}`);
      }
    }
  }
  await useLanguage(SOURCE_LANGUAGE);
  assert.ok(total > 300);
  assert.ok(missed.length <= total * 0.03, `${missed.length} de ${total}:\n${missed.join('\n')}`);
});
