// Abre los datos y, si atlas.db está dañada o ya no está, le pregunta al usuario qué hacer (ADR 0015):
// restaurar el último respaldo sano, empezar sin datos o cerrar. Nunca restaura ni aparta nada
// sin que lo pida.
//
// Este archivo no importa Electron: recibe cómo preguntar, así se prueba con Node.

import { currentLocale, t, tn } from '../../core/i18n/index.mjs';

function describeBackup(backup) {
  const { worlds, markers } = backup.summary;
  const found = t('Último respaldo sano: {when}, con {worlds} y {markers}.', {
    when: new Date(backup.createdAt).toLocaleString(currentLocale(), { dateStyle: 'long', timeStyle: 'short' }),
    worlds: tn(worlds, '{n} mundo', '{n} mundos'),
    markers: tn(markers, '{n} marcador', '{n} marcadores'),
  });
  const owner = backup.own
    ? t('Es de esta PC.')
    : backup.deviceName
      ? t('Es de otra PC («{name}»).', { name: backup.deviceName })
      : t('Es de una versión anterior de la app, que no anotaba de qué PC era.');
  return `${found} ${owner}\n${backup.path}`;
}

/** Un respaldo que tal vez es mejor que el que se ofrece, pero que ahora no se puede abrir. */
function describeUnavailable({ createdAt, path }) {
  const when = new Date(createdAt).toLocaleString(currentLocale(), { dateStyle: 'long', timeStyle: 'short' });
  const text = t('Hay otro respaldo, del {when}, que ahora no se puede leer: otro programa lo tiene abierto o la nube todavía no lo baja. Si prefieres ese, cierra la app, espera a que se pueda abrir y vuelve a entrar.', { when });
  return `${text}\n${path}`;
}

/** Qué pasó con el archivo, por qué puede pasar y qué se hizo. */
function describeProblem({ dbPath, openable, missing }) {
  if (missing) {
    return [
      t('No está el archivo donde se guardan tus mundos y marcadores:\n{dbPath}', { dbPath }),
      t('Puede pasar si un antivirus lo apartó, si alguien lo borró o si la PC se apagó de golpe. Si lo encuentras, cierra la app y vuelve a ponerlo ahí.'),
    ].join('\n');
  }
  return [
    openable
      ? t('Una parte del archivo donde se guardan tus mundos y marcadores está dañada:\n{dbPath}', { dbPath })
      : t('El archivo donde se guardan tus mundos y marcadores está dañado:\n{dbPath}', { dbPath }),
    t('Puede pasar si la PC se apagó de golpe o si falla el disco. No hemos cambiado ni borrado nada.'),
  ].join('\n');
}

function describeRestore({ backup, forgetsSync }) {
  if (!backup) return t('Si tienes respaldos en otra carpeta, elige «Empezar sin datos», pon esa carpeta en Ajustes y restaura uno desde Respaldos.');
  return forgetsSync
    ? t('Si lo restauras, tus datos vuelven a como estaban ese día. Si sincronizas con otros dispositivos, vuelve a elegir la carpeta en Ajustes.')
    : t('Si lo restauras, tus datos vuelven a como estaban ese día.');
}

function headline({ openable, missing }) {
  if (missing) return t('No encontramos tus datos');
  return openable ? t('Una parte de tus datos está dañada') : t('Tus datos están dañados y no se pueden abrir');
}

/**
 * Qué se le pregunta al usuario. `actions` va en el mismo orden que los botones.
 * @param {{ dbPath: string, folders: string[], backup: any, aside: string, openable: boolean, missing?: boolean, forgetsSync?: boolean,
 *   unavailable?: { path: string, createdAt: string }|null }} info  unavailable: findBackups() de recovery.mjs
 */
export function recoveryDialog({ dbPath, folders, backup, aside, openable, missing = false, forgetsSync = false, unavailable = null }) {
  const choices = [
    ...(backup ? [['restore', t('Restaurar ese respaldo')]] : []),
    ...(openable ? [['open', t('Abrir así por ahora')]] : []),
    ['empty', t('Empezar sin datos')],
    ['close', t('Cerrar la app')],
  ];
  const actions = choices.map(([action]) => action);
  const detail = [
    describeProblem({ dbPath, openable, missing }),
    backup ? describeBackup(backup) : t('No encontramos ningún respaldo que se pueda abrir. Buscamos en:\n{folders}', { folders: folders.join('\n') }),
    ...(unavailable ? [describeUnavailable(unavailable)] : []),
    describeRestore({ backup, forgetsSync }),
    ...(missing ? [] : [t('Si restauras o empiezas sin datos, el archivo dañado no se borra: se guarda aparte en\n{aside}', { aside })]),
  ].join('\n\n');
  return {
    actions,
    options: {
      type: /** @type {const} */ ('warning'),
      title: 'Bedrock Atlas',
      message: headline({ openable, missing }),
      detail,
      buttons: choices.map(([, label]) => label),
      // Con otro que tal vez sirve mejor, Enter no restaura este.
      defaultId: actions.indexOf(backup && !unavailable ? 'restore' : 'close'),
      cancelId: actions.indexOf('close'),
      noLink: true,
    },
  };
}

/**
 * @template T
 * @param {{
 *   create: (options?: { ignoreDamage?: boolean }) => Promise<T>,   abre los servicios
 *   createRecovery: () => ReturnType<typeof import('../../platform/desktop/recovery.mjs').createRecovery>,
 *   ask: (options: object) => Promise<{ response: number }>,        dialog.showMessageBox
 *   log?: Pick<Console, 'error'>,
 * }} options
 * @returns {Promise<T|null>} null si el usuario prefirió cerrar
 */
export async function openWithRecovery({ create, createRecovery, ask, log = console }) {
  try {
    return await create();
  } catch (error) {
    if (error?.code !== 'ATLAS_DB_DAMAGED') throw error;
    log.error(error.missing ? '[atlas] La base de datos no está:' : '[atlas] La base de datos está dañada:', error.cause ?? error);
    const recovery = createRecovery();
    const { backup, unavailable } = recovery.findBackups();
    const aside = recovery.asideFolder();
    const { actions, options } = recoveryDialog({
      dbPath: recovery.dbPath,
      folders: recovery.folders,
      backup,
      aside,
      openable: !!error.openable,
      missing: !!error.missing,
      forgetsSync: !!backup && recovery.forgetsSync(backup),
      unavailable,
    });
    const { response } = await ask(options);
    const action = actions[response] ?? 'close';
    if (action === 'close') return null;
    if (action === 'open') return create({ ignoreDamage: true });
    recovery.recover({ backup: action === 'restore' ? backup : null, aside });
    return create();
  }
}
