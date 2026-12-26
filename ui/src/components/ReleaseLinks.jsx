// En Android, los enlaces de una versión nueva: su APK y su página en GitHub (ADR 0035). Se abren en el
// navegador del teléfono.

import { apkUrl, releasePage } from '../../../core/api/releases.mjs';
import { t } from '../../../core/i18n/index.mjs';

/** Qué hacer con lo que se descarga. */
export const installHelp = () => t('Se descarga en tu navegador. Al terminar, abre el archivo e instálalo encima, sin desinstalar la app: tus datos se quedan.');

/** @param {{ version: string, className?: string }} props */
export function DownloadLink({ version, className = '' }) {
  return (
    <a className={`btn btn-primary ${className}`} href={apkUrl(version)} target="_blank" rel="noreferrer">
      {t('Descargar')}
    </a>
  );
}

/** @param {{ version: string }} props */
export function ReleaseLink({ version }) {
  return (
    <a className="btn-link" href={releasePage(version)} target="_blank" rel="noreferrer">
      {t('Ver la versión nueva')}
    </a>
  );
}
