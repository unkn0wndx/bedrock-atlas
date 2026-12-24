// Respaldos (docs/design/canvas/Respaldos.dc.html): estado, carpeta, qué se guarda,
// historial con "Restaurar" y fotos del mapa del mundo actual. "Exportar este mundo" guarda
// el mundo actual en un archivo .atlas.json (el mismo flujo que en Mis mundos).

import { useCallback, useEffect, useRef, useState } from 'react';
import { atlas } from '../api/atlas.js';
import { describeLastBackup, historyNote } from '../components/backup-status.js';
import Icon from '../components/Icon.jsx';
import {
  BACKUP_KIND_LABELS,
  SCHEDULE_LABELS,
  backupContents,
  backupOwner,
  capitalize,
  cloudService,
  folderPlace,
  formatBytes,
  formatDateTime,
  formatWhen,
  friendlyFolder,
  isOnlyOnThisPc,
  keepText,
} from '../components/format.js';
import Modal from '../components/Modal.jsx';
import { tRich } from '../components/rich-text.js';
import { DIM_LABELS } from '../map/structure-types.mjs';
import { useWorldExport } from './dialogs/ExportWorldDialog.jsx';
import RestoreBackupDialog from './dialogs/RestoreBackupDialog.jsx';
import { t } from '../../../core/i18n/index.mjs';

/**
 * Props de ui/src/screens/README.md: `{ onNavigate }`. El armazón además pasa
 * `world` (para las fotos del mapa), `settings`, `onBackupsChanged`, `onDataRestored` y
 * `dataVersion` (sube cuando una sincronización trajo cambios, que pueden traer un respaldo);
 * sin ellos la pantalla igual funciona.
 *
 * @param {{
 *   onNavigate: (screen: string, to?: object) => void,
 *   world?: import('../../../core/api/contract.mjs').World|null,
 *   settings?: import('../../../core/api/contract.mjs').Settings|null,
 *   onBackupsChanged?: () => void,
 *   onDataRestored?: () => Promise<unknown>|void,
 *   dataVersion?: number,
 * }} props
 */
export default function BackupsScreen({ onNavigate, world = null, settings: settingsProp = null, onBackupsChanged, onDataRestored, dataVersion = 0 }) {
  const [status, setStatus] = useState(null);
  const [list, setList] = useState(null);
  const [ownSettings, setOwnSettings] = useState(null);
  const [creating, setCreating] = useState('idle'); // idle | busy | done
  const [error, setError] = useState(null);
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [restored, setRestored] = useState(null);
  const [restores, setRestores] = useState(0); // sube al restaurar: las fotos también cambian
  const [checking, setChecking] = useState(false);
  const doneTimer = useRef(null);
  const settings = settingsProp ?? ownSettings;
  const exporter = useWorldExport();

  const load = useCallback(async () => {
    const [st, ls] = await Promise.all([atlas.backups.status(), atlas.backups.list()]);
    setStatus(st);
    setList(ls);
  }, []);

  useEffect(() => {
    load().catch((err) => setError(t('No pudimos leer los respaldos: {message}', { message: err.message })));
    if (!settingsProp) atlas.settings.get().then(setOwnSettings).catch(() => {});
    return () => clearTimeout(doneTimer.current);
  }, []);

  // Una sincronización que borró un mundo deja un respaldo "Antes de sincronizar".
  useEffect(() => {
    if (dataVersion) load().catch(() => {});
  }, [dataVersion, load]);

  // Con la app abierta también se respalda solo, y otra PC puede dejar los suyos en la carpeta.
  useEffect(() => {
    const timer = setInterval(() => load().catch(() => {}), 60_000);
    return () => clearInterval(timer);
  }, [load]);

  async function backupNow() {
    setCreating('busy');
    setError(null);
    try {
      await atlas.backups.create('manual');
      await load();
      onBackupsChanged?.();
      setCreating('done');
      clearTimeout(doneTimer.current);
      doneTimer.current = setTimeout(() => setCreating('idle'), 4000);
    } catch (err) {
      setCreating('idle');
      setError(t('No se pudo respaldar: {message}', { message: err.message }));
      load().catch(() => {}); // la tarjeta también dice que falló
      onBackupsChanged?.();
    }
  }

  async function onRestored(backup) {
    setRestoreTarget(null);
    setRestored(backup);
    setRestores((n) => n + 1);
    await Promise.allSettled([load(), onDataRestored?.()]);
    onBackupsChanged?.();
  }

  /** "Volver a revisar": si la carpeta ya volvió, la barra lateral también se entera. */
  async function checkAgain() {
    setChecking(true);
    try {
      await load();
      setError(null);
      onBackupsChanged?.();
    } catch (err) {
      setError(t('No pudimos leer los respaldos: {message}', { message: err.message }));
    } finally {
      setChecking(false);
    }
  }

  const keep = settings?.backupKeep ?? 30;
  const folder = status?.folder ?? settings?.backupFolder ?? '';
  const cloud = cloudService(folder);
  const onlyHere = isOnlyOnThisPc(folder);
  const syncOn = Boolean(settings?.syncFolder);
  const folderMissing = Boolean(status?.folderMissing);

  return (
    <div className="screen">
      <div className="page">
        <header className="page-header">
          <div className="page-intro page-intro-wide">
            <h1 className="page-title">{t('Respaldos')}</h1>
            <p className="page-lead">
              {t('Guardan tus marcadores, lo que revisaste de cada estructura y cómo se veía el mapa.')}{' '}
              {cloud && t('Si pierdes la PC, restauras todo desde {cloud}.', { cloud })}
            </p>
          </div>
          <div className="page-actions">
            {world && (
              <button
                type="button"
                className="btn"
                onClick={() => exporter.exportWorld(world)}
                disabled={!!exporter.exportingId}
                title={t('Guarda {name} en un archivo .atlas.json para pasarlo a otra PC o compartirlo', { name: world.name })}
              >
                <Icon name="export" size={16} />
                {exporter.exportingId ? t('Exportando…') : t('Exportar este mundo')}
              </button>
            )}
            <button type="button" className="btn btn-primary" data-spot="backup-now" onClick={backupNow} disabled={creating === 'busy' || folderMissing}>
              <Icon name="backups" size={16} />
              {creating === 'busy' ? t('Respaldando…') : creating === 'done' ? t('Respaldo listo') : t('Respaldar ahora')}
            </button>
          </div>
        </header>

        <p className="visually-hidden" role="status">
          {creating === 'done' ? t('Respaldo listo.') : ''}
        </p>

        {error && (
          <div className="notice notice-error" role="alert">
            <span>{error}</span>
          </div>
        )}

        {folderMissing && (
          <div className="notice notice-error" role="alert">
            <Icon name="warning" color="var(--danger)" className="notice-icon" />
            <div className="notice-body">
              <span>{status.lastError}</span>
              <span>{t('Mientras tanto no se hacen respaldos.')}</span>
              <span className="notice-actions">
                <button type="button" className="btn btn-sm" onClick={() => onNavigate('settings', { spot: 'backupFolder' })}>
                  {t('Elegir la carpeta')}
                </button>
                <button type="button" className="btn btn-sm" onClick={checkAgain} disabled={checking}>
                  {checking ? t('Revisando…') : t('Volver a revisar')}
                </button>
              </span>
            </div>
          </div>
        )}

        {restored && (
          <div className="notice notice-ok" role="status">
            <Icon name="check" color="var(--accent)" className="notice-icon" />
            <span>
              {t('Listo: tus datos volvieron a como estaban {when}.', { when: formatWhen(restored.createdAt) })}{' '}
              {syncOn && t('En la siguiente sincronización regresa lo que tus otros dispositivos ya tenían de después.')}{' '}
              {t('Si quieres deshacerlo, restaura la copia «Antes de restaurar» que aparece arriba en el historial.')}
            </span>
          </div>
        )}

        <div className="stat-grid">
          <div className="stat-card">
            <span className="eyebrow">{t('Último respaldo')}</span>
            <LastBackup status={status} list={list} />
          </div>
          <div className="stat-card">
            <span className="eyebrow">{t('Dónde se guarda')}</span>
            <span className="stat-value" title={folder}>
              {friendlyFolder(folder) || '—'}
            </span>
            <button type="button" className="btn-link" onClick={() => onNavigate('settings', { spot: 'backupFolder' })}>
              {t('Cambiar carpeta')}
            </button>
          </div>
          <div className="stat-card">
            <span className="eyebrow">{t('Automático')}</span>
            <span className="stat-value">{settings ? SCHEDULE_LABELS()[settings.backupSchedule] ?? settings.backupSchedule : '—'}</span>
            <span className="stat-note">
              {settings?.backupSchedule === 'manual' ? t('Solo se respalda cuando tú lo pides') : capitalize(keepText(keep))}
            </span>
            <button type="button" className="btn-link" onClick={() => onNavigate('settings', { spot: 'backupSchedule' })}>
              {t('Cambiar cada cuándo')}
            </button>
          </div>
        </div>

        {onlyHere && !folderMissing && (
          <div className="notice notice-warn">
            <Icon name="warning" color="var(--warn)" className="notice-icon" />
            <span>
              {t('Tus respaldos parecen estar solo en esta PC, en la carpeta «{folder}». Si la PC falla, se pierden con ella. Con «Cambiar carpeta» puedes elegir una de OneDrive o Google Drive.', { folder: folderPlace(folder) })}
            </span>
          </div>
        )}

        <div className="page-group backups-body">
          <div className="info-row">
            <div className="info-box">
              <span className="strong">{t('Qué se guarda')}</span>
              <ul className="bullets">
                <li>{t('Tus mundos con su semilla y su versión de generación')}</li>
                <li>{t('Marcadores, notas y lo que hay en cada cofre')}</li>
                <li>{t('Estados y correcciones de cada estructura')}</li>
                <li>{t('Fotos del mapa de cada versión que usaste')}</li>
              </ul>
            </div>
            <div className="info-box">
              <span className="strong">{t('Qué no se guarda')}</span>
              <p>{t('Los archivos de tus mundos del juego. Pesan varios GB y el juego los maneja; aquí solo vive lo que tú anotas sobre ellos.')}</p>
            </div>
          </div>

          <section aria-labelledby="historial" className="section backups-history">
            <div className="section-head">
              <h2 id="historial" className="section-title" data-spot="history">
                {t('Historial')}
              </h2>
              {list?.length > 0 && <span className="section-note">{historyNote(list, keep)}</span>}
            </div>
            <History list={list} folderMissing={folderMissing} onRestore={setRestoreTarget} />
            {list?.some((b) => b.problem) && (
              <p className="small muted">
                {t('Los que no se pueden leer no se pueden restaurar: elige otro. La lista se revisa sola cada minuto, por si el archivo vuelve a estar disponible.')}
              </p>
            )}
            {list?.some((b) => !b.device) && (
              <p className="small muted">
                {t('Los que dicen «No se sabe» los hizo una versión anterior de la app, que no anotaba de qué PC eran. No se borran solos: cuando ya no los necesites, bórralos desde la carpeta.')}
              </p>
            )}
          </section>

          {world && <Photos world={world} revision={`${dataVersion}-${restores}`} />}

          <p className="footnote">
            {cloud
              ? tRich('<b>En otra PC:</b> instala la app, elige la misma carpeta de {cloud} y restaura el último respaldo.', { cloud })
              : tRich('<b>En otra PC:</b> copia allá la carpeta de respaldos, instala la app, elige esa carpeta en Ajustes y restaura el último respaldo.')}
          </p>
        </div>
      </div>

      <RestoreBackupDialog backup={restoreTarget && (list?.find((b) => b.id === restoreTarget.id) ?? restoreTarget)} syncOn={syncOn} onClose={() => setRestoreTarget(null)} onRestored={onRestored} />
      {exporter.dialog}
    </div>
  );
}

function LastBackup({ status, list }) {
  const { state, headline, notes } = describeLastBackup(status, list);
  return (
    <>
      <span className="stat-value stat-value-lg">
        {status && <span className="status-dot status-dot-lg" data-state={state} aria-hidden="true" />}
        {headline}
      </span>
      {notes.map((note) => (
        <span key={note} className="stat-note">
          {note}
        </span>
      ))}
    </>
  );
}

function History({ list, folderMissing, onRestore }) {
  if (!list) return <p className="empty">{t('Cargando…')}</p>;
  if (folderMissing) return <p className="empty">{t('Tus respaldos salen aquí cuando la carpeta vuelva a estar o elijas otra.')}</p>;
  if (!list.length) return <p className="empty">{t('Todavía no hay respaldos. Haz el primero con «Respaldar ahora».')}</p>;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th scope="col" style={{ width: '20%' }}>
              {t('Fecha')}
            </th>
            <th scope="col" style={{ width: '21%' }}>
              {t('Tipo')}
            </th>
            <th scope="col" style={{ width: '16%' }}>
              {t('PC')}
            </th>
            <th scope="col" style={{ width: '22%' }}>
              {t('Contenido')}
            </th>
            <th scope="col" style={{ width: '10%' }}>
              {t('Tamaño')}
            </th>
            <th scope="col" style={{ width: '11%' }}>
              <span className="visually-hidden">{t('Acción')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {list.map((b) => {
            const when = formatDateTime(b.createdAt);
            const owner = backupOwner(b);
            return (
              <tr key={b.id}>
                <th scope="row">{when}</th>
                <td className={b.kind === 'pre-gen-change' ? 'warn-text' : undefined}>{BACKUP_KIND_LABELS()[b.kind] ?? b.kind}</td>
                <td>{owner}</td>
                {b.problem ? (
                  <td className="warn-text" colSpan={2}>
                    {b.problem}
                  </td>
                ) : (
                  <>
                    <td>{backupContents(b.summary)}</td>
                    <td>{formatBytes(b.sizeBytes)}</td>
                  </>
                )}
                <td className="cell-action">
                  {b.problem ? (
                    <span className="small muted">{t('No se puede leer')}</span>
                  ) : (
                    <button type="button" className="btn-link" onClick={() => onRestore(b)} aria-label={t('Restaurar el respaldo de {when} ({owner})', { when, owner })}>
                      {t('Restaurar')}
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** `revision` cambia al restaurar o sincronizar: se vuelven a leer, sin vaciar la lista mientras. */
function Photos({ world, revision }) {
  const [snapshots, setSnapshots] = useState(null);
  const [error, setError] = useState(null);
  const [openId, setOpenId] = useState(null);
  const shown = snapshots?.find((s) => s.id === openId) ?? null;

  useEffect(() => {
    setSnapshots(null);
  }, [world.id]);

  useEffect(() => {
    let alive = true;
    setError(null);
    atlas.snapshots
      .list(world.id)
      .then((s) => alive && setSnapshots(s))
      .catch((err) => {
        if (!alive) return;
        setSnapshots(null);
        setError(err.message);
      });
    return () => {
      alive = false;
    };
  }, [world.id, revision]);

  return (
    <section aria-labelledby="fotos" className="section backups-photos">
      <div className="section-head">
        <h2 id="fotos" className="section-title">
          {t('Fotos del mapa')}
        </h2>
        <span className="section-note">{t('Cuando cambias la generación de un mundo, se guarda cómo se veía antes.')}</span>
      </div>
      {error && (
        <div className="notice notice-error" role="alert">
          <span>{t('No se pudieron leer las fotos del mapa: {error}', { error })}</span>
        </div>
      )}
      {snapshots && !snapshots.length && <p className="empty">{t('Todavía no hay fotos del mapa de {name}.', { name: world.name })}</p>}
      {snapshots?.length > 0 && (
        <div className="photo-grid">
          {snapshots.map((s) => (
            <SnapshotFigure key={s.id} snapshot={s} worldName={world.name} onOpen={() => setOpenId(s.id)} />
          ))}
        </div>
      )}
      <Modal open={!!shown} onClose={() => setOpenId(null)} showClose wide title={t('Foto del mapa de {name}', { name: world.name })} lead={shown ? photoDetail(shown) : null}>
        {shown && <SnapshotImage snapshot={shown} worldName={world.name} className="photo-full" />}
      </Modal>
    </section>
  );
}

/** "Superficie · Generación 1.21.60 · Ayer, 22:40" */
const photoDetail = ({ dim, genVersion, createdAt }) => [DIM_LABELS()[dim] ?? dim, t('Generación {genVersion}', { genVersion }), formatDateTime(createdAt)].join(' · ');

/** La imagen de una foto, o null mientras se lee. */
function useSnapshotUrl(id) {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    let alive = true;
    let objectUrl = null;
    atlas.snapshots
      .read(id)
      .then((bytes) => {
        if (!alive) return;
        objectUrl = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
        setUrl(objectUrl);
      })
      .catch(() => {});
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);
  return url;
}

function SnapshotImage({ snapshot, worldName, className = '' }) {
  const url = useSnapshotUrl(snapshot.id);
  const alt = t('Foto del mapa de {worldName}, generación {genVersion}', { worldName, genVersion: snapshot.genVersion });
  return url ? <img className={className} src={url} alt={alt} /> : <div className={`thumb thumb-placeholder ${className}`} role="img" aria-label={alt} />;
}

function SnapshotFigure({ snapshot, worldName, onOpen }) {
  return (
    <figure className="photo">
      <button type="button" className="photo-open" title={t('Ver la foto completa')} onClick={onOpen}>
        <SnapshotImage snapshot={snapshot} worldName={worldName} />
      </button>
      <figcaption>
        <span className="strong">{worldName}</span>
        <span className="small muted">{photoDetail(snapshot)}</span>
      </figcaption>
    </figure>
  );
}
