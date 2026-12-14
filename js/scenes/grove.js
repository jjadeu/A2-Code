// The branch, up close. The same limb that carries the right side of the crown in
// the overview is modelled a second time here with the detail it needs when it
// fills the screen. Seen from the tree it is SCALE times smaller, at AT: the tree
// draws its own limb along exactly this curve (ecosystem.js), so zooming in, one
// becomes the other without a cut. Each mass on the branch is a project.
//
// Coordinates are local: the middle of the view is CENTRE, +z is towards the
// camera, about 9 units wide and 5 high at z = 0.
import * as THREE from 'three';
import { Form, Shell, presence } from '../core/form.js';
import { limb, crown } from '../core/shapes.js';
import { makeRand } from '../core/rand.js';

export const SCALE = 0.22, CENTRE = new THREE.Vector3(0, 3, 0), AT = new THREE.Vector3(1.48, 5.31, 0.56);
/** A point [x, y, z, radius] of the branch, in the coordinates of the tree. */
export const onTree = ([x, y, z, rad]) => [AT.x + (x - CENTRE.x) * SCALE, AT.y + (y - CENTRE.y) * SCALE, AT.z + (z - CENTRE.z) * SCALE, rad * SCALE];

// [x, y, z, radius]
export const BRANCH = [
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
// the rest of the crown around it: only outlines in the dark, never a target
const BEHIND = [
  { c: [-5.4, 4.5, -3.6], rx: 1.9, ry: 0.85 }, { c: [5.9, 2.5, -3.2], rx: 1.7, ry: 0.8 },
  { c: [6.8, 5.2, -6.2], rx: 2.4, ry: 1.05 }, { c: [-4.4, 0.6, -5.2], rx: 2.2, ry: 0.9 },
];

export function createGrove(mats, projects, OID) {
  const r = makeRand(20261215), c = new Form(), shell = new Shell();
  const layer = (k) => (p) => k * (0.42 + 0.58 * presence(p));
  BRANCH.forEach((pts) => limb(c, shell, r, pts, { oid: OID.BRANCH, wander: 0.9, vis: layer(1.05) }));
  const targets = ON_BRANCH.map((m, i) => {
    const project = projects[i], oid = project ? OID.PROJECT0 + i : OID.BRANCH;
    const target = project && { key: 'project', label: project.title, index: String(i + 1).padStart(2, '0'), oids: [oid], project: project.id, at: new THREE.Vector3(...m.c) };
    crown(c, shell, r, { ...m, gap: 0.42, oid, tag: target || null, vis: layer(1.15) });
    return target;
  }).filter(Boolean);
  for (const m of BEHIND) crown(c, null, r, { ...m, gap: 0.8, oid: OID.FAR, mute: true, size: 0.6, vis: layer(0.5) });

  const group = new THREE.Group();
  group.add(c.build(mats), shell.mesh(mats));
  return { group, form: c, shell, targets };
}
