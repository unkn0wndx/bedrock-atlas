// Ajustes (docs/design/canvas/Ajustes.dc.html): tema, mapa, respaldos, sincronización,
// generación de mapas, actualizaciones y app.
// Cada cambio se guarda al momento con settings.set().

import { useEffect, useId, useState } from 'react';
import { atlas } from '../api/atlas.js';
import { useCapabilities } from '../api/capabilities.js';
import Icon from '../components/Icon.jsx';
import Switch from '../components/Switch.jsx';
import { SCHEDULE_LABELS, friendlyFolder } from '../components/format.js';
import { describeUpdate, useUpdateStatus } from '../components/update-status.js';
import SyncSection from './settings/SyncSection.jsx';

const THEMES = [
  ['dark', 'Oscuro'],
  ['light', 'Claro'],
  ['system', 'Del sistema'],
];

const MAP_SWITCHES = [
  { key: 'showChunkGrid', label: 'Cuadrícula de chunks', help: 'Líneas finas cada 16 bloques cuando te acercas mucho. La cuadrícula con coordenadas se prende en Filtros, sobre el mapa.' },
  { key: 'showSlimeChunks', label: 'Chunks de slimes', help: 'Resalta dónde pueden aparecer slimes. También se cambia en Filtros, sobre el mapa.' },
  { key: 'showUnreliable', label: 'Estructuras poco confiables', help: 'Geodas, lagos de lava y barrancos. El cálculo falla seguido, por eso van apagadas.' },
];

const KEEP_CHOICES = [10, 30, 60];

// Lo que se sabe de la versión que sigue a la más nueva soportada (ver AGENTS.md).
const NEXT_UNSUPPORTED = { '26.60': { version: '26.70', missing: 'las cuevas de hielo' } };

/**
 * @param {{
 *   settings: import('../../../core/api/contract.mjs').Settings,
 *   onSettingsChanged: (settings: object) => void,
 * }} props
 */
export default function SettingsScreen({ settings, onSettingsChanged }) {
  const [info, setInfo] = useState(null);
  const caps = useCapabilities(); // en el teléfono no hay respaldos ni actualizaciones
  const [pending, setPending] = useState(null);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(null);
  const ids = { schedule: useId(), keep: useId(), folder: useId() };
  const current = pending ?? settings;

  useEffect(() => {
    atlas.app
      .info()
      .then(setInfo)
      .catch(() => {});
  }, []);

  /** Guarda al momento. Devuelve si se pudo. */
  async function save(patch) {
    setError(null);
    setPending({ ...current, ...patch });
    try {
      const next = await atlas.settings.set(patch);
      onSettingsChanged?.(next);
      setStatus('Cambios guardados.');
      return true;
    } catch (err) {
      setError(`No se pudo guardar el ajuste: ${err.message}`);
      return false;
    } finally {
      setPending(null);
    }
  }

  async function pickFolder() {
    setError(null);
    try {
      const folder = await atlas.dialog.pickFolder();
      if (folder) await save({ backupFolder: folder });
    } catch (err) {
      setError(`No se pudo elegir la carpeta: ${err.message}`);
    }
  }

  async function exportAll() {
    setExporting(true);
    setError(null);
    setExported(null);
    try {
      const backup = await atlas.backups.create('manual');
      setExported(backup);
    } catch (err) {
      setError(`No se pudo guardar la copia: ${err.message}`);
    } finally {
      setExporting(false);
    }
  }

  if (!current) return null;

  const keepChoices = KEEP_CHOICES.includes(current.backupKeep) ? KEEP_CHOICES : [...KEEP_CHOICES, current.backupKeep].sort((a, b) => a - b);
  const newest = info?.newestGenVersion;
  const next = newest ? NEXT_UNSUPPORTED[newest] : null;

  return (
    <div className="screen">
      <div className="page page-narrow">
        <h1 className="page-title">Ajustes</h1>

        <p className="visually-hidden" role="status">
          {status}
        </p>
        {error && (
          <div className="notice notice-error" role="alert">
            <span>{error}</span>
          </div>
        )}

        <section aria-labelledby="s-apariencia" className="settings-section">
          <h2 id="s-apariencia" className="eyebrow settings-title">
            Apariencia
          </h2>
          <div className="setting-row" data-spot="theme">
            <span className="setting-label strong" id="tema-label">
              Tema
            </span>
            <div role="group" aria-labelledby="tema-label" className="segmented">
              {THEMES.map(([value, label]) => (
                <button key={value} type="button" aria-pressed={current.theme === value} onClick={() => current.theme !== value && save({ theme: value })}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="s-mapa" className="settings-section">
          <h2 id="s-mapa" className="eyebrow settings-title">
            Mapa
          </h2>
          {MAP_SWITCHES.map((s) => (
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

        <section aria-labelledby="s-respaldos" className="settings-section" hidden={!caps.backups}>
          <h2 id="s-respaldos" className="eyebrow settings-title">
            Respaldos
          </h2>
          <div className="setting-row" data-spot="backupFolder">
            <div className="setting-label">
              <span className="strong" id={ids.folder}>
                Carpeta
              </span>
              <span className="setting-help" title={current.backupFolder}>
                {friendlyFolder(current.backupFolder)}
              </span>
            </div>
            <button type="button" className="btn" onClick={pickFolder} aria-describedby={ids.folder} aria-label="Cambiar la carpeta de respaldos">
              Cambiar…
            </button>
          </div>
          <div className="setting-row" data-spot="backupSchedule">
            <label htmlFor={ids.schedule} className="setting-label strong">
              Respaldo automático
            </label>
            <select id={ids.schedule} className="select" value={current.backupSchedule} onChange={(e) => save({ backupSchedule: e.target.value })}>
              {Object.entries(SCHEDULE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="setting-row">
            <label htmlFor={ids.keep} className="setting-label">
              <span className="strong">Copias que se guardan</span>
              <span className="setting-help">Las más viejas se borran solas. Las de antes de cambiar una generación no.</span>
            </label>
            <select id={ids.keep} className="select" value={current.backupKeep} onChange={(e) => save({ backupKeep: Number(e.target.value) })}>
              {keepChoices.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </section>

        <SyncSection settings={current} save={save} onError={setError} />

        <section aria-labelledby="s-motor" className="settings-section">
          <h2 id="s-motor" className="eyebrow settings-title">
            Generación de mapas
          </h2>
          <div className="setting-row setting-row-stack" data-spot="engine-version">
            <div className="setting-split">
              <span className="strong">Versión más nueva que sabe calcular</span>
              <span className="display-value">{newest ? `Bedrock ${newest}` : '…'}</span>
            </div>
            <span className="setting-help">
              Cada mundo guarda la versión con la que se calcula su mapa. Actualizar la app o el juego no cambia tus mapas sin preguntarte.
            </span>
          </div>
          {newest && (
            <div className="notice notice-warn settings-notice">
              <Icon name="warning" strokeWidth={2} color="var(--warn)" className="notice-icon" />
              <span>
                {next
                  ? `Bedrock ${next.version} todavía no está soportado. Los mundos de esa versión usan ${newest} y pueden no mostrar ${next.missing}.`
                  : `Las versiones del juego más nuevas que ${newest} todavía no están soportadas. Esos mundos usan ${newest} y pueden no mostrar lo que agregó el juego después.`}
              </span>
            </div>
          )}
        </section>

        {caps.updates && <UpdatesSection checkUpdates={!!current.checkUpdates} onCheckUpdatesChange={(value) => save({ checkUpdates: value })} />}

        <section aria-labelledby="s-app" className="settings-section">
          <h2 id="s-app" className="eyebrow settings-title">
            App
          </h2>
          {!caps.backups && <PhoneDataRow version={info?.version} />}
          <div className="setting-row" data-spot="copy-all" hidden={!caps.backups}>
            <div className="setting-label">
              <span className="strong">Tus datos</span>
              <span className="setting-help">
                Guarda una copia de todos tus mundos (marcadores, estructuras revisadas y fotos del mapa) en tu carpeta de respaldos. Para pasar un solo mundo a otra PC, usa Exportar en Mis mundos.
              </span>
              {info?.dataDir && <span className="setting-help small">La app guarda sus datos en {info.dataDir}</span>}
              {exported && (
                <span className="setting-help ok-text" role="status">
                  Listo: la copia quedó en {friendlyFolder(current.backupFolder)}.
                </span>
              )}
            </div>
            <button type="button" className="btn" onClick={exportAll} disabled={exporting}>
              {exporting ? 'Guardando…' : 'Guardar copia de todo'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

/** En el teléfono: dónde quedan los datos (no hay respaldos en carpeta; la sincronización guarda una copia fuera). */
function PhoneDataRow({ version }) {
  return (
    <div className="setting-row">
      <div className="setting-label">
        <span className="strong">Tus datos</span>
        <span className="setting-help">
          Se guardan dentro de la app, en este teléfono. Si desinstalas la app o borras sus datos desde los ajustes del teléfono, se pierden,
          salvo lo que ya se pasó a tus otros dispositivos con la sincronización.
        </span>
        {version && <span className="setting-help small">Bedrock Atlas {version}</span>}
      </div>
    </div>
  );
}

const UPDATE_BUSY = new Set(['checking', 'available', 'downloading']);

/**
 * Actualizaciones: versión, "Buscar ahora" con su resultado e instalar la versión descargada.
 * En el navegador y en desarrollo solo avisa que funcionan en la app instalada.
 *
 * @param {{ checkUpdates: boolean, onCheckUpdatesChange: (value: boolean) => void }} props
 */
function UpdatesSection({ checkUpdates, onCheckUpdatesChange }) {
  const { status, check, install } = useUpdateStatus();
  const versionId = useId();
  const resultId = useId();
  const autoId = useId();
  const autoHelpId = useId();
  const state = status?.state;
  const summary = describeUpdate(status);
  const downloading = state === 'available' || state === 'downloading';

  return (
    <section aria-labelledby="s-actualizaciones" className="settings-section">
      <h2 id="s-actualizaciones" className="eyebrow settings-title">
        Actualizaciones
      </h2>
      <div className="setting-row" data-spot="updates">
        <div className="setting-label">
          <span className="strong" id={versionId}>
            {status?.currentVersion ? `Versión ${status.currentVersion}` : 'Versión'}
          </span>
          <span id={resultId} className="setting-help update-result" data-tone={summary.tone} role="status">
            {summary.text}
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
          {state === 'ready' && !status.installing && (
            <span className="setting-help">La app se cierra, guarda su respaldo y se abre ya actualizada. Si no reinicias ahora, se instala sola al cerrarla.</span>
          )}
        </div>
        {state === 'ready' ? (
          <button type="button" className="btn btn-primary" onClick={install} disabled={!!status.installing} aria-describedby={resultId}>
            {status.installing ? 'Cerrando…' : 'Reiniciar e instalar'}
          </button>
        ) : (
          state !== 'unsupported' && (
            <button type="button" className="btn" onClick={check} disabled={!status || UPDATE_BUSY.has(state)} aria-describedby={versionId}>
              {state === 'checking' ? 'Buscando…' : 'Buscar ahora'}
            </button>
          )
        )}
      </div>
      <div className="setting-row">
        <div className="setting-label">
          <span className="strong" id={autoId}>
            Buscar al abrir
          </span>
          <span className="setting-help" id={autoHelpId}>
            Revisa una vez al abrir la app y descarga la versión nueva en segundo plano.
          </span>
        </div>
        <Switch checked={checkUpdates} labelledBy={autoId} describedBy={autoHelpId} onChange={onCheckUpdatesChange} />
      </div>
    </section>
  );
}
