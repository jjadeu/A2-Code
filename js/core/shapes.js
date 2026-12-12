// Organic point-cloud samplers. Invisible maths (curves, polygons, height
// functions) only guides where dots go; nothing here produces a solid surface.
import * as THREE from 'three';
import { fbm, noise3, clamp, smoothstep } from './rand.js';

export const PALETTE = {
  stone: [0.66, 0.66, 0.69],
  stoneWarm: [0.64, 0.58, 0.53],
  moss: [0.46, 0.64, 0.26],
  mossLight: [0.62, 0.78, 0.34],
  foliage: [0.56, 0.68, 0.46],
  silver: [0.7, 0.76, 0.68],
  bark: [0.52, 0.42, 0.34],
  deadwood: [0.92, 0.9, 0.86],
  soil: [0.42, 0.34, 0.28],
  petal: [0.96, 0.86, 0.9],
  petalDeep: [0.86, 0.34, 0.48],
  stem: [0.5, 0.62, 0.36],
  white: [0.9, 0.9, 0.92],
};

export const vary = (c, r, amt = 0.12) => {
  const k = 1 + (r() - 0.5) * 2 * amt;
  return [c[0] * k, c[1] * k, c[2] * k];
};
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export { mix };

/**
 * Branch / trunk: dots scattered over a tube that follows a curve, with a few
 * longitudinal strands drawn as thin lines.
 */
export function tube(cloud, r, points, o) {
  const {
    r0 = 0.3, r1 = 0.1, n = 2000, col = PALETTE.bark, oid = 0, sway = 0,
    strands = 3, rough = 0.25, size = [0.6, 1.2], topCol = null, topN = 0, inner = 0.12,
  } = o;
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const SEG = 64;
  const frames = curve.computeFrenetFrames(SEG, false);
  const sample = (t, ang, rr) => {
    const i = Math.min(SEG, Math.round(t * SEG));
    const p = curve.getPointAt(t);
    const N = frames.normals[i], B = frames.binormals[i];
    return [
      p.x + (N.x * Math.cos(ang) + B.x * Math.sin(ang)) * rr,
      p.y + (N.y * Math.cos(ang) + B.y * Math.sin(ang)) * rr,
      p.z + (N.z * Math.cos(ang) + B.z * Math.sin(ang)) * rr,
    ];
  };
  const radius = (t, ang) => {
    const base = r0 + (r1 - r0) * t;
    return base * (1 + rough * (fbm(t * 6, Math.cos(ang) * 1.5, Math.sin(ang) * 1.5) - 0.5) * 2);
  };
  for (let i = 0; i < n; i++) {
    const t = r();
    const ang = r() * Math.PI * 2;
    const interior = r() < inner;
    const rr = radius(t, ang) * (interior ? r() * 0.9 : 0.92 + r() * 0.12);
    const p = sample(t, ang, rr);
    const shade = 0.75 + 0.35 * (0.5 + 0.5 * Math.sin(ang * 3 + t * 20)) * (interior ? 0.5 : 1);
    const c = vary(col, r, 0.15).map((v) => v * shade);
    cloud.pt(p[0], p[1], p[2], c, r.range(size[0], size[1]), oid, sway * t);
  }
  // moss / highlight on the upper side of the tube
  if (topCol && topN) {
    let placed = 0, guard = 0;
    while (placed < topN && guard++ < topN * 6) {
      const t = r();
      const ang = r() * Math.PI * 2;
      const p0 = sample(t, ang, 1);
      const pc = curve.getPointAt(t);
      const up = p0[1] - pc.y; // >0 on the upper half
      if (up < 0.15 + r() * 0.3) continue;
      placed++;
      const rr = radius(t, ang) * (1.02 + r() * 0.22);
      const p = sample(t, ang, rr);
      cloud.pt(p[0], p[1], p[2], vary(topCol, r, 0.2), r.range(0.45, 1.0), oid, sway * t);
    }
  }
  const ln = [];
  for (let s = 0; s < strands; s++) {
    const a0 = (s / strands) * Math.PI * 2 + r() * 0.5;
    const pts = [];
    for (let k = 0; k <= 28; k++) {
      const t = k / 28;
      const ang = a0 + Math.sin(t * 5 + s) * 0.4;
      pts.push(sample(t, ang, radius(t, ang) * 0.98));
    }
    ln.push(pts);
    cloud.polyline(pts, col.map((v) => v * 0.9), oid, 0);
  }
  return { curve, lines: ln, sample, radius };
}

/**
 * Foliage pad (bonsai "cloud"): many needle tufts inside a flattened dome.
 * Each tuft is a tiny burst of dots, which reads as pine foliage up close.
 */
export function pad(cloud, r, o) {
  const {
    c = [0, 0, 0], rad = [1, 0.4, 0.8], tufts = 60, col = PALETTE.foliage, col2 = PALETTE.silver,
    oid = 0, sway = 0.05, needles = [14, 30], twigFrom = null, twigCol = PALETTE.bark,
  } = o;
  const centres = [];
  for (let i = 0; i < tufts; i++) {
    let x, y, z;
    do { x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1; } while (x * x + y * y + z * z > 1 || y < -0.45);
    const tc = [c[0] + x * rad[0], c[1] + y * rad[1] * (1 - 0.3 * (x * x)), c[2] + z * rad[2]];
    centres.push(tc);
    const k = r.int(needles[0], needles[1]);
    const base = mix(col, col2, r() * 0.6);
    for (let j = 0; j < k; j++) {
      const d = r.dir();
      d[1] = Math.abs(d[1]) * 0.8 + 0.2;
      const len = r.range(0.04, 0.24) * (0.6 + 0.4 * Math.max(rad[0], rad[2]));
      const t = Math.pow(r(), 0.7);
      cloud.pt(tc[0] + d[0] * len * t, tc[1] + d[1] * len * t, tc[2] + d[2] * len * t,
        vary(base, r, 0.18).map((v) => v * (0.7 + 0.45 * t)), r.range(0.45, 1.05), oid, sway);
    }
  }
  if (twigFrom) {
    for (let i = 0; i < Math.min(3, centres.length); i++) {
      const tc = centres[Math.floor(r() * centres.length)];
      cloud.ln(twigFrom, tc, twigCol.map((v) => v * 0.45), oid, sway * 0.6);
    }
  }
  return centres;
}

/**
 * Rock: dots on the faces of an irregular tapered prism. Flat faces + dense
 * edges + horizontal strata read as slate; vertical striation reads as karst.
 */
export function rock(cloud, r, o) {
  const {
    base = [0, 0, 0], corners, height = 4, taper = 0.25, lean = [0, 0], col = PALETTE.stone,
    oid = 0, n = 4000, topJag = 0.35, topSlope = [0, 0], strata = 'h', edgeLines = true, rotY = 0,
    size = [0.5, 1.15], seed = 0,
  } = o;
  const K = corners.length;
  const edges = [];
  let per = 0;
  for (let i = 0; i < K; i++) {
    const a = corners[i], b = corners[(i + 1) % K];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    edges.push({ a, b, len }); per += len;
  }
  const cx = corners.reduce((s, p) => s + p[0], 0) / K;
  const cz = corners.reduce((s, p) => s + p[1], 0) / K;
  const cosR = Math.cos(rotY), sinR = Math.sin(rotY);
  const topAt = (x, z) => height * (1 + topSlope[0] * (x - cx) + topSlope[1] * (z - cz))
    * (1 - topJag * fbm(x * 1.7 + seed, z * 1.7, seed * 0.3, 3));
  const place = (x, y, z) => {
    const h = Math.max(0.0001, topAt(x, z));
    const k = 1 - taper * (y / h);
    let lx = cx + (x - cx) * k, lz = cz + (z - cz) * k;
    lx += lean[0] * y; lz += lean[1] * y;
    return [base[0] + lx * cosR - lz * sinR, base[1] + y, base[2] + lx * sinR + lz * cosR];
  };
  const shadeAt = (x, y, z) => {
    let s = 0.82;
    if (strata === 'h') s += 0.32 * smoothstep(0.55, 0.75, noise3(x * 0.6 + seed, y * 4.2, z * 0.6));
    else s += 0.38 * smoothstep(0.5, 0.78, noise3(x * 5.5 + seed, y * 0.35, z * 5.5));
    return s;
  };
  for (let i = 0; i < n; i++) {
    const roll = r();
    let x, z, y, edge = false;
    if (roll < 0.8) {
      let d = r() * per, e = edges[0];
      for (const ed of edges) { if (d <= ed.len) { e = ed; break; } d -= ed.len; }
      const t = d / e.len;
      x = e.a[0] + (e.b[0] - e.a[0]) * t; z = e.a[1] + (e.b[1] - e.a[1]) * t;
      edge = t < 0.04 || t > 0.96;
      const h = topAt(x, z);
      y = r() * h;
      // grain: small outward relief
      const out = (fbm(x * 3 + seed, y * 3, z * 3) - 0.5) * 0.12;
      x += (x - cx) * out; z += (z - cz) * out;
    } else {
      // top cap
      const e = edges[Math.floor(r() * K)];
      const t = r(), s = Math.sqrt(r());
      const px = e.a[0] + (e.b[0] - e.a[0]) * t, pz = e.a[1] + (e.b[1] - e.a[1]) * t;
      x = cx + (px - cx) * s; z = cz + (pz - cz) * s;
      y = topAt(x, z) * (0.97 + r() * 0.03);
    }
    const p = place(x, y, z);
    const c = vary(col, r, 0.1).map((v) => v * shadeAt(x, y, z) * (edge ? 1.2 : 1));
    cloud.pt(p[0], p[1], p[2], c, r.range(size[0], size[1]) * (edge ? 1.15 : 1), oid, 0);
  }
  if (edgeLines) {
    const lc = col.map((v) => v * 0.85);
    for (const e of edges) {
      const pts = [];
      for (let k = 0; k <= 10; k++) {
        const y = (k / 10) * topAt(e.a[0], e.a[1]);
        pts.push(place(e.a[0], y, e.a[1]));
      }
      cloud.polyline(pts, lc, oid);
      const top = [];
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        const x = e.a[0] + (e.b[0] - e.a[0]) * t, z = e.a[1] + (e.b[1] - e.a[1]) * t;
        top.push(place(x, topAt(x, z), z));
      }
      cloud.polyline(top, lc, oid);
    }
  }
}

/** Dense moss over a height function h(x,z) (return null for "no ground"). */
export function mossField(cloud, r, o) {
  const { x0, x1, z0, z1, h, n = 10000, col = PALETTE.moss, col2 = PALETTE.mossLight, oid = 0, size = [0.35, 0.85], sway = 0 } = o;
  let placed = 0, guard = 0;
  while (placed < n && guard++ < n * 4) {
    const x = r.range(x0, x1), z = r.range(z0, z1);
    const y = h(x, z);
    if (y == null) continue;
    const bump = fbm(x * 2.2, z * 2.2, 3.3, 2);
    const c = vary(mix(col, col2, bump), r, 0.16);
    cloud.pt(x, y + r() * 0.06 + bump * 0.05, z, c, r.range(size[0], size[1]), oid, sway);
    placed++;
  }
}

/** Dots over the surface of a lumpy dome (moss mound, apple, ladybug...). */
export function dome(cloud, r, o) {
  const { c, rad, n = 3000, col, col2 = col, oid = 0, minY = 0, lump = 0.15, size = [0.4, 0.9], sway = 0, full = false } = o;
  for (let i = 0; i < n; i++) {
    const d = r.dir();
    if (!full && d[1] < minY) { i--; continue; }
    const l = 1 + lump * (fbm(d[0] * 2 + c[0], d[1] * 2, d[2] * 2 + c[2]) - 0.5) * 2;
    const t = fbm(d[0] * 3, d[1] * 3, d[2] * 3, 2);
    cloud.pt(c[0] + d[0] * rad[0] * l, c[1] + d[1] * rad[1] * l, c[2] + d[2] * rad[2] * l,
      vary(mix(col, col2, t), r, 0.14), r.range(size[0], size[1]), oid, sway);
  }
}

/**
 * Leaf: dense contour dots, sparse interior, midrib + veins as lines.
 * Frame: `dir` along the blade, `nrm` facing out of the blade.
 */
export function leaf(cloud, r, o) {
  const {
    base, dir, nrm, length = 1, width = 0.4, col = PALETTE.foliage, oid = 0, sway = 0.08,
    n = 260, veins = 5, curl = 0.18, veinCol = null, shape = 'leaf', contour = 0.45,
  } = o;
  const D = new THREE.Vector3(...dir).normalize();
  const N = new THREE.Vector3(...nrm).normalize();
  const S = new THREE.Vector3().crossVectors(D, N).normalize();
  N.crossVectors(S, D).normalize();
  const half = (u) => {
    if (shape === 'petal') return width * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.04)), 0.55);
    if (shape === 'sepal') return width * Math.pow(Math.sin(Math.PI * u), 0.9) * (1 - 0.2 * u);
    return width * Math.pow(Math.sin(Math.PI * u), 0.8) * (1 - 0.35 * u);
  };
  const at = (u, v) => {
    const bend = -curl * length * u * u;
    const cup = curl * 0.6 * v * v / Math.max(0.0001, width);
    return [
      base[0] + D.x * u * length + S.x * v + N.x * (bend + cup),
      base[1] + D.y * u * length + S.y * v + N.y * (bend + cup),
      base[2] + D.z * u * length + S.z * v + N.z * (bend + cup),
    ];
  };
  for (let i = 0; i < n; i++) {
    const u = r();
    const hw = half(u);
    const onEdge = r() < contour;
    const v = onEdge ? (r() < 0.5 ? -1 : 1) * hw * (0.96 + r() * 0.04) : (r() * 2 - 1) * hw * 0.92;
    const p = at(u, v);
    const edgeK = Math.abs(v) / Math.max(0.0001, hw);
    const c = vary(col, r, 0.12).map((x) => x * (0.72 + 0.4 * edgeK));
    cloud.pt(p[0], p[1], p[2], c, r.range(0.4, 0.85) * (onEdge ? 1.1 : 0.9), oid, sway);
  }
  const vc = veinCol || col.map((x) => x * 0.85);
  const mid = [];
  for (let k = 0; k <= 12; k++) mid.push(at(k / 12, 0));
  cloud.polyline(mid, vc, oid, sway);
  for (let k = 1; k <= veins; k++) {
    const u = k / (veins + 1);
    for (const s of [-1, 1]) {
      const u2 = Math.min(0.98, u + 0.14);
      cloud.polyline([at(u, 0), at((u + u2) / 2, s * half((u + u2) / 2) * 0.55), at(u2, s * half(u2) * 0.92)], vc, oid, sway);
    }
  }
  return { at };
}

/** Thin stem: dots along a curve plus a single line. */
export function stem(cloud, r, pts, o) {
  const { col = PALETTE.stem, oid = 0, sway = 0.1, n = 120, size = [0.45, 0.85], swayGrow = true } = o;
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const sp = curve.getPoints(24);
  for (let i = 1; i < sp.length; i++) {
    const w = swayGrow ? sway * (i / sp.length) : sway;
    cloud.ln(sp[i - 1].toArray(), sp[i].toArray(), col, oid, w);
  }
  for (let i = 0; i < n; i++) {
    const t = r();
    const p = curve.getPointAt(t);
    cloud.pt(p.x + r.gauss() * 0.015, p.y + r.gauss() * 0.015, p.z + r.gauss() * 0.015,
      vary(col, r, 0.12), r.range(size[0], size[1]), oid, swayGrow ? sway * t : sway);
  }
  return curve;
}

/**
 * Phalaenopsis-style orchid flower made of particles: 3 sepals, 2 broad
 * petals, a darker lip and a bright column.
 */
export function orchidFlower(cloud, r, o) {
  const { c, facing = [0, 0, 1], up = [0, 1, 0], s = 1, oid = 0, sway = 0.1, col = PALETTE.petal, deep = PALETTE.petalDeep, dens = 1 } = o;
  const F = new THREE.Vector3(...facing).normalize();
  const U = new THREE.Vector3(...up).normalize();
  const R = new THREE.Vector3().crossVectors(U, F).normalize();
  U.crossVectors(F, R).normalize();
  const dirAt = (deg) => {
    const a = (deg * Math.PI) / 180;
    return R.clone().multiplyScalar(Math.cos(a)).add(U.clone().multiplyScalar(Math.sin(a)));
  };
  const parts = [
    { deg: 90, len: 0.95, w: 0.26, shape: 'sepal' },
    { deg: 215, len: 0.9, w: 0.24, shape: 'sepal' },
    { deg: 325, len: 0.9, w: 0.24, shape: 'sepal' },
    { deg: 15, len: 0.95, w: 0.5, shape: 'petal' },
    { deg: 165, len: 0.95, w: 0.5, shape: 'petal' },
  ];
  for (const p of parts) {
    const d = dirAt(p.deg + r.range(-6, 6));
    leaf(cloud, r, {
      base: [c[0], c[1], c[2]], dir: d.toArray(), nrm: F.toArray(), length: p.len * s, width: p.w * s,
      col: vary(col, r, 0.06), oid, sway, n: Math.round(220 * dens * (p.shape === 'petal' ? 1.4 : 1)), veins: 4,
      curl: -0.12, shape: p.shape, contour: 0.55, veinCol: mix(col, deep, 0.45).map((x) => x * 0.7),
    });
  }
  // lip + column
  const lipC = [c[0] - U.x * 0.22 * s + F.x * 0.12 * s, c[1] - U.y * 0.22 * s + F.y * 0.12 * s, c[2] - U.z * 0.22 * s + F.z * 0.12 * s];
  dome(cloud, r, { c: lipC, rad: [0.16 * s, 0.13 * s, 0.13 * s], n: Math.round(140 * dens), col: deep, col2: mix(deep, [1, 0.9, 0.5], 0.3), oid, full: true, sway, size: [0.45, 0.9] });
  dome(cloud, r, { c: [c[0] + F.x * 0.1 * s, c[1] + F.y * 0.1 * s, c[2] + F.z * 0.1 * s], rad: [0.06 * s, 0.09 * s, 0.06 * s], n: Math.round(50 * dens), col: [1, 0.95, 0.92], oid, full: true, sway, size: [0.5, 1] });
}

/** Closed orchid bud. */
export function bud(cloud, r, o) {
  const { c, dir = [0, -1, 0], s = 0.3, col = [0.78, 0.7, 0.5], oid = 0, sway = 0.1, n = 120 } = o;
  const D = new THREE.Vector3(...dir).normalize();
  for (let i = 0; i < n; i++) {
    const d = r.dir();
    const along = d[0] * D.x + d[1] * D.y + d[2] * D.z;
    const k = 1 - 0.45 * Math.max(0, along);
    cloud.pt(c[0] + d[0] * s * k + D.x * s * 0.4 * Math.max(0, along), c[1] + d[1] * s * k + D.y * s * 0.4 * Math.max(0, along),
      c[2] + d[2] * s * k + D.z * s * 0.4 * Math.max(0, along), vary(col, r, 0.12), r.range(0.4, 0.8), oid, sway);
  }
}

export { clamp };
