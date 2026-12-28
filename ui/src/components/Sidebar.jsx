// Barra lateral (docs/design/canvas/Main.dc.html): marca, mundo actual, navegación y estado del respaldo.
// Si la sincronización falla, una tarjeta lo dice; en la barra del teléfono, un punto en Ajustes.
// Se puede encoger a puros íconos: ahí los nombres salen al pasar el puntero y las tarjetas se vuelven
// puntos (en Ajustes si falla la sincronización, en Respaldos si falla el respaldo).

import { useCapabilities } from '../api/capabilities.js';
import Icon from './Icon.jsx';
import { DownloadLink, ReleaseLink } from './ReleaseLinks.jsx';
import WorldSwitch from './WorldSwitch.jsx';
import { NAV_ITEMS } from './nav-items.js';
import { useFullSidebar, usePhoneLayout } from './phone.js';
import { useTextScale } from './text-scale.js';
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
 *   compact: boolean,
 *   onCompact: (compact: boolean) => void,
 * }} props
 */
export default function Sidebar({ screen, world, worlds, backupStatus, settings, onNavigate, onSwitchWorld, compact: wantsCompact, onCompact }) {
  const caps = useCapabilities();
  const syncError = syncFailure(useSyncStatus().status);
  const phone = usePhoneLayout();
  const canShrink = useFullSidebar();
  const compact = wantsCompact && canShrink;
  const backup = caps.backups ? backupState(backupStatus) : null;
  const alerts = {
    settings: syncError ? t('La sincronización falló') : null,
    backups: compact && backup?.state === 'error' ? backup.headline : null,
  };
  /** Al pasar el puntero por un ícono: su nombre y, en Respaldos, cómo va el último. */
  const hint = (item) => (compact ? [item.label, item.id === 'backups' ? backup?.headline : alerts[item.id]].filter(Boolean).join(' · ') : undefined);
  const toggleLabel = compact ? t('Mostrar la barra lateral completa') : t('Encoger la barra lateral');
  const textScale = useTextScale();
  const items = NAV_ITEMS().filter((item) => item.id !== 'backups' || caps.backups);
  return (
    <nav aria-label={t('Principal')} className="sidebar" data-compact={compact ? '' : undefined} style={{ '--text-scale': textScale }}>
      <div className="brand">
        <Icon name="logo" size={26} />
        <span className="brand-name">{t('Bedrock Atlas')}</span>
        {canShrink && (
          <button type="button" className="sidebar-toggle" data-spot="sidebar-toggle" aria-expanded={!compact} aria-label={toggleLabel} title={toggleLabel} onClick={() => onCompact(!compact)}>
            <Icon name="sidebar" size={18} />
          </button>
        )}
      </div>

      {/* En el teléfono va arriba de Inicio. */}
      {!phone && <WorldSwitch world={world} worlds={worlds} onPick={onSwitchWorld} onManage={() => onNavigate('worlds')} compact={compact} />}

      <ul className="nav-list">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className="nav-link"
              data-screen={item.id}
              title={hint(item)}
              aria-current={screen === item.id ? 'page' : undefined}
              onClick={() => onNavigate(item.id)}
            >
              <Icon name={item.icon} size={24} art={32} />
              <span className="nav-label">{item.label}</span>
              {alerts[item.id] && (
                <span className="nav-alert">
                  <span className="visually-hidden">. {alerts[item.id]}</span>
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>

      {caps.updates && <UpdateNotice onExpand={compact ? () => onCompact(false) : null} />}
      {syncError && !compact && (
        <SyncCard
          error={syncError}
          onOpen={() => {
            onNavigate('settings');
            showSyncSection();
          }}
        />
      )}
      {backup && !compact && <BackupCard {...backup} status={backupStatus} settings={settings} onOpen={() => onNavigate('backups')} />}
    </nav>
  );
}

/**
 * Aviso pequeño cuando ya se descargó una versión nueva o, en Android, cuando ya se puede descargar.
 * onExpand: la barra está encogida y el aviso es solo un botón, que la abre para verlo completo.
 */
function UpdateNotice({ onExpand }) {
  const { status, install } = useUpdateStatus();
  if (onExpand) {
    if (status?.state !== 'published' && status?.state !== 'ready') return null;
    const label = status.state === 'ready' ? t('Actualización lista') : t('Hay una versión nueva: {version}', { version: status.version });
    return (
      <button type="button" className="nav-link update-mini" title={label} aria-label={label} onClick={onExpand}>
        <Icon name="import" size={24} art={32} />
        <span className="nav-alert" data-state="ok" />
      </button>
    );
  }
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

/** Cómo va el respaldo, en una frase. */
function backupState(status) {
  if (!status) return { state: 'none', headline: t('Revisando respaldos…') };
  if (status.folderMissing) return { state: 'error', headline: t('No está la carpeta de respaldos') };
  if (status.lastResult === 'error') return { state: 'error', headline: t('El último respaldo falló') };
  if (status.lastBackupAt) return { state: 'ok', headline: t('Respaldado {ago}', { ago: formatTimeAgo(status.lastBackupAt) }) };
  return { state: 'none', headline: t('Todavía no hay respaldos') };
}

function BackupCard({ state, headline, status, settings, onOpen }) {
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
