// The living part of the moss clearing: worm, apples, eating burst. It is a
// small local grid placed on the ecosystem's moss ground (see ecosystem.js).
import * as THREE from 'three';
import { Cloud, makeDynamicPoints, proxy, BOX } from '../core/cloud.js';
import { leaf } from '../core/shapes.js';
import { makeRand } from '../core/rand.js';

export const GRID = { cols: 22, rows: 14, cell: 0.6 };
const X0 = -(GRID.cols * GRID.cell) / 2, Z0 = -(GRID.rows * GRID.cell) / 2;
const cell = (i, j) => [X0 + (i + 0.5) * GRID.cell, 0.1, Z0 + (j + 0.5) * GRID.cell];

export function createWormWorld(mats, OID) {
  const group = new THREE.Group();

  // faint corner marks of the playground
  const marks = new Cloud();
  for (const x of [X0 - 0.15, -X0 + 0.15]) for (const z of [Z0 - 0.15, -Z0 + 0.15]) {
    marks.ln([x, 0.15, z], [x - Math.sign(x) * 0.9, 0.15, z], 1, OID.WORM, 0, 1);
    marks.ln([x, 0.15, z], [x, 0.15, z - Math.sign(z) * 0.9], 1, OID.WORM, 0, 1);
  }
  marks.pt(0, -1, 0, 0, 0.1, OID.WORM);
  group.add(marks.build(mats));

  // worm: rings of separate dots around a centre line -----------------------
  const RING = 9, MAXR = 900;
  const worm = makeDynamicPoints(RING * MAXR + 8, mats);
  group.add(worm.points);

  // apple -------------------------------------------------------------------
  const ac = new Cloud(), ar = makeRand(7), dots = [];
  for (let i = 0; i < 130; i++) {
    const y = 1 - (2 * (i + 0.5)) / 130, q = Math.sqrt(1 - y * y), a = i * 2.39996;
    const dip = 1 - 0.3 * Math.max(0, y) ** 6 - 0.15 * Math.max(0, -y) ** 6;
    const p = [Math.cos(a) * q * 0.31 * dip, y * 0.28 * dip + 0.3, Math.sin(a) * q * 0.31 * dip], tone = ar.range(0.85, 1);
    ac.pt(...p, tone, 0.5, OID.APPLE);
    dots.push({ p, tone });
  }
  ac.ln([0, 0.53, 0], [0.05, 0.75, 0], 1, OID.APPLE);
  leaf(ac, ar, { base: [0.04, 0.68, 0], dir: [1, 0.4, 0.2], nrm: [0, 1, 0.6], length: 0.34, width: 0.11, oid: OID.APPLE, sway: 0, step: 0.06, veins: 1, size: 0.4 });
  const apple = ac.build(mats);
  apple.visible = false;
  group.add(apple);
  const burst = makeDynamicPoints(dots.length, mats);
  group.add(burst.points);
  const bursts = [];

  const hit = proxy(BOX, [0, 0.4, 0], [4.2, 1.4, 1.8]);
  group.add(hit);

  // state pushed in by the game
  const idle = [];
  for (let i = 0; i < 6; i++) idle.push([13 - i, 7]);
  let prev = idle, cur = idle, alpha = 1, playing = false, appleCell = null, appleT0 = 0;

  function renderWorm(t) {
    const C = cur.map((g, s) => {
      const a = cell(...g), b = prev[s] ? cell(...prev[s]) : a;
      const jump = Math.abs(a[0] - b[0]) > GRID.cell * 1.5 || Math.abs(a[2] - b[2]) > GRID.cell * 1.5;
      const e = jump ? 1 : alpha;
      return [b[0] + (a[0] - b[0]) * e, b[2] + (a[2] - b[2]) * e + (playing ? 0 : Math.sin(t * 2.2 - s * 0.8) * 0.1)];
    });
    let k = 0, ring = 0;
    const put = (x, y, z, tone, size) => {
      worm.pos[k * 3] = x; worm.pos[k * 3 + 1] = y; worm.pos[k * 3 + 2] = z;
      worm.tone[k] = tone; worm.size[k] = size; worm.oid[k] = OID.WORM; k++;
    };
    for (let s = 0; s < C.length - 1; s++) {
      const p = C[s], q = C[s + 1];
      let dx = p[0] - q[0], dz = p[1] - q[1];
      const len = Math.hypot(dx, dz);
      if (len > GRID.cell * 1.6) continue; // the seam when wrapping round the edge
      dx /= len || 1; dz /= len || 1;
      const steps = Math.max(1, Math.round(len / 0.12));
      for (let j = 0; j < steps && ring < MAXR; j++, ring++) {
        const along = s + j / steps, u = along / Math.max(1, C.length - 1);
        const cap = Math.min(1, 0.55 + along * 2.2) * Math.min(1, 0.3 + (1 - u) * 3);
        const rad = 0.25 * (1 - 0.35 * u) * cap * (1 + 0.1 * Math.sin(t * 6 - ring * 0.8));
        const cx = p[0] - (dx * len * j) / steps, cz = p[1] - (dz * len * j) / steps;
        for (let a = 0; a < RING; a++) {
          const th = ((a + (ring % 2) * 0.5) / RING) * Math.PI * 2, up = Math.sin(th), side = Math.cos(th);
          if (up < -0.55) continue;
          put(cx - dz * side * rad, 0.1 + rad * (1 + up), cz + dx * side * rad, 0.7 + 0.3 * Math.max(0, up), 0.52);
        }
      }
      if (s === 0) for (const e of [-1, 1]) put(p[0] - dx * 0.04 - dz * e * 0.1, 0.46, p[1] - dz * 0.04 + dx * e * 0.1, 1, 1.1);
    }
    worm.commit(k);
    const m = C[Math.min(2, C.length - 1)];
    if (m) hit.position.set(m[0], 0.4, m[1]);
  }

  function renderBursts(t) {
    let k = 0;
    for (let i = bursts.length - 1; i >= 0; i--) if (t - bursts[i].t0 > 0.9) bursts.splice(i, 1);
    for (const b of bursts) {
      const e = (t - b.t0) / 0.9, s = 1 + e * 3.4;
      for (let i = 0; i < dots.length && k < dots.length; i += bursts.length, k++) {
        const o = dots[i];
        burst.pos.set([b.p[0] + o.p[0] * s, b.p[1] + (o.p[1] - 0.25) * s + 0.25 + e * 0.5, b.p[2] + o.p[2] * s], k * 3);
        burst.tone[k] = o.tone * (1 - e) * (1 - e); burst.size[k] = 0.5; burst.oid[k] = OID.APPLE;
      }
    }
    burst.commit(k);
  }

  return {
    group, proxy: hit,
    update(t) {
      renderWorm(t);
      apple.visible = !!appleCell;
      if (appleCell) {
        const p = cell(...appleCell), s = Math.min(1, (t - appleT0) / 0.5);
        apple.position.set(p[0], p[1] + Math.sin(t * 2) * 0.04, p[2]);
        apple.scale.setScalar(0.001 + s * (2 - s));
        apple.rotation.y = t * 0.4;
      }
      renderBursts(t);
    },
    // --- API used by the worm game ---
    setWorm(p, c, a, isPlaying) { prev = p; cur = c; alpha = a; playing = isPlaying; },
    resetWorm() { prev = cur = idle; alpha = 1; playing = false; },
    setApple(g, t) { appleCell = g; appleT0 = t; },
    eat(g, t) { bursts.push({ p: cell(...g), t0: t }); },
  };
}
