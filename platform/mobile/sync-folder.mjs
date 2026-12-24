// La carpeta de sincronización en el teléfono (ADR 0009, docs/android.md): el permiso que da el
// selector de carpetas de Android (Storage Access Framework), un URI `content://…/tree/…` que se
// guarda en `syncFolder`. Cómo se lee y se escribe está en core/sync/folder-port.mjs. Sin Node ni DOM.

import { perLanguage, t } from '../../core/i18n/index.mjs';

const TREE_RE = /^content:\/\/([^/\s]+)\/tree\/([^/\s]+)/;
const EXTERNAL_STORAGE = 'com.android.externalstorage.documents';

/** ¿Es el permiso de una carpeta que dio el selector de Android? */
export function isTreeUri(value) {
  return typeof value === 'string' && value.length <= 2048 && TREE_RE.test(value);
}

/**
 * Cómo se muestra la carpeta: "Teléfono › Documents › Bedrock Atlas › Sincronización" para las
 * del almacenamiento del teléfono, "OneDrive › Sincronización" para las de otra app.
 * @param {string} uri
 * @param {{ name?: string|null, documentId?: string|null, authority?: string|null, provider?: string|null }|null} [info]
 */
export function folderLabel(uri, info = null) {
  const m = TREE_RE.exec(String(uri ?? ''));
  const authority = info?.authority ?? m?.[1] ?? null;
  let documentId = info?.documentId ?? null;
  if (!documentId && m) {
    try {
      documentId = decodeURIComponent(m[2]);
    } catch {
      documentId = null;
    }
  }
  if (authority === EXTERNAL_STORAGE && documentId?.includes(':')) {
    const volume = documentId.slice(0, documentId.indexOf(':'));
    const parts = documentId.slice(documentId.indexOf(':') + 1).split('/').filter(Boolean);
    return [volume === 'primary' ? t('Teléfono') : t('Tarjeta SD'), ...parts].join(' › ');
  }
  const name = clean(info?.name);
  const provider = clean(info?.provider);
  if (provider && name && provider !== name) return `${provider} › ${name}`;
  return name || provider || t('Carpeta elegida');
}

export const SYNC_UNAVAILABLE = perLanguage(() => t('La sincronización solo funciona en la app del teléfono (aquí no está el selector de carpetas).'));

/** Lo propio de la carpeta del teléfono para createPortSync (core/sync/port-sync.mjs). */
export const PHONE_FOLDER = Object.freeze({
  accepts: isTreeUri,
  label: folderLabel,
  get unavailable() {
    return SYNC_UNAVAILABLE();
  },
});

const clean = (text) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, 80) : '');
