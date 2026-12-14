// Reusable dot-and-line sculptures. Each function places a small number of
// vertices where the form actually turns, joins them, and hands faces to a
// Shell. All of them draw through Form (core/form.js), so dot size, line
// weight and contrast are the same everywhere on the site.
import * as THREE from 'three';
import { delaunay, sphereNet } from './form.js';
import { fbm, noise3, clamp, lerp } from './rand.js';

// ---------------------------------------------------------------------------
// 2D outline helpers
// ---------------------------------------------------------------------------
/** Distance to a closed polygon: positive inside, negative outside. */
function inside(poly, x, y) {
  let d = Infinity, s = -1;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i], ex = bx - ax, ey = by - ay;
    const k = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1));
    d = Math.min(d, Math.hypot(x - ax - ex * k, y - ay - ey * k));
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) s = -s;
  }
  return d * s;
}

/** Keeps every traced corner and splits long sides, so the contour stays faithful. */
function subdivide(poly, gap) {
  const out = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap));
    for (let k = 0; k < n; k++) out.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]);
  });
  return out;
}

/**
 * ROCK: a faceted closed solid raised from a traced front outline.
 * gap = distance between vertices; smaller gap, finer facets.
 */
export function rock(form, shell, r, o) {
  const { poly, z = 0, depth = 0.7, bevel = 0.6, seed = 1, gap = 0.62, rough = 0.1, round = 0 } = o;
  const rim = subdivide(poly, gap * 1.05).map(([x, y]) => [x + r.gauss() * rough * 0.18, y + r.gauss() * rough * 0.18]);
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const inner = [];
  for (let i = 0; i < 2600; i++) {
    const x = r.range(x0, x1), y = r.range(y0, y1);
    if (inside(poly, x, y) < gap * 0.42) continue;
    if (inner.some((p) => Math.hypot(p[0] - x, p[1] - y) < gap * 0.9)) continue;
    inner.push([x, y]);
  }
  const flat = [...rim, ...inner], m = rim.length, n = flat.length;
  const height = (x, y) => {
    const u = clamp(inside(poly, x, y) / bevel), dome = Math.sqrt(1 - (1 - u) ** 2);
    // slate: tall vertical planes that step back and forth
    const planes = (noise3(x * 1.15 + seed * 7.3, y * 0.42, seed) - 0.5) * 1.9 + (fbm(x * 2.3, y * 1.5, seed + 3.7, 2) - 0.5) * 1.0;
    return depth * (dome * (round ? 1 : 0.8) + planes * (1 - round) * Math.min(1, u * 1.4) + round * (fbm(x * 1.7, y * 1.7, seed, 2) - 0.5) * 0.5);
  };
  const V = flat.map(([x, y], i) => [x, y, z + (i < m ? r.gauss() * depth * 0.07 : height(x, y))]);
  // the back mirrors the front more shallowly, so the solid is closed
  for (let i = m; i < n; i++) V.push([flat[i][0], flat[i][1], z - 0.55 * Math.max(0.1, V[i][2] - z)]);
  const F = [];
  for (const [a, b, c] of delaunay(flat)) {
    const cx = (flat[a][0] + flat[b][0] + flat[c][0]) / 3, cy = (flat[a][1] + flat[b][1] + flat[c][1]) / 3;
    if (inside(poly, cx, cy) < -0.01) continue;
    F.push([a, b, c]);
    const k = (i) => (i < m ? i : i + n - m);
    F.push([k(a), k(c), k(b)]);
  }
  form.mesh(V, F, { shell, flat: round ? 2 : 4, floor: round ? 0.26 : 0.3, str: 1.1, ...o });
}

/** An irregular ball: foliage pads, moss cushions, buds, bodies. */
export function ball(form, shell, r, o) {
  const { c, rad, n = 20, rough = 0.12, under = 1, seed = r() * 90, shape = null } = o;
  const net = sphereNet(n), turn = o.turn ?? r() * 6.283, cs = Math.cos(turn), sn = Math.sin(turn);
  const V = net.V.map(([x, y, z]) => {
    const X = x * cs - z * sn, Z = x * sn + z * cs;
    const k = 1 + (noise3(X * 1.6 + seed, y * 1.6, Z * 1.6 + seed) - 0.5) * 2 * rough + r.gauss() * rough * 0.2;
    let p = [X * rad[0] * k, (y < 0 ? y * under : y) * rad[1] * k, Z * rad[2] * k];
    if (shape) p = shape(p);
    return [c[0] + p[0], c[1] + p[1], c[2] + p[2]];
  });
  // the net is right-handed before the turn (a rotation), so faces stay outward
  form.mesh(V, net.F, { shell, flat: 2, floor: 0.2, ...o });
  return { V, net };
}

/** MOSS CUSHION: a low dome with a few sprouting capsules. */
export function mossCushion(form, shell, r, o) {
  const { c, rad } = o;
  const { V } = ball(form, shell, r, { n: Math.round(clamp(12 + rad[0] * 22, 14, 26)), under: 0.35, rough: 0.12, str: 0.95, ...o });
  for (const p of V) if (p[1] > c[1] + rad[1] * 0.55 && r() < 0.5) {
    const h = r.range(0.07, 0.15), tip = [p[0] + r.gauss() * 0.02, p[1] + h, p[2]];
    form.edge(p, tip, 0.45, o); form.dot(tip, 0.35, o);
  }
}

/** GROUND: one sparse triangulated terrain. Returns { at(x, z) }. */
export function mossGround(form, shell, r, o) {
  const { x0, x1, z0, z1, height, gap = 0.7, fade } = o;
  const flat = [];
  let row = 0;
  for (let z = z0; z <= z1; z += gap * 0.87, row++) for (let x = x0 + (row % 2) * gap * 0.5; x <= x1; x += gap)
    flat.push([x + r.gauss() * gap * 0.13, z + r.gauss() * gap * 0.13]);
  const V = flat.map(([x, z]) => [x, height(x, z), z]);
  const F = delaunay(flat).map(([a, b, c]) => [a, c, b]); // x-z plane: flip so normals point up
  form.mesh(V, F, { shell, flat: 1, floor: 0.3, str: 0.75, ...o, fade: (p) => fade(p[0], p[2]) });
  return { at: height };
}

// ---------------------------------------------------------------------------
// Wood
// ---------------------------------------------------------------------------
/**
 * LIMB: control points [x, y, z, radius]. Where it is thick it is a faceted,
 * twisting tube; where it gets thin it becomes a single jointed line.
 */
export function limb(form, shell, r, pts, o = {}) {
  const { twist = 3, wander = 0.8, dead = false } = o;
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal');
  const radAt = (t) => { const u = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(u)); return lerp(pts[i][3], pts[i + 1][3], u - i); };
  const at = (t) => curve.getPoint(clamp(t));
  // joints: spacing follows thickness, so a trunk has long facets, a twig short steps
  const J = [], seed = r() * 50;
  let last = null;
  for (let i = 0, N = 260; i <= N; i++) {
    const t = i / N, p = at(t), rad = radAt(t);
    if (last && i < N && p.distanceTo(last) < Math.max(0.15, Math.min(0.36, 0.12 + rad * 1.05))) continue;
    if (last && i === N && p.distanceTo(last) < 0.06 && J.length > 2) J.pop();
    last = p.clone();
    if (i && i < N) p.add(new THREE.Vector3(fbm(t * 9 + seed, 1, 0, 2) - 0.5, fbm(t * 9, seed, 4, 2) - 0.5, fbm(2, t * 9, seed, 2) - 0.5).multiplyScalar(Math.min(0.16, rad * 1.1 + 0.02) * wander));
    J.push({ p, rad });
  }
  const opt = { str: dead ? 1.05 : 1, ...o }, maxR = Math.max(...pts.map((p) => p[3]));
  const k = maxR > 0.24 ? 8 : maxR > 0.15 ? 6 : maxR > 0.08 ? 5 : 4;
  let tube = J.findIndex((j) => j.rad < 0.034);
  if (tube < 0) tube = J.length;
  if (tube < 3) tube = 0;

  if (tube) {
    const V = [], F = [], nrm = new THREE.Vector3(0.3, 0.2, 1), bin = new THREE.Vector3(), tan = new THREE.Vector3();
    const ridge = Array.from({ length: k }, (_, i) => (i % 2 ? 1.16 : 0.9) + r.gauss() * 0.06);
    let run = 0;
    for (let i = 0; i < tube; i++) {
      tan.subVectors(J[Math.min(J.length - 1, i + 1)].p, J[Math.max(0, i - 1)].p).normalize();
      nrm.addScaledVector(tan, -nrm.dot(tan)).normalize(); bin.crossVectors(tan, nrm);
      if (i) run += J[i].p.distanceTo(J[i - 1].p);
      for (let s = 0; s < k; s++) {
        const th = (s / k) * Math.PI * 2 + run * twist * 0.3, q = J[i].rad * ridge[s] * (1 + r.gauss() * 0.07), p = J[i].p;
        const a = Math.cos(th) * q, b = Math.sin(th) * q;
        V.push([p.x + nrm.x * a + bin.x * b, p.y + nrm.y * a + bin.y * b, p.z + nrm.z * a + bin.z * b]);
      }
      if (i) for (let s = 0; s < k; s++) {
        const a = (i - 1) * k + s, b = (i - 1) * k + ((s + 1) % k);
        F.push([a, b, b + k, a + k]);
      }
    }
    // close the end: onto the first joint of the thin part, or a short cap
    const end = J[tube]?.p ?? J[tube - 1].p.clone().addScaledVector(tan, 0.04), e = V.length;
    V.push(end.toArray());
    for (let s = 0; s < k; s++) F.push([(tube - 1) * k + s, (tube - 1) * k + ((s + 1) % k), e]);
    form.mesh(V, F, { shell, flat: 2, floor: 0.3, ...opt });
  }
  if (tube < J.length) form.chain(J.slice(tube).map((j) => j.p.toArray()), dead ? 0.85 : 0.6, opt);
  return { C: J.map((j) => j.p), at, curve };
}

/** TWIG / STEM: a jointed line. Returns its curve. */
export function twig(form, r, pts, o = {}) {
  const { step = 0.16, tone = 0.6 } = o;
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const n = Math.max(1, Math.round(curve.getLength() / step));
  form.chain(curve.getSpacedPoints(n).map((p) => p.toArray()), tone, o);
  return curve;
}

/** FOLIAGE PAD: a flat-bottomed faceted cloud with needles fanning off its top. */
export function foliage(form, shell, r, o) {
  const { c, rad } = o;
  const { V } = ball(form, shell, r, { n: Math.round(clamp(8 + rad[0] * 34, 14, 25)), under: 0.5, rough: 0.2, sway: 0.004, str: 0.8, ...o });
  for (const p of V) {
    const d = new THREE.Vector3((p[0] - c[0]) / rad[0], (p[1] - c[1]) / rad[1], (p[2] - c[2]) / rad[2]);
    if (d.y < -0.1) continue;
    d.y += 0.35; d.normalize();
    for (let k = 0; k < 3; k++) {
      const h = r.range(0.06, 0.105), tip = [p[0] + (d.x + (k - 1) * 0.6) * h, p[1] + (d.y - Math.abs(k - 1) * 0.12) * h, p[2] + d.z * h];
      form.edge(p, tip, 0.42, { sway: 0.004, ...o, near: 0.35 });
      form.dot(tip, 0.1, { sway: 0.004, ...o, near: 1, size: 0.7 });
    }
  }
}

// ---------------------------------------------------------------------------
// Leaves and flowers
// ---------------------------------------------------------------------------
/**
 * BLADE: a thin surface spanned between a mid-rib and two edges; used for
 * leaves and for every petal. prof(t) gives the half-width (0..1) along it.
 */
export function blade(form, shell, o) {
  const { base, dir, nrm, length, width, rows = 5, curl = 0.15, fold = 0.25, prof = (t) => Math.sin(Math.PI * t ** 0.8), veins = 0.35, w = 0.9 } = o;
  const d = new THREE.Vector3(...dir).normalize(), n = new THREE.Vector3(...nrm);
  n.addScaledVector(d, -n.dot(d)).normalize();
  const s = new THREE.Vector3().crossVectors(d, n), b = new THREE.Vector3(...base);
  const P = (t, side) => {
    const h = width * prof(t) * side;
    return b.clone().addScaledVector(d, t * length).addScaledVector(s, h).addScaledVector(n, -curl * length * t * t + Math.abs(h) * fold).toArray();
  };
  const fine = { ...o, near: Math.max(o.near ?? 0, 0.65) }; // veins come forward in the close-up
  const L = [P(0, 0)], M = [P(0, 0)], R = [P(0, 0)];
  for (let i = 1; i <= rows; i++) { const t = i / (rows + 1); L.push(P(t, -1)); M.push(P(t, 0)); R.push(P(t, 1)); }
  const tip = P(1, 0);
  L.push(tip); M.push(tip); R.push(tip);
  for (let i = 1; i < L.length; i++) {
    form.edge(L[i - 1], L[i], w, o); form.edge(R[i - 1], R[i], w, o); form.edge(M[i - 1], M[i], w * 0.6, o);
    if (i < L.length - 1) {
      form.edge(M[i - 1], L[i], veins, fine); form.edge(M[i - 1], R[i], veins, fine); // veins sweep forward
      form.dot(L[i], 0.6, o); form.dot(R[i], 0.6, o); form.dot(M[i], 0.25, fine);
    }
  }
  form.dot(L[0], 0.6, o); form.dot(tip, 0.9, o);
  if (shell) {
    const V = [...L, ...M, ...R], q = L.length, F = [];
    for (let i = 1; i < q; i++) F.push([i - 1, i, q + i, q + i - 1], [q + i - 1, q + i, 2 * q + i, 2 * q + i - 1]);
    shell.add(V, F);
  }
}

/** ORCHID: three sepals, two broad petals, a three-lobed lip and its column. */
export function orchidFlower(form, shell, r, o) {
  const { c, facing, up, s } = o;
  const f = new THREE.Vector3(...facing).normalize(), u = new THREE.Vector3(...up);
  u.addScaledVector(f, -u.dot(f)).normalize();
  const x = new THREE.Vector3().crossVectors(u, f), at = new THREE.Vector3(...c), opt = { sway: 0.008, ...o };
  const dirOf = (deg, lean = 0) => { const a = (deg * Math.PI) / 180; return x.clone().multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a)).addScaledVector(f, lean).toArray(); };
  const from = (deg, q, lift = 0) => { const a = (deg * Math.PI) / 180; return at.clone().addScaledVector(x, Math.cos(a) * q * s).addScaledVector(u, Math.sin(a) * q * s).addScaledVector(f, lift * s).toArray(); };
  const nrm = f.toArray();
  for (const a of [90, 214, 326]) blade(form, shell, { ...opt, base: from(a, 0.1, -0.06), dir: dirOf(a, 0.1), nrm, length: s * 0.98, width: s * 0.3, rows: 4, curl: 0.3, prof: (t) => Math.sin(Math.PI * t ** 0.75) });
  for (const a of [14, 166]) blade(form, shell, { ...opt, base: from(a, 0.1, 0.04), dir: dirOf(a, 0.16), nrm, length: s * 1.02, width: s * 0.5, rows: 5, curl: 0.34, prof: (t) => Math.sin(Math.PI * t ** 0.62) ** 0.75 });
  // lip: two raised side lobes and a long front lobe
  for (const a of [222, 318]) blade(form, null, { ...opt, near: 0.8, size: 0.6, base: from(270, 0.06, 0.14), dir: dirOf(a, 0.8), nrm, length: s * 0.34, width: s * 0.13, rows: 2, curl: -0.4 });
  blade(form, shell, { ...opt, near: 0.6, size: 0.7, base: from(270, 0.08, 0.14), dir: dirOf(270, 0.6), nrm, length: s * 0.55, width: s * 0.17, rows: 3, curl: 0.5 });
  ball(form, null, r, { ...opt, near: 0.8, size: 0.6, c: from(90, 0.03, 0.17), rad: [s * 0.08, s * 0.1, s * 0.09], n: 6, rough: 0, str: 1 });
}
