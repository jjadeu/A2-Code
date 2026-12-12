// Seeded randomness + smooth 3D value noise (no dependencies).

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRand(seed = 1) {
  const r = mulberry32(seed);
  const f = () => r();
  f.range = (a, b) => a + (b - a) * r();
  f.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  f.pick = (arr) => arr[Math.floor(r() * arr.length)];
  f.gauss = () => {
    let u = 0, v = 0;
    while (u === 0) u = r();
    while (v === 0) v = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  // uniform direction on a sphere
  f.dir = () => {
    const z = r() * 2 - 1, a = r() * Math.PI * 2, q = Math.sqrt(1 - z * z);
    return [Math.cos(a) * q, z, Math.sin(a) * q];
  };
  return f;
}

function mixBits(h) {
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

/** Smooth value noise in [0,1]. */
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = smooth(x - xi), yf = smooth(y - yi), zf = smooth(z - zi);
  // hash of the 8 surrounding lattice points (per-axis products computed once)
  const x0 = Math.imul(xi, 374761393), x1 = Math.imul(xi + 1, 374761393);
  const y0 = Math.imul(yi, 668265263), y1 = Math.imul(yi + 1, 668265263);
  const z0 = Math.imul(zi, 1442695041), z1 = Math.imul(zi + 1, 1442695041);
  const a = mixBits(x0 ^ y0 ^ z0), b = mixBits(x1 ^ y0 ^ z0), c = mixBits(x0 ^ y1 ^ z0), d = mixBits(x1 ^ y1 ^ z0);
  const e = mixBits(x0 ^ y0 ^ z1), f = mixBits(x1 ^ y0 ^ z1), g = mixBits(x0 ^ y1 ^ z1), h = mixBits(x1 ^ y1 ^ z1);
  const p = a + (b - a) * xf, q = c + (d - c) * xf, r = e + (f - e) * xf, s = g + (h - g) * xf;
  const u = p + (q - p) * yf, v = r + (s - r) * yf;
  return u + (v - u) * zf;
}
/** Fractal noise in roughly [0,1]. */
export function fbm(x, y, z, oct = 3) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise3(x * f, y * f, z * f); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export { lerp };
