// Un OPFS de mentira para las pruebas: lo que usan los almacenes del teléfono y de la web.

const failure = (name) => Object.assign(new Error(name), { name });

/** Una carpeta de OPFS de mentira. `limits.free`: bytes que caben; `limits.short`: escribe menos en vez de fallar. */
export function fakeDirectory(limits = { free: Infinity }) {
  const entries = new Map();
  const get = (name, kind, create, make) => {
    const found = entries.get(name);
    if (found && found.kind !== kind) throw failure('TypeMismatchError');
    if (!found && !create) throw failure('NotFoundError');
    if (!found) entries.set(name, make());
    return entries.get(name);
  };
  return {
    kind: 'directory',
    getDirectoryHandle: async (name, { create = false } = {}) => get(name, 'directory', create, () => fakeDirectory(limits)),
    getFileHandle: async (name, { create = false } = {}) => get(name, 'file', create, () => fakeFile(limits)),
    async removeEntry(name, { recursive = false } = {}) {
      const found = entries.get(name);
      if (!found) throw failure('NotFoundError');
      if (found.kind === 'directory' && found.size() && !recursive) throw failure('InvalidModificationError');
      if (found.locked) throw failure('NoModificationAllowedError');
      entries.delete(name);
    },
    size: () => entries.size,
    async *entries() { yield* [...entries]; },
    async *keys() { yield* [...entries.keys()]; },
    async *values() { yield* [...entries.values()]; },
  };
}
function fakeFile(limits) {
  let data = new Uint8Array(0);
  const handle = {
    kind: 'file',
    locked: false,
    getFile: async () => new File([data], 'archivo'),
    async createSyncAccessHandle() {
      if (handle.locked) throw failure('NoModificationAllowedError');
      handle.locked = true;
      return {
        truncate: (size) => void (data = data.slice(0, size)),
        write(chunk, { at }) {
          const fits = Math.min(chunk.length, limits.free);
          if (fits < chunk.length && !limits.short) throw failure('QuotaExceededError');
          const next = new Uint8Array(Math.max(data.length, at + fits));
          next.set(data);
          next.set(chunk.subarray(0, fits), at);
          data = next;
          return fits;
        },
        flush() {},
        close: () => void (handle.locked = false),
      };
    },
  };
  return handle;
}
