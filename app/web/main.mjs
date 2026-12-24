// Entrada de la versión web (ADR 0028). Hace lo que en el teléfono hace app/mobile/main.mjs y después carga
// la misma interfaz de ui/:
//
// 1. window.atlas habla con el Worker de los datos (platform/web/db-worker.mjs).
// 2. La ventana atiende lo que solo puede hacer el navegador: archivos (files.mjs) y versiones (updates.mjs).
// 3. El service worker (sw.js) guarda la app para abrirla sin internet.
//
// Compilar: npm run build:web (ver docs/web.md).

import './web.css';
import { WEB_METHODS } from '../../platform/mobile/methods.mjs';
import { createWorkerAtlas, notifyWorker } from '../mobile/bridge.mjs';
import { createStorageCare } from '../mobile/storage-care.mjs';
import { createWebFiles } from './files.mjs';
import { createWebUpdates } from './updates.mjs';

/* global __ATLAS_APP_VERSION__ */
const root = document.documentElement;
root.dataset.platform = 'web';

const matches = (query) => window.matchMedia?.(query).matches === true;
/** ¿Se abrió desde su ícono? `standalone` es de Safari en el iPhone. */
const installed = () => matches('(display-mode: standalone)') || /** @type {any} */ (navigator).standalone === true;

const files = createWebFiles({ document, navigator, touch: () => matches('(pointer: coarse)') });
const updates = createWebUpdates({
  serviceWorker: import.meta.env.PROD ? navigator.serviceWorker : undefined,
  currentVersion: __ATLAS_APP_VERSION__,
  entry: /** @type {HTMLScriptElement|null} */ (document.querySelector('script[type="module"][src]'))?.src ?? null,
  settle: () => window.atlas.settings.get().catch(() => {}), // el Worker responde en orden
  holdsData: () => window.atlas.settings.get().then(() => true, () => false),
  reload: () => window.location.reload(),
  visible: () => document.visibilityState === 'visible',
});

const worker = new Worker(new URL('../../platform/web/db-worker.mjs', import.meta.url), { type: 'module', name: 'atlas-datos' });
const storageCare = createStorageCare(navigator.storage);
storageCare.ask();
const atlas = createWorkerAtlas(worker, { host: files.host, storageCare, methods: WEB_METHODS, own: { ...files.own, ...updates.own } });
const { info } = atlas.app;
atlas.app.info = async () => ({ ...(await info()), installed: installed() });
window.atlas = atlas;

document.addEventListener('visibilitychange', () => {
  const visible = document.visibilityState === 'visible';
  notifyWorker(worker, visible ? 'foreground' : 'background');
  if (visible) updates.foreground();
});

// La barra del navegador, o la de estado, del color de la app.
const themeColor = document.querySelector('meta[name="theme-color"]');
const paintBar = () => themeColor?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim() || '#0E1311');
new MutationObserver(paintBar).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

await import('../../ui/src/main.jsx');
paintBar();
updates.start('./sw.js');
