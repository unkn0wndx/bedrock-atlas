// Textos y nombres de archivo para exportar e importar un mundo (.atlas.json). Sin DOM.

import { plural } from '../../components/format.js';

/** Filtros del diálogo del sistema: primero el nombre completo, para que Windows agregue ".atlas.json". */
export const WORLD_FILE_FILTERS = [{ name: 'Mundo de Bedrock Atlas', extensions: ['atlas.json', 'json'] }];

const pad = (n) => String(n).padStart(2, '0');

/** "Mundo principal - 2026-12-22.atlas.json" (fecha local; sin caracteres que Windows no acepta). */
export function exportFileName(worldName, date = new Date()) {
  const name = String(worldName ?? '').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() || 'Mundo';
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
  if (counts.marks) parts.push(plural(counts.marks, 'estructura anotada', 'estructuras anotadas'));
  if (counts.markers) parts.push(plural(counts.markers, 'marcador', 'marcadores'));
  if (counts.snapshots) parts.push(plural(counts.snapshots, 'foto del mapa', 'fotos del mapa'));
  return parts.length ? parts.join(' · ') : 'Sin estructuras anotadas, marcadores ni fotos';
}

/** "2 estructuras anotadas, 1 marcador y 1 foto del mapa", o null si no hay nada. */
export function countsInWords(counts) {
  const parts = [];
  if (counts?.marks) parts.push(plural(counts.marks, 'estructura anotada', 'estructuras anotadas'));
  if (counts?.markers) parts.push(plural(counts.markers, 'marcador', 'marcadores'));
  if (counts?.snapshots) parts.push(plural(counts.snapshots, 'foto del mapa', 'fotos del mapa'));
  if (!parts.length) return null;
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`;
}
