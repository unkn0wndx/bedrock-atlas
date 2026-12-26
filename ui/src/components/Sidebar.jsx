// Barra lateral (docs/design/canvas/Main.dc.html): marca, mundo actual, navegación y estado del respaldo.
// Si la sincronización falla, una tarjeta lo dice; en la barra del teléfono, un punto en Ajustes.

import { useCapabilities } from '../api/capabilities.js';
import Icon from './Icon.jsx';
import { DownloadLink, ReleaseLink } from './ReleaseLinks.jsx';
import WorldSwitch from './WorldSwitch.jsx';
import { NAV_ITEMS } from './nav-items.js';
import { usePhoneLayout } from './phone.js';
import { folderPlace, formatTimeAgo, keepText } from './format.js';
import { showSyncSection, syncFailure, useSyncStatus } from './sync-status.js';
import { useUpdateStatus } from './update-status.js';
import { t } from '../../../core/i18n/index.mjs';

/**
 * @param {{
 *   screen: string,
 *   world: import('../../../core/api/contract.mjs').World|null,
 *   worlds: import('../../../core/api/contract.mjs').World[],
 *   backupStatus: import('../../../core/api/contract.mjs').BackupStatus|null,
 *   settings: import('../../../core/api/contract.mjs').Settings|null,
 *   onNavigate: (screen: string) => void,
 *   onSwitchWorld: (id: string) => void,
 * }} props
 */
export default function Sidebar({ screen, world, worlds, backupStatus, settings, onNavigate, onSwitchWorld }) {
  const caps = useCapabilities();
  const syncError = syncFailure(useSyncStatus().status);
  const phone = usePhoneLayout();
  const items = NAV_ITEMS().filter((item) => (item.id !== 'backups' || caps.backups) && (item.phone !== false || !phone));
  return (
    <nav aria-label={t('Principal')} className="sidebar">
      <div className="brand">
        <Icon name="logo" size={26} />
        <span className="brand-name">{t('Bedrock Atlas')}</span>
      </div>

      {/* En el teléfono va arriba de Inicio. */}
      {!phone && <WorldSwitch world={world} worlds={worlds} onPick={onSwitchWorld} onManage={() => onNavigate('worlds')} />}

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
              <Icon name={item.icon} size={24} art={32} />
              {item.label}
              {item.id === 'settings' && syncError && (
                <span className="nav-alert">
                  <span className="visually-hidden">. {t('La sincronización falló')}</span>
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

/** Aviso pequeño cuando ya se descargó una versión nueva o, en Android, cuando ya se puede descargar. */
function UpdateNotice() {
  const { status, install } = useUpdateStatus();
  if (status?.state === 'published') {
    return (
      <div className="update-notice" role="status">
        <span className="update-notice-headline">
          <span className="status-dot" data-state="ok" aria-hidden="true" />
          {t('Hay una versión nueva: {version}', { version: status.version })}
        </span>
        <DownloadLink version={status.version} className="btn-sm update-notice-button" />
        <ReleaseLink version={status.version} />
      </div>
    );
  }
  if (status?.state !== 'ready') return null;
  return (
    <div className="update-notice" role="status">
      <span className="update-notice-headline">
        <span className="status-dot" data-state="ok" aria-hidden="true" />
        {t('Actualización lista')}
      </span>
      {status.version && <span className="update-notice-detail">{t('Versión {version}', { version: status.version })}</span>}
      <button type="button" className="btn btn-primary btn-sm update-notice-button" onClick={install} disabled={!!status.installing}>
        {status.installing ? t('Cerrando…') : t('Reiniciar e instalar')}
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
        {t('La sincronización falló')}
      </span>
      <span className="backup-card-detail">{error}</span>
      <span className="backup-card-link">{t('Ver en Ajustes')}</span>
    </button>
  );
}

function BackupCard({ status, settings, onOpen }) {
  let state = 'none';
  let headline = t('Revisando respaldos…');
  if (status) {
    if (status.folderMissing) {
      state = 'error';
      headline = t('No está la carpeta de respaldos');
    } else if (status.lastResult === 'error') {
      state = 'error';
      headline = t('El último respaldo falló');
    } else if (status.lastBackupAt) {
      state = 'ok';
      headline = t('Respaldado {ago}', { ago: formatTimeAgo(status.lastBackupAt) });
    } else {
      headline = t('Todavía no hay respaldos');
    }
  }

  const place = folderPlace(status?.folder ?? settings?.backupFolder);
  let detail = '';
  if (status?.folderMissing) detail = t('Elígela otra vez o revisa que esté conectada.');
  else if (state === 'error' && status?.lastError) detail = status.lastError;
  else if (settings?.backupSchedule === 'manual') detail = `${place} · ${t('solo respaldos manuales')}`;
  else if (settings) detail = `${place} · ${keepText(settings.backupKeep)}`;

  return (
    <button type="button" className="backup-card" data-state={state} onClick={onOpen}>
      <span className="backup-card-headline">
        <span className="status-dot" data-state={state} aria-hidden="true" />
        {headline}
      </span>
      {detail && <span className="backup-card-detail">{detail}</span>}
      <span className="backup-card-link">{t('Ver respaldos')}</span>
    </button>
  );
}
