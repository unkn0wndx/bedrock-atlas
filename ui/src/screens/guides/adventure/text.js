// Textos cortos de "Preparar una aventura" que dependen de los datos.

import { perLanguage, t } from '../../../../../core/i18n/index.mjs';

/** "Desde la 1.21". */
export function sinceText({ since }) {
  return t('Desde la {since}', { since });
}

const ORES = perLanguage(() => ({ iron: t('hierro'), gold: t('oro'), diamond: t('diamante'), coal: t('carbón') }));

/**
 * Lo que dice el botón que abre otra guía, y su nombre completo para lectores de pantalla.
 * @param {import('../../../../../core/guides/adventure/items.mjs').GuideLink} link
 * @param {string} label  la cosa de la lista
 */
export function linkText(link, label) {
  if (link.id === 'potions') return { text: t('Preparar'), name: t('Cómo preparar: {item}', { item: label }) };
  if (link.id === 'mining') {
    const ore = ORES()[link.params.ore];
    return { text: t('Minar {ore}', { ore }), name: t('A qué altura minar {ore}, para: {item}', { ore, item: label }) };
  }
  return { text: t('Encantar'), name: t('Qué encantamientos ponerle a: {item}', { item: label }) };
}

/** Qué cambia si van varios. */
export function partyNote(plan, stage, party) {
  if (party === 'solo') return null;
  const shared = [...stage.must, ...stage.help].some((r) => r.forAll);
  if (plan.team) return plan.team;
  return shared ? t('Lo que dice «para todos» va una sola vez.') : t('Cada quien lleva lo mismo que si fuera solo.');
}
