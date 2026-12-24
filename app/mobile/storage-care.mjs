// Le pide al sistema que no borre los datos de la app si al teléfono le falta espacio
// (navigator.storage.persist()) y recuerda qué contestó. Es solo una promesa del sistema: no protege
// de desinstalar la app ni de perder el teléfono. Lo que sí cuida los datos es la sincronización.
//
// El sistema decide según cuánto se usa la app: se pide al abrir y, si dijo que no, otra vez cuando
// el usuario ya guardó algo. Sin DOM: se prueba con Node.

/** Cuánto se espera la respuesta (ms): hay navegadores que le preguntan al usuario, y la app no puede esperar a eso. */
const ANSWER_MS = 1_000;

/**
 * @param {{ persist?: () => Promise<boolean>, persisted?: () => Promise<boolean> }|undefined} storage  navigator.storage
 * @param {{ log?: (message: string) => void, answerMs?: number }} [options]
 */
export function createStorageCare(storage, { log = (message) => console.info(message), answerMs = ANSWER_MS } = {}) {
  /** true: prometió no borrarlos; false: no lo prometió; null: no se sabe. */
  let answer = /** @type {boolean|null} */ (null);
  let asking = Promise.resolve();
  let askedWithData = false;

  async function request() {
    try {
      if (typeof storage?.persist !== 'function') answer = null;
      else answer = (await storage.persisted?.()) === true || (await storage.persist()) === true;
    } catch {
      answer = null;
    }
    log(`[atlas] Protección de los datos si falta espacio: ${answer === null ? 'no se sabe' : answer ? 'concedida' : 'no concedida'}`); // i18n: no se ve
  }

  const ask = () => (asking = asking.then(request));

  return {
    /** Al abrir la app. */
    ask,
    /** El usuario guardó algo: si el sistema no lo había concedido, se pide otra vez. Una vez por sesión. */
    onSaved() {
      if (askedWithData || answer === true) return;
      askedWithData = true;
      ask();
    },
    /** La última respuesta, sin hacer esperar a quien la pide. */
    async status() {
      let timer;
      await Promise.race([asking, new Promise((resolve) => (timer = setTimeout(resolve, answerMs)))]);
      clearTimeout(timer);
      return answer;
    },
  };
}
