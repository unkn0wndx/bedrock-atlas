// Fabrica la base de un mundo de Bedrock en miniatura, para probar el lector sin mundos de verdad.

const encoder = new TextEncoder();

export const concat = (...parts) => {
  const all = parts.map((p) => (typeof p === 'string' ? encoder.encode(p) : p instanceof Uint8Array ? p : Uint8Array.from(p)));
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of all) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};
const int = (value, bytes = 4) => Uint8Array.from({ length: bytes }, (_, i) => Math.floor(value / 256 ** i) & 255);
const i32 = (v) => Uint8Array.of(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >> 24) & 255);
const varint = (value) => {
  const out = [];
  for (let v = value; ; v = Math.floor(v / 128)) {
    if (v < 128) return Uint8Array.from([...out, v]);
    out.push((v % 128) | 128);
  }
};
const compare = (a, b) => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
};

// ---------------------------------------------------------------- LevelDB

/** @typedef {{ key: Uint8Array, value?: Uint8Array, sequence: number }} Entry  sin `value`: borrada */

const internal = ({ key, value, sequence }) => concat(key, int(value ? 1 : 0, 1), int(sequence, 7));

function block(entries) {
  const parts = [];
  let before = new Uint8Array(0);
  for (const [key, value] of entries) {
    let shared = 0;
    while (shared < before.length && shared < key.length && before[shared] === key[shared]) shared++;
    parts.push(varint(shared), varint(key.length - shared), varint(value.length), key.subarray(shared), value);
    before = key;
  }
  return concat(...parts, int(0), int(1));
}

/**
 * Una tabla `.ldb`.
 * @param {Entry[]} entries
 * @param {{ perBlock?: number, compress?: (bytes: Uint8Array) => Uint8Array, type?: number }} [options]
 */
export function table(entries, { perBlock = 3, compress = (b) => b, type = 0 } = {}) {
  const sorted = [...entries].sort((a, b) => compare(a.key, b.key) || b.sequence - a.sequence).map((e) => [internal(e), e.value ?? new Uint8Array(0)]);
  const parts = [];
  let offset = 0;
  const add = (bytes) => {
    const packed = compress(bytes);
    parts.push(packed, [type], int(0));
    const handle = concat(varint(offset), varint(packed.length));
    offset += packed.length + 5;
    return handle;
  };
  const index = [];
  for (let i = 0; i < sorted.length; i += perBlock) {
    const some = sorted.slice(i, i + perBlock);
    index.push([some[some.length - 1][0], add(block(some))]);
  }
  const meta = add(block([]));
  const place = add(block(index));
  const footer = new Uint8Array(48);
  footer.set(concat(meta, place));
  footer.set([0x57, 0xfb, 0x80, 0x8b, 0x24, 0x75, 0x47, 0xdb], 40);
  return concat(...parts, footer);
}

/** Registros de un `.log` o `MANIFEST`, partidos en bloques de 32 KB como los del juego. */
export function records(list) {
  const parts = [];
  let used = 0;
  for (const record of list) {
    for (let at = 0, first = true; first || at < record.length; first = false) {
      if (32768 - used < 7) {
        parts.push(new Uint8Array(32768 - used));
        used = 0;
      }
      const piece = record.subarray(at, at + 32768 - used - 7);
      at += piece.length;
      const last = at >= record.length;
      parts.push(int(0), int(piece.length, 2), [first ? (last ? 1 : 2) : last ? 4 : 3], piece);
      used = (used + 7 + piece.length) % 32768;
    }
  }
  return concat(...parts);
}

/** Un `.log` con cada entrada en su propio lote. @param {Entry[]} entries */
export const log = (entries) =>
  records(entries.map(({ key, value, sequence }) => concat(int(sequence, 8), int(1), [value ? 1 : 0], varint(key.length), key, ...(value ? [varint(value.length), value] : []))));

/** @param {{ number: number, entries: Entry[] }[]} tables */
export const manifest = (tables, { logNumber = 0, removed = /** @type {number[]} */ ([]) } = {}) =>
  records([
    concat([1], varint(26), 'leveldb.BytewiseComparator', [2], varint(logNumber), [3], varint(99), [4], varint(99)),
    ...tables.map(({ number, entries }) => {
      const keys = [...entries].sort((a, b) => compare(a.key, b.key)).map(internal);
      return concat([7], varint(1), varint(number), varint(1000), varint(keys[0].length), keys[0], varint(keys[keys.length - 1].length), keys[keys.length - 1]);
    }),
    ...removed.map((number) => concat([6], varint(1), varint(number))),
  ]);

// ---------------------------------------------------------------- chunks

const DIMS = { overworld: null, nether: 1, end: 2 };

export function chunkKey(x, z, tag, y = null, dim = 'overworld') {
  return concat(i32(x), i32(z), DIMS[dim] === null ? [] : i32(DIMS[dim]), [tag], y === null ? [] : [y & 255]);
}

const text = (s) => concat(int(encoder.encode(s).length, 2), s);
/** Un bloque de la paleta. `states`: los datos de texto que trae. */
const paletteEntry = (name, states = {}) =>
  concat(
    [10], text(''), [8], text('name'), text(`minecraft:${name}`), [10], text('states'),
    ...Object.entries(states).flatMap(([key, value]) => (typeof value === 'number' ? [[1], text(key), [value]] : [[8], text(key), text(value)])),
    [0], [3], text('version'), int(18100737), [0],
  );

const pack = (values, bits) => {
  const perWord = Math.floor(32 / bits);
  const words = new Uint32Array(Math.ceil(values.length / perWord));
  values.forEach((v, i) => {
    words[Math.floor(i / perWord)] |= v << ((i % perWord) * bits);
  });
  return concat(...[...words].map((w) => i32(w)));
};

/**
 * Un pedazo de 16 × 16 × 16.
 * @param {(x: number, y: number, z: number) => string|[string, object]} blockAt  coordenadas de 0 a 15
 */
export function subChunk(blockAt, { y = 0, version = 9 } = {}) {
  const names = [];
  const palette = [];
  const values = new Array(4096);
  for (let x = 0; x < 16; x++) {
    for (let z = 0; z < 16; z++) {
      for (let h = 0; h < 16; h++) {
        const found = blockAt(x, h, z);
        const id = JSON.stringify(found);
        let which = names.indexOf(id);
        if (which < 0) {
          which = names.push(id) - 1;
          palette.push(typeof found === 'string' ? paletteEntry(found) : paletteEntry(...found));
        }
        values[(x << 8) | (z << 4) | h] = which;
      }
    }
  }
  const head = version === 9 ? [9, 1, y & 255] : [8, 1];
  if (palette.length === 1) return concat(head, [1], palette[0]);
  const bits = [1, 2, 3, 4, 5, 6, 8, 16].find((b) => 2 ** b >= palette.length) ?? 16;
  return concat(head, [(bits << 1) | 1], pack(values, bits), int(palette.length), ...palette);
}

/** Los biomas de un chunk (Data3D), iguales en toda la altura. @param {(x: number, z: number) => number} biomeAt */
export function biomes3d(biomeAt) {
  const ids = [];
  const values = new Array(4096);
  for (let x = 0; x < 16; x++) {
    for (let z = 0; z < 16; z++) {
      const id = biomeAt(x, z);
      if (!ids.includes(id)) ids.push(id);
      for (let y = 0; y < 16; y++) values[(x << 8) | (z << 4) | y] = ids.indexOf(id);
    }
  }
  const bits = [1, 2, 3, 4, 5, 6, 8, 16].find((b) => 2 ** b >= ids.length) ?? 16;
  const section = ids.length === 1 ? concat([1], i32(ids[0])) : concat([(bits << 1) | 1], pack(values, bits), int(ids.length), ...ids.map(i32));
  // La primera la trae completa y las demás dicen «igual que la de abajo».
  return concat(new Uint8Array(512), section, new Uint8Array(23).fill(255));
}

/** El `level.dat` mínimo de un mundo. */
export function levelDat({ name = 'Mundo de prueba', seed = 1234n, generator = 1, version = [1, 21, 60, 0, 0] } = {}) {
  const long = new Uint8Array(8);
  new DataView(long.buffer).setBigInt64(0, seed, true);
  const body = concat(
    [10], text(''), [8], text('LevelName'), text(name), [4], text('RandomSeed'), long, [3], text('Generator'), int(generator),
    [9], text('lastOpenedWithVersion'), [3], int(version.length), ...version.map((v) => int(v)), [0],
  );
  return concat(int(10), int(body.length), body);
}

/** Lo que el juego guarda del jugador de la PC (`~local_player`), en miniatura. */
export function playerNbt({ pos = [0.5, 65.62, 0.5], dim = 0, ints = /** @type {Record<string, number>} */ ({}) } = {}) {
  const float = (v) => new Uint8Array(new Float32Array([v]).buffer);
  return concat(
    [10], text(''), [9], text('Pos'), [5], int(pos.length), ...pos.map(float), [3], text('DimensionId'), i32(dim),
    ...Object.entries(ints).flatMap(([key, value]) => [[3], text(key), i32(value)]), [0],
  );
}
