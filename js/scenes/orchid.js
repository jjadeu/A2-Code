// ORCHID — decorative background for the individual-works page: a few
// phalaenopsis sprays (after reference 5) swaying in a light breeze.
import * as THREE from 'three';
import { Cloud, makeMaterials } from '../core/cloud.js';
import { stem, orchidFlower, bud, leaf, PALETTE } from '../core/shapes.js';
import { makeRand } from '../core/rand.js';

export function createOrchid() {
  const mats = makeMaterials();
  mats.uniforms.uLine.value = 0.35;
  const r = makeRand(5150);
  const c = new Cloud();

  const spray = (pts, flowers, buds, s, facing) => {
    const cv = stem(c, r, pts, { col: PALETTE.stem, sway: 0.14, n: 260 });
    flowers.forEach((t, i) => {
      const p = cv.getPointAt(t);
      const fc = [p.x + r.gauss() * 0.15, p.y - 0.45 * s, p.z + 0.4];
      c.ln(p.toArray(), fc, PALETTE.stem, 0, 0.14);
      orchidFlower(c, r, { c: fc, facing: [facing[0] + r.gauss() * 0.15, facing[1] + r.gauss() * 0.1, 1], up: [r.gauss() * 0.15, 1, 0], s: s * (1 - i * 0.04), sway: 0.14, dens: 1.1 });
    });
    buds.forEach((t, i) => {
      const p = cv.getPointAt(Math.min(1, t));
      bud(c, r, { c: [p.x, p.y - 0.12, p.z + 0.08], dir: [r.gauss() * 0.4, -1, 0.2], s: 0.22 * s * (1 - i * 0.18), sway: 0.14, col: [0.82, 0.74, 0.55] });
    });
  };

  spray([[-12, -10, -1], [-11, -4, 0], [-9.6, 0.5, 0.4], [-7.8, 3.2, 0.6], [-6.4, 4.2, 0.6]], [0.48, 0.62, 0.75], [0.86, 0.93, 1.0], 1.25, [0.3, 0]);
  spray([[12.5, 9.5, -2], [10.8, 7.0, -1], [9.6, 4.0, 0], [8.8, 1.2, 0.4], [8.0, -0.6, 0.6]], [0.4, 0.56, 0.7], [0.82, 0.92, 1.0], 1.1, [-0.3, 0]);
  spray([[13, -9, -3], [11.4, -6, -2], [10.6, -4.2, -1.6]], [0.75], [0.95, 1.0], 0.8, [-0.4, 0.1]);
  for (const d of [[0.8, 0.5, 0.4], [1, -0.2, 0.3], [0.5, 0.9, 0.5]]) {
    leaf(c, r, { base: [-12, -9.5, -1], dir: d, nrm: [-0.3, 0.3, 1], length: 3.4, width: 0.9, col: [0.42, 0.58, 0.3], sway: 0.05, n: 1100, veins: 4, curl: 0.25 });
  }
  // stray drifting pollen-like dots kept very sparse
  for (let i = 0; i < 260; i++) c.pt(r.range(-16, 16), r.range(-11, 11), r.range(-14, -2), [0.9, 0.85, 0.88], r.range(0.5, 1.1), 0, 0.3);

  const group = new THREE.Group();
  group.add(c.build(mats));
  return {
    name: 'orchid',
    group, mats,
    count: c.count,
    targets: [],
    fog: [8, 40],
    pose(m) {
      return { pos: new THREE.Vector3(m.x * 0.5, m.y * 0.3, 17), target: new THREE.Vector3(0, 0, 0), fov: 50 };
    },
    update() {},
  };
}
