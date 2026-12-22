// Barra lateral (docs/design/canvas/Main.dc.html): marca, mundo actual, navegación y estado del respaldo.

import Icon from './Icon.jsx';
import WorldThumbnail from './WorldThumbnail.jsx';
import { PLATFORM_LABELS, capitalize, folderPlace, formatTimeAgo, keepText } from './format.js';

export const NAV_ITEMS = [
  { id: 'map', label: 'Mapa', icon: 'map' },
  { id: 'worlds', label: 'Mis mundos', icon: 'worlds' },
  { id: 'tools', label: 'Herramientas', icon: 'tools' },
  { id: 'backups', label: 'Respaldos', icon: 'backups' },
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
        {NAV_ITEMS.map((item) => (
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
            </button>
          </li>
        ))}
      </ul>

      <BackupCard status={backupStatus} settings={settings} onOpen={() => onNavigate('backups')} />
    </nav>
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
