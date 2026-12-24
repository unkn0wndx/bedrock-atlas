// Importar un mundo desde un archivo .atlas.json: elegir el archivo, ver lo que trae, decidir si
// se agrega como mundo nuevo o se une con uno que tenga la misma seed, e importarlo.
// El servicio hace un respaldo "pre-import" antes de cambiar nada y nunca borra marcas ni marcadores.

import { useId, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { useCapabilities } from '../../api/capabilities.js';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { PLATFORM_LABELS, formatWhen } from '../../components/format.js';
import WorldFileIcon from './WorldFileIcon.jsx';
import { WORLD_FILE_FILTERS, countsInWords, worldFileContents } from './world-file-text.js';
import { perLanguage, t } from '../../../../core/i18n/index.mjs';

/**
 * Todo el flujo de importar. El diálogo de la app aparece cuando ya se leyó el archivo.
 * @param {{
 *   worlds: import('../../../../core/api/contract.mjs').World[],
 *   onImported: (result: import('../../../../core/api/contract.mjs').WorldImport) => void,
 *   onOpenWorld: (id: string) => void,
 * }} options
 * @returns {{ importWorld: () => Promise<void>, opening: boolean, dialog: import('react').ReactNode }}
 */
export function useWorldImport({ worlds, onImported, onOpenWorld }) {
  const [opening, setOpening] = useState(false);
  const [state, setState] = useState(null); // { step: 'choose', path, preview } | { step: 'done', result } | { step: 'error', error }

  async function importWorld() {
    if (opening) return;
    setState(null);
    setOpening(true);
    try {
      const path = await atlas.dialog.openFile({ title: t('Importar mundo'), filters: WORLD_FILE_FILTERS() });
      if (!path) return; // canceló el diálogo del sistema
      const preview = await atlas.worlds.previewImport(path);
      setState({ step: 'choose', path, preview });
    } catch (err) {
      setState({ step: 'error', error: err.message });
    } finally {
      setOpening(false);
    }
  }

  const dialog = (
    <ImportWorldDialog
      state={state}
      worlds={worlds}
      onClose={() => setState(null)}
      onPickAnother={() => {
        setState(null);
        importWorld();
      }}
      onImported={(result) => {
        setState({ step: 'done', result });
        onImported?.(result);
      }}
      onOpenWorld={(id) => {
        setState(null);
        onOpenWorld?.(id);
      }}
    />
  );
  return { importWorld, opening, dialog };
}

const TITLES = perLanguage(() => ({ choose: t('Importar mundo'), error: t('No se pudo abrir el archivo') }));

function doneTitle({ mode, added, updated }) {
  if (mode === 'new') return t('Mundo importado');
  return countsInWords(added) || countsInWords(updated) ? t('Mundos unidos') : t('Ya estaba al día');
}

/**
 * @param {{
 *   state: { step: 'choose', path: string, preview: import('../../../../core/api/contract.mjs').WorldFilePreview }
 *     | { step: 'done', result: import('../../../../core/api/contract.mjs').WorldImport }
 *     | { step: 'error', error: string } | null,
 *   worlds: import('../../../../core/api/contract.mjs').World[],
 *   onClose: () => void,
 *   onPickAnother: () => void,
 *   onImported: (result: object) => void,
 *   onOpenWorld: (id: string) => void,
 * }} props
 */
export default function ImportWorldDialog({ state, worlds, onClose, onPickAnother, onImported, onOpenWorld }) {
  const [busy, setBusy] = useState(false);
  const step = state?.step;
  const title = step === 'done' ? doneTitle(state.result) : TITLES()[step] ?? '';
  const lead = step === 'choose' ? t('Revisa lo que trae el archivo y elige qué hacer con él.') : null;

  return (
    <Modal open={!!state} onClose={onClose} busy={busy} showClose title={title} lead={lead} initialFocus="input[type=radio]:checked, .btn-primary">
      {step === 'choose' && (
        <ChooseBody key={state.path} path={state.path} preview={state.preview} worlds={worlds} busy={busy} setBusy={setBusy} onClose={onClose} onImported={onImported} />
      )}
      {step === 'done' && <DoneBody result={state.result} onClose={onClose} onOpenWorld={onOpenWorld} />}
      {step === 'error' && <ErrorBody error={state.error} onClose={onClose} onPickAnother={onPickAnother} />}
    </Modal>
  );
}

function FileSummary({ preview }) {
  const { world, counts, exportedAt } = preview;
  return (
    <div className="backup-summary">
      <span className="backup-summary-icon">
        <WorldFileIcon name="file" size={22} />
      </span>
      <div className="backup-summary-text">
        <span className="strong">{world.name}</span>
        <span className="small muted">
          {t('{platform} · semilla {seed} · generación {genVersion}', { platform: PLATFORM_LABELS()[world.platform] ?? world.platform, seed: world.seed, genVersion: world.genVersion })}
        </span>
        <span className="small muted">
          {t('{contents} · exportado {when}', { contents: worldFileContents(counts), when: formatWhen(exportedAt) })}
        </span>
      </div>
    </div>
  );
}

function ChooseBody({ path, preview, worlds, busy, setBusy, onClose, onImported }) {
  const caps = useCapabilities();
  const groupName = useId();
  const sameSeed = preview.sameSeed ?? [];
  const [choice, setChoice] = useState(sameSeed.length ? `merge:${sameSeed[0].id}` : 'new');
  const [error, setError] = useState(null);
  const nameTaken = worlds.some((w) => w.name.trim().toLocaleLowerCase() === preview.world.name.trim().toLocaleLowerCase());
  const nameNote = nameTaken ? t('Como ya tienes uno que se llama «{name}», al nuevo le cambiamos un poco el nombre.', { name: preview.world.name }) : '';

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const options = choice === 'new' ? { mode: 'new' } : { mode: 'merge', targetWorldId: choice.slice('merge:'.length) };
      const result = await atlas.worlds.import(path, options);
      setBusy(false);
      onImported(result);
    } catch (err) {
      setBusy(false);
      setError(err.message);
    }
  }

  return (
    <>
      <FileSummary preview={preview} />

      {sameSeed.length > 0 ? (
        <fieldset className="choice-group" disabled={busy}>
          <legend className="strong">{t('¿Qué quieres hacer?')}</legend>
          {sameSeed.map((w) => {
            const world = worlds.find((x) => x.id === w.id);
            const genNote = world && world.genVersion !== preview.world.genVersion ? t('Tu mundo sigue con la generación {genVersion}.', { genVersion: world.genVersion }) : '';
            return (
              <Choice
                key={w.id}
                name={groupName}
                value={`merge:${w.id}`}
                checked={choice === `merge:${w.id}`}
                onChange={setChoice}
                title={t('Unir con «{name}»', { name: w.name })}
                help={`${t('Agrega lo que le falta. Si algo está en los dos, se queda lo que se cambió más recientemente. No cambia su nombre ni su mapa.')} ${genNote}`}
              />
            );
          })}
          <Choice
            name={groupName}
            value="new"
            checked={choice === 'new'}
            onChange={setChoice}
            title={t('Agregar como mundo nuevo')}
            help={`${t('Crea otro mundo con todo lo del archivo, aparte de los que ya tienes.')} ${nameNote}`}
          />
        </fieldset>
      ) : (
        <p className="muted">
          {t('Se agregará como un mundo nuevo, con todo lo que trae el archivo.')} {nameNote}
        </p>
      )}

      <div className="notice notice-ok">
        <Icon name="check" strokeWidth={2.2} color="var(--accent)" className="notice-icon" />
        <span>
          {caps.backups
            ? t('No se borra nada: lo que ya tienes se queda. Antes de importar guardamos un respaldo de todo, por si quieres volver.')
            : t('No se borra nada: lo que ya tienes se queda.')}
        </span>
      </div>

      {error && (
        <div className="notice notice-error" role="alert">
          <span>{error}</span>
        </div>
      )}

      <p className="visually-hidden" aria-live="polite">
        {busy ? (caps.backups ? t('Respaldando e importando.') : t('Importando…')) : ''}
      </p>

      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
          {t('Cancelar')}
        </button>
        <button type="button" className="btn btn-primary" onClick={confirm} disabled={busy}>
          {busy ? t('Importando…') : choice === 'new' ? t('Agregar mundo') : t('Unir mundos')}
        </button>
      </div>
    </>
  );
}

function Choice({ name, value, checked, onChange, title, help }) {
  const helpId = useId();
  return (
    <label className="choice">
      <input type="radio" name={name} value={value} checked={checked} onChange={() => onChange(value)} aria-describedby={helpId} />
      <span className="choice-text">
        <span className="strong">{title}</span>
        <span id={helpId} className="small muted">
          {help}
        </span>
      </span>
    </label>
  );
}

function DoneBody({ result, onClose, onOpenWorld }) {
  const { world, mode, added, updated } = result;
  const caps = useCapabilities();
  const addedText = countsInWords(added);
  const updatedText = countsInWords(updated);
  return (
    <>
      <div className="notice notice-ok" role="status">
        <Icon name="check" strokeWidth={2.2} color="var(--accent)" className="notice-icon" />
        <span>
          {mode === 'new'
            ? addedText
              ? t('Agregamos «{name}» a tus mundos con {contents}.', { name: world.name, contents: addedText })
              : t('Agregamos «{name}» a tus mundos.', { name: world.name })
            : addedText || updatedText
              ? t('Unimos el archivo con «{name}».', { name: world.name })
              : t('«{name}» ya tenía todo lo de este archivo: no hubo cambios.', { name: world.name })}
        </span>
      </div>

      {mode === 'merge' && (addedText || updatedText) && (
        <ul className="bullets">
          {addedText && <li>{t('Lo que se agregó: {contents}.', { contents: addedText })}</li>}
          {updatedText && <li>{t('Lo que se actualizó con la versión más reciente del archivo: {contents}.', { contents: updatedText })}</li>}
          <li>{t('No se borró nada.')}</li>
        </ul>
      )}

      {caps.backups && <p className="small muted">{t('Antes de importar guardamos un respaldo de todo. Lo encuentras en Respaldos como «Antes de importar».')}</p>}

      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={onClose}>
          {t('Cerrar')}
        </button>
        <button type="button" className="btn btn-primary" onClick={() => onOpenWorld(world.id)} autoFocus>
          {t('Abrir mapa')}
        </button>
      </div>
    </>
  );
}

function ErrorBody({ error, onClose, onPickAnother }) {
  return (
    <>
      <div className="notice notice-error" role="alert">
        <span>{error}</span>
      </div>
      <p className="muted">{t('No cambiamos nada. Elige un archivo .atlas.json exportado desde Bedrock Atlas.')}</p>
      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={onClose}>
          {t('Cerrar')}
        </button>
        <button type="button" className="btn btn-primary" onClick={onPickAnother}>
          {t('Elegir otro archivo')}
        </button>
      </div>
    </>
  );
}
