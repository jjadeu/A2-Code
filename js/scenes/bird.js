// A small songbird built from separate dots. Faces +X. Wings pivot at the
// shoulders so they can fold (perched) or flap (flying).
import * as THREE from 'three';
import { Cloud } from '../core/cloud.js';
import { bead } from '../core/shapes.js';
import { makeRand } from '../core/rand.js';

function wing(mats, r, side, oid) {
  const c = new Cloud();
  // feathers: rows of dots fanning outwards along Z
  for (let f = 0; f < 9; f++) {
    const u = f / 8, chord = 0.4 * (1 - u * 0.6);
    const a = [0.08 - u * 0.12, Math.sin(u * Math.PI) * 0.03, side * u * 0.62], b = [a[0] - chord, 0, a[2] + side * 0.05 * u];
    c.ln(a, b, 0.6, oid);
    for (let k = 0; k < 6; k++) c.pt(a[0] + (b[0] - a[0]) * (k / 5), a[1] * (1 - k / 5), a[2] + (b[2] - a[2]) * (k / 5), r.range(0.75, 1), 0.42, oid);
  }
  const pivot = new THREE.Group();
  pivot.position.set(0.06, 0.1, side * 0.1);
  pivot.add(c.build(mats));
  return pivot;
}

/** Returns { group, setPose(fold, flapPhase) }. */
export function makeBird(mats, { seed = 9, oid = 0 } = {}) {
  const r = makeRand(seed), c = new Cloud();
  bead(c, r, { c: [0, 0, 0], rad: [0.42, 0.22, 0.19], n: 150, tone: 1, tone2: 0.5, oid, size: 0.42 });
  bead(c, r, { c: [0.4, 0.15, 0], rad: [0.15, 0.14, 0.13], n: 54, tone: 1, tone2: 0.6, oid, size: 0.4 });
  c.ln([0.53, 0.15, 0], [0.7, 0.105, 0], 1, oid);
  c.ln([0.53, 0.11, 0], [0.7, 0.105, 0], 1, oid);
  for (const s of [-1, 1]) {
    c.pt(0.47, 0.19, s * 0.125, 1, 0.95, oid);
    c.ln([0.02, -0.2, s * 0.05], [0.04, -0.38, s * 0.05], 0.9, oid);
  }
  for (const s of [-1, -0.5, 0, 0.5, 1]) {
    c.ln([-0.36, -0.02, 0], [-0.86, -0.07, s * 0.13], 0.6, oid);
    for (let k = 1; k <= 7; k++) c.pt(-0.36 - 0.5 * (k / 7), -0.02 - 0.05 * (k / 7), s * 0.13 * (k / 7), 0.85, 0.38, oid);
  }
  const group = new THREE.Group();
  const L = wing(mats, r, -1, oid), R = wing(mats, r, 1, oid);
  group.add(c.build(mats), L, R);

  function setPose(fold, phase) {
    const flap = Math.sin(phase) * (1 - fold), sweep = 1.25 * fold;
    L.rotation.set(flap - 0.2 * fold, sweep, 0);
    R.rotation.set(-flap + 0.2 * fold, -sweep, 0);
    L.position.y = R.position.y = 0.1 + 0.02 * fold;
  }
  setPose(1, 0);
  return { group, setPose };
}
