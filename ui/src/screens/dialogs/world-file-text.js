// Textos y nombres de archivo para exportar e importar un mundo (.atlas.json). Sin DOM.

import { listAnd, perLanguage, t, tn } from '../../../../core/i18n/index.mjs';

/** Filtros del diálogo del sistema: primero el nombre completo, para que Windows agregue ".atlas.json". */
export const WORLD_FILE_FILTERS = perLanguage(() => [{ name: t('Mundo de Bedrock Atlas'), extensions: ['atlas.json', 'json'] }]);

const pad = (n) => String(n).padStart(2, '0');

/** "Mundo principal - 2026-12-22.atlas.json" (fecha local; sin caracteres que Windows no acepta). */
export function exportFileName(worldName, date = new Date()) {
  const name = String(worldName ?? '').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() || t('Mundo');
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `${name} - ${day}.atlas.json`;
}

/** Separa una ruta en carpeta y nombre: "D:\\Exportados\\mundo.atlas.json" → { folder: "D:\\Exportados", name: "mundo.atlas.json" }. */
export function splitPath(path) {
  const text = String(path ?? '');
  const i = Math.max(text.lastIndexOf('\\'), text.lastIndexOf('/'));
  return i < 0 ? { folder: '', name: text } : { folder: text.slice(0, i) || text.slice(0, 1), name: text.slice(i + 1) };
}

/** Cada cosa con su cantidad; lo que es cero no se nombra. */
function countParts(counts) {
  const parts = [];
  if (counts?.marks) parts.push(tn(counts.marks, '{n} estructura anotada', '{n} estructuras anotadas'));
  if (counts?.markers) parts.push(tn(counts.markers, '{n} marcador', '{n} marcadores'));
  if (counts?.photos) parts.push(tn(counts.photos, '{n} foto de un lugar', '{n} fotos de lugares'));
  if (counts?.snapshots) parts.push(tn(counts.snapshots, '{n} foto del mapa', '{n} fotos del mapa'));
  return parts;
}

/** "15 estructuras anotadas · 4 marcadores · 1 foto del mapa". */
export function worldFileContents(counts) {
  if (!counts) return '';
  const parts = countParts(counts);
  return parts.length ? parts.join(' · ') : t('Sin estructuras anotadas, marcadores ni fotos');
}

/** "2 estructuras anotadas, 1 marcador y 1 foto del mapa", o null si no hay nada. */
export function countsInWords(counts) {
  const parts = countParts(counts);
  return parts.length ? listAnd(parts) : null;
}

/**
 * Las fotos distintas de unos marcadores y estructuras: cuántas son y cuánto pesan dentro de un archivo exportado, donde van
 * como texto y ocupan un tercio más.
 * @param {Array<{ photos?: import('../../../../core/api/contract.mjs').MarkerPhoto[] }>} owners
 */
export function photosToExport(owners) {
  const sizes = new Map(owners.flatMap((m) => m.photos ?? []).map((p) => [p.id, p.sizeBytes]));
  return { count: sizes.size, sizeBytes: Math.ceil(([...sizes.values()].reduce((sum, n) => sum + n, 0) * 4) / 3) };
}
