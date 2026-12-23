// Ajustes → Sincronización (ADR 0009): la carpeta compartida (por ejemplo una de OneDrive),
// el nombre de este dispositivo, "Sincronizar ahora" y cómo va.
// No hay cuentas ni servidores: cada dispositivo deja su archivo en la carpeta y lee los de los demás.

import { useEffect, useId, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { friendlyFolder } from '../../components/format.js';
import { describeSync, useSyncStatus } from '../../components/sync-status.js';

const NAME_MAX = 40;

/**
 * @param {{
 *   settings: import('../../../../core/api/contract.mjs').Settings,
 *   save: (patch: object) => Promise<boolean>,
 *   onError: (message: string) => void,
 * }} props
 */
export default function SyncSection({ settings, save, onError }) {
  const { status, available, refresh, syncNow } = useSyncStatus();
  const [name, setName] = useState(settings.deviceName ?? '');
  const [now, setNow] = useState(() => new Date());
  const ids = { folder: useId(), name: useId(), nameHelp: useId(), state: useId() };
  const folder = settings.syncFolder ?? null;
  const suggested = status?.suggestedFolder ?? null;
  const syncing = status?.state === 'syncing';
  const summary = describeSync(folder ? status : { ...(status ?? {}), state: 'off' }, now);

  useEffect(() => setName(settings.deviceName ?? ''), [settings.deviceName]);
  // "Sincronizado hace 2 min" se mueve solo.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => setNow(new Date()), [status]);

  if (!available) return null;

  async function chooseFolder(path) {
    if (!path) return;
    if (await save({ syncFolder: path })) await syncNow();
  }

  async function pickFolder() {
    try {
      await chooseFolder(await atlas.dialog.pickFolder());
    } catch (err) {
      onError(`No se pudo elegir la carpeta: ${err.message}`);
    }
  }

  async function turnOff() {
    if (await save({ syncFolder: null })) await refresh();
  }

  async function saveName() {
    const clean = name.replace(/\s+/g, ' ').trim();
    if (clean === settings.deviceName) return;
    if (!clean) {
      setName(settings.deviceName ?? '');
      return;
    }
    if (await save({ deviceName: clean })) await refresh();
  }

  return (
    <section aria-labelledby="s-sincronizacion" className="settings-section">
      <h2 id="s-sincronizacion" className="eyebrow settings-title">
        Sincronización
      </h2>
      <div className="setting-row">
        <div className="setting-label">
          <span className="strong" id={ids.folder}>
            Carpeta compartida
          </span>
          <span className="setting-help" title={folder ?? undefined}>
            {folder ? friendlyFolder(folder) : 'Ninguna: la sincronización está apagada'}
          </span>
          <span className="setting-help">
            Elige una carpeta que también vean tus otros dispositivos, como una de OneDrive. Se pasan tus mundos, marcadores y estructuras
            revisadas. Las fotos del mapa, los ajustes y los respaldos se quedan en cada dispositivo.
          </span>
        </div>
        <div className="sync-buttons">
          {!folder && suggested && (
            <button type="button" className="btn btn-primary" onClick={() => chooseFolder(suggested)} title={suggested}>
              Usar OneDrive
            </button>
          )}
          <button type="button" className="btn" onClick={pickFolder} aria-describedby={ids.folder}>
            {folder ? 'Cambiar…' : 'Elegir carpeta…'}
          </button>
          {folder && (
            <button type="button" className="btn" onClick={turnOff} aria-describedby={ids.folder}>
              Apagar
            </button>
          )}
        </div>
      </div>
      <div className="setting-row">
        <div className="setting-label">
          <label htmlFor={ids.name} className="strong">
            Nombre de este dispositivo
          </label>
          <span className="setting-help" id={ids.nameHelp}>
            Así lo ven tus otros dispositivos.
          </span>
        </div>
        <input
          id={ids.name}
          className="input sync-name"
          value={name}
          maxLength={NAME_MAX}
          aria-describedby={ids.nameHelp}
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
          onBlur={saveName}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') setName(settings.deviceName ?? '');
          }}
        />
      </div>
      {folder && (
        <div className="setting-row">
          <div className="setting-label">
            <span className="strong" id={ids.state}>
              Estado
            </span>
            <span className="setting-help update-result" data-tone={summary.tone} role="status">
              {summary.text}
            </span>
            {summary.problems.map((text) => (
              <span key={text} className="setting-help warn-text">
                {text}
              </span>
            ))}
          </div>
          <button type="button" className="btn" onClick={syncNow} disabled={syncing} aria-describedby={ids.state}>
            {syncing ? 'Sincronizando…' : 'Sincronizar ahora'}
          </button>
        </div>
      )}
    </section>
  );
}
