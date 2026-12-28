// Búsqueda de texto (FTS5) en marcadores (nombre, nota, contenido) y notas de estructuras.

import { storedArea } from '../zones/area.mjs';

const MAX_TERMS = 12;

/** Las palabras de lo que escribe el usuario: letras y números, sin signos. */
export function searchTerms(text) {
  if (typeof text !== 'string') return [];
  return text
    .normalize('NFC')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, MAX_TERMS);
}

/**
 * Convierte lo que escribe el usuario en una consulta FTS5 segura: cada palabra
 * entre comillas y como prefijo ("diam" encuentra "diamantes"), todas obligatorias.
 * Acentos y mayúsculas no importan (tokenizer unicode61 con remove_diacritics).
 * @returns {string|null} null si no hay nada que buscar.
 */
export function buildFtsQuery(text) {
  const terms = searchTerms(text);
  if (!terms.length) return null;
  return terms.map((t) => `"${t}"*`).join(' ');
}

export function shorten(text, max = 120) {
  if (!text) return null;
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** @param {(sql: string) => any} q */
export function createSearchRepository(q) {
  return {
    /**
     * @param {string} worldId
     * @param {string} text
     * @param {{ limit?: number }} [options]
     * @returns {(import('../api/contract.mjs').SearchResult & { predX?: number, predZ?: number })[]}
     */
    query(worldId, text, { limit = 50 } = {}) {
      const match = buildFtsQuery(text);
      if (!match) return [];

      const markers = q(
        `SELECT m.id, m.dim, m.x, m.z, m.name, m.note, m.contents, m.category, m.color, m.icon, m.area,
                snippet(marker_fts, -1, '', '', '…', 12) AS snip,
                bm25(marker_fts, 10.0, 2.0, 4.0) AS rank
         FROM marker_fts JOIN marker m ON m.seq = marker_fts.rowid
         WHERE marker_fts MATCH ? AND m.world_id = ?
         ORDER BY rank LIMIT ?`,
      )
        .all(match, worldId, limit)
        .map((r) => ({
          rank: r.rank,
          result: {
            kind: /** @type {const} */ ('marker'),
            dim: r.dim,
            x: r.x,
            z: r.z,
            title: r.name,
            // Si solo coincidió el nombre, se muestra lo que guarda o su nota.
            snippet: r.snip && r.snip !== r.name ? r.snip : shorten(r.contents ?? r.note),
            markerId: r.id,
            category: r.category,
            color: r.color,
            icon: r.icon,
            area: storedArea(r.area),
          },
        }));

      const marks = q(
        `SELECT s.dim, s.type, s.pred_x, s.pred_z, s.real_x, s.real_z,
                snippet(mark_fts, 0, '', '', '…', 12) AS snip,
                bm25(mark_fts) AS rank
         FROM mark_fts JOIN structure_mark s ON s.seq = mark_fts.rowid
         WHERE mark_fts MATCH ? AND s.world_id = ?
         ORDER BY rank LIMIT ?`,
      )
        .all(match, worldId, limit)
        .map((r) => {
          const known = r.real_x != null && r.real_z != null;
          return {
            rank: r.rank,
            result: {
              kind: /** @type {const} */ ('mark'),
              dim: r.dim,
              // Donde está de verdad: la posición real si se anotó, con cualquier estado.
              x: known ? r.real_x : r.pred_x,
              z: known ? r.real_z : r.pred_z,
              title: r.type, // la interfaz lo traduce ("village" → "Aldea")
              snippet: r.snip || null,
              type: r.type,
              predX: r.pred_x,
              predZ: r.pred_z,
            },
          };
        });

      return [...markers, ...marks]
        .sort((a, b) => a.rank - b.rank)
        .slice(0, limit)
        .map((r) => r.result);
    },
  };
}
