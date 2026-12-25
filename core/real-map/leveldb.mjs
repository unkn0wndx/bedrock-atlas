// Lector de la base LevelDB de un mundo de Bedrock (solo lectura). Sin Node: recibe bytes y con qué descomprimir.
//
// Lo guardado está en tablas ordenadas (`.ldb`) y lo más reciente, en un registro (`.log`). Una misma llave
// puede estar en varias: vale la del número de secuencia más alto. El `MANIFEST` dice qué tablas siguen
// vigentes y qué llaves tiene cada una, así que para leer una parte del mundo no hace falta abrirlas todas.

import { t } from '../i18n/index.mjs';

/** Una entrada más grande que esto no es de un mundo: es un archivo dañado o hecho a propósito. */
const MAX_BLOCK_BYTES = 256 * 1024 * 1024;
const FOOTER = 48;
const MAGIC = [0x57, 0xfb, 0x80, 0x8b, 0x24, 0x75, 0x47, 0xdb];

const damaged = (cause) => new Error(t('La copia del mundo está dañada o incompleta.'), { cause });

/** @param {Uint8Array} a @param {Uint8Array} b @param {number} [aLength] @param {number} [bLength] */
export function compareKeys(a, b, aLength = a.length, bLength = b.length) {
  const n = Math.min(aLength, bLength);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return aLength - bLength;
}

/** Un Buffer de Node como Uint8Array: su slice() no copia, y aquí se cuenta con que sí. */
const plain = (bytes) => (bytes.constructor === Uint8Array ? bytes : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));

/** Un lector de números de largo variable. */
class Bytes {
  /** @param {Uint8Array} bytes */
  constructor(bytes, pos = 0) {
    this.bytes = plain(bytes);
    this.pos = pos;
  }
  varint() {
    let value = 0;
    let unit = 1;
    for (let i = 0; i < 8; i++) {
      if (this.pos >= this.bytes.length) throw damaged();
      const byte = this.bytes[this.pos++];
      value += (byte & 127) * unit;
      if (byte < 128) return value;
      unit *= 128;
    }
    throw damaged();
  }
  take(length) {
    if (this.pos + length > this.bytes.length) throw damaged();
    this.pos += length;
    return this.bytes.subarray(this.pos - length, this.pos);
  }
  chunk() {
    return this.take(this.varint());
  }
}

const u32 = (b, p) => (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0;
/** El número de secuencia, con el tipo en el byte bajo. Cabe de sobra en un Number: son 56 bits que casi no se usan. */
const sequenceAt = (b, p) => u32(b, p) + (u32(b, p + 4) * 4294967296);

/**
 * @typedef {object} Inflate   Con qué se descomprime un bloque: `raw` es deflate sin cabecera y `zlib`, con ella.
 * @property {(bytes: Uint8Array) => Uint8Array} raw
 * @property {(bytes: Uint8Array) => Uint8Array} zlib
 *
 * @typedef {object} TableFile
 * @property {number} size
 * @property {(offset: number, length: number) => Uint8Array} read
 */

function unpackBlock(file, offset, size, inflate) {
  if (size > MAX_BLOCK_BYTES || offset + size + 5 > file.size) throw damaged();
  const bytes = file.read(offset, size + 1);
  if (bytes.length !== size + 1) throw damaged();
  const data = bytes.subarray(0, size);
  const type = bytes[size];
  if (type === 0) return data;
  if (type !== 2 && type !== 4) throw damaged(`compresión ${type}`); // i18n: no se ve
  try {
    return type === 4 ? inflate.raw(data) : inflate.zlib(data);
  } catch (cause) {
    throw damaged(cause);
  }
}

/** Recorre las entradas de un bloque. La llave se arma en `key` (de largo `keyLength`): cambia en cada paso. */
class BlockCursor {
  /** @param {Uint8Array} block */
  constructor(block) {
    if (block.length < 4) throw damaged();
    const end = block.length - 4 - 4 * u32(block, block.length - 4);
    if (end < 0) throw damaged();
    this.reader = new Bytes(block);
    this.end = end;
    this.key = new Uint8Array(64);
    this.keyLength = 0;
    /** @type {Uint8Array} */
    this.value = block;
  }
  next() {
    const { reader } = this;
    if (reader.pos >= this.end) return false;
    const shared = reader.varint();
    const own = reader.varint();
    const length = reader.varint();
    if (shared > this.keyLength) throw damaged();
    if (shared + own > this.key.length) {
      const wider = new Uint8Array(Math.max(this.key.length * 2, shared + own));
      wider.set(this.key);
      this.key = wider;
    }
    this.key.set(reader.take(own), shared);
    this.keyLength = shared + own;
    this.value = reader.take(length);
    return true;
  }
}

/**
 * Abre una tabla: lee su índice, no sus datos.
 * @param {TableFile} file
 * @param {Inflate} inflate
 */
export function openTable(file, inflate) {
  if (file.size < FOOTER) throw damaged();
  const footer = file.read(file.size - FOOTER, FOOTER);
  if (MAGIC.some((byte, i) => footer[FOOTER - 8 + i] !== byte)) throw damaged();
  const at = new Bytes(footer);
  at.varint();
  at.varint();
  const index = new BlockCursor(unpackBlock(file, at.varint(), at.varint(), inflate));
  /** @type {{ last: Uint8Array, offset: number, size: number }[]} */
  const blocks = [];
  while (index.next()) {
    const handle = new Bytes(index.value);
    blocks.push({ last: index.key.slice(0, index.keyLength - 8), offset: handle.varint(), size: handle.varint() });
  }
  return { blocks, block: (i) => unpackBlock(file, blocks[i].offset, blocks[i].size, inflate) };
}

/**
 * Una fuente de entradas en orden, que se puede poner en cualquier llave. Después de seek() o next(), si
 * `valid`: la entrada actual es `key` (de largo `length`), `sequence` (número de secuencia y tipo) y `value`.
 */
class TableCursor {
  /** @param {() => ReturnType<typeof openTable>} open  se abre hasta que hace falta */
  constructor(open) {
    this.open = open;
    this.at = -1;
    /** @type {BlockCursor|null} */
    this.cursor = null;
    this.valid = false;
    this.key = new Uint8Array(0);
    this.length = 0;
    this.sequence = 0;
    this.value = this.key;
  }
  load(i) {
    this.at = i;
    this.cursor = new BlockCursor(this.open().block(i));
  }
  step() {
    for (;;) {
      if (this.cursor?.next()) {
        const { cursor } = this;
        if (cursor.keyLength < 8) throw damaged();
        this.key = cursor.key;
        this.length = cursor.keyLength - 8;
        this.sequence = sequenceAt(cursor.key, this.length);
        this.value = cursor.value;
        this.valid = true;
        return;
      }
      if (this.at + 1 >= this.open().blocks.length) {
        this.valid = false;
        this.cursor = null;
        return;
      }
      this.load(this.at + 1);
    }
  }
  /** Se pone en la primera entrada que no va antes de `target`. */
  seek(target) {
    const { blocks } = this.open();
    let low = 0;
    let high = blocks.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (compareKeys(blocks[middle].last, target) < 0) low = middle + 1;
      else high = middle;
    }
    if (low >= blocks.length) {
      this.valid = false;
      return;
    }
    this.load(low);
    do this.step();
    while (this.valid && compareKeys(this.key, target, this.length) < 0);
  }
  next() {
    this.step();
  }
}

/** Lo mismo, sobre lo leído de un registro. */
class ListCursor {
  /** @param {{ key: Uint8Array, sequence: number, value: Uint8Array }[]} entries  en orden */
  constructor(entries) {
    this.entries = entries;
    this.at = 0;
    this.valid = false;
    this.key = new Uint8Array(0);
    this.length = 0;
    this.sequence = 0;
    this.value = this.key;
  }
  show() {
    const entry = this.entries[this.at];
    this.valid = Boolean(entry);
    if (!entry) return;
    this.key = entry.key;
    this.length = entry.key.length;
    this.sequence = entry.sequence;
    this.value = entry.value;
  }
  seek(target) {
    let low = 0;
    let high = this.entries.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (compareKeys(this.entries[middle].key, target) < 0) low = middle + 1;
      else high = middle;
    }
    this.at = low;
    this.show();
  }
  next() {
    this.at++;
    this.show();
  }
}

/**
 * Los registros de un archivo `.log` o `MANIFEST`: van en bloques de 32 KB y uno largo se parte en varios.
 * Si el final quedó a medias (el juego se cerró de golpe), se usa lo que sí se escribió completo.
 * @param {Uint8Array} file
 * @returns {Generator<Uint8Array>}
 */
export function* readRecords(file) {
  const bytes = plain(file);
  const BLOCK = 32768;
  /** @type {Uint8Array[]|null} */
  let parts = null;
  for (let pos = 0; pos + 7 <= bytes.length; ) {
    const left = BLOCK - (pos % BLOCK);
    if (left < 7) {
      pos += left;
      continue;
    }
    const length = bytes[pos + 4] | (bytes[pos + 5] << 8);
    const type = bytes[pos + 6];
    if (type === 0 || type > 4 || length > left - 7) {
      // Relleno o daño: lo que sigue empieza en otro bloque.
      parts = null;
      pos += left;
      continue;
    }
    if (pos + 7 + length > bytes.length) return;
    const data = bytes.subarray(pos + 7, pos + 7 + length);
    pos += 7 + length;
    if (type === 1) yield data;
    else if (type === 2) parts = [data];
    else if (parts) {
      parts.push(data);
      if (type === 4) {
        const whole = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
        let at = 0;
        for (const part of parts) {
          whole.set(part, at);
          at += part.length;
        }
        parts = null;
        yield whole;
      }
    }
  }
}

/** Las entradas de un `.log`, en orden de llave y de la más nueva a la más vieja. */
export function readLog(bytes) {
  const entries = [];
  for (const record of readRecords(bytes)) {
    if (record.length < 12) continue;
    let sequence = sequenceAt(record, 0);
    const reader = new Bytes(record, 12);
    try {
      for (let n = u32(record, 8); n > 0 && reader.pos < record.length; n--) {
        const type = reader.take(1)[0];
        const key = reader.chunk();
        const value = type === 1 ? reader.chunk() : key.subarray(0, 0);
        entries.push({ key, sequence: sequence * 256 + type, value });
        sequence++;
      }
    } catch {
      break; // el último registro quedó a medias
    }
  }
  return entries.sort((a, b) => compareKeys(a.key, b.key) || b.sequence - a.sequence);
}

/**
 * Qué tablas están vigentes, según el `MANIFEST`.
 * @param {Uint8Array} bytes
 * @returns {{ tables: { number: number, first: Uint8Array, last: Uint8Array }[], logNumber: number }}
 */
export function readManifest(bytes) {
  const tables = new Map();
  let logNumber = 0;
  for (const record of readRecords(bytes)) {
    const reader = new Bytes(record);
    while (reader.pos < record.length) {
      const tag = reader.varint();
      if (tag === 1) reader.chunk();
      else if (tag === 2) logNumber = reader.varint();
      else if (tag === 3 || tag === 4 || tag === 9) reader.varint();
      else if (tag === 5) {
        reader.varint();
        reader.chunk();
      } else if (tag === 6) {
        reader.varint();
        tables.delete(reader.varint());
      } else if (tag === 7) {
        reader.varint();
        const number = reader.varint();
        reader.varint();
        const first = reader.chunk();
        const last = reader.chunk();
        if (first.length < 8 || last.length < 8) throw damaged();
        tables.set(number, { number, first: first.slice(0, -8), last: last.slice(0, -8) });
      } else throw damaged(`MANIFEST ${tag}`);
    }
  }
  return { tables: [...tables.values()], logNumber };
}

/** La primera y la última llave de una tabla, si no hay `MANIFEST` que lo diga. */
export function tableRange(table) {
  if (!table.blocks.length) return null;
  const cursor = new BlockCursor(table.block(0));
  if (!cursor.next()) return null;
  return { first: cursor.key.slice(0, cursor.keyLength - 8), last: table.blocks[table.blocks.length - 1].last };
}

/**
 * Junta varias fuentes: da cada llave una sola vez, con su valor más nuevo, y se salta lo borrado.
 *
 * @param {{ first: Uint8Array, last: Uint8Array, open: () => ReturnType<typeof openTable> }[]} tables
 * @param {ReturnType<typeof readLog>} log
 */
export function createReader(tables, log) {
  const sources = tables.map((table) => ({ ...table, cursor: new TableCursor(table.open) }));
  const list = new ListCursor(log);
  /** Las fuentes con algo que dar, la de la llave más chica al final. @type {(TableCursor|ListCursor)[]} */
  let active = [];
  const before = (a, b) => compareKeys(a.key, b.key, a.length, b.length) || b.sequence - a.sequence;

  /** Acomoda la última fuente, que acaba de avanzar. */
  function settle() {
    const last = active.length - 1;
    const moved = active[last];
    if (!moved.valid) {
      active.pop();
      return;
    }
    let i = last;
    while (i > 0 && before(active[i - 1], moved) < 0) {
      active[i] = active[i - 1];
      i--;
    }
    active[i] = moved;
  }

  return {
    /**
     * Las entradas cuya llave empieza con `prefix`, en orden. `key` y `value` valen hasta el paso siguiente;
     * `key` puede traer bytes de más: su largo es `length`.
     * @param {Uint8Array} prefix
     * @returns {Generator<{ key: Uint8Array, length: number, value: Uint8Array }>}
     */
    *entries(prefix) {
      const starts = (key, length) => length >= prefix.length && prefix.every((byte, i) => key[i] === byte);
      active = [];
      for (const { first, last, cursor } of sources) {
        if (compareKeys(last, prefix) < 0 || (compareKeys(first, prefix) > 0 && !starts(first, first.length))) continue;
        cursor.seek(prefix);
        if (cursor.valid) active.push(cursor);
      }
      list.seek(prefix);
      if (list.valid) active.push(list);
      active.sort((a, b) => before(b, a));

      let seen = new Uint8Array(64);
      let seenLength = -1;
      const entry = { key: seen, length: 0, value: seen };
      while (active.length) {
        const top = active[active.length - 1];
        if (!starts(top.key, top.length)) return;
        if (seenLength !== top.length || compareKeys(top.key, seen, top.length, seenLength) !== 0) {
          if (top.length > seen.length) seen = new Uint8Array(top.length * 2);
          for (let i = 0; i < top.length; i++) seen[i] = top.key[i];
          seenLength = top.length;
          if (top.sequence % 256 === 1) {
            entry.key = seen;
            entry.length = seenLength;
            entry.value = top.value;
            yield entry;
          }
        }
        top.next();
        settle();
      }
    },

    /**
     * La primera llave que no va antes de `target`, esté vigente o borrada; null si no hay más.
     * @param {Uint8Array} target
     * @returns {Uint8Array|null}
     */
    firstFrom(target) {
      /** @type {Uint8Array|null} */
      let best = null;
      const offer = (key, length) => {
        if (!best || compareKeys(key, best, length) < 0) best = key.slice(0, length);
      };
      list.seek(target);
      if (list.valid) offer(list.key, list.length);
      for (const { first, last, cursor } of sources) {
        if (compareKeys(last, target) < 0) continue;
        if (compareKeys(first, target) >= 0) offer(first, first.length);
        else if (!best || compareKeys(best, target) > 0) {
          cursor.seek(target);
          if (cursor.valid) offer(cursor.key, cursor.length);
        }
      }
      return best;
    },
  };
}
