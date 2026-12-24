// Los avisos de Inicio en la versión web (ADR 0028), de a uno y primero el de los datos: ya hay bastante
// anotado sin una copia fuera del navegador, hay una versión nueva, o conviene instalarla.

import { useEffect, useMemo, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { installReason, installSteps } from '../../components/install-hint.js';
import { usePhoneLayout } from '../../components/phone.js';
import { useUpdateStatus } from '../../components/update-status.js';
import { useWorldExport } from '../dialogs/ExportWorldDialog.jsx';
import { readStorage, writeStorage } from '../map/storage.js';
import { copyNoteOf, needsWorldCopy, saveCopyNote } from './world-copies.js';
import { t } from '../../../../core/i18n/index.mjs';

const INSTALL_KEY = 'atlas.install-seen';

function Notice({ id, title, text, children }) {
  return (
    <aside className="data-care" aria-labelledby={id}>
      <span id={id} className="strong">
        {title}
      </span>
      {text.map((line) => (
        <span key={line} className="small muted">
          {line}
        </span>
      ))}
      <span className="notice-actions">{children}</span>
    </aside>
  );
}

/** ¿Falta instalarla, y todavía no contestó? */
function useInstallOffer() {
  const [offer, setOffer] = useState(false);
  useEffect(() => {
    if (readStorage(INSTALL_KEY) !== null) return undefined;
    let alive = true;
    atlas.app
      .info()
      .then((info) => alive && setOffer(info.installed === false))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return {
    offer,
    dismiss() {
      writeStorage(INSTALL_KEY, '1');
      setOffer(false);
    },
  };
}

/** También sale sin mundos: en el iPhone conviene instalarla antes de anotar algo. */
export function InstallNotice({ onClose }) {
  return (
    <Notice id="install-title" title={t('Agrégala a tu pantalla de inicio')} text={[installReason(), installSteps()]}>
      <button type="button" className="btn btn-sm" onClick={onClose}>
        {t('Entendido')}
      </button>
    </Notice>
  );
}

export function FirstInstallNotice() {
  const { offer, dismiss } = useInstallOffer();
  return offer && <InstallNotice onClose={dismiss} />;
}

/**
 * @param {{
 *   world: import('../../../../core/api/contract.mjs').World,
 *   notes: { marks: any[], markers: any[], ready: boolean },
 * }} props
 */
export default function WebNotices({ world, notes }) {
  const { status, install } = useUpdateStatus();
  const phone = usePhoneLayout();
  const { offer, dismiss } = useInstallOffer();
  const [note, setNote] = useState(() => copyNoteOf(world.id));
  const exporter = useWorldExport({ onDelivered: () => setNote(copyNoteOf(world.id)) });

  function later() {
    saveCopyNote(world.id, { snoozedAt: new Date().toISOString() });
    setNote(copyNoteOf(world.id));
  }

  const wantsCopy = useMemo(() => needsWorldCopy({ ...notes, note }), [notes, note]);

  let notice = null;
  if (!notes.ready) {
    // Todavía no se sabe si el de la copia va primero: así no sale otro y se cambia enseguida.
  } else if (wantsCopy) {
    notice = (
      <Notice
        id="copy-title"
        title={note.copied ? t('Hay cambios sin copia') : t('Guarda una copia de este mundo')}
        text={[t('Lo que anotas solo está en este navegador. Guarda un archivo en otro lado, como Archivos o tu correo: si algo se borra, lo traes con «Importar mundo».')]}
      >
        <button type="button" className="btn btn-sm" onClick={() => exporter.exportWorld(world)} disabled={!!exporter.exportingId}>
          {exporter.exportingId ? t('Exportando…') : t('Guardar una copia')}
        </button>
        <button type="button" className="btn btn-sm" onClick={later}>
          {t('Ahora no')}
        </button>
      </Notice>
    );
  } else if (status?.state === 'ready' && phone) {
    // En una pantalla ancha ya lo dice la barra lateral.
    notice = (
      <Notice
        id="update-title"
        title={t('Actualización lista')}
        text={[t('Se pone sola la próxima vez que abras la app, o ahora si quieres. Lo que anotaste no cambia.')]}
      >
        <button type="button" className="btn btn-sm" onClick={install} disabled={!!status.installing}>
          {status.installing ? t('Abriendo…') : t('Reiniciar e instalar')}
        </button>
      </Notice>
    );
  } else if (offer) {
    notice = <InstallNotice onClose={dismiss} />;
  }

  return (
    <>
      {notice}
      {exporter.dialog}
    </>
  );
}
