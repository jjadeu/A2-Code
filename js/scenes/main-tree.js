// MAIN — bonsai on slate rocks with a moss mound, entirely made of dots.
// Composition (after reference 1/2): slabs on the left, trunk rising from the
// moss mound, a long cascading branch reaching right, foliage pads on top.
import * as THREE from 'three';
import { Cloud, makeMaterials, proxy, SPHERE, BOX } from '../core/cloud.js';
import { tube, pad, rock, mossField, dome, PALETTE, vary } from '../core/shapes.js';
import { makeRand, fbm, smoothstep } from '../core/rand.js';
import { makeBird } from './bird.js';

export const OID = { STONE: 1, CANOPY: 2, MOSS: 3, TRUNK: 4, BIRD: 5 };

export function createMainTree() {
  const mats = makeMaterials();
  mats.uniforms.uLine.value = 0.14;
  const r = makeRand(20261212);
  const c = new Cloud();

  // ---- slate slabs ---------------------------------------------------------
  rock(c, r, { // tall back slab
    base: [-3.4, 0.3, -1.0], corners: [[-1.3, -0.3], [0.9, -0.45], [1.25, 0.15], [-1.1, 0.4]],
    height: 9.6, taper: 0.28, lean: [0.03, 0], topSlope: [-0.06, 0], topJag: 0.18,
    col: PALETTE.stone, oid: OID.STONE, n: 16000, strata: 'h', seed: 1,
  });
  rock(c, r, { // leaning front slab
    base: [-3.7, 0.3, 0.75], corners: [[-1.4, -0.2], [1.0, -0.35], [1.35, 0.2], [-1.2, 0.32]],
    height: 6.6, taper: 0.5, lean: [0.12, 0], topSlope: [0.03, 0], topJag: 0.22,
    col: [0.7, 0.7, 0.72], oid: OID.STONE, n: 13000, strata: 'h', seed: 2,
  });
  rock(c, r, { // narrow slab right of the front slab
    base: [-1.75, 0.3, 0.5], corners: [[-0.45, -0.15], [0.35, -0.2], [0.42, 0.15], [-0.4, 0.2]],
    height: 5.0, taper: 0.45, lean: [0.06, 0], topJag: 0.25,
    col: [0.66, 0.66, 0.69], oid: OID.STONE, n: 5000, strata: 'h', seed: 3,
  });

  // ---- moss mound + tray ---------------------------------------------------
  dome(c, r, {
    c: [-0.7, 0.2, -0.1], rad: [1.75, 4.6, 1.5], n: 22000, col: PALETTE.moss, col2: PALETTE.mossLight,
    oid: OID.MOSS, minY: -0.02, lump: 0.12, size: [0.35, 0.8],
  });
  const tray = (x, z) => {
    const ex = (x + 0.5) / 7.0, ez = z / 2.1;
    const e = ex * ex + ez * ez;
    if (e > 1) return null;
    return 0.3 + 0.45 * (1 - e) * fbm(x * 0.6, z * 0.6, 1.7) + 0.08;
  };
  mossField(c, r, { x0: -7.5, x1: 6.5, z0: -2.1, z1: 2.1, h: tray, n: 20000, oid: OID.MOSS });
  // silver ground cover spilling down the right of the mound
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    pad(c, r, {
      c: [0.9 + t * 1.6 + r.gauss() * 0.15, 3.0 - t * 2.4, 0.5 + r.gauss() * 0.3], rad: [0.35, 0.22, 0.3],
      tufts: 9, col: PALETTE.silver, col2: [0.85, 0.88, 0.82], oid: OID.MOSS, sway: 0.01, needles: [8, 16],
    });
  }
  // slate tray rim
  for (let i = 0; i < 2600; i++) {
    const a = r() * Math.PI * 2;
    const x = -0.5 + Math.cos(a) * 7.0 * (1 + r() * 0.02), z = Math.sin(a) * 2.1;
    c.pt(x, 0.15 + r() * 0.15, z, vary([0.5, 0.5, 0.52], r), r.range(0.4, 0.8), OID.MOSS);
  }

  // ---- trunk, branches, deadwood ------------------------------------------
  const trunk = tube(c, r, [[-0.4, 4.2, 0.1], [0.1, 4.8, 0.05], [-0.25, 5.5, -0.1], [-0.05, 6.2, 0.1], [0.5, 6.8, 0.0]], {
    r0: 0.5, r1: 0.22, n: 7000, oid: OID.TRUNK, strands: 5, rough: 0.35,
  });
  const cascade = tube(c, r, [[0.0, 5.0, 0.1], [1.4, 4.85, 0.3], [2.8, 4.55, 0.25], [4.3, 4.15, 0.0], [5.8, 3.85, -0.1], [7.4, 3.5, 0.05]], {
    r0: 0.26, r1: 0.05, n: 4200, oid: OID.TRUNK, strands: 3, rough: 0.3, sway: 0.03,
  });
  const limbs = [
    [[0.4, 6.7, 0.0], [-0.8, 7.2, 0.2], [-2.0, 7.4, 0.3], [-3.1, 7.3, 0.2]],
    [[0.5, 6.8, 0.0], [1.6, 7.3, 0.2], [2.8, 7.4, -0.1], [3.9, 7.0, -0.1], [4.6, 6.6, 0.0]],
    [[0.5, 6.8, 0.0], [0.6, 7.6, -0.3], [0.9, 8.3, -0.2]],
    [[-0.1, 6.0, 0.1], [-0.9, 6.6, 0.8], [-1.6, 7.0, 0.9]],
    [[2.8, 4.55, 0.25], [3.6, 4.4, 0.6], [4.2, 4.1, 0.6]],
  ];
  for (const l of limbs) tube(c, r, l, { r0: 0.14, r1: 0.04, n: 1300, oid: OID.TRUNK, strands: 2, rough: 0.3, sway: 0.03 });
  // jin / deadwood: bleached, twisted twigs
  const jins = [
    [[-0.3, 5.3, 0.2], [-0.9, 5.4, 0.5], [-1.4, 5.15, 0.6]],
    [[0.2, 5.8, 0.1], [0.8, 6.0, 0.4], [1.2, 5.8, 0.5]],
    [[-0.1, 6.4, 0.2], [-0.6, 6.9, 0.5], [-0.5, 7.2, 0.6]],
    [[1.8, 4.8, 0.3], [2.1, 5.2, 0.4], [2.0, 5.4, 0.5]],
    [[-0.5, 4.7, 0.3], [-1.2, 4.6, 0.6], [-1.6, 4.8, 0.7]],
    [[4.7, 4.05, 0.0], [5.0, 4.5, 0.1], [4.85, 4.7, 0.2]],
  ];
  for (const j of jins) tube(c, r, j, { r0: 0.06, r1: 0.025, n: 420, col: PALETTE.deadwood, oid: OID.TRUNK, strands: 1, rough: 0.4 });

  // ---- foliage pads --------------------------------------------------------
  const pads = [
    { c: [-2.9, 7.65, 0.2], rad: [1.25, 0.5, 0.9], t: 120 },
    { c: [-1.2, 8.1, 0.0], rad: [1.45, 0.55, 1.1], t: 150 },
    { c: [0.7, 8.55, -0.2], rad: [1.6, 0.6, 1.2], t: 170 },
    { c: [2.5, 8.0, 0.2], rad: [1.5, 0.55, 1.05], t: 160 },
    { c: [4.1, 7.1, 0.0], rad: [1.05, 0.45, 0.8], t: 100 },
    { c: [-1.4, 7.15, 1.0], rad: [0.9, 0.4, 0.6], t: 70 },
    { c: [4.0, 4.45, 0.55], rad: [0.85, 0.32, 0.65], t: 70 },
    { c: [5.6, 4.15, 0.0], rad: [1.25, 0.42, 0.95], t: 120 },
    { c: [7.1, 3.75, 0.1], rad: [1.35, 0.45, 1.05], t: 130 },
    { c: [6.3, 3.25, 0.5], rad: [1.0, 0.32, 0.7], t: 80 },
  ];
  const canopyProxies = [];
  for (const p of pads) {
    pad(c, r, { c: p.c, rad: p.rad, tufts: p.t * 3, oid: OID.CANOPY, sway: 0.035, needles: [16, 30], twigFrom: [p.c[0] - p.rad[0] * 0.6, p.c[1] - 0.2, p.c[2]] });
    canopyProxies.push(proxy(SPHERE, p.c, [p.rad[0] * 1.05, p.rad[1] * 1.6, p.rad[2] * 1.1]));
  }

  // ---- faint deep-space dust (keeps the black from feeling empty) ---------
  for (let i = 0; i < 700; i++) {
    const x = r.range(-30, 30), y = r.range(-10, 22), z = r.range(-40, -12);
    c.pt(x, y, z, [0.8, 0.8, 0.82], r.range(0.6, 1.4), 0);
  }

  const group = new THREE.Group();
  const cloudObj = c.build(mats);
  group.add(cloudObj);

  // ---- hover / click proxies ----------------------------------------------
  const stoneMeshes = [
    proxy(BOX, [-3.2, 5.0, -1.0], [2.6, 9.6, 1.0]),
    proxy(BOX, [-3.2, 3.6, 0.8], [2.7, 6.6, 0.8], [0, 0, -0.08]),
    proxy(BOX, [-1.7, 2.8, 0.5], [0.9, 5.0, 0.5]),
  ];
  const mossMeshes = [
    proxy(SPHERE, [-0.7, 0.2, -0.1], [1.75, 4.4, 1.5]),
    proxy(BOX, [-0.5, 0.45, 0], [14, 0.8, 4.2]),
    proxy(BOX, [1.8, 1.6, 0.5], [1.6, 3.0, 0.8], [0, 0, 0.6]),
  ];
  for (const m of [...stoneMeshes, ...mossMeshes, ...canopyProxies]) group.add(m);

  // ---- the contact bird (only visible after it flies in from the canopy) --
  const bird = makeBird(mats, { seed: 31, oid: OID.BIRD, scale: 0.9 });
  bird.group.visible = false;
  group.add(bird.group);
  let flight = null;

  const focus = {
    stone: new THREE.Vector3(-3.0, 4.6, 0.6),
    canopy: new THREE.Vector3(1.2, 7.8, 0.2),
    moss: new THREE.Vector3(-0.6, 2.6, 1.3),
  };

  // Mouse "presence": tilt toward the pointer, drift back when it stops.
  const tilt = { x: 0, y: 0, vx: 0, vy: 0 };
  const pivot = new THREE.Group();
  pivot.position.set(-0.5, 4, 0);
  cloudObj.position.set(0.5, -4, 0);
  pivot.add(cloudObj);
  group.add(pivot);
  for (const m of [...stoneMeshes, ...mossMeshes, ...canopyProxies]) { group.remove(m); m.position.add(new THREE.Vector3(0.5, -4, 0)); pivot.add(m); }

  return {
    name: 'main',
    group, mats,
    count: c.count,
    targets: [
      { meshes: stoneMeshes, key: 'stone', label: 'Stone — About me', index: '01', oids: [OID.STONE] },
      { meshes: canopyProxies, key: 'canopy', label: 'Canopy — My work', index: '02', oids: [OID.CANOPY, OID.TRUNK] },
      { meshes: mossMeshes, key: 'moss', label: 'Moss — Experience', index: '03', oids: [OID.MOSS] },
    ],
    focus,
    fog: [6, 40],

    pose(m, aspect) {
      // Oversized, intentionally cropped framing (rock on the left edge,
      // cascade reaching right). Narrow screens step back a little.
      const narrow = Math.min(1, aspect / 1.5);
      const dist = 12.2 / Math.pow(Math.max(0.45, narrow), 0.55);
      const tx = 1.8 - (1 - narrow) * 0.6;
      return {
        pos: new THREE.Vector3(tx + m.x * 0.25, 5.4 + m.y * 0.15, dist),
        target: new THREE.Vector3(tx, 5.3, 0),
        fov: 42,
      };
    },

    update(t, dt, input) {
      // spring towards the pointer while it moves, back to rest when idle
      const active = input.pointerIdle < 0.6;
      const gx = active ? input.pointer.y * 0.07 : 0;
      const gy = active ? input.pointer.x * 0.16 : 0;
      const k = 7, d = 4.2;
      tilt.vx += ((gx - tilt.x) * k - tilt.vx * d) * dt;
      tilt.vy += ((gy - tilt.y) * k - tilt.vy * d) * dt;
      tilt.x += tilt.vx * dt; tilt.y += tilt.vy * dt;
      pivot.rotation.set(tilt.x, tilt.y, 0);

      if (flight) {
        const k2 = Math.min(1, (t - flight.t0) / flight.dur);
        const e = k2 * k2 * (3 - 2 * k2);
        bird.group.position.copy(flight.from).lerp(flight.to, e);
        bird.group.position.y += Math.sin(k2 * Math.PI) * 1.5;
        bird.group.scale.setScalar(0.9 * (1 - 0.75 * e) + 0.0001);
        bird.setPose(0, t * 18);
        mats.uniforms.uHi.value[OID.BIRD] = 0.4 * (1 - e);
        if (k2 >= 1) { bird.group.visible = false; flight = null; }
      }
    },

    /** Continue the bird's escape from the canopy: fly past the tree. */
    launchBird(t) {
      bird.group.visible = true;
      flight = {
        t0: t, dur: 4.2,
        from: new THREE.Vector3(-6, 9.5, 6),
        to: new THREE.Vector3(14, 13, -14),
      };
      bird.group.rotation.set(0, 0.78, 0.12);
    },
  };
}
