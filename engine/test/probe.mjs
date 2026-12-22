// Herramienta de diagnóstico: lista las estructuras alrededor de un punto y,
// opcionalmente, guarda una imagen del mapa para compararla con otra fuente.
//
// Uso:
//   npm run probe -- --seed=-899768065723880815 --game=1.21.132 [--dim=overworld]
//                    [--radius=2000] [--x=0 --z=0] [--png=salida.png] [--json=salida.json]
//
// --game es la versión del juego; el motor elige su versión de generación.
// --version fuerza una versión del motor (p. ej. 1.21.60).

import { writeFileSync } from 'node:fs';
import { DIM, loadEngine } from '../index.mjs';
import { encodePng } from './png.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, '').split('=');
    return [k, v.join('=') || 'true'];
  }),
);

const engine = await loadEngine();
const version = args.version ? engine.versionByName(args.version) : engine.versionForGame(args.game ?? '99');
const dim = DIM[args.dim ?? 'overworld'];
const radius = Number(args.radius ?? 2000);
const cx = Number(args.x ?? 0);
const cz = Number(args.z ?? 0);
const area = { x0: cx - radius, z0: cz - radius, x1: cx + radius, z1: cz + radius };

const world = engine.world({ version: version.name, seed: args.seed ?? '0', dim });
const types = world.structureTypesHere();

const found = [];
for (const t of types) {
  for (const s of world.structures(t, area)) {
    // Las fortalezas se separan por cómo las pone Bedrock: junto a aldeas o en la cuadrícula.
    found.push(s.source ? { ...s, type: `${s.type} (${s.source === 'village' ? 'aldea' : 'cuadrícula'})` } : s);
  }
}
found.sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz));

console.log(`Motor: versión ${version.name} (juego ${args.game ?? '-'}), puente v${engine.bridgeVersion}`);
console.log(`Seed ${world.seed} · dim ${args.dim ?? 'overworld'} · área ±${radius} alrededor de (${cx}, ${cz})`);
if (dim === DIM.overworld) {
  const sp = world.estimateSpawn();
  console.log(`Spawn estimado: ${sp.x}, ${sp.z}`);
}
const byType = {};
for (const s of found) (byType[s.type] ??= []).push(s);
for (const [t, list] of Object.entries(byType)) {
  console.log(`\n${t} (${list.length})`);
  for (const s of list.slice(0, Number(args.limit ?? 8))) {
    const y = s.source ? world.structureY('stronghold', s.x, s.z) : null;
    const extra = y ? `   portal ${y.x} ${y.y} ${y.z}` : '';
    console.log(`  ${String(s.x).padStart(7)} ${String(s.z).padStart(7)}   dist ${Math.round(Math.hypot(s.x - cx, s.z - cz))}${extra}`);
  }
}

if (args.json) {
  writeFileSync(args.json, JSON.stringify({ seed: String(world.seed), version: version.name, dim: args.dim ?? 'overworld', area, structures: found }, null, 2));
  console.log(`\nJSON: ${args.json}`);
}

if (args.png) {
  // Imagen de biomas a escala 1:4 (1 píxel = 4 bloques) con las estructuras encima.
  const scale = Number(args.scale ?? 4);
  const w = Math.floor((2 * radius) / scale);
  const h = w;
  const ids = world.biomes({ scale, x: Math.floor(area.x0 / scale), z: Math.floor(area.z0 / scale), w, h, y: Number(args.y ?? 64) });
  const rgba = new Uint8Array(w * h * 4);
  const c = engine.biomeColors;
  for (let i = 0; i < w * h; i++) {
    const id = ids[i] & 255;
    rgba.set([c[id * 3], c[id * 3 + 1], c[id * 3 + 2], 255], i * 4);
  }
  const dot = (x, z, col, r = 3) => {
    const px = Math.floor((x - area.x0) / scale);
    const pz = Math.floor((z - area.z0) / scale);
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        const X = px + dx, Z = pz + dz;
        if (X < 0 || Z < 0 || X >= w || Z >= h) continue;
        const edge = Math.abs(dx) === r || Math.abs(dz) === r;
        rgba.set(edge ? [0, 0, 0, 255] : col, (Z * w + X) * 4);
      }
  };
  const palette = { village: [255, 220, 0, 255], monument: [0, 200, 255, 255], mansion: [140, 70, 20, 255], outpost: [120, 120, 120, 255] };
  for (const s of found) dot(s.x, s.z, palette[s.type] ?? [255, 255, 255, 255], s.type in palette ? 4 : 2);
  dot(cx, cz, [255, 0, 0, 255], 2);
  writeFileSync(args.png, encodePng(w, h, rgba));
  console.log(`PNG: ${args.png} (${w}x${h}, 1 px = ${scale} bloques)`);
}

world.dispose();
