// Qué tan distintos se ven dos colores (CIEDE2000), para las pruebas de los colores del mapa. Menos de 5
// cuesta verlo, y de 10 en adelante se nota de un vistazo.
// i18n: archivo sin textos

/** @typedef {[number, number, number]} Rgb */

/** @param {string} hex @returns {Rgb} */
export const rgb = (hex) => /** @type {Rgb} */ ([1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)));

function lab(color) {
  const [r, g, b] = color.map((v) => {
    const c = Math.min(255, v) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

const RAD = Math.PI / 180;
const cos = (deg) => Math.cos(deg * RAD);

/** @param {Rgb} p @param {Rgb} q */
export const colorDifference = (p, q) => labDifference(lab(p), lab(q));

/** La fórmula, entre dos colores en CIELAB. @param {number[]} p @param {number[]} q */
export function labDifference([L1, a1, b1], [L2, a2, b2]) {
  const flat = ((Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2) ** 7;
  const g = 1 + 0.5 * (1 - Math.sqrt(flat / (flat + 25 ** 7)));
  const [C1, C2] = [Math.hypot(a1 * g, b1), Math.hypot(a2 * g, b2)];
  const hue = (a, b) => (a || b ? (Math.atan2(b, a) / RAD + 360) % 360 : 0);
  const [h1, h2] = [hue(a1 * g, b1), hue(a2 * g, b2)];
  const gray = C1 * C2 === 0;
  const turn = gray ? 0 : ((h2 - h1 + 540) % 360) - 180;
  const H = 2 * Math.sqrt(C1 * C2) * Math.sin((turn / 2) * RAD);
  const h = gray ? h1 + h2 : (h1 + turn / 2 + 360) % 360;
  const L = (L1 + L2) / 2;
  const C = (C1 + C2) / 2;
  const T = 1 - 0.17 * cos(h - 30) + 0.24 * cos(2 * h) + 0.32 * cos(3 * h + 6) - 0.2 * cos(4 * h - 63);
  const l = (L2 - L1) / (1 + (0.015 * (L - 50) ** 2) / Math.sqrt(20 + (L - 50) ** 2));
  const c = (C2 - C1) / (1 + 0.045 * C);
  const t = H / (1 + 0.015 * C * T);
  const twist = -2 * Math.sqrt(C ** 7 / (C ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((h - 275) / 25) ** 2)) * RAD);
  return Math.sqrt(l * l + c * c + t * t + twist * c * t);
}
