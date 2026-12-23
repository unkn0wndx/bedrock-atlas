// Las guías interactivas del juego: se abren desde Inicio y desde la Guía. Aquí van solo sus
// datos; la pantalla de cada una se conecta en ui/src/screens/guides/registry.js.

/** @typedef {'potions'|'adventure'|'enchanting'|'mining'|'villagers'} GuideId */

/** @type {readonly { id: GuideId, title: string, summary: string }[]} */
export const GAME_GUIDES = Object.freeze([
  { id: 'potions', title: 'Mesa de pociones', summary: 'Elige un efecto y te dice qué necesitas, dónde conseguirlo y cómo prepararlo.' },
  { id: 'adventure', title: 'Preparar una aventura', summary: 'Elige a dónde vas y te arma la lista de equipo y pociones.' },
  { id: 'enchanting', title: 'Encantamientos', summary: 'Qué encantamientos van juntos y en qué orden unirlos en el yunque.' },
  { id: 'mining', title: 'A qué altura minar', summary: 'La mejor altura para cada mineral, según la versión de tu mundo.' },
  { id: 'villagers', title: 'Aldeanos', summary: 'Qué oficio te da lo que buscas y qué bloque necesita.' },
]);

export function gameGuide(id) {
  return GAME_GUIDES.find((g) => g.id === id) ?? null;
}
