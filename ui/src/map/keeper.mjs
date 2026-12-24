// Algo caro de crear (los workers del motor y sus cachés) que varias pantallas usan por ratos: se
// crea con el primer uso y se guarda un tiempo después del último, para no hacerlo todo otra vez
// al volver.

/**
 * @template T
 * @param {{
 *   create: () => T,
 *   dispose: (value: T) => void,
 *   idleMs: number,                      cuánto se guarda sin que nadie lo use
 *   broken?: (value: T) => boolean,      true: ya no sirve; sin nadie usándolo, se crea otro
 *   setTimer?: (fn: () => void, ms: number) => any,
 *   clearTimer?: (id: any) => void,
 * }} options
 */
export function createKeeper({ create, dispose, idleMs, broken = () => false, setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (id) => clearTimeout(id) }) {
  /** @type {{ value: T }|null} */
  let kept = null;
  let users = 0;
  let timer = null;

  function drop() {
    if (timer !== null) clearTimer(timer);
    timer = null;
    if (!kept || users > 0) return;
    const { value } = kept;
    kept = null;
    dispose(value);
  }

  return {
    /** @returns {{ value: T, release: () => void }}  release: llámalo una vez, al terminar de usarlo */
    acquire() {
      if (kept && users === 0 && broken(kept.value)) drop();
      if (timer !== null) clearTimer(timer);
      timer = null;
      kept ??= { value: create() };
      users++;
      let released = false;
      return {
        value: kept.value,
        release() {
          if (released) return;
          released = true;
          users--;
          if (users === 0) timer = setTimer(drop, idleMs);
        },
      };
    },
    /** Suelta la memoria ya, si nadie lo está usando (la app se fue al fondo). */
    drop,
  };
}
