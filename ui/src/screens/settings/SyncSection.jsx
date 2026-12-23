// Ajustes → Sincronización: conectar con Google (ADR 0019) o elegir una carpeta compartida de
// cualquier nube (ADR 0009), el nombre de este dispositivo, "Sincronizar ahora" y cómo va cada
// dispositivo. No hay servidores propios: cada dispositivo deja su archivo ahí y lee los de los demás.
// Se usa Google o la carpeta, no las dos.
//
// En el teléfono (sin `folderPaths`) la carpeta se elige con el selector de Android, que no
// sugiere ninguna ni muestra rutas: los textos guían para elegir la misma carpeta de la PC.

import { useEffect, useId, useRef, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { useCapabilities } from '../../api/capabilities.js';
import { friendlyFolder } from '../../components/format.js';
import { describeSync, useSyncStatus } from '../../components/sync-status.js';
import { isGooglePlace } from '../../../../core/sync/google-drive.mjs';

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
  const caps = useCapabilities();
  const phone = !caps.folderPaths;
  const [name, setName] = useState(settings.deviceName ?? '');
  const [now, setNow] = useState(() => new Date());
  const [connecting, setConnecting] = useState(false);
  const attempt = useRef(0);
  const ids = { google: useId(), folder: useId(), name: useId(), nameHelp: useId(), state: useId() };
  const folder = settings.syncFolder ?? null;
  const google = isGooglePlace(folder);
  const suggested = phone ? null : (status?.suggestedFolder ?? null);
  const folderText = folder ? (status?.folder === folder && status?.folderLabel) || (phone ? 'Carpeta elegida' : friendlyFolder(folder)) : null;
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

  // En la PC el permiso se da en el navegador: si se cerró, se puede abrir otra vez sin esperar, y
  // solo cuenta el último intento.
  async function connectGoogle() {
    const mine = ++attempt.current;
    setConnecting(true);
    try {
      await chooseFolder(await atlas.sync.connectGoogle());
    } catch (err) {
      onError(err.message);
    } finally {
      if (mine === attempt.current) setConnecting(false);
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
      {/* Sin elegir dónde no hay «Sincronizar ahora»: lo que se señala es dónde elegirlo. */}
      {(caps.googleDrive || google) && (
        <div className="setting-row" data-spot={folder ? 'syncFolder' : 'syncFolder sync-now'}>
          <div className="setting-label">
            <span className="strong" id={ids.google}>
              Google Drive
            </span>
            {google ? (
              <span className="setting-help">
                Conectado. Tus mundos, marcadores y estructuras revisadas se guardan en una carpeta oculta de tu Google Drive. «Desconectar» solo
                apaga la sincronización aquí: no borra nada.
              </span>
            ) : (
              <span className="setting-help">
                Lo más fácil: conecta la misma cuenta de Google en cada dispositivo. La app solo puede ver su propia carpeta, no el resto de tu Drive.
              </span>
            )}
            {connecting && !phone && (
              <span className="setting-help" role="status">
                Sigue en tu navegador: elige tu cuenta y acepta. Si cerraste la página, ábrela otra vez.
              </span>
            )}
          </div>
          <div className="sync-buttons">
            {google ? (
              <button type="button" className="btn" onClick={turnOff} aria-describedby={ids.google}>
                Desconectar
              </button>
            ) : (
              <button type="button" className={folder ? 'btn' : 'btn btn-primary'} onClick={connectGoogle} disabled={connecting && phone} aria-describedby={ids.google}>
                {!connecting ? 'Conectar con Google' : phone ? 'Conectando…' : 'Abrir otra vez'}
              </button>
            )}
          </div>
        </div>
      )}
      {!google && (
        <div className="setting-row" data-spot={caps.googleDrive ? undefined : folder ? 'syncFolder' : 'syncFolder sync-now'}>
          <div className="setting-label">
            <span className="strong" id={ids.folder}>
              {caps.googleDrive ? 'O una carpeta compartida' : 'Carpeta compartida'}
            </span>
            <span className="setting-help" title={folder && !phone ? folder : undefined}>
              {folderText ?? (caps.googleDrive ? 'Ninguna' : 'Ninguna: la sincronización está apagada')}
            </span>
            {phone ? <PhoneFolderHelp /> : <DesktopFolderHelp canUseOneDrive={Boolean(suggested) && !folder} />}
          </div>
          <div className="sync-buttons">
            {!folder && suggested && (
              <button type="button" className={caps.googleDrive ? 'btn' : 'btn btn-primary'} onClick={() => chooseFolder(suggested)} title={suggested}>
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
      )}
      <div className="setting-row" data-spot="deviceName">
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
        <div className="setting-row" data-spot="sync-now">
          <div className="setting-label">
            <span className="strong" id={ids.state}>
              Estado
            </span>
            <span className="setting-help update-result" data-tone={summary.tone} role="status">
              {summary.text}
            </span>
            {summary.devices.length > 0 && (
              <ul className="setting-help sync-devices" aria-label="Otros dispositivos">
                {summary.devices.map((d) => (
                  <li key={d.id} className={d.warn ? 'warn-text' : undefined}>
                    {d.text}
                  </li>
                ))}
              </ul>
            )}
            {summary.joined.length > 0 && (
              <ul className="setting-help sync-devices" aria-label="Mundos que se juntaron">
                {summary.joined.map((text, i) => (
                  <li key={i}>
                    {text}
                    {caps.backups && ' En Respaldos hay una copia de antes.'}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button type="button" className="btn" onClick={syncNow} disabled={syncing} aria-describedby={ids.state}>
            {syncing ? 'Sincronizando…' : 'Sincronizar ahora'}
          </button>
        </div>
      )}
    </section>
  );
}

/** En la PC: qué carpeta sirve y cómo usar la misma en los otros dispositivos, con OneDrive o Google Drive. */
function DesktopFolderHelp({ canUseOneDrive }) {
  return (
    <>
      <span className="setting-help">
        Elige una carpeta de tu nube que también vean tus otros dispositivos, como una de Google Drive u OneDrive. Se pasan tus mundos, marcadores
        y estructuras revisadas. Las fotos del mapa, los ajustes y los respaldos se quedan en cada dispositivo.
      </span>
      <details className="sync-help">
        <summary className="setting-help">¿Cómo lo configuro?</summary>
        <ol className="setting-help sync-help-steps">
          <li>
            <strong>Con Google Drive:</strong> instala Google Drive para escritorio y entra con tu cuenta. Toca «Elegir carpeta…», abre la unidad
            Google Drive › Mi unidad, crea una carpeta (por ejemplo Bedrock Atlas) y elígela.
          </li>
          <li>
            <strong>Con OneDrive:</strong>{' '}
            {canUseOneDrive
              ? 'toca «Usar OneDrive». La carpeta es Bedrock Atlas › Sincronización.'
              : 'toca «Elegir carpeta…» y elige o crea una carpeta dentro de la de OneDrive.'}
          </li>
          <li>
            En tu teléfono u otra PC, entra a la nube con la misma cuenta y elige <strong>esa misma carpeta</strong> en Ajustes › Sincronización.
            Aquí abajo debe aparecer el otro dispositivo.
          </li>
        </ol>
      </details>
    </>
  );
}

/** En el teléfono: qué carpeta elegir y qué hacer si la nube no aparece en el selector. */
function PhoneFolderHelp() {
  return (
    <>
      <span className="setting-help">
        Elige la misma carpeta de tu nube (Google Drive, OneDrive u otra) que elegiste en la app de la PC. Se pasan tus mundos, marcadores y
        estructuras revisadas. Las fotos del mapa y los ajustes se quedan en cada dispositivo.
      </span>
      <details className="sync-help">
        <summary className="setting-help">¿Cómo la encuentro?</summary>
        <ol className="setting-help sync-help-steps">
          <li>
            Con la app de tu nube instalada y la misma cuenta que en la PC: toca «Elegir carpeta…», abre el menú (☰) del selector y elige{' '}
            <strong>Drive</strong> u <strong>OneDrive</strong>. Entra a la carpeta que elegiste en la PC y toca «Usar esta carpeta» y luego
            «Permitir».
          </li>
          <li>
            Con Google Drive, en la PC hace falta Google Drive para escritorio y que la carpeta esté dentro de <strong>Mi unidad</strong>.
          </li>
          <li>
            Si tu nube no aparece en el menú o no deja usar la carpeta: instala una app como FolderSync o Autosync y haz que copie esa carpeta a una
            del teléfono (por ejemplo Documentos › Bedrock Atlas) en los dos sentidos. Luego elige aquí esa carpeta del teléfono.
          </li>
        </ol>
      </details>
    </>
  );
}
