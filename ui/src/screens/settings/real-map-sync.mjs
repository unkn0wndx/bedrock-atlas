// Cómo van los mapas reales (ADR 0031) y las fotos de los marcadores y las estructuras (ADR 0036) en la sincronización, en
// palabras simples. Sin DOM.
// Van aparte de lo demás: pesan más, tardan más y, si uno falla, los mundos y las marcas pasan igual.

import { t } from '../../../../core/i18n/index.mjs';

/**
 * @param {import('../../../../core/api/contract.mjs').SyncStatus|null} status
 * @returns {{ progress: string|null, error: string|null }}  null: no hay nada que decir
 */
export function describeRealMaps(status) {
  if (!status || status.state === 'off') return { progress: null, error: null };
  const { realMaps, realMapsError } = status;
  return {
    progress: realMaps
      ? realMaps.direction === 'up'
        ? t('Mandando el mapa real: {done} de {total}', { done: realMaps.done, total: realMaps.total })
        : t('Trayendo el mapa real: {done} de {total}', { done: realMaps.done, total: realMaps.total })
      : null,
    error: realMapsError
      ? status.state === 'error'
        ? t('Tampoco se pudo pasar un mapa real: {error}', { error: realMapsError })
        : t('Falta pasar un mapa real: {error} Lo demás sí se sincroniza.', { error: realMapsError })
      : null,
  };
}

/**
 * Lo mismo, de las fotos de los marcadores y las estructuras.
 * @param {import('../../../../core/api/contract.mjs').SyncStatus|null} status
 * @returns {{ progress: string|null, error: string|null }}
 */
export function describePhotos(status) {
  if (!status || status.state === 'off') return { progress: null, error: null };
  const { photos, photosError } = status;
  return {
    progress: photos
      ? photos.direction === 'up'
        ? t('Mandando tus fotos: {done} de {total}', { done: photos.done, total: photos.total })
        : t('Trayendo tus fotos: {done} de {total}', { done: photos.done, total: photos.total })
      : null,
    error: photosError
      ? status.state === 'error'
        ? t('Tampoco se pudieron pasar las fotos: {error}', { error: photosError })
        : t('Faltan fotos por pasar: {error} Lo demás sí se sincroniza.', { error: photosError })
      : null,
  };
}
