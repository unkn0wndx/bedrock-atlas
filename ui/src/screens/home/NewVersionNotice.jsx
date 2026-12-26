// El aviso de Inicio en Android cuando hay una versión nueva (ADR 0035). Con «Ahora no» no vuelve a salir
// hasta la versión siguiente; en Ajustes se sigue viendo.

import { useState } from 'react';
import { DownloadLink, ReleaseLink, installHelp } from '../../components/ReleaseLinks.jsx';
import { useUpdateStatus } from '../../components/update-status.js';
import { readStorage, writeStorage } from '../map/storage.js';
import { t } from '../../../../core/i18n/index.mjs';

const SEEN_KEY = 'atlas.version-seen';

export default function NewVersionNotice() {
  const { status } = useUpdateStatus();
  const [seen, setSeen] = useState(() => readStorage(SEEN_KEY));
  if (status?.state !== 'published' || status.version === seen) return null;
  const { version } = status;

  function later() {
    writeStorage(SEEN_KEY, version);
    setSeen(version);
  }

  return (
    <aside className="data-care" aria-labelledby="version-title">
      <span id="version-title" className="strong">
        {t('Hay una versión nueva: {version}', { version })}
      </span>
      <span className="small muted">{installHelp()}</span>
      <span className="notice-actions">
        <DownloadLink version={version} className="btn-sm" />
        <button type="button" className="btn btn-sm" onClick={later}>
          {t('Ahora no')}
        </button>
        <ReleaseLink version={version} />
      </span>
    </aside>
  );
}
