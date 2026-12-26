// Compartir un mapa con un enlace (ADR 0032): dice qué lleva antes de copiarlo, porque con la semilla se
// puede ver todo el mundo. Se arma aquí mismo: no se manda nada a ningún lado.

import { useEffect, useId, useRef, useState } from 'react';
import { copyText } from '../../components/clipboard.js';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { DIM_LABELS, isKnownType, typeInfo } from '../../map/structure-types.mjs';
import { isTouch } from '../map/is-touch.js';
import { shareLink } from '../../../../core/share/link.mjs';
import { t } from '../../../../core/i18n/index.mjs';

/** "Aldea · X 120 · Z -48 (Superficie)" */
export function sharedPlaceText(place) {
  const where = `X ${place.x} · Z ${place.z} (${DIM_LABELS()[place.dim]})`;
  const name = place.type && isKnownType(place.type) ? typeInfo(place.type).label : place.name;
  return name ? `${name} · ${where}` : where;
}

/**
 * @param {{
 *   share: { world: import('../../../../core/api/contract.mjs').World, place: { dim: string, x: number, z: number, type?: string|null, name?: string|null }|null }|null,
 *   onClose: () => void,
 * }} props  share: abierto si hay algo que compartir
 */
export default function ShareDialog({ share, onClose }) {
  return (
    <Modal
      open={!!share}
      onClose={onClose}
      showClose
      title={share?.place ? t('Compartir este lugar') : t('Compartir el mapa')}
      lead={t('Quien abra el enlace ve este mapa en su navegador, sin instalar nada.')}
      initialFocus=".btn-primary"
    >
      {share && <ShareBody {...share} />}
    </Modal>
  );
}

function ShareBody({ world, place }) {
  const id = useId();
  const link = shareLink(world, place);
  const [said, setSaid] = useState(/** @type {'copied'|'failed'|null} */ (null));
  const field = useRef(/** @type {HTMLInputElement|null} */ (null));
  // El menú de compartir del teléfono, si el navegador lo tiene.
  const canShare = isTouch() && typeof navigator.share === 'function';

  useEffect(() => {
    if (said !== 'copied') return undefined;
    const timer = setTimeout(() => setSaid(null), 4000);
    return () => clearTimeout(timer);
  }, [said]);

  async function copy() {
    const ok = await copyText(link);
    setSaid(ok ? 'copied' : 'failed');
    if (!ok) field.current?.select();
  }

  async function openShareMenu() {
    try {
      await navigator.share({ url: link });
    } catch (error) {
      if (error?.name !== 'AbortError') copy(); // cerrar el menú no es un error
    }
  }

  return (
    <>
      <dl className="share-facts">
        <div>
          <dt>{t('Semilla')}</dt>
          <dd className="input-mono">{world.seed}</dd>
        </div>
        <div>
          <dt>{t('Generación del mapa')}</dt>
          <dd>{world.genVersion}</dd>
        </div>
        {place && (
          <div>
            <dt>{t('Lugar')}</dt>
            <dd>{sharedPlaceText(place)}</dd>
          </div>
        )}
      </dl>
      <div className="field">
        <label htmlFor={id} className="field-label">
          {t('Enlace')}
        </label>
        <input ref={field} id={id} className="input input-mono" type="text" readOnly value={link} onFocus={(e) => e.target.select()} />
      </div>
      <div className="notice notice-warn">
        <Icon name="warning" color="var(--warn)" className="notice-icon" />
        <span>
          {place
            ? t('Con la semilla se puede ver todo el mapa de tu mundo, no solo este lugar. El enlace no lleva tus demás marcadores ni lo que revisaste.')
            : t('Con la semilla se puede ver todo el mapa de tu mundo. El enlace no lleva tus marcadores ni lo que revisaste.')}
        </span>
      </div>
      <p className="muted" role="status">
        {said === 'copied' ? t('Enlace copiado.') : said === 'failed' ? t('No se pudo copiar. El enlace quedó seleccionado: cópialo tú.') : ''}
      </p>
      <div className="modal-actions">
        <button type="button" className={canShare ? 'btn btn-outline' : 'btn btn-primary'} onClick={copy}>
          <Icon name={said === 'copied' ? 'check' : 'copy'} size={16} />
          {said === 'copied' ? t('Copiado') : t('Copiar enlace')}
        </button>
        {canShare && (
          <button type="button" className="btn btn-primary" onClick={openShareMenu}>
            <Icon name="export" size={16} />
            {t('Compartir…')}
          </button>
        )}
      </div>
    </>
  );
}
