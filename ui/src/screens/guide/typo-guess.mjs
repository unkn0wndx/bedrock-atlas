// i18n: archivo sin textos
// «Quizás buscabas…»: qué palabras entiende cada buscador, para corregir un error de dedo cuando lo escrito
// no da nada. La corrección está en core/guides/search-text.mjs (fixTypos). Funciones puras (typo-guess.test.mjs).

import { FEATURES } from '../../../../core/guide/features.mjs';
import { fixTypos, idWords, vocabularyOf } from '../../../../core/guides/search-text.mjs';
import { perLanguage } from '../../../../core/i18n/index.mjs';
import { BIOMES } from '../../map/biomes.mjs';
import { commandWords, insideWords } from '../../map/map-finds.mjs';
import { otherTypeNames } from '../../map/map-search.mjs';
import { MARKER_CATEGORY_LABELS, STRUCTURE_TYPES } from '../../map/structure-types.mjs';
import { TOPICS } from '../guides/topics.mjs';
import { fillerWords } from './feature-search.mjs';

/**
 * Lo que entiende la Guía. Los nombres y las palabras de cada ficha se proponen; con lo demás («dónde pongo
 * el portal») solo se sabe que está bien escrito. Las categorías de los marcadores van con los nombres: así
 * se propone «almacén», con su acento.
 */
const guideTexts = () => ({
  names: [[...FEATURES().map((f) => `${f.title} ${f.short}`), ...TOPICS().map((entry) => `${entry.name} ${entry.title}`), ...Object.values(MARKER_CATEGORY_LABELS())], [...FEATURES().map((f) => f.words), ...TOPICS().map((entry) => entry.words)]],
  others: [...FEATURES().flatMap((f) => f.asks), ...TOPICS().map((entry) => entry.inside), ...fillerWords(), 'minecraft bedrock'],
});

/** Las estructuras y los biomas, de cualquier versión y dimensión: aunque aquí no haya, están bien escritos. */
const placeTexts = () => {
  const types = Object.entries(STRUCTURE_TYPES());
  const biomes = Object.entries(BIOMES());
  return {
    names: [[...types.map(([, info]) => info.label), ...biomes.map(([, info]) => info.label)], [...types.map(([type]) => otherTypeNames(type)), ...biomes.map(([, info]) => info.other ?? ''), ...insideWords(), ...commandWords()]],
    others: biomes.map(([id]) => idWords(id)),
  };
};

const GUIDE = perLanguage(() => {
  const [places, guide] = [placeTexts(), guideTexts()];
  // La Guía no busca estructuras ni biomas, pero «cueva» está bien escrito: no es «nueva».
  return vocabularyOf(guide.names, [...guide.others, ...places.names.flat(), ...places.others]);
});
const EVERYTHING = perLanguage(() => {
  const [places, guide] = [placeTexts(), guideTexts()];
  return vocabularyOf([...places.names, ...guide.names], [...places.others, ...guide.others]);
});

/**
 * Primero, si una palabra no es ni el principio de nada que se pueda encontrar: ahí hay un error seguro.
 * Si no, y solo si lo escrito no da nada, las que no están completas.
 */
function guess(text, vocabulary, finds) {
  const sure = fixTypos(text, vocabulary);
  if (sure && finds(sure)) return sure;
  if (finds(text)) return null;
  const maybe = fixTypos(text, vocabulary, { whole: true });
  return maybe && finds(maybe) ? maybe : null;
}

/**
 * En la Guía: lo que seguramente se quiso escribir, o null si está bien escrito o no se parece a nada.
 * @param {string} text
 * @param {(text: string) => boolean} finds  si con eso sale algo: no se propone lo que tampoco da nada
 */
export const guessInGuide = (text, finds) => guess(text, GUIDE(), finds);

/**
 * En el mapa y en Inicio, donde también se buscan estructuras y biomas.
 * @param {string} text
 * @param {(text: string) => boolean} finds
 */
export const guessAnywhere = (text, finds) => guess(text, EVERYTHING(), finds);
