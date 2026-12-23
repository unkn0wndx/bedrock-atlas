// Validación de lo que llega por el contrato. Los mensajes los puede ver el usuario.

export { DIMENSIONS, MARKER_CATEGORIES, PLATFORMS, STRUCTURE_STATUS } from '../api/contract.mjs';

const INT64_MIN = -(2n ** 63n);
const INT64_MAX = 2n ** 63n - 1n;

/** @returns {Record<string, unknown>} */
export function requireObject(value, label) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label}: faltan los datos`);
  }
  return /** @type {Record<string, unknown>} */ (value);
}

/** Rechaza campos que no se conocen, para que un error de escritura no se pierda en silencio. */
export function checkKeys(obj, allowed, label) {
  for (const key of Object.keys(obj)) {
    if (obj[key] !== undefined && !allowed.includes(key)) {
      throw new Error(`${label}: el campo "${key}" no se puede guardar`);
    }
  }
}

export function oneOf(value, allowed, label) {
  if (!allowed.includes(value)) {
    throw new Error(`${label}: "${value}" no es una opción válida (puede ser: ${allowed.join(', ')})`);
  }
  return value;
}

export function requiredText(value, label, max = 200) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Falta ${label}`);
  const text = value.trim();
  if (text.length > max) throw new Error(`Hay demasiado texto en ${label} (máximo ${max} caracteres)`);
  return text;
}

/** Texto opcional: `null`, `undefined` o vacío se guardan como `null`. */
export function optionalText(value, label, max = 5000) {
  if (value == null) return null;
  if (typeof value !== 'string') throw new Error(`${capitalize(label)} debe ser texto`);
  const text = value.trim();
  if (!text) return null;
  if (text.length > max) throw new Error(`Hay demasiado texto en ${label} (máximo ${max} caracteres)`);
  return text;
}

export function int(value, label) {
  if (!Number.isSafeInteger(value)) throw new Error(`${capitalize(label)} debe ser un número entero`);
  return value;
}

export function optionalInt(value, label) {
  return value == null ? null : int(value, label);
}

export function bool(value, label) {
  if (typeof value !== 'boolean') throw new Error(`${capitalize(label)} debe ser sí o no`);
  return value;
}

/**
 * Seed como texto canónico de un entero de 64 bits con signo.
 * Quien llama ya la pasó por `toSeed()` del motor (regla 2); aquí solo se revisa.
 */
export function seedText(value) {
  const text = typeof value === 'bigint' ? value.toString() : typeof value === 'string' ? value.trim() : null;
  if (!text || !/^-?\d{1,20}$/.test(text)) throw new Error('La semilla debe ser un número entero');
  const n = BigInt(text);
  if (n < INT64_MIN || n > INT64_MAX) throw new Error('La semilla no cabe en 64 bits');
  return n.toString();
}

/** Versión del juego, p. ej. "1.21.132" o "26.60". */
export function gameVersionText(value) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || !/^\d+(\.\d+){0,3}$/.test(value.trim())) {
    throw new Error(`Versión del juego no válida: "${value}". Ejemplo: 1.21.132`);
  }
  return value.trim();
}

/** Nombre de una versión de generación del motor, p. ej. "1.21.60" (nunca su id numérico). */
export function genVersionText(value) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Falta la versión de generación');
  if (value.length > 32) throw new Error(`Versión de generación no válida: "${value}"`);
  return value.trim();
}

export function isoDate(value, label) {
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
    throw new Error(`${capitalize(label)} debe ser una fecha ISO 8601`);
  }
  return new Date(value).toISOString();
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
