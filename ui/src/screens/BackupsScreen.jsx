// Respaldos (docs/design/canvas/Respaldos.dc.html): estado, carpeta, qué se guarda,
// historial con "Restaurar" y fotos del mapa del mundo actual. "Exportar este mundo" guarda
// el mundo actual en un archivo .atlas.json (el mismo flujo que en Mis mundos).

import { useCallback, useEffect, useRef, useState } from 'react';
import { atlas } from '../api/atlas.js';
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
  formatDate,
  formatDateTime,
  formatWhen,
  friendlyFolder,
  isOnlyOnThisPc,
  keepText,
  plural,
} from '../components/format.js';
import { useWorldExport } from './dialogs/ExportWorldDialog.jsx';
import RestoreBackupDialog from './dialogs/RestoreBackupDialog.jsx';
import WorldFileIcon from './dialogs/WorldFileIcon.jsx';

/**
 * Props de ui/src/screens/README.md: `{ onNavigate }`. El armazón además pasa
 * `world` (para las fotos del mapa), `settings`, `onBackupsChanged`, `onDataRestored` y
 * `dataVersion` (sube cuando una sincronización trajo cambios, que pueden traer un respaldo);
 * sin ellos la pantalla igual funciona.
 *
 * @param {{
 *   onNavigate: (screen: string) => void,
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
  const doneTimer = useRef(null);
  const settings = settingsProp ?? ownSettings;
  const exporter = useWorldExport();

  const load = useCallback(async () => {
    const [st, ls] = await Promise.all([atlas.backups.status(), atlas.backups.list()]);
    setStatus(st);
    setList(ls);
  }, []);

  useEffect(() => {
    load().catch((err) => setError(`No pudimos leer los respaldos: ${err.message}`));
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
      setError(`No se pudo respaldar: ${err.message}`);
    }
  }

  async function onRestored(backup) {
    setRestoreTarget(null);
    setRestored(backup);
    await Promise.allSettled([load(), onDataRestored?.()]);
    onBackupsChanged?.();
  }

  const latest = list?.find((b) => b.device?.own && b.createdAt === status?.lastBackupAt) ?? null;
  const keep = settings?.backupKeep ?? 30;
  const folder = status?.folder ?? settings?.backupFolder ?? '';
  const cloud = cloudService(folder);
  const onlyHere = isOnlyOnThisPc(folder);
  const syncOn = Boolean(settings?.syncFolder);

  return (
    <div className="screen">
      <div className="page">
        <header className="page-header">
          <div className="page-intro page-intro-wide">
            <h1 className="page-title">Respaldos</h1>
            <p className="page-lead">
              Guardan tus marcadores, lo que revisaste de cada estructura y cómo se veía el mapa.
              {cloud && ` Si pierdes la PC, restauras todo desde ${cloud}.`}
            </p>
          </div>
          {world && (
            <button
              type="button"
              className="btn"
              onClick={() => exporter.exportWorld(world)}
              disabled={!!exporter.exportingId}
              title={`Guarda ${world.name} en un archivo .atlas.json para pasarlo a otra PC o compartirlo`}
            >
              <WorldFileIcon name="export" size={16} strokeWidth={2} />
              {exporter.exportingId ? 'Exportando…' : 'Exportar este mundo'}
            </button>
          )}
          <button type="button" className="btn btn-primary" data-spot="backup-now" onClick={backupNow} disabled={creating === 'busy'}>
            <Icon name="backups" size={16} strokeWidth={2.2} />
            {creating === 'busy' ? 'Respaldando…' : creating === 'done' ? 'Respaldo listo' : 'Respaldar ahora'}
          </button>
        </header>

        <p className="visually-hidden" role="status">
          {creating === 'done' ? 'Respaldo listo.' : ''}
        </p>

        {error && (
          <div className="notice notice-error" role="alert">
            <span>{error}</span>
          </div>
        )}

        {restored && (
          <div className="notice notice-ok" role="status">
            <Icon name="check" strokeWidth={2.2} color="var(--accent)" className="notice-icon" />
            <span>
              Listo: tus datos volvieron a como estaban {formatWhen(restored.createdAt)}.
              {syncOn && ' En la siguiente sincronización regresa lo que tus otros dispositivos ya tenían de después.'} Si quieres deshacerlo, restaura
              la copia «Antes de restaurar» que aparece arriba en el historial.
            </span>
          </div>
        )}

        <div className="stat-grid">
          <div className="stat-card">
            <span className="eyebrow">Último respaldo</span>
            <LastBackup status={status} latest={latest} />
          </div>
          <div className="stat-card">
            <span className="eyebrow">Dónde se guarda</span>
            <span className="stat-value" title={folder}>
              {friendlyFolder(folder) || '—'}
            </span>
            <button type="button" className="btn-link" onClick={() => onNavigate('settings')}>
              Cambiar carpeta
            </button>
          </div>
          <div className="stat-card">
            <span className="eyebrow">Automático</span>
            <span className="stat-value">{settings ? SCHEDULE_LABELS[settings.backupSchedule] ?? settings.backupSchedule : '—'}</span>
            <span className="stat-note">
              {settings?.backupSchedule === 'manual' ? 'Solo se respalda cuando tú lo pides' : capitalize(keepText(keep))}
            </span>
          </div>
        </div>

        {onlyHere && (
          <div className="notice notice-warn">
            <Icon name="warning" strokeWidth={2} color="var(--warn)" className="notice-icon" />
            <span>
              Tus respaldos parecen estar solo en esta PC, en la carpeta «{folderPlace(folder)}». Si la PC falla, se pierden con ella. Con «Cambiar carpeta»
              puedes elegir una de OneDrive o Google Drive.
            </span>
          </div>
        )}

        <div className="info-row">
          <div className="info-box">
            <span className="strong">Qué se guarda</span>
            <ul className="bullets">
              <li>Tus mundos con su semilla y su versión de generación</li>
              <li>Marcadores, notas y lo que hay en cada cofre</li>
              <li>Estados y correcciones de cada estructura</li>
              <li>Fotos del mapa de cada versión que usaste</li>
            </ul>
          </div>
          <div className="info-box">
            <span className="strong">Qué no se guarda</span>
            <p>Los archivos de tus mundos del juego. Pesan varios GB y el juego los maneja; aquí solo vive lo que tú anotas sobre ellos.</p>
          </div>
        </div>

        <section aria-labelledby="historial" className="section">
          <div className="section-head">
            <h2 id="historial" className="section-title" data-spot="history">
              Historial
            </h2>
            {list?.length > 0 && <span className="section-note">{historyNote(list, keep)}</span>}
          </div>
          <History list={list} onRestore={setRestoreTarget} />
          {list?.some((b) => !b.device) && (
            <p className="small muted">
              Los que dicen «No se sabe» los hizo una versión anterior de la app, que no anotaba de qué PC eran. No se borran solos: cuando ya no los
              necesites, bórralos desde la carpeta.
            </p>
          )}
        </section>

        {world && <Photos world={world} />}

        <p className="footnote">
          <strong>En otra PC:</strong>{' '}
          {cloud
            ? `instala la app, elige la misma carpeta de ${cloud} y restaura el último respaldo.`
            : 'copia allá la carpeta de respaldos, instala la app, elige esa carpeta en Ajustes y restaura el último respaldo.'}
        </p>
      </div>

      <RestoreBackupDialog backup={restoreTarget} syncOn={syncOn} onClose={() => setRestoreTarget(null)} onRestored={onRestored} />
      {exporter.dialog}
    </div>
  );
}

/** "12 copias · 5 de 30 automáticas de esta PC": solo esas se borran solas. */
function historyNote(list, keep) {
  const own = list.filter((b) => b.kind === 'auto' && b.device?.own).length;
  return `${plural(list.length, 'copia', 'copias')} · ${own} de ${keep} automáticas de esta PC`;
}

function LastBackup({ status, latest }) {
  if (!status) return <span className="stat-value stat-value-lg">…</span>;
  if (status.lastResult === 'error') {
    return (
      <>
        <span className="stat-value stat-value-lg">
          <span className="status-dot status-dot-lg" data-state="error" aria-hidden="true" />
          Falló
        </span>
        <span className="stat-note">{status.lastError ?? 'El último respaldo no se pudo completar.'}</span>
      </>
    );
  }
  if (!status.lastBackupAt) {
    return (
      <>
        <span className="stat-value stat-value-lg">
          <span className="status-dot status-dot-lg" data-state="none" aria-hidden="true" />
          Todavía no hay
        </span>
        <span className="stat-note">Haz el primero con «Respaldar ahora».</span>
      </>
    );
  }
  const recent = Date.now() - new Date(status.lastBackupAt).getTime() < 60_000;
  return (
    <>
      <span className="stat-value stat-value-lg">
        <span className="status-dot status-dot-lg" data-state="ok" aria-hidden="true" />
        {recent ? 'Hace un momento' : formatDateTime(status.lastBackupAt)}
      </span>
      <span className="stat-note">Correcto{latest ? ` · ${backupContents(latest.summary)}` : ''}</span>
    </>
  );
}

function History({ list, onRestore }) {
  if (!list) return <p className="empty">Cargando…</p>;
  if (!list.length) return <p className="empty">Todavía no hay respaldos. Haz el primero con «Respaldar ahora».</p>;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th scope="col" style={{ width: '20%' }}>
              Fecha
            </th>
            <th scope="col" style={{ width: '21%' }}>
              Tipo
            </th>
            <th scope="col" style={{ width: '16%' }}>
              PC
            </th>
            <th scope="col" style={{ width: '22%' }}>
              Contenido
            </th>
            <th scope="col" style={{ width: '10%' }}>
              Tamaño
            </th>
            <th scope="col" style={{ width: '11%' }}>
              <span className="visually-hidden">Acción</span>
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
                <td className={b.kind === 'pre-gen-change' ? 'warn-text' : undefined}>{BACKUP_KIND_LABELS[b.kind] ?? b.kind}</td>
                <td>{owner}</td>
                <td>{backupContents(b.summary)}</td>
                <td>{formatBytes(b.sizeBytes)}</td>
                <td className="cell-action">
                  <button type="button" className="btn-link" onClick={() => onRestore(b)} aria-label={`Restaurar el respaldo de ${when} (${owner})`}>
                    Restaurar
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Photos({ world }) {
  const [snapshots, setSnapshots] = useState(null);

  useEffect(() => {
    let alive = true;
    setSnapshots(null);
    atlas.snapshots
      .list(world.id)
      .then((s) => alive && setSnapshots(s))
      .catch(() => alive && setSnapshots([]));
    return () => {
      alive = false;
    };
  }, [world.id]);

  return (
    <section aria-labelledby="fotos" className="section">
      <div className="section-head">
        <h2 id="fotos" className="section-title">
          Fotos del mapa
        </h2>
        <span className="section-note">Cuando cambias la generación de un mundo, se guarda cómo se veía antes.</span>
      </div>
      {snapshots && !snapshots.length && <p className="empty">Todavía no hay fotos del mapa de {world.name}.</p>}
      {snapshots?.length > 0 && (
        <div className="photo-grid">
          {snapshots.map((s) => (
            <SnapshotFigure key={s.id} snapshot={s} worldName={world.name} />
          ))}
        </div>
      )}
    </section>
  );
}

function SnapshotFigure({ snapshot, worldName }) {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    let alive = true;
    let objectUrl = null;
    atlas.snapshots
      .read(snapshot.id)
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
  }, [snapshot.id]);

  const alt = `Foto del mapa de ${worldName}, generación ${snapshot.genVersion}`;
  return (
    <figure className="photo">
      {url ? <img src={url} alt={alt} /> : <div className="thumb thumb-placeholder" role="img" aria-label={alt} />}
      <figcaption>
        <span className="strong">{worldName}</span>
        <span className="small muted">
          Generación {snapshot.genVersion} · {formatDate(snapshot.createdAt)}
        </span>
      </figcaption>
    </figure>
  );
}
