// MOSS — Experience. A dense moss field with a clearing where the worm lives.
// The worm, apples and the eating burst are all dynamic point clouds.
import * as THREE from 'three';
import { Cloud, makeMaterials, makeDynamicPoints, proxy, BOX } from '../core/cloud.js';
import { mossField, rock, dome, stem, leaf, PALETTE, vary } from '../core/shapes.js';
import { makeRand, fbm, smoothstep } from '../core/rand.js';

export const GRID = { cols: 22, rows: 14, cell: 0.6 };
const X0 = -(GRID.cols * GRID.cell) / 2, Z0 = -(GRID.rows * GRID.cell) / 2;
const GROUND = 0.3;
const OID = { MOSS: 1, WORM: 2, APPLE: 3, STONE: 4 };
const WORM_COL = [0.9, 0.66, 0.6];
const APPLE_COL = [0.78, 0.24, 0.2];

export function cellToLocal(i, j) {
  return [X0 + (i + 0.5) * GRID.cell, GROUND, Z0 + (j + 0.5) * GRID.cell];
}

export function createMoss() {
  const mats = makeMaterials();
  mats.uniforms.uLine.value = 0.4;
  const r = makeRand(4242);
  const c = new Cloud();

  const hx = (-X0) + 0.6, hz = (-Z0) + 0.6;
  const height = (x, z) => {
    const ex = Math.max(0, Math.abs(x) - hx), ez = Math.max(0, Math.abs(z) - hz);
    const out = Math.hypot(ex, ez);
    const rise = smoothstep(0, 3.5, out);
    return GROUND + fbm(x * 0.9, z * 0.9, 0.4, 2) * 0.12 + rise * (0.4 + 2.2 * fbm(x * 0.18, z * 0.18, 5.1, 3));
  };
  mossField(c, r, { x0: -14, x1: 14, z0: -10, z1: 7, h: height, n: 45000, oid: OID.MOSS, size: [0.7, 1.4] });
  // a fine, slightly darker carpet inside the clearing (the worm's playground)
  mossField(c, r, { x0: X0 - 0.4, x1: -X0 + 0.4, z0: Z0 - 0.4, z1: -Z0 + 0.4, h: height, n: 26000, oid: OID.MOSS, size: [0.7, 1.3], col: [0.36, 0.5, 0.22], col2: [0.5, 0.64, 0.28] });
  // moss cushions all around the clearing (reference 6)
  let placed = 0;
  while (placed < 70) {
    const x = r.range(-14, 14), z = r.range(-10, 5.4);
    if (Math.abs(x) < hx + 0.3 && Math.abs(z) < hz + 0.3) continue;
    const s = r.range(0.7, 2.0) * (z > 4 ? 0.6 : 1);
    dome(c, r, {
      c: [x, height(x, z) - 0.15 * s, z], rad: [s, s * r.range(0.45, 0.75), s * r.range(0.7, 1.0)], n: Math.round(1500 * s * s),
      col: PALETTE.moss, col2: PALETTE.mossLight, oid: OID.MOSS, minY: -0.05, lump: 0.2, size: [0.6, 1.2],
    });
    placed++;
  }
  // stones and sprouts around the edge
  const stones = [[-9, -5], [8.6, -6.4], [10.2, 2.4], [-10.6, 3.0], [-3.4, -7.2]];
  stones.forEach(([x, z], i) => {
    rock(c, r, {
      base: [x, height(x, z) - 0.2, z], corners: [[-0.9, -0.5], [0.8, -0.6], [1.0, 0.4], [-0.7, 0.6]], height: r.range(0.7, 1.6), taper: 0.5,
      col: PALETTE.stone, oid: OID.STONE, n: 2200, topJag: 0.3, seed: 50 + i, rotY: r() * 3,
    });
  });
  for (let i = 0; i < 14; i++) {
    const x = r.range(-15, 15), z = r.range(-11, 7);
    if (Math.abs(x) < hx + 0.5 && Math.abs(z) < hz + 0.5) { i--; continue; }
    const y = height(x, z);
    const h = r.range(0.6, 1.4);
    stem(c, r, [[x, y, z], [x + r.gauss() * 0.1, y + h * 0.6, z], [x + r.gauss() * 0.15, y + h, z]], { col: PALETTE.stem, oid: OID.MOSS, sway: 0.06, n: 30 });
    for (let k = 0; k < 2; k++) {
      leaf(c, r, { base: [x, y + h, z], dir: [k ? 0.8 : -0.8, 0.5, r.gauss() * 0.3], nrm: [0, 1, 0.2], length: 0.35, width: 0.14, col: [0.56, 0.75, 0.4], oid: OID.MOSS, sway: 0.08, n: 50, veins: 1 });
    }
  }
  // clearing outline: faint corner marks
  const lc = [0.6, 0.66, 0.55];
  const y0 = GROUND + 0.05;
  const xs = [X0 - 0.1, -X0 + 0.1], zs = [Z0 - 0.1, -Z0 + 0.1];
  for (const x of xs) for (const z of zs) {
    const sx = x < 0 ? 1 : -1, sz = z < 0 ? 1 : -1;
    c.ln([x, y0, z], [x + sx * 0.8, y0, z], lc, OID.MOSS);
    c.ln([x, y0, z], [x, y0, z + sz * 0.8], lc, OID.MOSS);
  }

  const group = new THREE.Group();
  group.add(c.build(mats));

  // ---- worm -----------------------------------------------------------------
  const PER = 30, MAXSEG = 240;
  const worm = makeDynamicPoints(14 * MAXSEG * 2 + 64, mats);
  const wr = makeRand(99);
  const offsets = [];
  for (let i = 0; i < PER * MAXSEG; i++) offsets.push(wr.dir());
  const lineGeo = new THREE.BufferGeometry();
  const lpos = new Float32Array(MAXSEG * 6), lcol = new Float32Array(MAXSEG * 6), loid = new Float32Array(MAXSEG * 2).fill(OID.WORM), lsw = new Float32Array(MAXSEG * 2);
  lineGeo.setAttribute('position', new THREE.BufferAttribute(lpos, 3).setUsage(THREE.DynamicDrawUsage));
  lineGeo.setAttribute('color', new THREE.BufferAttribute(lcol, 3));
  lineGeo.setAttribute('oid', new THREE.BufferAttribute(loid, 1));
  lineGeo.setAttribute('sway', new THREE.BufferAttribute(lsw, 1));
  for (let i = 0; i < MAXSEG * 2; i++) lcol.set(WORM_COL.map((v) => v * 0.8), i * 3);
  const wormLine = new THREE.LineSegments(lineGeo, mats.lines);
  wormLine.frustumCulled = false;
  group.add(worm.points, wormLine);

  // ---- apple ------------------------------------------------------------------
  const ac = new Cloud();
  const ar = makeRand(7);
  const appleOffsets = [];
  for (let i = 0; i < 520; i++) {
    const d = ar.dir();
    const dip = 1 - 0.25 * Math.max(0, d[1]) ** 6 - 0.15 * Math.max(0, -d[1]) ** 6;
    const p = [d[0] * 0.27 * dip, d[1] * 0.25 * dip + 0.26, d[2] * 0.27 * dip];
    const col = vary(d[0] > 0.3 && d[1] > 0.2 ? [0.95, 0.5, 0.4] : APPLE_COL, ar, 0.12);
    ac.pt(...p, col, ar.range(1.0, 1.6), OID.APPLE);
    appleOffsets.push({ p, col });
  }
  ac.ln([0, 0.48, 0], [0.04, 0.62, 0], [0.5, 0.4, 0.3], OID.APPLE);
  leaf(ac, ar, { base: [0.03, 0.58, 0], dir: [1, 0.4, 0.2], nrm: [0, 1, 0.3], length: 0.22, width: 0.08, col: [0.5, 0.7, 0.35], oid: OID.APPLE, n: 50, veins: 1 });
  const apple = ac.build(mats);
  apple.visible = false;
  group.add(apple);
  const burst = makeDynamicPoints(appleOffsets.length, mats);
  group.add(burst.points);
  const bursts = [];

  const wormProxy = proxy(BOX, [0, GROUND + 0.3, 0], [3.2, 1.2, 1.2]);
  group.add(wormProxy);

  // state pushed in by the game
  let prev = [], cur = [], alpha = 1, playing = false, appleCell = null, appleT0 = 0;

  function renderWorm(t) {
    const n = Math.min(cur.length, MAXSEG);
    let k = 0;
    const centres = [];
    for (let s = 0; s < n; s++) {
      const a = cellToLocal(...cur[s]);
      const b = prev[s] ? cellToLocal(...prev[s]) : a;
      const jump = Math.abs(a[0] - b[0]) > GRID.cell * 1.5 || Math.abs(a[2] - b[2]) > GRID.cell * 1.5;
      const e = jump ? 1 : alpha;
      const wig = playing ? 0 : Math.sin(t * 2.2 - s * 0.8) * 0.08;
      centres.push([b[0] + (a[0] - b[0]) * e, 0, b[2] + (a[2] - b[2]) * e + wig, jump]);
    }
    // resample the body along its centre line so it reads as one creature
    const STEP = 0.075;
    let si = 0, along = 0;
    for (let s = 0; s < centres.length; s++) {
      const p = centres[s], q = centres[s + 1];
      const len = q && !q[3] ? Math.hypot(q[0] - p[0], q[2] - p[2]) : 0;
      const steps = Math.max(1, Math.round(len / STEP));
      for (let j = 0; j < (q ? steps : 1); j++) {
        if (si >= MAXSEG * 2) break;
        const f = q ? j / steps : 0;
        const cx = p[0] + ((q ? q[0] : p[0]) - p[0]) * f, cz = p[2] + ((q ? q[2] : p[2]) - p[2]) * f;
        const u = (s + f) / Math.max(1, centres.length - 1);
        const head = Math.max(0, 1 - (s + f) * 1.6);
        const rad = (0.2 - 0.1 * u + head * 0.04) * (1 + 0.07 * Math.sin(t * 6 - along * 9));
        const band = 0.88 + 0.18 * (0.5 + 0.5 * Math.sin(along * 26));
        const cy = GROUND + rad + 0.02;
        for (let q2 = 0; q2 < 14; q2++) {
          const o = offsets[(si * 14 + q2) % offsets.length];
          const d = 0.75 + 0.25 * ((si * 7 + q2) % 5) / 4;
          worm.pos[k * 3] = cx + o[0] * rad * d; worm.pos[k * 3 + 1] = cy + o[1] * rad * 0.85 * d; worm.pos[k * 3 + 2] = cz + o[2] * rad * d;
          const lit = band * (0.8 + 0.3 * Math.max(0, o[1]));
          worm.col[k * 3] = WORM_COL[0] * lit; worm.col[k * 3 + 1] = WORM_COL[1] * lit; worm.col[k * 3 + 2] = WORM_COL[2] * lit;
          worm.size[k] = 1.5; worm.oid[k] = OID.WORM;
          k++;
        }
        si++; along += STEP;
      }
      centres[s][1] = GROUND + 0.2;
    }
    // eyes on the head
    if (centres.length > 1) {
      const h = centres[0], nb = centres[1];
      const dx = h[0] - nb[0], dz = h[2] - nb[2], l = Math.hypot(dx, dz) || 1;
      const fx = dx / l, fz = dz / l;
      for (const side of [-1, 1]) {
        worm.pos[k * 3] = h[0] + fx * 0.14 - fz * side * 0.08; worm.pos[k * 3 + 1] = h[1] + 0.1; worm.pos[k * 3 + 2] = h[2] + fz * 0.14 + fx * side * 0.08;
        worm.col.set([0.05, 0.05, 0.05], k * 3); worm.size[k] = 2.4; worm.oid[k] = OID.WORM; k++;
      }
    }
    worm.commit(k);
    for (let s = 1; s < centres.length; s++) {
      lpos.set(centres[s - 1].slice(0, 3), (s - 1) * 6); lpos.set(centres[s].slice(0, 3), (s - 1) * 6 + 3);
    }
    lineGeo.setDrawRange(0, Math.max(0, centres.length - 1) * 2);
    lineGeo.attributes.position.needsUpdate = true;
    if (centres.length) {
      const h = centres[0];
      wormProxy.position.set(h[0], h[1], h[2]);
    }
  }

  function renderBursts(t) {
    let k = 0;
    for (let i = bursts.length - 1; i >= 0; i--) if (t - bursts[i].t0 > 0.9) bursts.splice(i, 1);
    for (const b of bursts) {
      const e = (t - b.t0) / 0.9;
      for (let i = 0; i < appleOffsets.length && k < appleOffsets.length; i += bursts.length) {
        const o = appleOffsets[i];
        const s = 1 + e * 2.6;
        burst.pos[k * 3] = b.p[0] + o.p[0] * s; burst.pos[k * 3 + 1] = b.p[1] + (o.p[1] - 0.25) * s + 0.25 + e * 0.4; burst.pos[k * 3 + 2] = b.p[2] + o.p[2] * s;
        const f = (1 - e) * (1 - e);
        burst.col[k * 3] = o.col[0] * f; burst.col[k * 3 + 1] = o.col[1] * f; burst.col[k * 3 + 2] = o.col[2] * f;
        burst.size[k] = 0.9 * (1 + e); burst.oid[k] = OID.APPLE; k++;
      }
    }
    burst.commit(k);
  }

  // idle worm in the middle of the clearing
  const idle = [];
  for (let i = 0; i < 6; i++) idle.push([13 - i, 7]);
  cur = idle; prev = idle;

  return {
    name: 'moss',
    group, mats,
    count: c.count,
    targets: [{ meshes: [wormProxy], key: 'worm', label: 'Play', index: '', oids: [OID.WORM] }],
    fog: [8, 44],
    pose(m, aspect) {
      const narrow = Math.min(1, aspect / 1.4);
      const k = 1 / Math.pow(Math.max(0.45, narrow), 0.85);
      return {
        pos: new THREE.Vector3(m.x * 0.5, 10.2 * k + m.y * 0.3, 8.6 * k),
        target: new THREE.Vector3(0, 0, 0.5),
        fov: 44,
      };
    },
    update(t) {
      renderWorm(t);
      if (appleCell) {
        const p = cellToLocal(...appleCell);
        const s = Math.min(1, (t - appleT0) / 0.5);
        apple.visible = true;
        apple.position.set(p[0], p[1] + Math.sin(t * 2) * 0.03, p[2]);
        apple.scale.setScalar(0.001 + s * (2 - s));
        apple.rotation.y = t * 0.4;
      } else apple.visible = false;
      renderBursts(t);
    },

    // --- API used by the worm game ---
    setWorm(p, c2, a, isPlaying) { prev = p; cur = c2; alpha = a; playing = isPlaying; },
    resetWorm() { prev = idle; cur = idle; alpha = 1; playing = false; },
    setApple(cell, t) { appleCell = cell; appleT0 = t; },
    eat(cell, t) { bursts.push({ p: cellToLocal(...cell), t0: t }); },
  };
}
