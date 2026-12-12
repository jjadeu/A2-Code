// Samplers that decide where dots go. Surfaces are computed at full geometric
// detail; dots are then placed by Poisson-disc rejection (a minimum distance
// that varies with light, cracks and contours). Result: few dots, none of them
// clumping, and the form still reads.
import * as THREE from 'three';
import { fbm, noise3, clamp, smoothstep, lerp } from './rand.js';

// light from the upper left, towards the viewer
const L = (() => { const v = [-0.5, 0.66, 0.56], l = Math.hypot(...v); return v.map((x) => x / l); })();
export const lit = (nx, ny, nz) => Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);

/** Spatial hash for minimum-distance tests. */
export class Spacing {
  constructor(cell = 0.15) { this.cell = cell; this.map = new Map(); }
  _k(i, j, k) { return (i + 2048) + (j + 2048) * 4096 + (k + 2048) * 16777216; }
  free(x, y, z, r) {
    const c = this.cell, i = Math.floor(x / c), j = Math.floor(y / c), k = Math.floor(z / c), r2 = r * r;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) {
      const s = this.map.get(this._k(i + a, j + b, k + d));
      if (!s) continue;
      for (let q = 0; q < s.length; q += 3) {
        const dx = s[q] - x, dy = s[q + 1] - y, dz = s[q + 2] - z;
        if (dx * dx + dy * dy + dz * dz < r2) return false;
      }
    }
    return true;
  }
  add(x, y, z) {
    const c = this.cell, key = this._k(Math.floor(x / c), Math.floor(y / c), Math.floor(z / c));
    const s = this.map.get(key);
    if (s) s.push(x, y, z); else this.map.set(key, [x, y, z]);
  }
}

/**
 * Poisson fill. `cand()` → null or { p, r, tone, size, oid }.
 * Pass 1 is the sparse overview; pass 2 packs finer dots between them, tagged
 * `near` so they only appear when the camera is close.
 */
function fill(cloud, cand, tries, detail = 0.58) {
  const sp = new Spacing(0.16);
  for (const [k, near, n] of [[1, 0, tries], [detail, 1, detail ? tries : 0]]) {
    for (let i = 0; i < n; i++) {
      const c = cand();
      if (!c) continue;
      const r = Math.min(0.16, c.r * k);
      if (!sp.free(c.p[0], c.p[1], c.p[2], r)) continue;
      sp.add(c.p[0], c.p[1], c.p[2]);
      cloud.pt(c.p[0], c.p[1], c.p[2], c.tone * (near ? 0.75 : 1), c.size * (near ? 0.75 : 1), c.oid, c.sway || 0, near);
    }
  }
}

/** Height field sampled on a regular grid: smooth lookups, slopes and a shell. */
class Field {
  constructor(u0, u1, v0, v1, step, fn) {
    this.u0 = u0; this.v0 = v0; this.step = step;
    this.nu = Math.ceil((u1 - u0) / step) + 1; this.nv = Math.ceil((v1 - v0) / step) + 1;
    const ch = () => new Float32Array(this.nu * this.nv);
    this.h = ch(); this.d = ch(); this.e = ch(); this.g = ch(); // height, edge distance, two free channels
    for (let j = 0; j < this.nv; j++) for (let i = 0; i < this.nu; i++) {
      const [h, d, e = 0, g = 0] = fn(u0 + i * step, v0 + j * step), o = j * this.nu + i;
      this.h[o] = h; this.d[o] = d; this.e[o] = e; this.g[o] = g;
    }
  }
  _bi(a, u, v) {
    const x = clamp((u - this.u0) / this.step, 0, this.nu - 1.001), y = clamp((v - this.v0) / this.step, 0, this.nv - 1.001);
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, n = this.nu, o = j * n + i;
    return lerp(lerp(a[o], a[o + 1], fx), lerp(a[o + n], a[o + n + 1], fx), fy);
  }
  at(u, v) { return this._bi(this.h, u, v); }
  dist(u, v) { return this._bi(this.d, u, v); }
  slope(u, v) {
    const s = this.step;
    return [(this.at(u + s, v) - this.at(u - s, v)) / (2 * s), (this.at(u, v + s) - this.at(u, v - s)) / (2 * s)];
  }
}

/** Break straight polygon edges into an irregular natural contour. */
function roughen(poly, r, amt, levels = 3) {
  let pts = poly;
  for (let l = 0; l < levels; l++) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
      out.push(a);
      if (len > 0.12) {
        const k = (r() - 0.5) * 2 * amt * Math.min(len, 1.2), t = 0.35 + r() * 0.3;
        out.push([a[0] + dx * t - (dy / len) * k, a[1] + dy * t + (dx / len) * k]);
      }
    }
    pts = out;
  }
  return pts;
}

function signedDist(poly, x, y) {
  let inside = false, best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    const dx = bx - ax, dy = by - ay;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1));
    best = Math.min(best, Math.hypot(ax + dx * t - x, ay + dy * t - y));
  }
  return inside ? best : -best;
}

/** Rounded cushions (cellular bumps), used for moss. 0..1 */
function cushions(x, y, f, seed) {
  const X = x * f, Y = y * f, i = Math.floor(X), j = Math.floor(Y);
  let m = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const cx = i + a + noise3(i + a + 0.5, j + b + 0.5, seed) * 0.9, cy = j + b + noise3(j + b + 0.5, i + a + 0.5, seed + 9) * 0.9;
    const d2 = (X - cx) ** 2 + (Y - cy) ** 2;
    m = Math.max(m, 1 - d2 * 0.9);
  }
  return Math.sqrt(Math.max(0, m));
}

const bounds = (poly) => poly.reduce((b, p) => [Math.min(b[0], p[0]), Math.max(b[1], p[0]), Math.min(b[2], p[1]), Math.max(b[3], p[1])], [1e9, -1e9, 1e9, -1e9]);

/**
 * Rock: an irregular outline raised into a relief of broken planes, ledges and
 * cracks. Dots gather on lit planes, edges and fissures; shadow stays sparse.
 */
export function rock(cloud, shell, r, o) {
  const { poly, z = 0, depth = 0.7, bevel = 0.5, seed = 1, oid = 0, rough = 0.1, gap = 1, tilt = 0, mossOid = null, mossBelow = 0, tone = 1 } = o;
  const P = roughen(poly, r, rough);
  const [x0, x1, y0, y1] = bounds(P);
  const crack = (x, y) => Math.min(
    Math.abs(fbm(x * 0.75 + seed, y * 0.42, seed * 0.7, 3) - 0.5),
    Math.abs(fbm(x * 0.5, y * 1.1 + seed, seed * 1.9, 3) - 0.44) * 1.3,
  );
  const f = new Field(x0, x1, Math.max(y0, -0.3), y1, 0.07, (x, y) => {
    const d = signedDist(P, x, y);
    if (d < -0.12) return [z, d];
    const k = clamp(d / bevel), prof = Math.sqrt(1 - (1 - k) * (1 - k));
    const wx = x + fbm(x * 0.8, y * 0.8, seed) * 0.8, wy = y + fbm(x * 0.7, y * 0.7, seed + 4) * 0.8;
    // big slanted planes that break against each other
    const fold = (v) => Math.abs((((v % 1) + 1) % 1) - 0.5) * 2;
    const planes = fold(wx * 0.72 - wy * 0.2 + seed * 0.37) * 0.62 + fold(wx * 1.5 - wy * 0.85 + seed * 0.61) * 0.27 + fold(wx * 0.5 + wy * 1.9 + seed) * 0.11;
    // slate ledges
    const s = fbm(wx * 0.8, wy * 0.5, seed * 1.3, 3) * 6, led = (Math.floor(s) + smoothstep(0.72, 1, s - Math.floor(s))) / 6;
    const grain = fbm(x * 4.5, y * 2.2, seed * 2.1, 2) - 0.5;
    return [z + tilt * (x - x0) + prof * depth * (0.4 + 0.8 * planes + 0.95 * (led - 0.35)) + grain * 0.1 * k, d, crack(x, y), smoothstep(0.3, 0.7, fbm(x * 1.1, y * 1.1, seed + 20, 2))];
  });
  const area = (x1 - x0) * (y1 - y0);
  fill(cloud, () => {
    const x = r.range(x0, x1), y = r.range(Math.max(y0, -0.3), y1);
    const d = f.dist(x, y);
    if (d < 0.012) return null;
    const [hx, hy] = f.slope(x, y), n = 1 / Math.hypot(hx, hy, 1);
    const li = clamp((lit(-hx * n, -hy * n, n) - 0.3) / 0.58); // stretch the contrast between broken planes
    const edge = d < 0.045, cr = f._bi(f.e, x, y) < 0.0095, patch = f._bi(f.g, x, y);
    let gapR = lerp(0.1, 0.042, clamp(li * 0.95 + patch * 0.4 - 0.2)) * gap;
    if (cr) gapR = 0.036; if (edge) gapR = 0.036;
    const mossy = mossOid != null && y < mossBelow && fbm(x * 1.3, y * 1.3, seed + 31, 2) > 0.36 + 0.4 * clamp(y / mossBelow);
    if (mossy) return { p: [x, y, f.at(x, y) + r() * 0.05], r: 0.055, tone: 0.3 + 0.45 * r(), size: 0.5, oid: mossOid };
    return {
      p: [x, y, f.at(x, y)], r: gapR,
      tone: clamp((0.3 + 0.7 * li) * (edge || cr ? 1.2 : 1) * r.range(0.82, 1.08) * tone),
      size: (edge || cr ? 0.72 : 0.54 + 0.38 * li) * r.range(0.82, 1.2), oid,
    };
  }, Math.round(area * 1900));
  shell.grid(f.nv, f.nu, (j, i) => [f.u0 + i * f.step, f.v0 + j * f.step, f.h[j * f.nu + i] - 0.05], (j, i) => f.d[j * f.nu + i] > 0.0);
  return f;
}

/** Moss-covered boulder: same relief idea, but soft cushions and fine dots. */
export function mossBoulder(cloud, shell, r, o) {
  const { poly, z = 0, depth = 0.8, bevel = 0.9, seed = 1, oid = 0 } = o;
  const P = roughen(poly, r, 0.07);
  const [x0, x1, y0, y1] = bounds(P);
  const f = new Field(x0, x1, Math.max(y0, -0.3), y1, 0.05, (x, y) => {
    const d = signedDist(P, x, y), k = clamp(d / bevel), prof = Math.sqrt(1 - (1 - k) * (1 - k));
    return [z + prof * depth * (0.75 + 0.5 * (fbm(x * 0.9, y * 0.9, seed) - 0.3)) + (cushions(x, y, 2.6, seed) * 0.16 + cushions(x, y, 6, seed + 3) * 0.045) * prof, d];
  });
  fill(cloud, () => {
    const x = r.range(x0, x1), y = r.range(y0, y1), d = f.dist(x, y);
    if (d < 0.01 || y < -0.2) return null;
    const [hx, hy] = f.slope(x, y), n = 1 / Math.hypot(hx, hy, 1), li = lit(-hx * n, -hy * n, n);
    return {
      p: [x, y, f.at(x, y) + r() * 0.025], r: lerp(0.1, 0.034, smoothstep(0.25, 0.95, li)),
      tone: clamp(0.14 + 0.86 * smoothstep(0.2, 0.95, li) * r.range(0.75, 1.1)), size: r.range(0.4, 0.6), oid,
    };
  }, Math.round((x1 - x0) * (y1 - y0) * 2600));
  shell.grid(f.nv, f.nu, (j, i) => [f.u0 + i * f.step, f.v0 + j * f.step, f.h[j * f.nu + i] - 0.05], (j, i) => f.d[j * f.nu + i] > 0);
  return f;
}

/** Moss ground: height field over x/z. `height(x,z)`, `density(x,z)` 0..1. */
export function mossGround(cloud, shell, r, o) {
  const { x0, x1, z0, z1, height, density, oid = 0, flat, fine } = o;
  const f = new Field(x0, x1, z0, z1, 0.1, (x, z) => {
    const c = cushions(x, z, 1.15, 3.3) * 0.36 + cushions(x, z, 3.4, 8.1) * 0.09;
    const fl = flat(x, z);
    return [height(x, z) + c * (1 - fl) + cushions(x, z, 3, 8.1) * 0.075 * fl, 1];
  });
  fill(cloud, () => {
    const focus = r() < 0.5; // half of the tries go to the moss the camera will visit
    const x = focus ? r.range(...fine.x) : r.range(x0, x1), z = focus ? r.range(...fine.z) : r.range(z0, z1), k = density(x, z);
    if (r() > k * 1.5) return null;
    const [hx, hz] = f.slope(x, z), n = 1 / Math.hypot(hx, 1, hz), li = smoothstep(0.4, 0.98, lit(-hx * n, n, -hz * n)), fl = flat(x, z);
    return {
      p: [x, f.at(x, z) + r() * 0.02, z], r: lerp(lerp(0.15, 0.085, k), 0.042, clamp(k * li * (1.15 - 0.3 * fl))),
      tone: clamp((0.13 + 0.85 * li) * r.range(0.7, 1.1)) * (1 - fl * 0.3), size: r.range(0.46, 0.68), oid,
    };
  }, Math.round((x1 - x0) * (z1 - z0) * 700), 0.56);
  shell.grid(f.nv, f.nu, (j, i) => [f.u0 + i * f.step, f.h[j * f.nu + i] - 0.04, f.v0 + j * f.step]);
  return f;
}

/** A lumpy moss cushion sitting on the ground. */
export function mossCushion(cloud, shell, r, o) {
  const { c, rad, oid = 0, seed = r() * 90 } = o;
  const surf = (d, k = 1) => {
    const b = (0.72 + 0.5 * fbm(d[0] * 1.6 + seed, d[1] * 1.6, d[2] * 1.6, 2) + 0.07 * noise3(d[0] * 7 + seed, d[1] * 7, d[2] * 7)) * k;
    return [c[0] + d[0] * rad[0] * b, c[1] + d[1] * rad[1] * b, c[2] + d[2] * rad[2] * b];
  };
  fill(cloud, () => {
    const d = r.dir();
    if (d[1] < -0.1) return null;
    const n = [d[0] / rad[0], d[1] / rad[1], d[2] / rad[2]], l = Math.hypot(...n);
    const li = smoothstep(0.1, 0.95, lit(n[0] / l, n[1] / l, n[2] / l) + (noise3(d[0] * 5 + seed, d[1] * 5, d[2] * 5) - 0.5) * 0.35);
    return { p: surf(d), r: lerp(0.085, 0.033, li), tone: clamp((0.18 + 0.82 * li) * r.range(0.75, 1.08)), size: r.range(0.45, 0.68), oid };
  }, Math.round(1500 * (rad[0] * rad[2] * 6 + 0.15)), 0.62);
  shell.grid(7, 13, (i, j) => { const a = (i / 6) * 1.65, b = (j / 12) * Math.PI * 2; return surf([Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)], 0.9); });
}

/**
 * Woody limb. `pts` = [x, y, z, radius]. Irregular lobed cross-section that
 * twists along the length, wandering centre line, bark ridges.
 */
export function limb(cloud, shell, r, pts, o = {}) {
  const { oid = 0, dead = false, seed = r() * 50, lobes = 3, twist = 3, wander = 0.6, sway = 0, gap = 1 } = o;
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal');
  const len = curve.getLength(), N = Math.max(6, Math.ceil(len / 0.045));
  const C = [], R = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = curve.getUtoTmapping(t), k = u * (pts.length - 1), a = Math.min(pts.length - 2, Math.floor(k));
    const rad = lerp(pts[a][3], pts[a + 1][3], k - a);
    const p = curve.getPoint(u), s = t * len, w = wander * (0.02 + rad * 0.55) * smoothstep(0, 0.1, t);
    C.push(new THREE.Vector3(p.x + (fbm(s * 2.4, seed, 1) - 0.5) * 2 * w, p.y + (fbm(s * 2.4, seed, 7) - 0.5) * 2 * w, p.z + (fbm(s * 2.4, seed, 13) - 0.5) * 2 * w));
    R.push(rad);
  }
  // parallel-transport frames
  const T = C.map((_, i) => C[Math.min(N, i + 1)].clone().sub(C[Math.max(0, i - 1)]).normalize());
  const A = [], B = [];
  let a0 = new THREE.Vector3(0, 0, 1).cross(T[0]); if (a0.lengthSq() < 1e-4) a0.set(1, 0, 0); a0.normalize();
  for (let i = 0; i <= N; i++) {
    a0 = a0.clone().addScaledVector(T[i], -a0.dot(T[i])).normalize();
    A.push(a0); B.push(new THREE.Vector3().crossVectors(T[i], a0));
  }
  const surf = (t, ang, k = 1) => {
    const x = clamp(t) * N, i = Math.min(N - 1, Math.floor(x)), f = x - i, s = t * len;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const rad = lerp(R[i], R[i + 1], f), tw = ang * lobes + s * twist + seed;
    const ridge = 0.5 + 0.5 * Math.cos(tw * 2 + fbm(s * 3, ca, sa) * 5);
    const q = rad * k * (0.86 + 0.2 * Math.cos(tw) + 0.42 * (fbm(s * 3.2 + seed, ca * 1.1, sa * 1.1, 2) - 0.45));
    const d = [0, 1, 2].map((c) => {
      const g = (v) => v.getComponent(c);
      return (g(A[i]) * ca + g(B[i]) * sa) * (1 - f) + (g(A[i + 1]) * ca + g(B[i + 1]) * sa) * f;
    });
    const c = [0, 1, 2].map((m) => lerp(C[i].getComponent(m), C[i + 1].getComponent(m), f));
    return { p: [c[0] + d[0] * q, c[1] + d[1] * q, c[2] + d[2] * q], d, ridge, rad };
  };
  const meanR = R.reduce((s, v) => s + v, 0) / R.length;
  fill(cloud, () => {
    const t = r(), s = surf(t, r() * Math.PI * 2);
    const li = lit(s.d[0], s.d[1], s.d[2]);
    const g = clamp(0.03 + s.rad * 0.055, 0.03, 0.048) * gap * lerp(1.45, 0.8, clamp(li * 0.8 + s.ridge * 0.4));
    return {
      p: s.p, r: g, oid, sway: sway * t,
      tone: dead ? r.range(0.85, 1) : clamp((0.3 + 0.75 * li) * (0.6 + 0.55 * s.ridge) * r.range(0.85, 1.12)),
      size: (dead ? 0.74 : 0.5 + 0.3 * s.ridge * li) * r.range(0.85, 1.15),
    };
  }, Math.round(120 + len * (meanR + 0.02) * 8000), dead ? 0 : 0.62);
  // two or three grain lines follow the twist
  const strands = meanR > 0.1 ? 3 : 1;
  for (let q = 0; q < strands; q++) {
    const line = [];
    for (let i = 0; i <= N; i += 2) line.push(surf(i / N, (q / strands) * Math.PI * 2 + 0.6 - ((i / N) * len * twist) / lobes, 1.01).p);
    cloud.polyline(line, dead ? 0.7 : 0.5, oid, 0);
  }
  if (meanR > 0.03) {
    const rows = Math.ceil(N / 2) + 1;
    shell.grid(rows, 11, (i, j) => surf(i / (rows - 1), (j / 10) * Math.PI * 2, 0.84).p);
  }
  return { C, R, surf, len, at: (t) => { const x = clamp(t) * N, i = Math.min(N - 1, Math.floor(x)); return C[i].clone().lerp(C[i + 1], x - i); } };
}

/** Hair-thin twig: a thin line plus evenly spaced dots that fade outwards. */
export function twig(cloud, r, pts, o = {}) {
  const { oid = 0, tone = 0.55, step = 0.05, sway = 0, near = 0, size = 0.5 } = o;
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const n = Math.max(3, Math.round(curve.getLength() / step)), sp = curve.getSpacedPoints(n);
  for (let i = 0; i <= n; i++) {
    if (i) cloud.ln(sp[i - 1].toArray(), sp[i].toArray(), tone * 0.8, oid, sway, near);
    cloud.pt(sp[i].x, sp[i].y, sp[i].z, tone * r.range(0.8, 1.1), size * (1.25 - 0.5 * (i / n)), oid, sway, near);
  }
  return curve;
}

/**
 * Juniper foliage cluster: an uneven flattened mass covered with sprigs. A
 * sprig is 2–4 short needle strokes of a few dots, pointing up and outward
 * along the branch direction. Dark gaps between clusters are kept on purpose.
 */
export function foliage(cloud, shell, r, o) {
  const { c, rad, grow = [0, 1, 0], oid = 0, sway = 0.008, seed = r() * 99, density = 1, tone = 1 } = o;
  const bump = (d) => 0.62 + 0.8 * fbm(d[0] * 1.7 + seed, d[1] * 1.7, d[2] * 1.7 + seed, 3);
  const surf = (d, k = 1) => { const b = bump(d) * k; return [c[0] + d[0] * rad[0] * b, c[1] + d[1] * rad[1] * b * (d[1] < 0 ? 0.6 : 1), c[2] + d[2] * rad[2] * b]; };
  const sp = new Spacing(0.16);
  const tips = [];
  const n = Math.round(700 * density);
  for (let i = 0; i < n; i++) {
    const d = r.dir();
    if (d[1] < -0.5 || d[2] < -0.75) continue;
    const p = surf(d, 0.9);
    const hollow = fbm(p[0] * 4.2, p[1] * 4.2, p[2] * 4.2 + seed, 2);          // uneven density inside the cluster
    if (!sp.free(p[0], p[1], p[2], lerp(0.072, 0.15, smoothstep(0.35, 0.7, hollow)))) continue;
    sp.add(...p); tips.push(p);
    const li = clamp(0.5 + 0.5 * d[1] + 0.2 * d[2] - 0.12 * d[0]);
    const g = [d[0] * 0.75 + grow[0] * 0.7, Math.max(-0.1, d[1]) * 0.6 + 0.5 + grow[1] * 0.35, d[2] * 0.75 + grow[2] * 0.5];
    const strokes = r.int(2, 3);
    for (let s = 0; s < strokes; s++) {
      const q = [g[0] + r.gauss() * 0.42, g[1] + r.gauss() * 0.3, g[2] + r.gauss() * 0.42], l = Math.hypot(...q) || 1;
      const L2 = r.range(0.07, 0.155), k = 3;
      for (let j = s ? 1 : 0; j <= k; j++) {
        const u = j / k, near = j === 1 ? 1 : 0;
        cloud.pt(p[0] + (q[0] / l) * L2 * u, p[1] + (q[1] / l) * L2 * u, p[2] + (q[2] / l) * L2 * u,
          clamp((0.2 + 0.62 * li) * (0.55 + 0.6 * u) * r.range(0.85, 1.12) * tone), (0.66 - 0.2 * u) * r.range(0.85, 1.2), oid, sway * (1 + u), near);
      }
    }
  }
  shell.grid(9, 13, (i, j) => {
    const a = (i / 8) * Math.PI, b = (j / 12) * Math.PI * 2;
    return surf([Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)], 0.68);
  });
  return tips;
}

/** Evenly spaced dots over an ellipsoid (small creatures, fruit, buds). */
export function bead(cloud, r, o) {
  const { c, rad, n = 80, tone = 0.8, tone2 = tone, oid = 0, sway = 0, size = 0.6, near = 0, half = false } = o;
  for (let i = 0; i < n; i++) {
    const y = half ? 1 - i / n : 1 - (2 * (i + 0.5)) / n, q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996;
    const d = [Math.cos(a) * q, y, Math.sin(a) * q];
    cloud.pt(c[0] + d[0] * rad[0], c[1] + d[1] * rad[1], c[2] + d[2] * rad[2], lerp(tone2, tone, lit(...d)) * r.range(0.9, 1.08), size * r.range(0.85, 1.15), oid, sway, near);
  }
}

/** Leaf / petal: dotted contour, dotted midrib and veins, very sparse blade. */
export function leaf(cloud, r, o) {
  const { base, dir, nrm, length = 0.4, width = 0.13, oid = 0, sway = 0.006, tone = 0.9, veins = 4, curl = 0.15, shape = 'leaf', step = 0.026, near = 0, shell = null, size = 0.6 } = o;
  const D = new THREE.Vector3(...dir).normalize(), N = new THREE.Vector3(...nrm).normalize();
  const S = new THREE.Vector3().crossVectors(D, N).normalize();
  N.crossVectors(S, D).normalize();
  const half = (u) => (shape === 'petal' ? width * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.06)), 0.5)
    : shape === 'sepal' ? width * Math.pow(Math.sin(Math.PI * u), 0.85)
      : width * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.82)), 0.85));
  const at = (u, v) => {
    const b = -curl * length * u * u + (curl * 0.6 * v * v) / width;
    return [0, 1, 2].map((k) => base[k] + D.getComponent(k) * u * length + S.getComponent(k) * v + N.getComponent(k) * b);
  };
  const dots = (path, t, s, nr) => {
    let prev = null, acc = step;
    for (const p of path) {
      if (prev) acc += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
      prev = p;
      if (acc >= step) { acc = 0; cloud.pt(p[0], p[1], p[2], t * r.range(0.9, 1.08), s * r.range(0.85, 1.15), oid, sway, nr); }
    }
  };
  for (const s of [-1, 1]) {
    const path = [];
    for (let k = 0; k <= 80; k++) path.push(at(k / 80, s * half(k / 80)));
    dots(path, tone, size, near);
    cloud.polyline(path.filter((_, i) => i % 5 === 0), tone * 0.8, oid, sway, near);
  }
  const mid = []; for (let k = 0; k <= 50; k++) mid.push(at(k / 50, 0));
  dots(mid, tone * 0.75, size * 0.75, near);
  cloud.polyline(mid.filter((_, i) => i % 5 === 0), tone * 0.8, oid, sway, near);
  for (let k = 1; k <= veins; k++) for (const s of [-1, 1]) {
    const u = k / (veins + 1.4), path = [];
    for (let q = 0; q <= 14; q++) { const w = u + 0.17 * (q / 14); path.push(at(Math.min(0.97, w), s * half(Math.min(0.97, w)) * 0.92 * (q / 14))); }
    dots(path, tone * 0.5, size * 0.6, 1);
    cloud.polyline([path[0], path[7], path[14]], tone * 0.6, oid, sway, 1);
  }
  shell?.grid(9, 5, (i, j) => { const u = i / 8; const p = at(u, (j / 2 - 1) * half(u) * 0.9); return [p[0] - N.x * 0.02, p[1] - N.y * 0.02, p[2] - N.z * 0.02]; });
}

/** Phalaenopsis flower: 3 sepals, 2 broad petals, lip and column. */
export function orchidFlower(cloud, shell, r, o) {
  const { c, facing = [0, 0, 1], up = [0, 1, 0], s = 0.25, oid = 0, sway = 0.008, near = 0 } = o;
  const F = new THREE.Vector3(...facing).normalize(), R = new THREE.Vector3().crossVectors(new THREE.Vector3(...up), F).normalize(), U = new THREE.Vector3().crossVectors(F, R);
  for (const [deg, len, w, shape] of [[90, 0.95, 0.27, 'sepal'], [215, 0.9, 0.25, 'sepal'], [325, 0.9, 0.25, 'sepal'], [14, 1, 0.5, 'petal'], [166, 1, 0.5, 'petal']]) {
    const a = ((deg + r.range(-5, 5)) * Math.PI) / 180;
    const f = shape === 'petal' ? 0.012 : 0;
    leaf(cloud, r, {
      base: [0, 1, 2].map((k) => c[k] + F.getComponent(k) * f), dir: R.clone().multiplyScalar(Math.cos(a)).addScaledVector(U, Math.sin(a)).toArray(), nrm: F.toArray(),
      length: len * s, width: w * s, oid, sway, shape, curl: -0.1, veins: 4, step: 0.019, tone: 0.95, size: 0.46, shell, near,
    });
  }
  const off = (u, f) => [0, 1, 2].map((k) => c[k] + U.getComponent(k) * u * s + F.getComponent(k) * f * s);
  bead(cloud, r, { c: off(-0.2, 0.18), rad: [0.15 * s, 0.12 * s, 0.12 * s], n: 26, tone: 0.7, tone2: 0.35, oid, sway, size: 0.4 });
  bead(cloud, r, { c: off(0.03, 0.14), rad: [0.06 * s, 0.08 * s, 0.06 * s], n: 10, tone: 1, oid, sway, size: 0.45 });
}