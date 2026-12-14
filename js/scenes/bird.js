// A small songbird: faceted body and head, jointed feathers. Faces +X.
// Wings pivot at the shoulders so they can fold (perched) or flap (flying).
import * as THREE from 'three';
import { Form, Shell } from '../core/form.js';
import { ball } from '../core/shapes.js';
import { makeRand } from '../core/rand.js';

function wing(mats, side, oid, born) {
  const c = new Form(), w = { oid, born, size: 0.6, loose: 0.15, vis: 0.8 }, lead = [], trail = [];
  for (let i = 0; i < 5; i++) {
    const u = i / 4, chord = 0.44 * (1 - u * 0.62);
    lead.push([0.1 - u * 0.14, Math.sin(u * Math.PI) * 0.04, side * u * 0.62]);
    trail.push([lead[i][0] - chord, 0, lead[i][2] + side * 0.07 * u]);
  }
  c.chain(lead, 0.95, w);
  c.chain(trail, 0.5, w);
  for (let i = 0; i < 5; i++) c.edge(lead[i], trail[i], 0.6, w);
  const pivot = new THREE.Group();
  pivot.position.set(0.06, 0.1, side * 0.1);
  pivot.add(c.build(mats));
  return pivot;
}

/** Returns { group, setPose(fold, flapPhase) }. */
export function makeBird(mats, { seed = 9, oid = 0, born = 0 } = {}) {
  const r = makeRand(seed), c = new Form(), shell = new Shell(), o = { oid, born, str: 1.1, size: 0.6, loose: 0.15, vis: 0.8 };
  // the body tapers towards the tail, the chest is fuller
  ball(c, shell, r, { ...o, c: [0, 0, 0], rad: [0.44, 0.23, 0.2], n: 16, rough: 0.02, turn: 0.3, shape: ([x, y, z]) => { const k = x < 0 ? 1 + x * 1.3 : 1; return [x, y * k + (x < 0 ? -x * 0.08 : 0), z * k]; } });
  ball(c, shell, r, { ...o, c: [0.4, 0.16, 0], rad: [0.15, 0.14, 0.13], n: 9, rough: 0.02, turn: 0 });
  const tip = [0.72, 0.12, 0];
  for (const p of [[0.53, 0.2, 0], [0.53, 0.1, 0.04], [0.53, 0.1, -0.04]]) c.edge(p, tip, 1, o);
  c.dot(tip, 0.5, o);
  for (const s of [-1, 1]) {
    c.dot([0.47, 0.2, s * 0.125], 1, o);
    c.chain([[0.02, -0.2, s * 0.05], [0.05, -0.38, s * 0.05], [0.13, -0.4, s * 0.06]], 0.7, o);
  }
  const tail = [-1, -0.33, 0.33, 1].map((s) => [-0.9, -0.08, s * 0.14]);
  for (const t of tail) c.edge([-0.36, 0.02, 0], t, 0.7, o);
  c.chain(tail, 0.7, o);
  const group = new THREE.Group(), L = wing(mats, -1, oid, born), R = wing(mats, 1, oid, born);
  group.add(c.build(mats), shell.mesh(mats), L, R);

  function setPose(fold, phase) {
    const flap = Math.sin(phase) * (1 - fold), sweep = 1.25 * fold;
    L.rotation.set(flap - 0.2 * fold, sweep, 0);
    R.rotation.set(-flap + 0.2 * fold, -sweep, 0);
    L.position.y = R.position.y = 0.1 + 0.02 * fold;
  }
  setPose(1, 0);
  return { group, setPose };
}
