// Qué puede cargar la ventana. Va en dos lugares: en ui/index.html, que también usan el servidor de
// Vite y el teléfono, y como cabecera de todo lo que sirve app:// (así también vale en los workers).
// packaging.test.mjs revisa que digan lo mismo.

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "worker-src 'self' blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');
