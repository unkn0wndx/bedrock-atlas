// Sirve dist-web/ como lo hace GitHub Pages: en una subcarpeta, con caché de 10 minutos y sin cabeceras
// especiales (nada de COOP/COEP). Para probar la compilación de verdad antes de publicarla (docs/web.md).
//
//   npm run serve:web                                    http://localhost:4180/bedrock-atlas/app/
//   npm run serve:web -- --cert=c.pem --key=k.pem        por https, en toda la red: para abrirla en un teléfono
//   npm run serve:web -- --port=5000 --dir=otra-carpeta

import { createReadStream, readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

export const BASE = '/bedrock-atlas/app/';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.md': 'text/markdown; charset=utf-8',
};

/** @param {string} dir */
export function pagesHandler(dir) {
  const root = resolve(dir);
  return (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname === BASE.slice(0, -1)) return res.writeHead(301, { location: BASE }).end();
    let path = null;
    try {
      if (pathname.startsWith(BASE)) path = normalize(join(root, decodeURIComponent(pathname.slice(BASE.length)) || 'index.html'));
    } catch {
      // una dirección mal escrita: 404
    }
    if (!path?.startsWith(root + sep) || !statSync(path, { throwIfNoEntry: false })?.isFile()) return res.writeHead(404, { 'content-type': 'text/plain' }).end('404');
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'max-age=600', 'access-control-allow-origin': '*' });
    createReadStream(path).pipe(res);
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { port: { type: 'string', default: '4180' }, dir: { type: 'string', default: fileURLToPath(new URL('../../dist-web', import.meta.url)) }, cert: { type: 'string' }, key: { type: 'string' } } });
  const handler = pagesHandler(values.dir);
  const secure = values.cert && values.key;
  const server = secure ? https.createServer({ cert: readFileSync(values.cert), key: readFileSync(values.key) }, handler) : http.createServer(handler);
  server.listen(Number(values.port), secure ? undefined : 'localhost', () => {
    console.log(`${secure ? 'https' : 'http'}://localhost:${values.port}${BASE}${secure ? '  (en el teléfono, con la IP de esta PC)' : ''}`);
  });
}
