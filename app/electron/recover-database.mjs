// Abre los datos y, si atlas.db está dañada, le pregunta al usuario qué hacer (ADR 0015):
// restaurar el último respaldo sano, empezar sin datos o cerrar. Nunca restaura ni aparta nada
// sin que lo pida.
//
// Este archivo no importa Electron: recibe cómo preguntar, así se prueba con Node.

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function describeBackup(backup) {
  const when = new Date(backup.createdAt).toLocaleString('es-MX', { dateStyle: 'long', timeStyle: 'short' });
  const { worlds, markers } = backup.summary;
  const owner = backup.own
    ? 'de esta PC'
    : backup.deviceName
      ? `de otra PC («${backup.deviceName}»)`
      : 'de una versión anterior de la app, que no anotaba de qué PC era';
  return `Último respaldo sano: ${when}, con ${plural(worlds, 'mundo', 'mundos')} y ${plural(markers, 'marcador', 'marcadores')}. Es ${owner}.\n${backup.path}`;
}

/**
 * Qué se le pregunta al usuario. `actions` va en el mismo orden que los botones.
 * @param {{ dbPath: string, folders: string[], backup: any, aside: string, openable: boolean, forgetsSync?: boolean }} info
 */
export function recoveryDialog({ dbPath, folders, backup, aside, openable, forgetsSync = false }) {
  const choices = [
    ...(backup ? [['restore', 'Restaurar ese respaldo']] : []),
    ...(openable ? [['open', 'Abrir así por ahora']] : []),
    ['empty', 'Empezar sin datos'],
    ['close', 'Cerrar la app'],
  ];
  const actions = choices.map(([action]) => action);
  const what = openable
    ? `Una parte del archivo donde se guardan tus mundos y marcadores está dañada:\n${dbPath}`
    : `El archivo donde se guardan tus mundos y marcadores está dañado:\n${dbPath}`;
  const detail = [
    `${what}\nPuede pasar si la PC se apagó de golpe o si falla el disco. No hemos cambiado ni borrado nada.`,
    backup ? describeBackup(backup) : `No encontramos ningún respaldo que se pueda abrir. Buscamos en:\n${folders.join('\n')}`,
    backup
      ? `Si lo restauras, tus datos vuelven a como estaban ese día.${forgetsSync ? ' Si sincronizas con otros dispositivos, vuelve a elegir la carpeta en Ajustes.' : ''}`
      : 'Si tienes respaldos en otra carpeta, elige «Empezar sin datos», pon esa carpeta en Ajustes y restaura uno desde Respaldos.',
    `Si restauras o empiezas sin datos, el archivo dañado no se borra: se guarda aparte en\n${aside}`,
  ].join('\n\n');
  return {
    actions,
    options: {
      type: /** @type {const} */ ('warning'),
      title: 'Bedrock Atlas',
      message: openable ? 'Una parte de tus datos está dañada' : 'Tus datos están dañados y no se pueden abrir',
      detail,
      buttons: choices.map(([, label]) => label),
      defaultId: actions.indexOf(backup ? 'restore' : 'close'),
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
    log.error('[atlas] La base de datos está dañada:', error.cause ?? error);
    const recovery = createRecovery();
    const backup = recovery.findHealthyBackup();
    const aside = recovery.asideFolder();
    const { actions, options } = recoveryDialog({
      dbPath: recovery.dbPath,
      folders: recovery.folders,
      backup,
      aside,
      openable: !!error.openable,
      forgetsSync: !!backup && recovery.forgetsSync(backup),
    });
    const { response } = await ask(options);
    const action = actions[response] ?? 'close';
    if (action === 'close') return null;
    if (action === 'open') return create({ ignoreDamage: true });
    recovery.recover({ backup: action === 'restore' ? backup : null, aside });
    return create();
  }
}
