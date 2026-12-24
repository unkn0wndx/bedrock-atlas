// Arreglo a sqlite-wasm al compilar (ADR 0028), para el teléfono y la web.
//
// Si el sistema cierra los archivos de la base (en segundo plano, por ejemplo), leer su tamaño lanza
// InvalidStateError. Las demás funciones de "opfs-sahpool" que tocan un archivo atrapan el error y le contestan
// a SQLite IOERR, pero `xFileSize` no: la excepción corta a SQLite a la mitad, la conexión queda inservible y
// la base ya no se puede volver a abrir sin recargar. Aquí contesta igual que las demás.
//
// node_modules no se toca. Si una versión nueva de sqlite-wasm cambia ese código, la compilación falla y lo
// dice: hay que ver si ya lo corrigieron (y quitar esto) o ajustar el texto.

const PACKAGE = /[\\/]@sqlite\.org[\\/]sqlite-wasm[\\/]/;
/** Solo este código usa los archivos de la base. */
const VFS = 'opfs-sahpool';

const BEFORE = `
					const size = pool.getOFileForS3File(pFile).sah.getSize() - HEADER_OFFSET_DATA;
					wasm.poke64(pSz64, BigInt(size));
					return 0;
`;
const AFTER = `
					try {
						const size = pool.getOFileForS3File(pFile).sah.getSize() - HEADER_OFFSET_DATA;
						wasm.poke64(pSz64, BigInt(size));
						return 0;
					} catch (e) {
						return pool.storeErr(e, capi.SQLITE_IOERR);
					}
`;
const CHANGED = 'sqlite-wasm cambió y el arreglo de xFileSize no se pudo aplicar: revisa platform/mobile/sqlite-patch.mjs';

/** El código de sqlite-wasm ya arreglado. Lanza si no trae, una sola vez, justo lo que se espera. */
export function patchSqlite(source) {
  const parts = source.replaceAll('\r\n', '\n').split(BEFORE);
  if (parts.length !== 2) throw new Error(CHANGED);
  return parts.join(AFTER);
}

/** Para `plugins` y `worker.plugins` de Vite: la base se abre en un Worker, que se compila aparte. */
export function sqlitePatch() {
  let patched = false;
  return {
    name: 'atlas-sqlite',
    transform(code, id) {
      if (!PACKAGE.test(id) || !code.includes(VFS)) return null;
      patched = true;
      return { code: patchSqlite(code), map: null };
    },
    /** Por si el paquete cambió de lugar y el arreglo ni se intentó. */
    generateBundle(options, bundle) {
      const used = Object.values(bundle).some((file) => file.type === 'chunk' && file.code.includes('installOpfsSAHPoolVfs') && file.code.includes('getSize'));
      if (used && !patched) this.error(CHANGED);
    },
  };
}
