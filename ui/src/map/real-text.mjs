// Lo que dice el mapa de un mundo hecho a mano (un mapa descargado, por ejemplo) y del mapa real
// (ADR 0031). Funciones puras (real-text.test.mjs).

import { t } from '../../../core/i18n/index.mjs';

/** Para lo que busca con la semilla en un mundo que no salió de ella. */
export const seedDoubt = () => t('Este mundo no salió de su semilla: lo que se busca con ella puede no existir.');

/**
 * El aviso de arriba del mapa, o null si no hay nada que explicar.
 * @param {{
 *   custom: boolean,
 *   real: { status: import('../screens/map/use-real-map.js').RealMapStatus, error?: string|null },
 *   on: boolean,
 *   canLink: boolean,
 *   canSync: boolean,
 *   sync: import('../../../core/api/contract.mjs').SyncStatus|null,
 * }} here
 *   custom: el mundo no salió de su semilla. on: showRealMap. canLink: aquí se puede leer una copia del mundo.
 *   canSync: a este dispositivo le puede llegar uno (la web no sincroniza)
 * @returns {{ text: string, more: string|null, link: boolean }|null}  link: con el botón para usar una copia
 */
export function mapNotice({ custom, real, on, canLink, canSync, sync }) {
  if (real.status === 'none') {
    if (!custom) return null;
    const more = canLink || !canSync ? null : t('Su mapa de verdad se agrega con la app de la PC y llega aquí solo, con la sincronización.');
    return { text: t('Este mundo no salió de su semilla, y el mapa se calcula con ella: no va a coincidir con lo que hay en el juego.'), more, link: canLink };
  }
  if (!on || (real.status !== 'missing' && real.status !== 'error')) return null;
  const meanwhile = t('Mientras, ves el que se calcula con la semilla.');
  if (real.status === 'error') return { text: t('No se pudo abrir el mapa real de este mundo: {error}', { error: real.error ?? '' }), more: meanwhile, link: canLink };
  const coming = sync?.realMaps?.direction === 'down' ? sync.realMaps : null;
  if (coming) return { text: t('El mapa real de este mundo viene en camino: {done} de {total}.', { done: coming.done, total: coming.total }), more: meanwhile, link: false };
  const off = !sync || sync.state === 'off';
  return {
    text: off ? t('El mapa real de este mundo no está en este dispositivo.') : t('El mapa real de este mundo todavía no llega a este dispositivo: lo trae la sincronización.'),
    more: meanwhile,
    link: canLink,
  };
}
