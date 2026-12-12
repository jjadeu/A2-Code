// The void around the model: tiny dim dots and a hair-thin constellation.
// Much darker than the object, purely for depth.
import * as THREE from 'three';
import { Cloud, makeMaterials } from '../core/cloud.js';
import { makeRand } from '../core/rand.js';

export function createBackground() {
  const mats = makeMaterials();
  mats.uniforms.uLine.value = 0.075;
  mats.uniforms.uAlpha.value = 1;
  const r = makeRand(41);
  const c = new Cloud();
  const spot = () => { const z = r.range(-34, -9), k = 1 - z / 22; return [r.range(-13, 14) * k, r.range(-7, 9) * k + 3.5, z]; };
  for (let i = 0; i < 620; i++) { const p = spot(); c.pt(...p, r.range(0.14, 0.34), r.range(0.45, 1.15)); }
  // nodes + links: each node knows its nearest neighbours, a few hubs reach far
  const nodes = [];
  for (let i = 0; i < 120; i++) { const p = spot(); nodes.push(p); c.pt(...p, r.range(0.3, 0.46), r.range(0.9, 1.5)); }
  nodes.forEach((a, i) => {
    const near = nodes.map((b, j) => [Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] - b[2]) * 0.6), j]).filter((x) => x[1] !== i).sort((x, y) => x[0] - y[0]);
    const hub = i % 14 === 0, n = hub ? 9 : r.int(1, 2);
    for (let k = 0; k < n; k++) c.ln(a, nodes[near[hub ? k * 3 : k][1]], hub ? 0.75 : 0.95);
  });
  const group = new THREE.Group();
  group.add(c.build(mats));
  return { group, mats, count: c.count };
}
