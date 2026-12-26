// Qué archivos y carpetas puede pedir la ventana: solo los que el usuario eligió en un diálogo del
// sistema o los que dio la propia app (el archivo que acaba de exportar, la carpeta de OneDrive que
// sugiere, los mundos que encontró en la PC). Si algo raro llegara a correr en la ventana, no podría leer
// ni escribir donde quisiera.
//
// Vale mientras la app está abierta: al abrirla otra vez se vuelve a elegir. Este archivo no importa Electron.

import { resolve } from 'node:path';
import { isGooglePlace } from '../../core/sync/index.mjs';
import { t } from '../../core/i18n/index.mjs';

/** Ajustes que son carpetas de esta PC. */
const FOLDER_SETTINGS = ['backupFolder', 'syncFolder'];

const keyOf = (path) => {
  const full = resolve(path.trim());
  return process.platform === 'win32' ? full.toLowerCase() : full;
};

export function createPathGuard() {
  const allowed = { save: new Set(), open: new Set(), folder: new Set(), show: new Set(), world: new Set() };
  const allow = (kind, path) => {
    if (typeof path === 'string' && path.trim()) allowed[kind].add(keyOf(path));
  };
  const demand = (kinds, path) => {
    if (typeof path === 'string' && path.trim() && [kinds].flat().some((kind) => allowed[kind].has(keyOf(path)))) return;
    throw new Error(t('Elige otra vez el archivo o la carpeta: la app solo usa los que tú eliges.'));
  };

  return {
    /** Antes de atender un método: falla si pide una ruta que nadie eligió. */
    check(name, args) {
      switch (name) {
        case 'worlds.export':
          return demand('save', args[1]);
        case 'worlds.previewImport':
        case 'worlds.import':
          return demand('open', args[0]);
        case 'worlds.add':
          // De esa carpeta se lee después dónde se quedó el jugador (worlds.player).
          if (args[0]?.sourceFolder != null) demand('world', args[0].sourceFolder);
          return;
        case 'realMaps.read':
          return demand(['world', 'folder', 'open'], args[0]);
        case 'app.showInFolder':
          return demand('show', args[0]);
        case 'settings.set':
          for (const key of FOLDER_SETTINGS) {
            const value = args[0]?.[key];
            // Lo que no es texto (null apaga la sincronización) lo revisan los ajustes.
            if (typeof value === 'string' && !isGooglePlace(value)) demand('folder', value);
          }
      }
    },

    /** Después de atenderlo: lo que respondió ya se puede usar. */
    learn(name, value) {
      switch (name) {
        case 'dialog.saveFile':
          return allow('save', value);
        case 'dialog.openFile':
          return allow('open', value);
        case 'dialog.pickFolder':
          return allow('folder', value);
        case 'worlds.export':
          return allow('show', value?.file);
        case 'worlds.detectLocal':
          for (const world of Array.isArray(value) ? value : []) allow('world', world?.sourceFolder);
          return;
        case 'sync.status':
        case 'sync.now':
          return allow('folder', value?.suggestedFolder);
      }
    },
  };
}
