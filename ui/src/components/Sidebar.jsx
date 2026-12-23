// Barra lateral (docs/design/canvas/Main.dc.html): marca, mundo actual, navegación y estado del respaldo.
// Si la sincronización falla, una tarjeta lo dice; en la barra del teléfono, un punto en Ajustes.

import { useCapabilities } from '../api/capabilities.js';
import Icon from './Icon.jsx';
import WorldThumbnail from './WorldThumbnail.jsx';
import { usePhoneLayout } from './phone.js';
import { PLATFORM_LABELS, capitalize, folderPlace, formatTimeAgo, keepText } from './format.js';
import { showSyncSection, syncFailure, useSyncStatus } from './sync-status.js';
import { useUpdateStatus } from './update-status.js';

export const NAV_ITEMS = [
  { id: 'home', label: 'Inicio', icon: 'home' },
  { id: 'map', label: 'Mapa', icon: 'map' },
  { id: 'worlds', label: 'Mis mundos', icon: 'worlds' },
  { id: 'backups', label: 'Respaldos', icon: 'backups' },
  // En el teléfono la barra de abajo no tiene lugar para la guía: se abre desde Inicio.
  { id: 'guide', label: 'Guía', icon: 'guide', phone: false },
  { id: 'settings', label: 'Ajustes', icon: 'settings' },
];

/**
 * @param {{
 *   screen: string,
 *   world: import('../../../core/api/contract.mjs').World|null,
 *   backupStatus: import('../../../core/api/contract.mjs').BackupStatus|null,
 *   settings: import('../../../core/api/contract.mjs').Settings|null,
 *   onNavigate: (screen: string) => void,
 * }} props
 */
export default function Sidebar({ screen, world, backupStatus, settings, onNavigate }) {
  const caps = useCapabilities();
  const syncError = syncFailure(useSyncStatus().status);
  const phone = usePhoneLayout();
  const items = NAV_ITEMS.filter((item) => (item.id !== 'backups' || caps.backups) && (item.phone !== false || !phone));
  return (
    <nav aria-label="Principal" className="sidebar">
      <div className="brand">
        <Icon name="logo" size={26} color="var(--accent)" />
        <span className="brand-name">Bedrock Atlas</span>
      </div>

      <button type="button" className="world-switch" onClick={() => onNavigate('worlds')} title="Cambiar de mundo">
        {world ? (
          <>
            <WorldThumbnail world={world} className="world-switch-thumb" />
            <span className="world-switch-text">
              <span className="visually-hidden">Mundo actual: </span>
              <span className="world-switch-name">{world.name}</span>
              <span className="world-switch-meta">
                {PLATFORM_LABELS[world.platform] ?? world.platform} · {world.gameVersion ? `Bedrock ${world.gameVersion}` : 'versión sin anotar'}
              </span>
            </span>
          </>
        ) : (
          <span className="world-switch-text">
            <span className="world-switch-name">Sin mundo</span>
            <span className="world-switch-meta">Agrega uno para ver su mapa</span>
          </span>
        )}
        <Icon name="chevronsUpDown" size={16} strokeWidth={2} color="var(--muted)" />
      </button>

      <ul className="nav-list">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className="nav-link"
              data-screen={item.id}
              aria-current={screen === item.id ? 'page' : undefined}
              onClick={() => onNavigate(item.id)}
            >
              <Icon name={item.icon} />
              {item.label}
              {item.id === 'settings' && syncError && (
                <span className="nav-alert">
                  <span className="visually-hidden">: la sincronización falló</span>
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>

      {caps.updates && <UpdateNotice />}
      {syncError && (
        <SyncCard
          error={syncError}
          onOpen={() => {
            onNavigate('settings');
            showSyncSection();
          }}
        />
      )}
      {caps.backups && <BackupCard status={backupStatus} settings={settings} onOpen={() => onNavigate('backups')} />}
    </nav>
  );
}

/** Aviso pequeño cuando ya se descargó una versión nueva (solo en la app instalada). */
function UpdateNotice() {
  const { status, install } = useUpdateStatus();
  if (status?.state !== 'ready') return null;
  return (
    <div className="update-notice" role="status">
      <span className="update-notice-headline">
        <span className="status-dot" data-state="ok" aria-hidden="true" />
        Actualización lista
      </span>
      {status.version && <span className="update-notice-detail">Versión {status.version}</span>}
      <button type="button" className="btn btn-primary btn-sm update-notice-button" onClick={install} disabled={!!status.installing}>
        {status.installing ? 'Cerrando…' : 'Reiniciar e instalar'}
      </button>
    </div>
  );
}

/** Solo aparece cuando la sincronización falla: si va bien, no hay nada que hacer. */
function SyncCard({ error, onOpen }) {
  return (
    <button type="button" className="backup-card" onClick={onOpen}>
      <span className="backup-card-headline">
        <span className="status-dot" data-state="error" aria-hidden="true" />
        La sincronización falló
      </span>
      <span className="backup-card-detail">{error}</span>
      <span className="backup-card-link">Ver en Ajustes</span>
    </button>
  );
}

function BackupCard({ status, settings, onOpen }) {
  let state = 'none';
  let headline = 'Revisando respaldos…';
  if (status) {
    if (status.lastResult === 'error') {
      state = 'error';
      headline = 'El último respaldo falló';
    } else if (status.lastBackupAt) {
      state = 'ok';
      headline = `Respaldado ${formatTimeAgo(status.lastBackupAt)}`;
    } else {
      headline = 'Todavía no hay respaldos';
    }
  }

  const place = folderPlace(status?.folder ?? settings?.backupFolder);
  let detail = '';
  if (state === 'error' && status?.lastError) detail = status.lastError;
  else if (settings?.backupSchedule === 'manual') detail = `${place} · solo respaldos manuales`;
  else if (settings) detail = `${place} · ${keepText(settings.backupKeep)}`;

  return (
    <button type="button" className="backup-card" data-state={state} onClick={onOpen}>
      <span className="backup-card-headline">
        <span className="status-dot" data-state={state} aria-hidden="true" />
        {capitalize(headline)}
      </span>
      {detail && <span className="backup-card-detail">{detail}</span>}
      <span className="backup-card-link">Ver respaldos</span>
    </button>
  );
}
