// Una página de mentira para probar los archivos de la web: `choose` dice qué archivo se elegirá en el
// selector (null: cancelar), y `downloads` guarda lo que se descargó.

export function fakeDocument() {
  /** @type {{ name: string, file: File }[]} */
  const downloads = [];
  const urls = new Map();
  let next = null;
  const document = {
    createElement(tag) {
      const listeners = {};
      return {
        addEventListener: (name, fn) => (listeners[name] = fn),
        click() {
          if (tag === 'a') return void downloads.push({ name: this.download, file: urls.get(this.href) });
          this.files = next ? [next] : [];
          queueMicrotask(() => listeners[next ? 'change' : 'cancel']());
        },
      };
    },
  };
  const links = {
    createObjectURL(file) {
      const url = `blob:${urls.size}`;
      urls.set(url, file);
      return url;
    },
    revokeObjectURL: (url) => void urls.delete(url),
  };
  return { document: /** @type {any} */ (document), links, downloads, choose: (file) => (next = file), openLinks: () => urls.size };
}
