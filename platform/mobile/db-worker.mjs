// Web Worker de los datos en Android: los servicios del teléfono con los plugins de la app
// (data-worker.mjs hace el resto).

import { t } from '../../core/i18n/index.mjs';
import { createGoogleDrivePort } from '../../core/sync/google-drive.mjs';
import { serveData } from './data-worker.mjs';
import { createFolderPort, createGoogleToken } from './host.mjs';

serveData({
  async options(call) {
    // El id de este dispositivo lo guarda el plugin fuera de la base (y fuera de la copia de
    // seguridad de Android). Sin plugin (en el navegador) no hay sincronización.
    const device = await call('device').catch(() => null);
    const google = device !== null && (await call('googleAvailable').catch(() => false)) === true;
    return {
      dataDir: () => t('Dentro de la app, en este teléfono'),
      folder: device ? createFolderPort(call) : null,
      google: google ? createGoogleDrivePort({ getToken: createGoogleToken(call) }) : null,
      device,
      releases: device === null ? null : (url, init) => fetch(url, init),
    };
  },
});
