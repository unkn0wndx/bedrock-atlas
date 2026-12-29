// Ajustes (docs/design/canvas/Ajustes.dc.html): tema, mapa, respaldos, sincronización,
// generación de mapas, actualizaciones y app.
// Cada cambio se guarda al momento con settings.set().

import { useEffect, useId, useState } from 'react';
import { atlas } from '../api/atlas.js';
import { useCapabilities, usePlatform } from '../api/capabilities.js';
import { gameUpTo } from '../api/generations.js';
import Icon from '../components/Icon.jsx';
import Select from '../components/Select.jsx';
import Switch from '../components/Switch.jsx';
import { SCHEDULE_LABELS, friendlyFolder } from '../components/format.js';
import { installReason, installSteps } from '../components/install-hint.js';
import { applyLanguage } from '../components/language.js';
import { DownloadLink, ReleaseLink, installHelp } from '../components/ReleaseLinks.jsx';
import { describeUpdate, useUpdateStatus } from '../components/update-status.js';
import { newerWorlds } from './settings/newer-worlds.mjs';
import SyncSection from './settings/SyncSection.jsx';
import { LANGUAGES, perLanguage, t, tn } from '../../../core/i18n/index.mjs';

const THEMES = perLanguage(() => [
  ['dark', t('Oscuro')],
  ['light', t('Claro')],
  ['system', t('Del sistema')],
]);

const MAP_SWITCHES = perLanguage(() => [
  { key: 'showTerrain', label: t('Relieve del terreno'), help: t('Sombras de montañas y costas más exactas en la superficie, según la altura aproximada. También se cambia en Filtros, sobre el mapa.') },
  { key: 'showChunkGrid', label: t('Cuadrícula de chunks'), help: t('Líneas finas cada 16 bloques cuando te acercas mucho. La cuadrícula con coordenadas se prende en Filtros, sobre el mapa.') },
  { key: 'showSlimeChunks', label: t('Chunks de slimes'), help: t('Resalta dónde pueden aparecer slimes. También se cambia en Filtros, sobre el mapa.') },
  { key: 'showUnreliable', label: t('Estructuras poco confiables'), help: t('Geodas, lagos de lava y barrancos. El cálculo falla seguido, por eso van apagadas.') },
]);

const KEEP_CHOICES = [10, 30, 60];

/**
 * @param {{
 *   settings: import('../../../core/api/contract.mjs').Settings,
 *   worlds: import('../../../core/api/contract.mjs').World[],
 *   onSettingsChanged: (settings: object) => void,
 *   onBackupsChanged?: () => void,   se guardó una copia desde aquí
 *   onNavigate?: (screen: string, to?: object) => void,
 * }} props
 */
export default function SettingsScreen({ settings, worlds, onSettingsChanged, onBackupsChanged, onNavigate }) {
  const [info, setInfo] = useState(null);
  const caps = useCapabilities(); // en el teléfono no hay respaldos ni actualizaciones
  const platform = usePlatform();
  const [pending, setPending] = useState({}); // lo cambiado que todavía se está guardando
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(/** @type {(() => void)|null} */ (null));
  const [saved, setSaved] = useState(false); // se dice al dibujar, para que salga en el idioma de ahora
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(null);
  const ids = { language: useId(), schedule: useId(), keep: useId(), folder: useId() };
  const current = settings && { ...settings, ...pending };

  useEffect(() => {
    atlas.app
      .info()
      .then(setInfo)
      .catch(() => {});
  }, []);

  function clearError() {
    setError(null);
    setRetry(null);
  }

  /** Guarda al momento. Devuelve si se pudo. */
  async function save(patch) {
    clearError();
    setPending((p) => ({ ...p, ...patch }));
    try {
      const next = await atlas.settings.set(patch);
      onSettingsChanged?.(next);
      if ('language' in patch) await applyLanguage(next.language).catch(() => {}); // si falla, App.jsx lo anota
      setSaved(true);
      return true;
    } catch (err) {
      setSaved(false);
      setError(t('No se pudo guardar el ajuste: {message}', { message: err.message }));
      setRetry(() => () => save(patch));
      return false;
    } finally {
      // Solo lo de este cambio: puede haber otro guardándose.
      setPending((p) => Object.fromEntries(Object.entries(p).filter(([key, value]) => !(key in patch) || value !== patch[key])));
    }
  }

  async function pickFolder() {
    clearError();
    try {
      const folder = await atlas.dialog.pickFolder();
      if (folder) await save({ backupFolder: folder });
    } catch (err) {
      setError(t('No se pudo elegir la carpeta: {message}', { message: err.message }));
    }
  }

  async function exportAll() {
    setExporting(true);
    clearError();
    setExported(null);
    try {
      const backup = await atlas.backups.create('manual');
      setExported(backup);
      onBackupsChanged?.();
    } catch (err) {
      setError(t('No se pudo guardar la copia: {message}', { message: err.message }));
    } finally {
      setExporting(false);
    }
  }

  if (!current) return null;

  const keepChoices = KEEP_CHOICES.includes(current.backupKeep) ? KEEP_CHOICES : [...KEEP_CHOICES, current.backupKeep].sort((a, b) => a - b);
  const newest = info?.newestGenVersion;
  const upTo = newest ? gameUpTo(newest) : null;
  const tooNew = newerWorlds(worlds, upTo);

  return (
    <div className="screen">
      <div className="page settings-page">
        <h1 className="page-title">{t('Ajustes')}</h1>

        <p className="visually-hidden" role="status">
          {saved && t('Cambios guardados.')}
        </p>
        <div className="page-group settings-groups">
          <div className="page-group settings-group">
            <section aria-labelledby="s-apariencia" className="settings-section">
              <h2 id="s-apariencia" className="eyebrow settings-title">
                {t('Apariencia')}
              </h2>
              <div className="setting-row" data-spot="theme">
                <span className="setting-label strong" id="tema-label">
                  {t('Tema')}
                </span>
                <div role="group" aria-labelledby="tema-label" className="segmented">
                  {THEMES().map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={current.theme === value} onClick={() => current.theme !== value && save({ theme: value })}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section aria-labelledby="s-idioma" className="settings-section">
              <h2 id="s-idioma" className="eyebrow settings-title">
                {t('Idioma')}
              </h2>
              <div className="setting-row" data-spot="language">
                <label htmlFor={ids.language} className="setting-label">
                  <span className="strong">{t('Idioma de la app')}</span>
                  <span className="setting-help">{t('«Del sistema» usa el de tu PC o teléfono. Si la app no lo tiene, sale en inglés.')}</span>
                </label>
                <Select
                  id={ids.language}
                  options={[{ value: 'system', label: t('Del sistema') }, ...LANGUAGES.map(({ id, name }) => ({ value: id, label: name, lang: id }))]}
                  value={current.language}
                  onChange={(language) => save({ language })}
                />
              </div>
            </section>

            <section aria-labelledby="s-mapa" className="settings-section">
              <h2 id="s-mapa" className="eyebrow settings-title">
                {t('Mapa')}
              </h2>
              {MAP_SWITCHES().map((s) => (
                <div className="setting-row" key={s.key} data-spot={s.key}>
                  <div className="setting-label">
                    <span id={`${s.key}-label`} className="strong">
                      {s.label}
                    </span>
                    <span id={`${s.key}-help`} className="setting-help">
                      {s.help}
                    </span>
                  </div>
                  <Switch checked={!!current[s.key]} labelledBy={`${s.key}-label`} describedBy={`${s.key}-help`} onChange={(value) => save({ [s.key]: value })} />
                </div>
              ))}
            </section>
          </div>
          <div className="page-group settings-group">
            <section aria-labelledby="s-respaldos" className="settings-section" hidden={!caps.backups}>
              <h2 id="s-respaldos" className="eyebrow settings-title">
                {t('Respaldos')}
              </h2>
              <div className="setting-row" data-spot="backupFolder">
                <div className="setting-label">
                  <span className="strong" id={ids.folder}>
                    {t('Carpeta')}
                  </span>
                  <span className="setting-help" title={current.backupFolder}>
                    {friendlyFolder(current.backupFolder)}
                  </span>
                </div>
                <button type="button" className="btn" onClick={pickFolder} aria-describedby={ids.folder} aria-label={t('Cambiar la carpeta de respaldos')}>
                  {t('Cambiar…')}
                </button>
              </div>
              <div className="setting-row" data-spot="backupSchedule">
                <label htmlFor={ids.schedule} className="setting-label strong">
                  {t('Respaldo automático')}
                </label>
                <Select
                  id={ids.schedule}
                  options={Object.entries(SCHEDULE_LABELS()).map(([value, label]) => ({ value, label }))}
                  value={current.backupSchedule}
                  onChange={(backupSchedule) => save({ backupSchedule })}
                />
              </div>
              <div className="setting-row">
                <label htmlFor={ids.keep} className="setting-label">
                  <span className="strong">{t('Copias que se guardan')}</span>
                  <span className="setting-help">{t('Las más viejas se borran solas. Las de antes de cambiar una generación no.')}</span>
                </label>
                <Select id={ids.keep} options={keepChoices.map((n) => ({ value: n, label: String(n) }))} value={current.backupKeep} onChange={(backupKeep) => save({ backupKeep })} />
              </div>
            </section>

            <SyncSection settings={current} save={save} onError={(message) => {
              setRetry(null);
              setError(message);
            }} />
          </div>
          <div className="page-group settings-group">
            <section aria-labelledby="s-motor" className="settings-section">
              <h2 id="s-motor" className="eyebrow settings-title">
                {t('Generación de mapas')}
              </h2>
              <div className="setting-row setting-row-stack" data-spot="engine-version">
                <div className="setting-split">
                  <span className="strong">{t('Versión más nueva que sabe calcular')}</span>
                  <span className="display-value">{newest ? `Bedrock ${upTo}` : '…'}</span>
                </div>
                {upTo !== newest && (
                  <span className="setting-help">{t('Los mundos de la {version} usan la generación {gen}, que ya trae las cuevas de hielo.', { version: upTo, gen: newest })}</span>
                )}
                <span className="setting-help">
                  {t('Cada mundo guarda la versión con la que se calcula su mapa. Actualizar la app o el juego no cambia tus mapas sin preguntarte.')}
                </span>
                {newest && !tooNew.length && (
                  <span className="setting-help">{t('Si juegas en una versión más nueva, tu mapa usa la generación {gen} y puede faltarle lo último que agregó el juego.', { gen: newest })}</span>
                )}
              </div>
              {tooNew.length > 0 && (
                <div className="notice notice-warn settings-notice">
                  <Icon name="warning" color="var(--warn)" className="notice-icon" />
                  <div>
                    <p>
                      {tn(
                        tooNew.length,
                        'Uno de tus mundos es de una versión más nueva que la {version}. Su mapa usa la generación {gen} y puede faltarle lo último que agregó el juego.',
                        '{n} de tus mundos son de una versión más nueva que la {version}. Sus mapas usan la generación {gen} y puede faltarles lo último que agregó el juego.',
                        { version: upTo, gen: newest },
                      )}
                    </p>
                    <ul className="settings-newer">
                      {tooNew.map((w) => (
                        <li key={w.id}>{`${w.name} (Bedrock ${w.gameVersion})`}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </section>

            {caps.updates && <UpdatesSection checkUpdates={!!current.checkUpdates} onCheckUpdatesChange={(value) => save({ checkUpdates: value })} />}

            <section aria-labelledby="s-app" className="settings-section">
              <h2 id="s-app" className="eyebrow settings-title">
                {t('App')}
              </h2>
              {platform === 'web' && <WebDataRow info={info} onOpenWorlds={() => onNavigate?.('worlds', { spot: 'world-more' })} />}
              {platform === 'android' && <PhoneDataRow atRisk={info?.dataProtected === false && !current.syncFolder} />}
              <div className="setting-row" data-spot="copy-all" hidden={!caps.backups}>
                <div className="setting-label">
                  <span className="strong">{t('Tus datos')}</span>
                  <span className="setting-help">
                    {t('Guarda una copia de todos tus mundos (marcadores, estructuras revisadas y fotos del mapa) en tu carpeta de respaldos. Para pasar un solo mundo a otra PC, usa Exportar en Mis mundos.')}
                  </span>
                  {info?.dataDir && <span className="setting-help small">{t('La app guarda sus datos en {folder}', { folder: info.dataDir })}</span>}
                  {exported && (
                    <span className="setting-help ok-text" role="status">
                      {t('Listo: la copia quedó en {folder}.', { folder: friendlyFolder(current.backupFolder) })}
                    </span>
                  )}
                </div>
                <button type="button" className="btn" onClick={exportAll} disabled={exporting}>
                  {exporting ? t('Guardando…') : t('Guardar copia de todo')}
                </button>
              </div>
            </section>
          </div>
        </div>
        {/* Abajo y siempre a la vista: el ajuste que falló puede estar en cualquier parte de la pantalla. */}
        {error && (
          <div className="world-notice settings-error" role="alert">
            <span className="world-notice-text">{error}</span>
            {retry && (
              <button type="button" className="btn btn-sm" onClick={retry}>
                {t('Reintentar')}
              </button>
            )}
            <button type="button" className="btn-icon" aria-label={t('Cerrar el aviso')} onClick={clearError}>
              <Icon name="close" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * En el teléfono: dónde quedan los datos (no hay respaldos en carpeta; la sincronización guarda una copia fuera).
 * atRisk: el sistema no prometió conservarlos y no hay sincronización.
 */
function PhoneDataRow({ atRisk }) {
  return (
    <div className="setting-row">
      <div className="setting-label">
        <span className="strong">{t('Tus datos')}</span>
        <span className="setting-help">
          {t('Se guardan dentro de la app, en este teléfono. Si desinstalas la app o borras sus datos desde los ajustes del teléfono, se pierden, salvo lo que ya se pasó a tus otros dispositivos con la sincronización.')}
        </span>
        {atRisk && (
          <span className="setting-help">
            {t('El sistema también podría borrarlos si al teléfono le falta espacio. Enciende la sincronización y queda una copia fuera.')}
          </span>
        )}
      </div>
    </div>
  );
}

/** En la web: dónde quedan los datos, qué los puede borrar y cómo tener una copia fuera (ADR 0028). */
function WebDataRow({ info, onOpenWorlds }) {
  return (
    <>
      <div className="setting-row">
        <div className="setting-label">
          <span className="strong">{t('Tus datos')}</span>
          <span className="setting-help">
            {t('Se guardan solo en este navegador, en este dispositivo. Si borras los datos del sitio o quitas la app, se pierden. Guarda de vez en cuando una copia de cada mundo con «Exportar a un archivo», en Mis mundos.')}
          </span>
          {info?.dataProtected === false && (
            <span className="setting-help">{t('El navegador no prometió conservarlos: podría borrarlos si falta espacio o si pasas mucho tiempo sin abrir la app.')}</span>
          )}
          {info?.version && <span className="setting-help small">{t('Bedrock Atlas {version}', { version: info.version })}</span>}
        </div>
        <button type="button" className="btn" onClick={onOpenWorlds}>
          {t('Ir a Mis mundos')}
        </button>
      </div>
      {info?.installed === false && (
        <div className="setting-row">
          <div className="setting-label">
            <span className="strong">{t('Instalarla')}</span>
            <span className="setting-help">{installReason()}</span>
            <span className="setting-help">{installSteps()}</span>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Actualizaciones: versión, "Buscar ahora" con su resultado e instalar la versión descargada. En Android,
 * los enlaces para descargarla, con "Buscar ahora" al lado: puede haber salido otra después (ADR 0035).
 * En el navegador y en desarrollo solo avisa que funcionan en la app instalada.
 *
 * @param {{ checkUpdates: boolean, onCheckUpdatesChange: (value: boolean) => void }} props
 */
function UpdatesSection({ checkUpdates, onCheckUpdatesChange }) {
  const { status, check, install } = useUpdateStatus();
  const platform = usePlatform();
  const web = platform === 'web'; // ahí se descargan solas: no hay nada que prender
  const versionId = useId();
  const resultId = useId();
  const autoId = useId();
  const autoHelpId = useId();
  const state = status?.state;
  const summary = describeUpdate(status);
  const downloading = state === 'available' || state === 'downloading';
  const checking = state === 'checking' || !!status?.searching;

  return (
    <section aria-labelledby="s-actualizaciones" className="settings-section">
      <h2 id="s-actualizaciones" className="eyebrow settings-title">
        {t('Actualizaciones')}
      </h2>
      <div className="setting-row" data-spot="updates">
        <div className="setting-label">
          <span className="strong" id={versionId}>
            {status?.currentVersion ? t('Versión {version}', { version: status.currentVersion }) : t('Versión')}
          </span>
          <span id={resultId} className="setting-help update-result" data-tone={summary.tone} role="status">
            {web && status?.installing ? t('Abriendo la versión nueva…') : summary.text}
          </span>
          {downloading && (
            <span
              className="progress update-progress"
              role="progressbar"
              aria-labelledby={resultId}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={status.progress ?? 0}
            >
              <span style={{ width: `${status.progress ?? 0}%` }} />
            </span>
          )}
          {state === 'published' && (
            <>
              {status.error && (
                <span className="setting-help update-result" data-tone="error" role="status">
                  {status.error}
                </span>
              )}
              <span className="setting-help">{installHelp()}</span>
              <ReleaseLink version={status.version} />
            </>
          )}
          {state === 'ready' && !status.installing && (
            <span className="setting-help">
              {web
                ? t('Se pone sola la próxima vez que abras la app, o ahora si quieres. Lo que anotaste no cambia.')
                : t('La app se cierra, guarda su respaldo y se abre ya actualizada. Si no reinicias ahora, se instala sola al cerrarla.')}
            </span>
          )}
        </div>
        {state === 'published' && <DownloadLink version={status.version} />}
        {state === 'ready' ? (
          <button type="button" className="btn btn-primary" onClick={install} disabled={!!status.installing} aria-describedby={resultId}>
            {status.installing ? t('Cerrando…') : t('Reiniciar e instalar')}
          </button>
        ) : (
          state !== 'unsupported' && (
            <button type="button" className="btn" onClick={check} disabled={!status || checking || downloading} aria-describedby={versionId}>
              {checking ? t('Buscando…') : t('Buscar ahora')}
            </button>
          )
        )}
      </div>
      <div className="setting-row" hidden={web}>
        <div className="setting-label">
          <span className="strong" id={autoId}>
            {t('Buscar al abrir')}
          </span>
          <span className="setting-help" id={autoHelpId}>
            {platform === 'android'
              ? t('Revisa una vez al día si hay una versión nueva y te avisa. Si ya encontró una, revisa más seguido. No descarga nada sola.')
              : t('Revisa una vez al abrir la app y descarga la versión nueva en segundo plano.')}
          </span>
        </div>
        <Switch checked={checkUpdates} labelledBy={autoId} describedBy={autoHelpId} onChange={onCheckUpdatesChange} />
      </div>
    </section>
  );
}
