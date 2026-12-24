// Los archivos .atlas.json en la web (ADR 0028). El navegador no da rutas: la ventana guarda en memoria el
// archivo que se eligió o el que se acaba de armar, y a los demás les da un nombre para pedirlo. Así el
// contrato (dialog.*, worlds.export, worlds.import) es el mismo que en la PC, con un nombre en lugar de
// una ruta.
//
// Entregar un archivo es un paso aparte (dialog.deliverFile) porque el menú de compartir del iPhone solo
// se abre al tocar un botón, no después de esperar a que se arme.

import { t } from '../../core/i18n/index.mjs';

const TYPE = 'application/json';
/** Cuánto se deja vivo el enlace de la descarga (ms): el navegador lo lee después del clic. */
const LINK_MS = 60_000;

/**
 * @param {{
 *   document: Document,
 *   navigator: { canShare?: (data: any) => boolean, share?: (data: any) => Promise<void> },
 *   touch?: () => boolean,
 *   links?: { createObjectURL: (file: Blob) => string, revokeObjectURL: (url: string) => void },
 *   setTimer?: typeof setTimeout,
 * }} browser  touch: ¿es una pantalla táctil? Ahí se usa el menú de compartir, que deja guardar en Archivos;
 *   en una computadora, una descarga normal.
 */
export function createWebFiles({ document, navigator, touch = () => false, links = URL, setTimer = setTimeout }) {
  /** Solo el último: pueden pesar varios MB. @type {{ name: string, file: File }|null} */
  let picked = null;
  /** @type {{ name: string, file: File }|null} */
  let ready = null;
  let count = 0;
  /** El selector abierto, o el último si el navegador no avisó que se canceló. @type {HTMLInputElement|null} */
  let input = null;

  /** Abre el selector del sistema. Hay que llamarla al tocar un botón. */
  function openFile() {
    return new Promise((resolve) => {
      input?.remove();
      input = document.createElement('input');
      input.type = 'file';
      input.hidden = true;
      input.accept = `.json,${TYPE}`;
      input.addEventListener('change', () => {
        const file = input.files?.[0];
        input.remove();
        if (!file) return resolve(null);
        picked = { name: `${++count}/${file.name}`, file };
        resolve(picked.name);
      });
      input.addEventListener('cancel', () => {
        input.remove();
        resolve(null);
      });
      // Dentro de la página: Safari puede olvidar uno suelto antes de que se elija el archivo.
      document.body.append(input);
      input.click();
    });
  }

  function download(file) {
    const url = links.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    setTimer(() => links.revokeObjectURL(url), LINK_MS);
    return 'downloaded';
  }

  async function deliverFile(name) {
    if (!ready || ready.name !== name) throw new Error(t('Ese archivo ya no está listo. Vuelve a exportar el mundo.'));
    const { file } = ready;
    if (touch() && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return 'shared';
      } catch (error) {
        if (error?.name === 'AbortError') return null; // cerró el menú
      }
    }
    return download(file);
  }

  return {
    /** Lo que atiende la ventana (createWorkerAtlas de app/mobile/bridge.mjs). */
    own: {
      'dialog.openFile': openFile,
      'dialog.saveFile': async ({ defaultName } = {}) => defaultName || 'bedrock-atlas.atlas.json',
      'dialog.deliverFile': deliverFile,
    },
    /** Lo que le pide el Worker (platform/mobile/host.mjs). */
    host: {
      async readFile(name) {
        if (!picked || picked.name !== name) throw new Error(t('No se encontró el archivo. Elígelo otra vez.'));
        try {
          return new Uint8Array(await picked.file.arrayBuffer());
        } catch (error) {
          throw new Error(t('No se pudo leer el archivo: {message}', { message: error.message }), { cause: error });
        }
      },
      async saveFile(name, text) {
        ready = { name, file: new File([text], name, { type: TYPE }) };
        return ready.file.size;
      },
    },
  };
}
