// Cómo instalar la versión web, según el dispositivo (ADR 0028).

import { t } from '../../../core/i18n/index.mjs';

/** ¿Es un iPhone o un iPad? El iPad dice que es una Mac, pero tiene pantalla táctil. */
export function isAppleMobile({ userAgent = '', maxTouchPoints = 0 } = globalThis.navigator ?? {}) {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

/** Los pasos para instalarla. */
export const installSteps = (apple = isAppleMobile()) =>
  apple
    ? t('En Safari, abre el menú Compartir y elige «Agregar a pantalla de inicio». Después, ábrela siempre desde su ícono.')
    : t('En el menú del navegador, elige «Instalar» o «Agregar a pantalla de inicio».');

/** Por qué conviene. En el iPhone, la app instalada no ve lo que se guardó en Safari. */
export const installReason = (apple = isAppleMobile()) =>
  apple
    ? t('Safari puede borrar lo que guardan las páginas que no abres en varios días; una app en tu pantalla de inicio está más segura. Empieza vacía: lo que ya anotaste aquí, pásalo con un archivo.')
    : t('Abre como una app, también sin internet, y es más difícil que el navegador borre lo que guardas.');
