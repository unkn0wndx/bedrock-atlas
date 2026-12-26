// Lectura de level.dat de Bedrock. Sin dependencias de plataforma: recibe bytes.
//
// Formato: cabecera de 8 bytes (int32 LE versión de formato, int32 LE largo)
// seguida de un compound NBT en little-endian.

import { gameVersionFromParts } from './game-version.mjs';
import { t } from '../i18n/index.mjs';

const TAG = {
  End: 0, Byte: 1, Short: 2, Int: 3, Long: 4, Float: 5, Double: 6,
  ByteArray: 7, String: 8, List: 9, Compound: 10, IntArray: 11, LongArray: 12,
};

/**
 * Datos que se leen como máximo de un level.dat. Uno de verdad tiene unos cientos; en uno hecho a
 * propósito, cada byte puede ser un dato que en memoria ocupa decenas y agotarla cerraría la app.
 */
const MAX_VALUES = 200_000;

class Reader {
  /** @param {Uint8Array} bytes */
  constructor(bytes) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.bytes = bytes;
    this.pos = 0;
    this.values = 0;
    this.decoder = new TextDecoder('utf-8');
  }
  need(n) {
    if (this.pos + n > this.bytes.length) throw new Error(t('level.dat truncado o dañado'));
  }
  u8() { this.need(1); return this.view.getUint8(this.pos++); }
  i8() { this.need(1); return this.view.getInt8(this.pos++); }
  i16() { this.need(2); const v = this.view.getInt16(this.pos, true); this.pos += 2; return v; }
  u16() { this.need(2); const v = this.view.getUint16(this.pos, true); this.pos += 2; return v; }
  i32() { this.need(4); const v = this.view.getInt32(this.pos, true); this.pos += 4; return v; }
  i64() { this.need(8); const v = this.view.getBigInt64(this.pos, true); this.pos += 8; return v; }
  f32() { this.need(4); const v = this.view.getFloat32(this.pos, true); this.pos += 4; return v; }
  f64() { this.need(8); const v = this.view.getFloat64(this.pos, true); this.pos += 8; return v; }
  str() {
    const n = this.u16();
    this.need(n);
    const s = this.decoder.decode(this.bytes.subarray(this.pos, this.pos + n));
    this.pos += n;
    return s;
  }
  count() {
    const n = this.i32();
    if (n < 0) throw new Error(t('level.dat con un largo negativo'));
    return n;
  }

  /** Cuenta `n` datos más. Se llama antes de guardarlos. */
  spend(n) {
    this.values += n;
    if (this.values > MAX_VALUES) throw new Error(t('level.dat tiene demasiados datos para ser de un mundo'));
  }

  payload(type, depth = 0) {
    if (depth > 512) throw new Error('level.dat demasiado anidado');
    this.spend(1);
    switch (type) {
      case TAG.Byte: return this.i8();
      case TAG.Short: return this.i16();
      case TAG.Int: return this.i32();
      case TAG.Long: return this.i64();
      case TAG.Float: return this.f32();
      case TAG.Double: return this.f64();
      case TAG.ByteArray: { const n = this.count(); this.need(n); const a = this.bytes.slice(this.pos, this.pos + n); this.pos += n; return a; }
      case TAG.String: return this.str();
      case TAG.List: {
        const tag = this.u8();
        const n = this.count();
        const out = [];
        for (let i = 0; i < n; i++) out.push(this.payload(tag, depth + 1));
        return out;
      }
      case TAG.Compound: {
        const obj = {};
        for (;;) {
          const tag = this.u8();
          if (tag === TAG.End) return obj;
          const name = this.str();
          obj[name] = this.payload(tag, depth + 1);
        }
      }
      case TAG.IntArray: { const n = this.count(); this.spend(n); const a = []; for (let i = 0; i < n; i++) a.push(this.i32()); return a; }
      case TAG.LongArray: { const n = this.count(); this.spend(n); const a = []; for (let i = 0; i < n; i++) a.push(this.i64()); return a; }
      default: throw new Error(t('Tipo NBT desconocido: {type}', { type }));
    }
  }
}

/** El compound raíz de lo que falta por leer. */
function readRoot(r) {
  const type = r.u8();
  if (type !== TAG.Compound) throw new Error(t('level.dat no empieza con un compound NBT'));
  r.str(); // nombre del compound raíz (vacío)
  return r.payload(TAG.Compound);
}

/**
 * NBT sin la cabecera de level.dat, como lo que guarda la base del mundo.
 * @param {Uint8Array} bytes
 * @returns {Record<string, unknown>}
 */
export const parseNbt = (bytes) => readRoot(new Reader(bytes));

/**
 * Decodifica un level.dat completo.
 * @param {Uint8Array} bytes
 * @returns {{ formatVersion: number, root: Record<string, unknown> }}
 */
export function parseLevelDat(bytes) {
  const r = new Reader(bytes);
  const formatVersion = r.i32();
  r.i32(); // largo del cuerpo; no se confía en él
  return { formatVersion, root: readRoot(r) };
}

/**
 * Lo que la app necesita de un level.dat.
 * @param {Uint8Array} bytes
 * @returns {{ name: string|null, seed: string, gameVersion: string|null, minClientVersion: string|null, generator: number|null }}
 *   seed va como texto (64 bits); las versiones como "1.21.132" o "26.60" (también si el archivo dice 1.26.60).
 */
export function readWorldInfo(bytes) {
  const { root } = parseLevelDat(bytes);
  if (typeof root.RandomSeed !== 'bigint') throw new Error(t('level.dat sin RandomSeed'));
  return {
    name: typeof root.LevelName === 'string' ? root.LevelName : null,
    seed: root.RandomSeed.toString(),
    gameVersion: gameVersionFromParts(root.lastOpenedWithVersion),
    minClientVersion: gameVersionFromParts(root.MinimumCompatibleClientVersion),
    generator: typeof root.Generator === 'number' ? root.Generator : null,
    // Creado desde una plantilla (mapa descargado o de la tienda). Muchos mapas descargados
    // no traen la marca, así que es solo una pista: el usuario lo puede marcar a mano.
    fromTemplate: Boolean(root.isFromWorldTemplate || root.isFromLockedTemplate),
  };
}

export { TAG };
