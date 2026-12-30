// Las guías interactivas del juego: se abren desde Inicio y desde la Guía. Aquí van solo sus
// datos; la pantalla de cada una se conecta en ui/src/screens/guides/registry.js.

import { perLanguage, t } from '../i18n/index.mjs';

/** @typedef {'potions'|'adventure'|'enchanting'|'mining'|'pickaxes'|'villagers'|'horses'|'farms'|'loot'|'achievements'|'whatsnew'} GuideId */

/** @type {() => readonly { id: GuideId, title: string, summary: string }[]} */
export const GAME_GUIDES = perLanguage(() => Object.freeze([
  { id: 'potions', title: t('Mesa de pociones'), summary: t('Elige un efecto y te dice qué necesitas, dónde conseguirlo y cómo prepararlo.') },
  { id: 'adventure', title: t('Preparar una aventura'), summary: t('Elige a dónde vas y te arma la lista de equipo y pociones.') },
  { id: 'enchanting', title: t('Encantamientos'), summary: t('Qué encantamientos van juntos y en qué orden unirlos en el yunque.') },
  { id: 'mining', title: t('A qué altura minar'), summary: t('La mejor altura para cada mineral, según la versión de tu mundo.') },
  { id: 'pickaxes', title: t('Qué pico usar'), summary: t('Qué saca cada pico y cuál necesitas para cada bloque.') },
  { id: 'villagers', title: t('Aldeanos'), summary: t('Qué oficio te da lo que buscas y qué bloque necesita.') },
  { id: 'horses', title: t('Caballos'), summary: t('Qué cría sale al cruzar dos, qué tan rápidos son y cuántos corazones tienen.') },
  { id: 'farms', title: t('Granjas'), summary: t('Siete granjas para Bedrock con sus planos capa por capa, revisadas versión por versión.') },
  { id: 'loot', title: t('¿Dónde consigo…?'), summary: t('En qué cofres y criaturas sale lo que buscas, y con qué probabilidad.') },
  { id: 'achievements', title: t('Logros de lugares'), summary: t('Los logros de Bedrock que piden encontrar un lugar, con lo que te falta.') },
  { id: 'whatsnew', title: t('Lo nuevo de tu versión'), summary: t('Qué biomas y estructuras llegaron desde que hiciste tu mundo, y cómo encontrarlos.') },
]));

export function gameGuide(id) {
  return GAME_GUIDES().find((g) => g.id === id) ?? null;
}
