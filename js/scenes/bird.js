// A small songbird built from dots. Faces +X. Wings are separate point groups
// pivoting at the shoulders so they can fold (perched) or flap (flying).
import * as THREE from 'three';
import { Cloud } from '../core/cloud.js';
import { dome, vary } from '../core/shapes.js';
import { makeRand } from '../core/rand.js';

const BODY = [0.84, 0.82, 0.78];
const BREAST = [0.95, 0.92, 0.86];
const DARK = [0.45, 0.42, 0.4];

function wing(mats, r, side, oid) {
  const c = new Cloud();
  // feathers fan outwards along +Z*side, trailing edge towards -X
  for (let i = 0; i < 420; i++) {
    const u = Math.pow(r(), 0.8);             // 0 shoulder → 1 tip
    const chord = 0.36 * (1 - u * 0.65);
    const v = r();
    const edge = v > 0.9 || r() < 0.2;
    const x = 0.08 - v * chord - u * 0.12;
    const z = side * u * 0.62;
    const y = Math.sin(u * Math.PI) * 0.03;
    const col = vary(edge ? DARK : BODY, r, 0.1);
    c.pt(x, y, z, col, r.range(0.5, 1.0), oid, 0);
  }
  for (let k = 0; k < 6; k++) {
    const u = 0.25 + k * 0.13;
    c.ln([0.04 - u * 0.12, 0.01, side * u * 0.62], [-0.32 * (1 - u * 0.65) - u * 0.12, 0.0, side * u * 0.62], DARK, oid);
  }
  const g = c.build(mats);
  const pivot = new THREE.Group();
  pivot.position.set(0.06, 0.1, side * 0.1);
  pivot.add(g);
  return pivot;
}

/** Returns { group, setPose(fold, flapPhase) }. */
export function makeBird(mats, { seed = 9, oid = 0, scale = 1 } = {}) {
  const r = makeRand(seed);
  const c = new Cloud();
  dome(c, r, { c: [0, 0, 0], rad: [0.42, 0.22, 0.19], n: 900, col: BODY, col2: BREAST, oid, full: true, lump: 0.05, size: [0.5, 1.0] });
  // breast: lighter, lower front
  dome(c, r, { c: [0.12, -0.05, 0], rad: [0.26, 0.16, 0.16], n: 300, col: BREAST, oid, full: true, lump: 0.04, size: [0.5, 0.9] });
  dome(c, r, { c: [0.4, 0.15, 0], rad: [0.15, 0.14, 0.13], n: 420, col: BODY, col2: DARK, oid, full: true, lump: 0.04, size: [0.5, 0.95] });
  // beak
  for (let i = 0; i < 40; i++) {
    const t = r();
    c.pt(0.53 + t * 0.15, 0.14 - t * 0.035 + r.gauss() * 0.01, r.gauss() * 0.012 * (1 - t), [0.5, 0.45, 0.35], 0.7, oid);
  }
  c.ln([0.52, 0.14, 0], [0.69, 0.105, 0], [0.5, 0.45, 0.35], oid);
  // eyes
  c.pt(0.48, 0.19, 0.11, [0.05, 0.05, 0.05], 1.4, oid);
  c.pt(0.48, 0.19, -0.11, [0.05, 0.05, 0.05], 1.4, oid);
  c.pt(0.485, 0.195, 0.115, [1, 1, 1], 0.6, oid);
  // tail fan
  for (let i = 0; i < 260; i++) {
    const u = r();
    const spread = (r() * 2 - 1) * (0.05 + u * 0.12);
    c.pt(-0.36 - u * 0.48, -0.02 - u * 0.05 + r.gauss() * 0.01, spread, vary(u > 0.85 ? DARK : BODY, r, 0.1), r.range(0.5, 0.95), oid);
  }
  for (const s of [-1, 0, 1]) c.ln([-0.36, -0.02, 0], [-0.84, -0.07, s * 0.12], DARK, oid);
  // legs
  c.ln([0.02, -0.2, 0.05], [0.04, -0.34, 0.05], DARK, oid);
  c.ln([0.02, -0.2, -0.05], [0.04, -0.34, -0.05], DARK, oid);

  const group = new THREE.Group();
  const body = c.build(mats);
  const L = wing(mats, r, -1, oid);
  const R = wing(mats, r, 1, oid);
  group.add(body, L, R);
  group.scale.setScalar(scale);

  function setPose(fold, phase) {
    // fold = 1 perched, 0 flying
    const flap = Math.sin(phase) * 1.0 * (1 - fold);
    const sweep = 1.25 * fold;
    L.rotation.set(flap - 0.2 * fold, sweep, 0);
    R.rotation.set(-flap + 0.2 * fold, -sweep, 0);
    L.position.y = R.position.y = 0.1 + 0.02 * fold;
  }
  setPose(1, 0);
  return { group, setPose };
}
