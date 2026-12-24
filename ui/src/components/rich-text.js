// i18n: archivo sin textos
// Frases con partes en negrita, enlaces u otros elementos adentro. La frase va completa, para que
// en otro idioma esas partes puedan ir en otro orden (ADR 0021):
//
//   tRich('Entra al Nether desde un portal en <b>X {x}, Z {z}</b>.', { x, z })
//   tRich('Copia la carpeta en <a>Ajustes</a>.', null, { a: (inner) => <button…>{inner}</button> })
//   tnRich(n, '<b>{n}</b> bloque', '<b>{n}</b> bloques')
//
// Los {datos} pueden ser texto o elementos.

import { Fragment, createElement } from 'react';
import { tn, translated } from '../../../core/i18n/index.mjs';

const TAGS = { b: (inner) => createElement('strong', null, inner) };

/** Parte el texto en pedazos: texto, {dato} y <etiqueta>…</etiqueta>. */
function build(text, values, tags) {
  const parts = [];
  const pattern = /\{(\w+)\}|<(\w+)>([\s\S]*?)<\/\2>/g;
  let from = 0;
  for (const found of text.matchAll(pattern)) {
    if (found.index > from) parts.push(text.slice(from, found.index));
    const [whole, value, tag, inner] = found;
    if (value) parts.push(values?.[value] ?? whole);
    else parts.push((tags?.[tag] ?? TAGS[tag])(build(inner, values, tags)));
    from = found.index + whole.length;
  }
  if (from < text.length) parts.push(text.slice(from));
  return createElement(Fragment, null, ...parts);
}

/**
 * @param {string} text  en español, tal cual está en los diccionarios
 * @param {Record<string, import('react').ReactNode>|null} [values]
 * @param {Record<string, (inner: import('react').ReactNode) => import('react').ReactNode>} [tags]  `b` ya viene
 */
export const tRich = (text, values, tags) => build(translated(text), values, tags);

/** Lo mismo con una cantidad. tn() elige singular o plural y deja los {datos} en su lugar. */
export const tnRich = (n, one, many, values, tags) => build(tn(n, one, many, { n: '{n}' }), { n, ...values }, tags);
