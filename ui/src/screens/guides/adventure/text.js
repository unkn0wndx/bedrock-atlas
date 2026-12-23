// Textos cortos de "Preparar una aventura" que dependen de los datos.

/** "Desde la 1.21". */
export function sinceText({ since }) {
  return `Desde la ${since}`;
}

const ORES = { iron: 'hierro', gold: 'oro', diamond: 'diamante', coal: 'carbón' };

/**
 * Lo que dice el botón que abre otra guía, y su nombre completo para lectores de pantalla.
 * @param {import('../../../../../core/guides/adventure/items.mjs').GuideLink} link
 * @param {string} label  la cosa de la lista
 */
export function linkText(link, label) {
  if (link.id === 'potions') return { text: 'Preparar', name: `Cómo preparar: ${label}` };
  if (link.id === 'mining') return { text: `Minar ${ORES[link.params.ore]}`, name: `A qué altura minar ${ORES[link.params.ore]}, para: ${label}` };
  return { text: 'Encantar', name: `Qué encantamientos ponerle a: ${label}` };
}

/** Qué cambia si van varios. */
export function partyNote(plan, stage, party) {
  if (party === 'solo') return null;
  const shared = [...stage.must, ...stage.help].some((r) => r.forAll);
  if (plan.team) return plan.team;
  return shared ? 'Lo que dice “para todos” va una sola vez.' : 'Cada quien lleva lo mismo que si fuera solo.';
}
