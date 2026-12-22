// Ajustes (docs/design/canvas/Ajustes.dc.html): tema, mapa, respaldos, generación de mapas y app.
// Cada cambio se guarda al momento con settings.set().

import { useEffect, useId, useState } from 'react';
import { atlas } from '../api/atlas.js';
import Icon from '../components/Icon.jsx';
import Switch from '../components/Switch.jsx';
import { SCHEDULE_LABELS, friendlyFolder } from '../components/format.js';

const THEMES = [
  ['dark', 'Oscuro'],
  ['light', 'Claro'],
  ['system', 'Del sistema'],
];

const MAP_SWITCHES = [
  { key: 'showChunkGrid', label: 'Cuadrícula de chunks', help: 'Líneas cada 16 bloques al acercarte' },
  { key: 'showSlimeChunks', label: 'Chunks de slimes', help: 'Resalta dónde pueden aparecer slimes' },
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
  const [pending, setPending] = useState(null);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(null);
  const ids = { schedule: useId(), keep: useId(), folder: useId(), updates: useId(), updatesHelp: useId() };
  const current = pending ?? settings;

  useEffect(() => {
    atlas.app
      .info()
      .then(setInfo)
      .catch(() => {});
  }, []);

  async function save(patch) {
    setError(null);
    setPending({ ...current, ...patch });
    try {
      const next = await atlas.settings.set(patch);
      onSettingsChanged?.(next);
      setStatus('Cambios guardados.');
    } catch (err) {
      setError(`No se pudo guardar el ajuste: ${err.message}`);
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
      setError(`No se pudo exportar: ${err.message}`);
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
          <div className="setting-row">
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
            <div className="setting-row" key={s.key}>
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

        <section aria-labelledby="s-respaldos" className="settings-section">
          <h2 id="s-respaldos" className="eyebrow settings-title">
            Respaldos
          </h2>
          <div className="setting-row">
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
          <div className="setting-row">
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

        <section aria-labelledby="s-motor" className="settings-section">
          <h2 id="s-motor" className="eyebrow settings-title">
            Generación de mapas
          </h2>
          <div className="setting-row setting-row-stack">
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

        <section aria-labelledby="s-app" className="settings-section">
          <h2 id="s-app" className="eyebrow settings-title">
            App
          </h2>
          <div className="setting-row">
            <div className="setting-label">
              <span className="strong" id={ids.updates}>
                {info ? `Versión ${info.version}` : 'Versión'}
              </span>
              <span className="setting-help" id={ids.updatesHelp}>
                Busca actualizaciones al abrir
              </span>
            </div>
            <Switch checked={!!current.checkUpdates} labelledBy={ids.updatesHelp} describedBy={ids.updates} onChange={(value) => save({ checkUpdates: value })} />
          </div>
          <div className="setting-row">
            <div className="setting-label">
              <span className="strong">Tus datos</span>
              <span className="setting-help">
                Exporta todo en un solo archivo .zip. Queda en tu carpeta de respaldos y de ahí lo puedes copiar a donde quieras.
              </span>
              {info?.dataDir && <span className="setting-help small">La app guarda sus datos en {info.dataDir}</span>}
              {exported && (
                <span className="setting-help ok-text" role="status">
                  Listo: {exported.id} quedó en {friendlyFolder(current.backupFolder)}.
                </span>
              )}
            </div>
            <button type="button" className="btn" onClick={exportAll} disabled={exporting}>
              {exporting ? 'Exportando…' : 'Exportar (.zip)'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
