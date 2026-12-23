// Deja las credenciales de Google donde las busca la app al compilar el instalador (ADR 0019).
// Lo corre .github/workflows/release.yml con el secreto GOOGLE_DESKTOP_CLIENT: el contenido del
// .json que da Google para el cliente "Desktop app". El archivo que escribe no se sube al repo.
//
// Sin el secreto no falla: la app sale sin «Conectar con Google» y todo lo demás funciona.

import { rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const TARGET = fileURLToPath(new URL('../platform/desktop/google-client.json', import.meta.url));
const raw = process.env.GOOGLE_DESKTOP_CLIENT?.trim();

if (!raw) {
  rmSync(TARGET, { force: true });
  console.log('::warning title=Sin Google::Falta el secreto GOOGLE_DESKTOP_CLIENT: esta versión sale sin «Conectar con Google» en la PC (docs/release.md).');
} else {
  let installed;
  try {
    ({ installed } = JSON.parse(raw));
  } catch {
    // sin mostrar el contenido
  }
  if (!installed?.client_id) {
    console.error('::error::GOOGLE_DESKTOP_CLIENT no es el .json de un cliente "Desktop app".');
    process.exit(1);
  }
  const { client_id, client_secret } = installed;
  writeFileSync(TARGET, JSON.stringify({ installed: { client_id, client_secret } }));
  console.log('Credenciales de Google listas.');
}
