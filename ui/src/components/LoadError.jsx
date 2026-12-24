// La app no pudo abrir los datos. En la web, si ya se descargó otra versión, también se ofrece: puede traer el
// arreglo, o ser la que abrió los datos la última vez (ADR 0028).

import { useState } from 'react';
import { useUpdateStatus } from './update-status.js';
import { t } from '../../../core/i18n/index.mjs';

/** Los datos los tiene otra pestaña (platform/web/storage.mjs): instalar aquí la recargaría a medio anotar. */
const OTHER_TAB = 'OTHER_TAB';

function ReadyVersion() {
  const { status, install } = useUpdateStatus();
  const [tried, setTried] = useState(false);
  if (tried && status?.state === 'error') return <p className="muted">{status.error}</p>;
  if (status?.state !== 'ready') return null;
  return (
    <>
      <p className="muted">{t('Hay una versión nueva lista, y quizá con ella abran. Instalarla no borra nada.')}</p>
      <button
        type="button"
        className="btn btn-primary"
        disabled={!!status.installing}
        onClick={() => {
          setTried(true);
          install();
        }}
      >
        {status.installing ? t('Abriendo…') : t('Reiniciar e instalar')}
      </button>
    </>
  );
}

/** @param {{ error: Error & { code?: string }, onRetry: () => void }} props */
export default function LoadError({ error, onRetry }) {
  const web = document.documentElement.dataset.platform === 'web'; // app.info() tampoco contesta
  return (
    <div className="app-message" role="alert">
      <p className="strong">{t('No se pudieron abrir tus datos.')}</p>
      <p className="muted">{error.message}</p>
      <button type="button" className="btn" onClick={onRetry}>
        {t('Reintentar')}
      </button>
      {web && error.code !== OTHER_TAB && <ReadyVersion />}
    </div>
  );
}
