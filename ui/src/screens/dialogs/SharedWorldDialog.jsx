// Se abrió un enlace compartido en la versión web (ADR 0032) y ese mapa no está en tus mundos: dice qué
// trae y, si quieres, lo agrega. No se agrega solo: el enlace lo hizo otra persona. También agrega la que
// encontró «Buscar una semilla» (screens/seeds/SeedFinder.jsx).

import { useEffect, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { loadGenVersions } from '../../api/generations.js';
import { parseWorldName } from '../../api/validate.js';
import Modal from '../../components/Modal.jsx';
import { sharedPlaceText } from './ShareDialog.jsx';
import { PlatformField, TextField } from './WorldFields.jsx';
import { readLastPlatform, saveLastPlatform } from './world-form.js';
import { t } from '../../../../core/i18n/index.mjs';

/**
 * @param {{
 *   shared: import('../../../../core/share/link.mjs').SharedMap|'broken'|null,
 *   worlds: import('../../../../core/api/contract.mjs').World[],
 *   found?: boolean,        la encontró el buscador de semillas, no llegó en un enlace
 *   onClose: () => void,
 *   onAdded: (world: import('../../../../core/api/contract.mjs').World) => Promise<void>|void,
 * }} props
 */
export default function SharedWorldDialog({ shared, worlds, found = false, onClose, onAdded }) {
  const [busy, setBusy] = useState(false);
  const broken = shared === 'broken';
  const title = found ? t('Agregar esta semilla') : t('Te compartieron un mapa');
  const lead = found
    ? t('Se agrega a Mis mundos para que veas todo su mapa. En el juego, crea un mundo con esta semilla y saldrá igual.')
    : t('Se agrega a tus mundos para que lo veas y anotes lo que quieras. Nadie más ve lo que anotes.');
  return (
    <Modal
      open={!!shared}
      onClose={onClose}
      busy={busy}
      showClose
      title={broken ? t('Este enlace no está completo') : title}
      lead={broken ? t('Le falta la semilla o la versión, o llegó cortado. Pide que te lo manden otra vez y cópialo entero.') : lead}
      initialFocus={broken ? '.btn' : '.btn-primary'}
    >
      {broken ? (
        <div className="modal-actions">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            {t('Entendido')}
          </button>
        </div>
      ) : (
        shared && <SharedForm shared={shared} firstName={found ? t('Mundo nuevo') : t('Mundo compartido')} worlds={worlds} onClose={onClose} onAdded={onAdded} busy={busy} setBusy={setBusy} />
      )}
    </Modal>
  );
}

function SharedForm({ shared, firstName, worlds, onClose, onAdded, busy, setBusy }) {
  const [name, setName] = useState(firstName);
  const [platform, setPlatform] = useState(() => readLastPlatform() ?? 'mobile');
  const [nameError, setNameError] = useState(undefined);
  const [error, setError] = useState(null);
  const [known, setKnown] = useState(/** @type {string[]|null} */ (null));
  useEffect(() => {
    let alive = true;
    loadGenVersions().then((list) => alive && setKnown(list), () => {}); // sin la lista, lo dice el servicio al agregar
    return () => {
      alive = false;
    };
  }, []);

  const tooNew = known !== null && !known.includes(shared.genVersion);
  const other = worlds.find((w) => w.seed === shared.seed && !w.isCustomMap);

  async function submit(event) {
    event.preventDefault();
    if (busy || tooNew) return;
    const read = parseWorldName(name);
    setNameError(read.ok ? undefined : read.error);
    if (!read.ok) return;
    setBusy(true);
    setError(null);
    try {
      const world = await atlas.worlds.add({ name: read.name, seed: shared.seed, platform, gameVersion: shared.gameVersion, genVersion: shared.genVersion });
      saveLastPlatform(platform);
      await onAdded(world);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="modal-form" onSubmit={submit} noValidate>
      <dl className="share-facts">
        <div>
          <dt>{t('Semilla')}</dt>
          <dd className="input-mono">{shared.seed}</dd>
        </div>
        <div>
          <dt>{t('Generación del mapa')}</dt>
          <dd>{shared.genVersion}</dd>
        </div>
        {shared.place && (
          <div>
            <dt>{t('Lugar')}</dt>
            <dd>{sharedPlaceText(shared.place)}</dd>
          </div>
        )}
      </dl>
      {tooNew ? (
        <div className="notice notice-error" role="alert">
          <span>{t('Este mapa usa la generación {genVersion}, que esta versión de la app todavía no conoce. Actualiza la app y abre el enlace otra vez.', { genVersion: shared.genVersion })}</span>
        </div>
      ) : (
        <>
          {other && (
            <p className="muted">{t('Ya tienes «{name}» con esta semilla, pero con la generación {genVersion}: este se agrega aparte.', { name: other.name, genVersion: other.genVersion })}</p>
          )}
          <TextField
            label={t('Nombre del mundo')}
            value={name}
            onChange={(value) => {
              setName(value);
              setNameError(undefined);
            }}
            error={nameError}
            maxLength={120}
            disabled={busy}
          />
          <PlatformField value={platform} onChange={setPlatform} disabled={busy} />
        </>
      )}
      {error && (
        <div className="notice notice-error" role="alert">
          <span>{t('No se pudo agregar el mundo: {error}', { error })}</span>
        </div>
      )}
      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
          {tooNew ? t('Cerrar') : t('Ahora no')}
        </button>
        {!tooNew && (
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? t('Agregando…') : t('Agregar y ver el mapa')}
          </button>
        )}
      </div>
    </form>
  );
}
