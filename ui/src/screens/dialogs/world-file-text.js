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

/** "15 estructuras anotadas · 4 marcadores · 1 foto" (lo que es cero no se nombra). */
export function worldFileContents(counts) {
  if (!counts) return '';
  const parts = [];
  if (counts.marks) parts.push(tn(counts.marks, '{n} estructura anotada', '{n} estructuras anotadas'));
  if (counts.markers) parts.push(tn(counts.markers, '{n} marcador', '{n} marcadores'));
  if (counts.snapshots) parts.push(tn(counts.snapshots, '{n} foto del mapa', '{n} fotos del mapa'));
  return parts.length ? parts.join(' · ') : t('Sin estructuras anotadas, marcadores ni fotos');
}

/** "2 estructuras anotadas, 1 marcador y 1 foto del mapa", o null si no hay nada. */
export function countsInWords(counts) {
  const parts = [];
  if (counts?.marks) parts.push(tn(counts.marks, '{n} estructura anotada', '{n} estructuras anotadas'));
  if (counts?.markers) parts.push(tn(counts.markers, '{n} marcador', '{n} marcadores'));
  if (counts?.snapshots) parts.push(tn(counts.snapshots, '{n} foto del mapa', '{n} fotos del mapa'));
  return parts.length ? listAnd(parts) : null;
}
