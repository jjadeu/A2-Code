// CANOPY: another space. Behind the tree, past its crown, there is one branch
// hanging in the dark with masses of foliage around it: a few large ones close
// to the lens, the branch in the middle, and fainter ones receding behind it.
// Each mass on the branch is a project. Same drawing as the rest of the site.
//
// Coordinates are local: the middle of the view is (0, 3, 0), +z is towards the
// camera, about 9 units wide and 5 high at z = 0.
import * as THREE from 'three';
import { Form, Shell, presence, proxy, SPHERE } from '../core/form.js';
import { limb, crown, ball } from '../core/shapes.js';
import { makeRand, clamp } from '../core/rand.js';
import { makeBird } from './bird.js';

export const GROVE_AT = new THREE.Vector3(0, 2, -24); // where this space is, seen from the tree

// [x, y, z, radius]
const BRANCH = [
  [[-7.4, 0.5, -1.2, 0.5], [-5.4, 1.5, -0.6, 0.46], [-3.9, 2.0, -0.1, 0.4], [-2.6, 2.55, 0.3, 0.35], [-1.3, 2.4, 0.5, 0.31], [0, 2.9, 0.3, 0.26], [1.2, 3.3, 0, 0.2], [2.4, 3.1, -0.2, 0.15], [3.3, 3.5, -0.3, 0.1], [3.9, 3.9, -0.4, 0.06]],
  [[-2.7, 2.5, 0.25, 0.22], [-3.05, 3.3, 0.1, 0.17], [-2.6, 4.0, -0.1, 0.12], [-2.75, 4.6, -0.2, 0.06]],
  [[-0.1, 2.85, 0.3, 0.2], [0.3, 3.6, 0.5, 0.15], [-0.05, 4.2, 0.5, 0.11], [0.35, 4.7, 0.4, 0.05]],
  [[1.1, 3.25, 0, 0.17], [1.6, 2.6, 0.45, 0.13], [2.4, 2.15, 0.6, 0.09], [3.0, 1.8, 0.6, 0.05]],
  [[-1.4, 2.4, 0.5, 0.17], [-1.0, 1.75, 0.85, 0.13], [-0.45, 1.35, 1.0, 0.09], [-0.2, 1.0, 1.0, 0.05]],
];
// masses on the branch; the first ones carry the projects, in order
const ON_BRANCH = [
  { c: [-2.75, 4.4, -0.2], rx: 1.55, ry: 0.85 },
  { c: [0.55, 4.6, 0.1], rx: 1.4, ry: 0.78 },
  { c: [3.75, 3.75, -0.35], rx: 1.45, ry: 0.85 },
  { c: [2.95, 1.72, 0.6], rx: 1.2, ry: 0.68 },
  { c: [-0.45, 1.1, 0.8], rx: 1.15, ry: 0.62 },
];
const BEHIND = [
  { c: [-5.4, 4.5, -3.6], rx: 1.9, ry: 0.85 }, { c: [1.9, 5.5, -3.4], rx: 1.8, ry: 0.75 }, { c: [5.9, 2.5, -3.2], rx: 1.7, ry: 0.8 },
  { c: [-1.2, 5.9, -6.2], rx: 2.5, ry: 1 }, { c: [6.8, 5.2, -6.2], rx: 2.4, ry: 1.05 }, { c: [-4.4, 0.6, -5.2], rx: 2.2, ry: 0.9 },
  { c: [1.4, 1.9, -6.8], rx: 2.6, ry: 1 }, { c: [-8.2, 2.6, -7], rx: 2.5, ry: 1.1 }, { c: [5.2, -0.3, -6.4], rx: 2.4, ry: 0.9 },
];
const BRANCH_BEHIND = [[9.5, 3.4, -5, 0.3], [6.6, 4.1, -4.6, 0.24], [4.2, 4.4, -4.4, 0.18], [2.2, 5.1, -4, 0.1], [0.6, 5.2, -4, 0.05]];
const IN_FRONT = [
  { c: [2.35, 4.3, 3.6], rx: 0.95, ry: 0.55 }, { c: [-2.2, 1.6, 3.7], rx: 1.05, ry: 0.66 },
];

export function createGrove(mats, birdMats, projects, OID) {
  const r = makeRand(20261215), c = new Form(), shell = new Shell();
  // how far each layer comes out of the dark (the shader adds real depth on top)
  const layer = (k) => (p) => k * (0.42 + 0.58 * presence(p, false));

  const limbs = BRANCH.map((pts) => limb(c, shell, r, pts, { oid: OID.BRANCH, wander: 0.9, tri: true, vis: layer(1.05) }));
  const targets = ON_BRANCH.map((m, i) => {
    const project = projects[i], oid = project ? OID.PROJECT0 + i : OID.BRANCH;
    const target = project && { key: 'project', label: project.title, index: String(i + 1).padStart(2, '0'), oids: [oid], project: project.id, at: new THREE.Vector3(...m.c) };
    crown(c, shell, r, { ...m, gap: 0.36, oid, tag: target || null, vis: layer(1.15) });
    return target;
  }).filter(Boolean);
  limb(c, shell, r, BRANCH_BEHIND, { oid: OID.FAR, tri: true, vis: layer(3.4) });
  for (const m of BEHIND) crown(c, shell, r, { ...m, gap: 0.56, oid: OID.FAR, vis: layer(m.c[2] > -4 ? 3 : 5) });
  for (const m of IN_FRONT) crown(c, shell, r, { ...m, gap: 0.26, oid: OID.NEAR, vis: layer(0.75) });

  const group = new THREE.Group();
  group.position.copy(GROVE_AT);
  group.add(c.build(mats), shell.mesh(mats));

  // the bird sits on the branch; leaving, it flies past the camera, back to the tree
  const bird = makeBird(birdMats, { seed: 31, oid: OID.BIRD });
  const perch = limbs[0].at(0.735).add(new THREE.Vector3(0, 0.46, 0.08));
  group.add(bird.group);
  let flight = null;
  const reset = () => {
    flight = null;
    bird.group.visible = true;
    bird.group.position.copy(perch); bird.group.rotation.set(0, 2.75, 0); bird.group.scale.setScalar(0.8);
    bird.setPose(1, 0);
  };
  reset();
  const birdTarget = { meshes: [proxy(SPHERE, perch.toArray(), [0.5, 0.36, 0.4])], key: 'bird', label: 'Contact', index: '', oids: [OID.BIRD], anchor: perch.clone().add(new THREE.Vector3(0, 0.4, 0)) };
  group.add(birdTarget.meshes[0]);

  return {
    group, form: c, shell, targets, birdTarget, mid: GROVE_AT.clone().add(new THREE.Vector3(0, 3, 0)),
    update(t, w) {
      group.position.set(GROVE_AT.x + w(0.113, 0.071, 1) * 0.05, GROVE_AT.y + w(0.147, 0.089, 3) * 0.06, GROVE_AT.z + w(0.097, 0.061, 5) * 0.07);
      group.rotation.set(w(0.083, 0.131, 2) * 0.008, w(0.067, 0.109, 4) * 0.045, w(0.091, 0.053, 6) * 0.007);
      if (flight) {
        const k = Math.min(1, (t - flight.t0) / flight.dur), u = k * k * (1.6 - 0.6 * k), n = flight.curve.getTangent(u);
        bird.group.position.copy(flight.curve.getPoint(u));
        bird.group.rotation.set(0, Math.atan2(-n.z, n.x), Math.atan2(n.y, Math.hypot(n.x, n.z)) * 0.6);
        bird.setPose(Math.max(0, 1 - k * 12), t * 17);
        if (k >= 1) { bird.group.visible = false; flight = null; }
      } else if (bird.group.visible) bird.group.rotation.z = Math.sin(t * 1.7) * 0.03;
    },
    fly(t) {
      const P = (x, y, z) => new THREE.Vector3(x, y, z);
      flight = { t0: t, dur: 6, curve: new THREE.CatmullRomCurve3([perch.clone(), P(perch.x + 0.6, perch.y + 0.7, 2.2), P(2.2, 4.1, 9), P(2.6, 4.4, 20), P(5.2, 3.6, 25.5), P(9, 5.4, 22), P(14, 9, 17)]) };
    },
    reset,
    get flying() { return !!flight; },
  };
}
