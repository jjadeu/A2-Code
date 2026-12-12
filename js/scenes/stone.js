// STONE — About me. A miniature landscape in a shallow bowl (after reference
// 6): jagged karst spires, a stepped slate path, moss mounds, small plants.
import * as THREE from 'three';
import { Cloud, makeMaterials } from '../core/cloud.js';
import { rock, mossField, dome, stem, leaf, PALETTE, vary } from '../core/shapes.js';
import { makeRand, fbm } from '../core/rand.js';

const OID = { ROCK: 1, MOSS: 2, PLANT: 3, BOWL: 4, PATH: 5 };

export function createStone() {
  const mats = makeMaterials();
  mats.uniforms.uLine.value = 0.2;
  const r = makeRand(6006);
  const c = new Cloud();

  // ---- bowl -------------------------------------------------------------
  const RX = 8.4, RZ = 5.2;
  for (let i = 0; i < 7000; i++) {
    const a = r() * Math.PI * 2;
    const h = r() * 1.4;
    const k = 1 + h * 0.06;
    const x = Math.cos(a) * RX * k, z = Math.sin(a) * RZ * k;
    const broken = a > 3.6 && a < 4.3 && h > 0.6; // chipped rim at the back-left
    if (broken) continue;
    c.pt(x, h - 0.6, z, vary([0.5, 0.4, 0.35], r, 0.15), r.range(0.4, 0.9), OID.BOWL);
  }
  for (let k = 0; k <= 96; k++) {
    const a0 = (k / 96) * Math.PI * 2, a1 = ((k + 1) / 96) * Math.PI * 2;
    if (a0 > 3.6 && a0 < 4.3) continue;
    c.ln([Math.cos(a0) * RX * 1.08, 0.8, Math.sin(a0) * RZ * 1.08], [Math.cos(a1) * RX * 1.08, 0.8, Math.sin(a1) * RZ * 1.08], [0.5, 0.42, 0.36], OID.BOWL);
  }
  // soil
  mossField(c, r, {
    x0: -RX, x1: RX, z0: -RZ, z1: RZ, n: 6000, col: PALETTE.soil, col2: [0.5, 0.42, 0.34], oid: OID.BOWL, size: [0.35, 0.7],
    h: (x, z) => ((x / RX) ** 2 + (z / RZ) ** 2 < 0.95 ? 0.15 + fbm(x, z, 2) * 0.2 : null),
  });

  // ---- spires (karst, vertical striation) ---------------------------------
  const spires = [
    { x: -3.0, z: -1.0, h: 7.2, w: 1.3, s: 11 },
    { x: -1.8, z: -2.0, h: 8.2, w: 1.05, s: 12 },
    { x: -4.3, z: 0.4, h: 4.4, w: 1.0, s: 13 },
    { x: 2.6, z: -1.4, h: 7.0, w: 1.15, s: 14 },
    { x: 3.9, z: 0.2, h: 4.6, w: 0.9, s: 15 },
    { x: 1.3, z: -2.6, h: 3.4, w: 0.8, s: 16 },
  ];
  for (const s of spires) {
    const K = 7;
    const corners = [];
    for (let i = 0; i < K; i++) {
      const a = (i / K) * Math.PI * 2 + r() * 0.4;
      const rr = s.w * (0.55 + r() * 0.5);
      corners.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.8]);
    }
    rock(c, r, {
      base: [s.x, 0.1, s.z], corners, height: s.h, taper: 0.72, lean: [r.gauss() * 0.04, 0], topJag: 0.45,
      col: PALETTE.stoneWarm, oid: OID.ROCK, n: Math.round(1500 * s.h), strata: 'v', seed: s.s, rotY: r() * 3,
    });
  }

  // ---- stepped slate path ---------------------------------------------------
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const x = 0.2 + Math.sin(t * 2.4) * 0.5, z = 3.8 - t * 5.4, y = 0.2 + t * 2.4;
    rock(c, r, {
      base: [x, y, z], corners: [[-0.8, -0.35], [0.75, -0.42], [0.9, 0.3], [-0.7, 0.4]], height: 0.32, taper: 0.05,
      col: [0.7, 0.7, 0.7], oid: OID.PATH, n: 900, topJag: 0.1, strata: 'h', seed: 30 + i, rotY: r.gauss() * 0.2, edgeLines: true,
    });
  }

  // ---- moss mounds -------------------------------------------------------
  const mounds = [
    { c: [-5.2, 0.1, 2.4], rad: [2.2, 1.0, 1.7] },
    { c: [5.3, 0.1, 2.2], rad: [2.0, 1.1, 1.6] },
    { c: [-2.0, 0.1, 2.9], rad: [1.2, 0.6, 1.0] },
    { c: [2.4, 0.1, 3.0], rad: [1.0, 0.5, 0.8] },
    { c: [-1.0, 0.1, -0.6], rad: [1.3, 0.8, 1.0] },
    { c: [3.2, 0.1, -2.6], rad: [1.6, 0.8, 1.1] },
    { c: [-4.6, 0.1, -2.4], rad: [1.5, 0.7, 1.0] },
    { c: [6.4, 0.1, -0.8], rad: [1.0, 0.6, 1.2] },
  ];
  for (const m of mounds) {
    dome(c, r, { ...m, n: Math.round(2600 * m.rad[0] * m.rad[2]), col: PALETTE.moss, col2: PALETTE.mossLight, oid: OID.MOSS, minY: 0, lump: 0.18, size: [0.35, 0.8] });
  }

  // ---- small plants ---------------------------------------------------------
  const plant = (x, z, h, leaves) => {
    const top = [x + r.gauss() * 0.3, h, z + r.gauss() * 0.2];
    stem(c, r, [[x, 0.3, z], [x + r.gauss() * 0.2, h * 0.5, z], top], { col: [0.42, 0.36, 0.3], oid: OID.PLANT, sway: 0.05, n: 90 });
    for (let i = 0; i < leaves; i++) {
      const a = (i / leaves) * Math.PI * 2 + r();
      const y = h * (0.55 + r() * 0.45);
      leaf(c, r, {
        base: [x + Math.cos(a) * 0.05, y, z + Math.sin(a) * 0.05], dir: [Math.cos(a), 0.45, Math.sin(a)], nrm: [0, 1, 0],
        length: r.range(0.45, 0.8), width: r.range(0.16, 0.26), col: vary([0.55, 0.74, 0.42], r, 0.15), oid: OID.PLANT, sway: 0.1, n: 90, veins: 2,
      });
    }
  };
  plant(-5.0, -0.6, 3.4, 9);
  plant(-5.6, 0.4, 2.4, 6);
  plant(4.6, -0.8, 2.9, 8);
  plant(5.3, 0.1, 2.0, 5);

  // tiny pebbles
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.85;
    dome(c, r, { c: [Math.cos(a) * RX * d, 0.2, Math.sin(a) * RZ * d], rad: [0.18, 0.1, 0.14].map((v) => v * r.range(0.6, 1.4)), n: 60, col: [0.62, 0.62, 0.62], oid: OID.PATH, minY: 0, size: [0.4, 0.8] });
  }

  const group = new THREE.Group();
  group.add(c.build(mats));

  return {
    name: 'stone',
    group, mats,
    count: c.count,
    targets: [],
    fog: [6, 40],
    pose(m, aspect) {
      const narrow = Math.min(1, aspect / 1.3);
      const dist = 15 / Math.pow(Math.max(0.5, narrow), 0.7);
      const a = m.x * 0.12;
      return {
        pos: new THREE.Vector3(Math.sin(a) * dist, 7.2 + m.y * 0.6, Math.cos(a) * dist),
        target: new THREE.Vector3(0, 3.4, 0),
        fov: 40,
      };
    },
    update() {},
  };
}
