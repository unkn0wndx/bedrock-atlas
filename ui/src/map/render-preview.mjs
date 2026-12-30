// Dibuja un área del mapa a PNG en Node con las MISMAS funciones del worker
// (createMapService de tiles.mjs) y la misma matemática de cuadros (view.mjs).
// Sirve para revisar sin navegador que los cuadros y las estructuras coinciden.
//
// Uso:
//   node ui/src/map/render-preview.mjs --out=preview.png
//     [--seed=-899768065723880815] [--gen=1.21.60] [--dim=overworld]
//     [--x0=-1500 --z0=-1500 --x1=1500 --z1=1500] [--scale=4]
//     [--types=village,monument,trial_chambers] [--fixture=engine/test/fixtures/<archivo>.json]
//
// Con --fixture se dibujan además, como anillos blancos, las posiciones esperadas
// de la fixture (comparadas contra Chunkbase), y se avisa si alguna no aparece.
// También compara píxel por píxel el mosaico de cuadros contra una sola llamada
// al motor para toda el área (así se detecta un corrimiento de una celda).

import { readFileSync, writeFileSync } from 'node:fs';
import { loadEngine } from '../../../engine/index.mjs';
import { encodePng } from '../../../engine/test/png.mjs';
import { paintIds } from './palette.mjs';
import { createMapService, mapY } from './tiles.mjs';
import { TILE_CELLS, structureTilesForRect, tileRect, tilesForRect } from './view.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, '').split('=');
    return [k, v.join('=') || 'true'];
  }),
);

const fixture = args.fixture ? JSON.parse(readFileSync(args.fixture, 'utf8')) : null;
const dim = args.dim ?? 'overworld';
const fxCase = fixture?.cases.find((c) => c.dim === dim) ?? null;
const world = { seed: args.seed ?? fixture?.seed ?? '-899768065723880815', genVersion: args.gen ?? fixture?.engineVersion ?? '1.21.60' };
const scale = Number(args.scale ?? 4);
const area = {
  x0: Number(args.x0 ?? fxCase?.area.x0 ?? -1500),
  z0: Number(args.z0 ?? fxCase?.area.z0 ?? -1500),
  x1: Number(args.x1 ?? fxCase?.area.x1 ?? 1500),
  z1: Number(args.z1 ?? fxCase?.area.z1 ?? 1500),
};
// La imagen empieza en un borde de celda para que 1 píxel = 1 celda exacta.
const ox = Math.floor(area.x0 / scale) * scale;
const oz = Math.floor(area.z0 / scale) * scale;
const W = Math.ceil((area.x1 - ox) / scale);
const H = Math.ceil((area.z1 - oz) / scale);

const engine = await loadEngine();
const service = createMapService(engine);

// 1. Mosaico con la función de cuadros del worker.
const rgba = new Uint8ClampedArray(W * H * 4);
const rect = { x0: ox, z0: oz, x1: ox + W * scale, z1: oz + H * scale };
let tiles = 0;
for (const t of tilesForRect(rect, scale)) {
  const { result } = service.handle('tile', { world, dim, scale, tx: t.tx, tz: t.tz });
  const r = tileRect(scale, t.tx, t.tz);
  const px0 = (r.x0 - ox) / scale;
  const pz0 = (r.z0 - oz) / scale;
  for (let j = 0; j < TILE_CELLS; j++) {
    const y = pz0 + j;
    if (y < 0 || y >= H) continue;
    for (let i = 0; i < TILE_CELLS; i++) {
      const x = px0 + i;
      if (x < 0 || x >= W) continue;
      const s = (j * TILE_CELLS + i) * 4;
      const d = (y * W + x) * 4;
      rgba[d] = result.pixels[s];
      rgba[d + 1] = result.pixels[s + 1];
      rgba[d + 2] = result.pixels[s + 2];
      rgba[d + 3] = 255;
    }
  }
  tiles++;
}

// 2. Lo mismo en una sola llamada al motor: debe ser idéntico.
const gen = engine.world({ version: world.genVersion, seed: world.seed, dim: { overworld: 0, nether: -1, end: 1 }[dim] });
const direct = paintIds(gen.biomes({ scale, x: ox / scale, z: oz / scale, w: W, h: H, y: mapY(gen) }), service.palette);
gen.dispose();
let diff = 0;
for (let i = 0; i < direct.length; i++) if (direct[i] !== rgba[i]) diff++;

// 3. Estructuras con la función del worker, por cuadros como en la app.
const types = args.types ? args.types.split(',') : Object.keys(fxCase?.expect ?? { village: 1, monument: 1, trial_chambers: 1 });
const found = {};
for (const st of structureTilesForRect(rect)) {
  const res = service.handle('structures', { world, dim, types, rect: st }).result;
  for (const [type, list] of Object.entries(res)) {
    for (const p of list) if (p.x >= area.x0 && p.x <= area.x1 && p.z >= area.z0 && p.z <= area.z1) (found[type] ??= []).push(p);
  }
}

const COLORS = { village: [255, 220, 0], monument: [0, 200, 255], trial_chambers: [255, 80, 200], fortress: [255, 60, 60], bastion_remnant: [40, 40, 40] };
function plot(x, z, color, r, ring = false) {
  // El centro del bloque (x, z) en píxeles de la imagen.
  const cx = Math.floor((x - ox) / scale);
  const cz = Math.floor((z - oz) / scale);
  for (let dz = -r; dz <= r; dz++) {
    for (let dx = -r; dx <= r; dx++) {
      const X = cx + dx;
      const Z = cz + dz;
      if (X < 0 || Z < 0 || X >= W || Z >= H) continue;
      const edge = Math.max(Math.abs(dx), Math.abs(dz)) === r;
      if (ring && !edge) continue;
      const c = ring ? [255, 255, 255] : edge ? [0, 0, 0] : color;
      rgba.set([...c, 255], (Z * W + X) * 4);
    }
  }
}
for (const [type, list] of Object.entries(found)) for (const p of list) plot(p.x, p.z, COLORS[type] ?? [255, 255, 255], 3);

let missing = 0;
if (fxCase) {
  for (const [type, list] of Object.entries(fxCase.expect)) {
    for (const [x, z] of list) {
      plot(x, z, null, 6, true);
      if (!(found[type] ?? []).some((p) => p.x === x && p.z === z)) {
        missing++;
        console.log(`FALTA ${type} en ${x}, ${z}`);
      }
    }
  }
  if (fxCase.spawn) {
    const sp = service.handle('spawn', { world }).result;
    console.log(`Spawn: ${sp.x}, ${sp.z} (fixture: ${fxCase.spawn.x}, ${fxCase.spawn.z})`);
    plot(sp.x, sp.z, [255, 0, 0], 2);
  }
}

const out = args.out ?? 'preview.png';
writeFileSync(out, encodePng(W, H, new Uint8Array(rgba.buffer)));
console.log(`Seed ${world.seed} · generación ${world.genVersion} · ${dim} · escala 1:${scale}`);
console.log(`Área X ${area.x0}..${area.x1}, Z ${area.z0}..${area.z1} → ${W}×${H} px, ${tiles} cuadros`);
console.log(`Mosaico vs. una sola llamada al motor: ${diff === 0 ? 'idénticos' : `${diff} bytes distintos`}`);
for (const [type, list] of Object.entries(found)) console.log(`${type}: ${list.map((p) => `${p.x},${p.z}`).join('  ')}`);
if (fxCase) console.log(missing ? `${missing} posiciones de la fixture no aparecen` : 'Todas las posiciones de la fixture aparecen');
console.log(`PNG: ${out}`);
service.dispose();
process.exitCode = diff || missing ? 1 : 0;
