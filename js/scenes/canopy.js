// CANOPY — My work. Inside the tree: one mossy main branch, secondary
// branches, leaves (some interactive), a ladybug, an orchid on the trunk and a
// distant bird. All dots and thin lines (after reference 3).
import * as THREE from 'three';
import { Cloud, makeMaterials, proxy, SPHERE } from '../core/cloud.js';
import { tube, leaf, dome, stem, orchidFlower, bud, PALETTE, vary, mix } from '../core/shapes.js';
import { makeRand } from '../core/rand.js';
import { makeBird } from './bird.js';
import { projects } from '../data/projects.js';

const OID = { BRANCH: 1, BG: 2, DECOR: 3, LEAF0: 10, LADY: 20, ORCHID: 21, BIRD: 22 };

export function createCanopy() {
  const mats = makeMaterials();
  mats.uniforms.uLine.value = 0.22;
  const r = makeRand(777);
  const c = new Cloud();

  // ---- main branch ---------------------------------------------------------
  const main = tube(c, r, [[-15, -2.8, -3], [-8, 0.2, -1], [-3, 1.5, 0.6], [2, 1.3, 1.0], [6, 0.5, 0], [9.6, 1.3, -2.6]], {
    r0: 1.05, r1: 0.75, n: 26000, col: [0.46, 0.38, 0.31], oid: OID.BRANCH, strands: 6, rough: 0.3,
    topCol: PALETTE.moss, topN: 17000, size: [0.5, 1.1],
  });
  const branchTop = (t) => {
    const p = main.curve.getPointAt(t);
    const rr = 1.05 + (0.75 - 1.05) * t;
    return new THREE.Vector3(p.x, p.y + rr * 1.02, p.z);
  };

  // ---- trunk (right) -------------------------------------------------------
  tube(c, r, [[9.2, -14, -3.4], [9.5, -3, -3.0], [9.2, 5, -3.2], [9.7, 17, -4.2]], {
    r0: 1.7, r1: 1.25, n: 17000, col: [0.42, 0.36, 0.3], oid: OID.BRANCH, strands: 7, rough: 0.35,
  });
  dome(c, r, { c: [8.4, 1.4, -2.6], rad: [0.9, 1.4, 0.7], n: 2500, col: PALETTE.moss, col2: PALETTE.mossLight, oid: OID.BRANCH, full: true, size: [0.4, 0.85] });

  // ---- secondary branches ---------------------------------------------------
  const secondaries = [
    { from: 0.22, pts: [[-6, 4, -3], [-9, 6.5, -4.5], [-12, 7.2, -5]] },
    { from: 0.42, pts: [[-1.5, 4.8, -1.5], [-0.5, 7.5, -3], [1.5, 9.5, -4.5]] },
    { from: 0.6, pts: [[4.5, 3.8, -0.5], [6.5, 6.2, -1.6], [7.8, 8.2, -2.2]] },
    { from: 0.33, pts: [[-4.4, -0.6, 2.6], [-5.8, -1.6, 4.2]] },
    { from: 0.74, pts: [[6.4, -1.8, 1.8], [5.8, -3.4, 3.2]] },
    { from: 0.5, pts: [[1.2, 3.4, 2.4], [0.2, 4.6, 3.6]] },
  ];
  const secCurves = [];
  for (const s of secondaries) {
    const start = main.curve.getPointAt(s.from).toArray();
    const b = tube(c, r, [start, ...s.pts], {
      r0: 0.36, r1: 0.07, n: 3200, col: [0.46, 0.38, 0.31], oid: OID.BRANCH, strands: 2, rough: 0.3, sway: 0.02,
      topCol: PALETTE.moss, topN: 1600,
    });
    secCurves.push(b.curve);
  }

  // hanging moss strands under the main branch
  for (let i = 0; i < 46; i++) {
    const t = r.range(0.05, 0.92);
    const p = main.curve.getPointAt(t);
    const rr = 1.05 + (0.75 - 1.05) * t;
    const x = p.x + r.gauss() * 0.4, z = p.z + r.gauss() * 0.4;
    const y0 = p.y - rr * 0.8;
    const len = r.range(0.5, 2.6);
    const pts = [];
    for (let k = 0; k <= 8; k++) pts.push([x + Math.sin(k) * 0.03, y0 - (k / 8) * len, z]);
    c.polyline(pts, PALETTE.moss.map((v) => v * 0.7), OID.BRANCH, 0.12);
    for (let k = 0; k < 40 * len; k++) {
      const u = r();
      c.pt(x + r.gauss() * 0.05, y0 - u * len, z + r.gauss() * 0.05, vary(PALETTE.moss, r, 0.2), r.range(0.35, 0.75), OID.BRANCH, 0.12 * u);
    }
  }

  // mushrooms on top of the branch
  for (let i = 0; i < 6; i++) {
    const t = 0.16 + i * 0.025 + r() * 0.01;
    const b = branchTop(t);
    const h = r.range(0.25, 0.55);
    stem(c, r, [[b.x, b.y, b.z], [b.x + 0.02, b.y + h * 0.6, b.z], [b.x, b.y + h, b.z]], { col: [0.85, 0.8, 0.7], oid: OID.DECOR, sway: 0, n: 30 });
    dome(c, r, { c: [b.x, b.y + h, b.z], rad: [0.26, 0.12, 0.26], n: 420, col: [0.84, 0.68, 0.48], col2: [0.95, 0.85, 0.7], oid: OID.DECOR, minY: 0.05, size: [0.45, 0.9] });
  }

  // ---- distant forest (atmosphere) ----------------------------------------
  for (let i = 0; i < 12; i++) {
    const x = r.range(-34, 34), z = r.range(-46, -18);
    const rr = r.range(0.7, 1.8);
    tube(c, r, [[x, -20, z], [x + r.gauss(), 0, z], [x + r.gauss() * 1.5, 24, z]], {
      r0: rr, r1: rr * 0.8, n: 1800, col: [0.32, 0.36, 0.3], oid: OID.BG, strands: 1, rough: 0.2,
    });
    const y = r.range(2, 12);
    tube(c, r, [[x, y, z], [x + r.range(-6, 6), y + r.range(1, 4), z + r.range(-3, 3)]], {
      r0: rr * 0.35, r1: 0.1, n: 500, col: [0.32, 0.36, 0.3], oid: OID.BG, strands: 1,
    });
  }
  // far branch with the bird
  const birdBranch = tube(c, r, [[-14, 6.8, -15], [-8, 7.4, -13], [-3, 8.6, -14]], {
    r0: 0.32, r1: 0.12, n: 2400, col: [0.42, 0.38, 0.32], oid: OID.BG, strands: 2, topCol: PALETTE.moss, topN: 900,
  });

  // ---- decorative leaves ---------------------------------------------------
  const leafCol = [0.52, 0.7, 0.36];
  for (const cv of secCurves) {
    for (let i = 0; i < 28; i++) {
      const t = 0.3 + r() * 0.7;
      const p = cv.getPointAt(t);
      const d = r.dir();
      d[1] = Math.abs(d[1]) * 0.5 + 0.1;
      leaf(c, r, {
        base: p.toArray(), dir: d, nrm: [r.gauss() * 0.3, 1, r.gauss() * 0.3 + 0.4], length: r.range(0.35, 0.75), width: r.range(0.12, 0.22),
        col: vary(leafCol, r, 0.18), oid: OID.DECOR, sway: 0.06, n: 70, veins: 2,
      });
    }
  }

  // ---- interactive leaves (project entry points) ---------------------------
  const leafSpots = [
    { base: [-5.4, 2.3, 2.6], dir: [-0.6, 0.5, 0.4], nrm: [0.1, 0.4, 1] },
    { base: [-2.2, 3.0, 2.8], dir: [0.1, 0.9, 0.3], nrm: [0.2, 0.1, 1] },
    { base: [2.6, 2.6, 3.2], dir: [0.7, 0.6, 0.2], nrm: [-0.2, 0.2, 1] },
    { base: [4.8, 1.6, 2.4], dir: [0.8, -0.3, 0.4], nrm: [0, 0.5, 1] },
    { base: [-0.4, 4.6, 3.4], dir: [-0.6, 0.6, 0.2], nrm: [0.2, 0.3, 1] },
    { base: [-6.8, -0.8, 3.6], dir: [-0.5, -0.4, 0.5], nrm: [0.1, 0.6, 1] },
    { base: [6.1, -2.6, 2.6], dir: [0.4, -0.7, 0.4], nrm: [0, 0.3, 1] },
    { base: [0.6, -0.6, 3.6], dir: [0.2, -0.8, 0.5], nrm: [0, 0.5, 1] },
  ];
  const leafTargets = [];
  leafSpots.forEach((s, i) => {
    const len = r.range(1.3, 1.7);
    leaf(c, r, {
      base: s.base, dir: s.dir, nrm: s.nrm, length: len, width: len * 0.3, col: [0.58, 0.76, 0.4],
      oid: OID.LEAF0 + i, sway: 0.07, n: 900, veins: 6, curl: 0.15, veinCol: [0.42, 0.58, 0.28], contour: 0.4,
    });
    const d = new THREE.Vector3(...s.dir).normalize();
    const centre = new THREE.Vector3(...s.base).addScaledVector(d, len * 0.5);
    const project = projects[i % projects.length];
    leafTargets.push({
      meshes: [proxy(SPHERE, centre.toArray(), [len * 0.55, len * 0.55, len * 0.55])],
      key: 'leaf', label: project.title, index: String(i % projects.length + 1).padStart(2, '0'),
      oids: [OID.LEAF0 + i], project: project.id,
    });
  });

  // ---- orchid growing from the trunk --------------------------------------
  const ostem = stem(c, r, [[8.1, 2.5, -2.0], [7.3, 3.4, -1.4], [6.4, 3.7, -0.8], [5.5, 3.3, -0.3], [5.0, 2.7, 0.0]], {
    col: PALETTE.stem, oid: OID.ORCHID, sway: 0.08, n: 200,
  });
  const flowerTs = [0.38, 0.55, 0.72];
  flowerTs.forEach((t, i) => {
    const p = ostem.getPointAt(t);
    const fc = [p.x + 0.05, p.y - 0.35 - i * 0.05, p.z + 0.3];
    c.ln(p.toArray(), fc, PALETTE.stem, OID.ORCHID, 0.08);
    orchidFlower(c, r, { c: fc, facing: [-0.25, 0.05, 1], up: [0.1, 1, 0], s: 0.62, oid: OID.ORCHID, sway: 0.08, dens: 0.9 });
  });
  [0.84, 0.92, 0.99].forEach((t, i) => {
    const p = ostem.getPointAt(Math.min(1, t));
    bud(c, r, { c: [p.x - 0.05, p.y - 0.12, p.z + 0.05], dir: [-0.4, -1, 0.2], s: 0.16 - i * 0.03, oid: OID.ORCHID, sway: 0.08, col: [0.86, 0.72, 0.62] });
  });
  for (const d of [[-0.7, -0.5, 0.8], [-0.2, -0.8, 1]]) {
    leaf(c, r, { base: [8.2, 2.2, -1.9], dir: d, nrm: [0.2, 1, 0.3], length: 1.6, width: 0.42, col: [0.42, 0.58, 0.3], oid: OID.ORCHID, sway: 0.03, n: 500, veins: 3, curl: 0.25 });
  }
  const orchidTarget = {
    meshes: [proxy(SPHERE, [6.3, 3.2, -0.6], [1.6, 1.3, 1.2])],
    key: 'orchid', label: 'Orchid — Individual works', index: '→', oids: [OID.ORCHID],
  };

  const group = new THREE.Group();
  group.add(c.build(mats));

  // ---- ladybug --------------------------------------------------------------
  const lb = new Cloud();
  const lr = makeRand(5);
  for (let i = 0; i < 700; i++) {
    const d = lr.dir();
    if (d[1] < 0.05) { i--; continue; }
    const x = d[0] * 0.2, y = d[1] * 0.13, z = d[2] * 0.16;
    const spot = [[0.07, 0.08], [-0.06, 0.07], [0.0, -0.09], [-0.1, -0.06], [0.1, -0.05]].some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 0.035);
    const seam = Math.abs(z) < 0.008;
    const col = spot || seam ? [0.06, 0.05, 0.05] : vary([0.86, 0.18, 0.12], lr, 0.1);
    lb.pt(x, y, z, col, lr.range(0.5, 0.95), OID.LADY);
  }
  dome(lb, lr, { c: [0.2, 0.03, 0], rad: [0.07, 0.06, 0.08], n: 120, col: [0.08, 0.08, 0.08], col2: [0.25, 0.25, 0.25], oid: OID.LADY, full: true });
  lb.pt(0.25, 0.06, 0.04, [0.95, 0.95, 0.9], 0.8, OID.LADY);
  lb.pt(0.25, 0.06, -0.04, [0.95, 0.95, 0.9], 0.8, OID.LADY);
  for (const s of [-1, 1]) for (const x of [-0.08, 0, 0.08]) lb.ln([x, 0.0, s * 0.12], [x + 0.03, -0.04, s * 0.2], [0.15, 0.15, 0.15], OID.LADY);
  const ladybug = lb.build(mats);
  ladybug.scale.setScalar(1.15);
  group.add(ladybug);
  const lady = { t: 0.47, from: 0.47, to: 0.47, t0: 0, dur: 1, next: 3 };

  // ---- bird -----------------------------------------------------------------
  const bird = makeBird(mats, { seed: 31, oid: OID.BIRD, scale: 0.75 });
  const perch = birdBranch.curve.getPointAt(0.3).add(new THREE.Vector3(0, 0.5, 0));
  bird.group.position.copy(perch);
  bird.group.rotation.y = 0.35;
  group.add(bird.group);
  const birdTarget = {
    meshes: [proxy(SPHERE, perch.toArray(), [0.9, 0.8, 0.9])],
    key: 'bird', label: 'Contact', index: '', oids: [OID.BIRD], anchor: perch.clone().add(new THREE.Vector3(0.2, 0.9, 0)),
  };
  let birdFlight = null;

  const allTargets = [...leafTargets, orchidTarget, birdTarget];
  for (const t of allTargets) for (const m of t.meshes) group.add(m);

  return {
    name: 'canopy',
    group, mats,
    count: c.count,
    targets: allTargets,
    fog: [5, 46],

    pose(m) {
      return {
        pos: new THREE.Vector3(m.x * 0.9, 1.4 + m.y * 0.45, 10.5),
        target: new THREE.Vector3(m.x * 0.25, 1.9, 0),
        fov: 52,
      };
    },

    update(t, dt) {
      // ladybug: breathe, and every few seconds crawl a little along the branch
      if (t > lady.next && t > lady.t0 + lady.dur) {
        lady.from = lady.t; lady.to = Math.min(0.56, Math.max(0.4, lady.t + (Math.random() < 0.5 ? -1 : 1) * (0.006 + Math.random() * 0.012)));
        lady.t0 = t; lady.dur = 1.6 + Math.random(); lady.next = t + lady.dur + 2.5 + Math.random() * 4;
      }
      const k = Math.min(1, (t - lady.t0) / lady.dur);
      lady.t = lady.from + (lady.to - lady.from) * (k * k * (3 - 2 * k));
      const p = branchTop(lady.t);
      const tan = main.curve.getTangentAt(lady.t);
      const dir = Math.sign(lady.to - lady.from) || 1;
      ladybug.position.copy(p);
      ladybug.position.y += Math.sin(t * 9) * 0.004 * (k < 1 ? 1 : 0);
      ladybug.rotation.set(0, Math.atan2(-tan.z * dir, tan.x * dir), Math.atan2(tan.y * dir, Math.hypot(tan.x, tan.z)));
      ladybug.scale.setScalar(1.15 * (1 + Math.sin(t * 2.2) * 0.015));

      // bird
      if (birdFlight) {
        const kb = Math.min(1, (t - birdFlight.t0) / birdFlight.dur);
        const e = kb * kb;
        bird.group.position.copy(perch).lerp(birdFlight.to, e);
        bird.group.position.y += Math.sin(kb * Math.PI) * 1.2;
        bird.setPose(Math.max(0, 1 - kb * 6), t * 20);
        if (kb >= 1) bird.group.visible = false;
      } else {
        // idle: small head-bob / wing twitch
        bird.setPose(1, 0);
        bird.group.rotation.z = Math.sin(t * 1.7) * 0.03;
      }
    },

    flyBird(t) {
      birdFlight = { t0: t, dur: 1.5, to: new THREE.Vector3(8, 16, 6) };
      bird.group.rotation.set(0, -0.85, 0.25);
    },
    resetBird() {
      birdFlight = null;
      bird.group.visible = true;
      bird.group.position.copy(perch);
      bird.group.rotation.set(0, 0.35, 0);
      bird.setPose(1, 0);
    },
    get birdFlying() { return !!birdFlight; },
  };
}
