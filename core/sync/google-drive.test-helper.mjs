// Un Google Drive de mentira para las pruebas: la parte de la API que usa google-drive.mjs, en
// memoria. `fetch` responde como Google; `files` es lo que hay guardado.

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

/** @param {{ accept?: string[], pageSize?: number }} [options] accept: los accesos que valen */
export function fakeGoogleDrive({ accept = ['bueno'], pageSize = 1000 } = {}) {
  /** @type {Array<{ id: string, name: string, text: string, parents: string[], modified: number }>} */
  const files = [];
  const failures = [];
  const requests = [];
  let clock = Date.parse('2026-12-23T12:00:00Z');
  let nextId = 1;

  const reply = (status, body) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  const failed = (status, reason) => reply(status, { error: { code: status, errors: [{ reason }] } });
  const sizeOf = (text) => String(new TextEncoder().encode(text).length);

  function add(name, text, parents = ['appDataFolder']) {
    const file = { id: `f${nextId++}`, name, text, parents, modified: (clock += 1000) };
    files.push(file);
    return file;
  }

  async function fetch(input, init = {}) {
    const url = new URL(input);
    const method = init.method ?? 'GET';
    const token = new Headers(init.headers).get('authorization')?.replace('Bearer ', '');
    requests.push(`${method} ${url.pathname}`);
    if (!accept.includes(token ?? '')) return failed(401, 'authError');
    if (failures.length) return failed(...failures.shift());
    const base = url.origin + url.pathname;

    if (base === API && method === 'GET') {
      if (url.searchParams.get('spaces') !== 'appDataFolder') return failed(403, 'insufficientPermissions');
      const all = [...files].sort((a, b) => b.modified - a.modified);
      const from = Number(url.searchParams.get('pageToken') ?? 0);
      const page = all.slice(from, from + pageSize);
      return reply(200, {
        files: page.map((f) => ({ id: f.id, name: f.name, size: sizeOf(f.text), modifiedTime: new Date(f.modified).toISOString() })),
        ...(from + pageSize < all.length ? { nextPageToken: String(from + pageSize) } : {}),
      });
    }
    if (base === UPLOAD && method === 'POST') {
      const boundary = /boundary=(\S+)/.exec(new Headers(init.headers).get('content-type') ?? '')?.[1];
      const parts = String(init.body).split(`--${boundary}`).slice(1, 3).map((p) => p.slice(p.indexOf('\r\n\r\n') + 4, -2));
      const meta = JSON.parse(parts[0]);
      const file = add(meta.name, parts[1], meta.parents);
      return reply(200, { id: file.id, size: sizeOf(file.text) });
    }
    const file = files.find((f) => base === `${API}/${f.id}` || base === `${UPLOAD}/${f.id}`);
    if (!file) return failed(404, 'notFound');
    if (method === 'PATCH') {
      file.text = String(init.body);
      file.modified = clock += 1000;
      return reply(200, { id: file.id, size: sizeOf(file.text) });
    }
    if (method === 'DELETE') {
      files.splice(files.indexOf(file), 1);
      return new Response(null, { status: 204 });
    }
    return reply(200, file.text);
  }

  return { files, add, requests, fetch: /** @type {any} */ (fetch), failNext: (status, reason) => failures.push([status, reason]) };
}
