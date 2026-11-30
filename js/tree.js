// Procedural 3D network tree: nodes (points) + edges (line segments).
// Thick parts of the tree (trunk, main limbs) are built from several parallel
// "strands" joined by rings and diagonals, so they read as a 3D lattice with
// real volume. Thin twigs collapse to a single strand. Tips end in small
// clusters, and nearby tips are cross-linked to give the canopy a neural feel.
import * as THREE from 'three';

const V = THREE.Vector3;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateTree(seed = 1130) {
  const rand = mulberry32(seed);
  const R = (a, b) => a + (b - a) * rand();

  const pos = [], size = [], bright = [], phase = [], tipFlag = [];
  const edges = [];
  const edgeSet = new Set();
  const junctions = [];

  const addNode = (p, s, b, tip = 0) => {
    pos.push(p.x, p.y, p.z);
    size.push(s); bright.push(b); phase.push(rand()); tipFlag.push(tip);
    return size.length - 1;
  };
  const link = (a, b) => {
    if (a === b) return;
    const k = a < b ? a * 1048576 + b : b * 1048576 + a;
    if (edgeSet.has(k)) return;
    edgeSet.add(k); edges.push(a, b);
  };

  const look = (depth) => {
    let s = Math.max(0.9, 1.75 - depth * 0.13) * R(0.8, 1.2);
    let b = Math.min(0.85, 0.42 + depth * 0.06) * R(0.8, 1.15);
    if (rand() < 0.022) { s *= 1.9; b = 1.0; } // occasional brighter "star" node
    return [s, b];
  };

  const frame = (dir) => {
    const up = Math.abs(dir.y) < 0.95 ? new V(0, 1, 0) : new V(1, 0, 0);
    const u = new V().crossVectors(dir, up).normalize();
    const w = new V().crossVectors(dir, u).normalize();
    return [u, w];
  };

  const strandsFor = (r) => (r > 0.42 ? 6 : r > 0.2 ? 4 : r > 0.1 ? 3 : 1);

  const ringAt = (c, dir, r, n, ph, depth) => {
    if (n === 1) return [addNode(c, ...look(depth))];
    const [u, w] = frame(dir);
    const ids = [];
    for (let i = 0; i < n; i++) {
      const a = ph + (i / n) * Math.PI * 2 + R(-0.18, 0.18);
      const rr = r * R(0.8, 1.15);
      const p = c.clone().addScaledVector(u, Math.cos(a) * rr).addScaledVector(w, Math.sin(a) * rr);
      ids.push(addNode(p, ...look(depth)));
    }
    for (let i = 0; i < n; i++) if (rand() < 0.85) link(ids[i], ids[(i + 1) % n]);
    return ids;
  };

  const connectRings = (a, b) => {
    for (let i = 0; i < b.length; i++) {
      const j = Math.floor((i * a.length) / b.length);
      link(a[j], b[i]);
      if (a.length > 1 && rand() < 0.4) link(a[(j + 1) % a.length], b[i]);
    }
  };

  const deviate = (d, angle, az) => {
    const [u, w] = frame(d);
    return d.clone().multiplyScalar(Math.cos(angle))
      .addScaledVector(u, Math.cos(az) * Math.sin(angle))
      .addScaledVector(w, Math.sin(az) * Math.sin(angle))
      .normalize();
  };

  function grow(start, dir, len, radius, depth, parentRing, opt) {
    const stepLen = depth === 0 ? 0.42 : R(0.34, 0.46);
    const steps = Math.max(2, Math.round(len / stepLen));
    const ph = R(0, Math.PI * 2);
    let p = start.clone();
    let d = dir.clone().normalize();
    let ring = parentRing;
    let r = radius;

    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const wob = depth === 0 ? 0.05 : 0.13;
      d.add(new V(R(-1, 1), R(-1, 1), R(-1, 1)).multiplyScalar(wob));
      d.y += opt.bias(depth);
      d.normalize();
      p = p.clone().addScaledVector(d, len / steps);
      r = radius * (1 - t * 0.38);
      const nr = ringAt(p, d, r, strandsFor(r), ph + s * 0.35, depth);
      if (ring) connectRings(ring, nr);
      ring = nr;

      // lateral side-branches along the way
      const minStep = depth === 0 ? Math.floor(steps * 0.5) : 1;
      if (depth < opt.maxDepth && s < steps && s >= minStep && rand() < opt.lateral(depth)) {
        const cd = deviate(d, R(0.75, 1.15), R(0, Math.PI * 2));
        grow(p, cd, len * R(0.32, 0.5), r * R(0.4, 0.55), depth + 1,
          [ring[Math.floor(rand() * ring.length)]], opt);
      }
    }

    if (depth < opt.maxDepth && len > 0.38) {
      const k = depth === 0 ? 4 : depth < 3 ? (rand() < 0.5 ? 3 : 2) : 2;
      junctions.push({ p: p.clone(), depth });
      const az0 = R(0, Math.PI * 2);
      for (let i = 0; i < k; i++) {
        const spread = depth === 0 ? R(0.5, 0.8) : R(0.35, 0.72);
        const cd = deviate(d, spread, az0 + (i / k) * Math.PI * 2 + R(-0.4, 0.4));
        const share = ring.length > 1 ? ring.filter((_, j) => j % k === i || rand() < 0.3) : ring;
        grow(p, cd, len * R(0.62, 0.8), r * R(0.62, 0.74), depth + 1,
          share.length ? share : ring, opt);
      }
    } else if (opt.tips) {
      // terminal cluster
      const tipId = ring[0];
      size[tipId] *= 1.35; bright[tipId] = R(0.85, 1); tipFlag[tipId] = 1;
      const m = 2 + Math.floor(rand() * 3);
      for (let i = 0; i < m; i++) {
        const ld = deviate(d, R(0.3, 1.0), R(0, Math.PI * 2));
        const lp = p.clone().addScaledVector(ld, R(0.18, 0.42));
        const id = addNode(lp, R(1.0, 1.9), R(0.7, 1.0), 1);
        link(tipId, id);
      }
    }
  }

  // ---- trunk + crown -------------------------------------------------------
  const base = new V(0, 0, 0);
  const crownOpt = {
    maxDepth: 6,
    tips: true,
    bias: (dep) => (dep === 0 ? 0.03 : dep < 3 ? 0.035 : -0.006),
    lateral: (dep) => [0.32, 0.3, 0.24, 0.18, 0.12, 0.08, 0][dep] ?? 0,
  };
  const baseRing = ringAt(base, new V(0, 1, 0), 0.62, 6, 0, 0);
  grow(base, new V(0.04, 1, -0.03), 5.2, 0.6, 0, baseRing, crownOpt);

  // ---- roots ----------------------------------------------------------------
  const rootOpt = {
    maxDepth: 5, tips: false,
    bias: () => -0.035,
    lateral: (dep) => (dep < 5 ? 0.12 : 0),
  };
  const nRoots = 6;
  for (let i = 0; i < nRoots; i++) {
    const a = (i / nRoots) * Math.PI * 2 + R(-0.3, 0.3);
    const dir = new V(Math.cos(a), -0.32, Math.sin(a)).normalize();
    grow(base, dir, R(1.4, 2.1), 0.2, 3, [baseRing[i % baseRing.length]], rootOpt);
  }

  // ---- canopy cross-links between nearby tips ------------------------------
  const tipIds = [];
  for (let i = 0; i < tipFlag.length; i++) if (tipFlag[i]) tipIds.push(i);
  const P = (i) => new V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const cell = 0.65;
  const grid = new Map();
  const key = (x, y, z) => `${x},${y},${z}`;
  for (const i of tipIds) {
    const p = P(i);
    const k = key(Math.floor(p.x / cell), Math.floor(p.y / cell), Math.floor(p.z / cell));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  }
  for (const i of tipIds) {
    if (rand() > 0.55) continue;
    const p = P(i);
    const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell), cz = Math.floor(p.z / cell);
    let best = -1, bd = 0.6 * 0.6;
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      const list = grid.get(key(cx + x, cy + y, cz + z));
      if (!list) continue;
      for (const j of list) {
        if (j === i || Math.abs(j - i) < 6) continue; // skip own cluster
        const dd = p.distanceToSquared(P(j));
        if (dd < bd && dd > 0.04) { bd = dd; best = j; }
      }
    }
    if (best >= 0) link(i, best);
  }

  // ---- bounds ---------------------------------------------------------------
  let minY = Infinity, maxY = -Infinity, maxR = 0;
  const n = size.length;
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    maxR = Math.max(maxR, Math.hypot(x, z));
  }
  const center = new V(0, (minY + maxY) / 2, 0);

  // ---- choose close-up focus: a dense, mid-canopy junction ------------------
  let focus = center.clone(), bestScore = -1;
  for (const j of junctions) {
    if (j.depth < 1 || j.depth > 3) continue;
    const h = (j.p.y - minY) / (maxY - minY);
    if (h < 0.5 || h > 0.85) continue;
    let count = 0;
    for (let i = 0; i < n; i++) {
      const dx = pos[i * 3] - j.p.x, dy = pos[i * 3 + 1] - j.p.y, dz = pos[i * 3 + 2] - j.p.z;
      if (dx * dx + dy * dy + dz * dz < 2.4) count++;
    }
    const off = Math.hypot(j.p.x, j.p.z); // prefer away from the central axis
    const score = count * (0.6 + Math.min(off, 3) * 0.2);
    if (score > bestScore) { bestScore = score; focus = j.p.clone(); }
  }

  const lineColors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const g = 0.42 + bright[i] * 0.38;
    lineColors[i * 3] = lineColors[i * 3 + 1] = lineColors[i * 3 + 2] = g;
  }

  return {
    count: n,
    edgeCount: edges.length / 2,
    positions: new Float32Array(pos),
    sizes: new Float32Array(size),
    brights: new Float32Array(bright),
    phases: new Float32Array(phase),
    lineColors,
    indices: new Uint32Array(edges),
    center, focus,
    height: maxY - minY,
    radius: maxR,
  };
}
