// Web Worker de los datos en la versión web (ADR 0028): los mismos servicios que el teléfono, sin
// plugins ni sincronización, con los archivos .atlas.json que le pasa la ventana (app/web/files.mjs).
// platform/mobile/data-worker.mjs hace el resto.

import { t } from '../../core/i18n/index.mjs';
import { serveData } from '../mobile/data-worker.mjs';
import { createFilePort } from '../mobile/host.mjs';
import { assertStorage, createDataLock, createStorageRescue, hasSpace } from './storage.mjs';

const takeTurn = createDataLock(self.navigator.locks);

serveData({
  async beforeOpen() {
    // Primero el turno: cualquier otro error es de la única pestaña que tiene los datos (App.jsx, LoadError).
    await takeTurn();
    await assertStorage(self.navigator.storage);
  },
  options: async (call) => ({
    platform: 'web',
    dataDir: () => t('Dentro del navegador, en este dispositivo'),
    files: createFilePort(call),
  }),
  onError: createStorageRescue(() => hasSpace(self.navigator.storage)),
});
