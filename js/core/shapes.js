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
  form.mesh(V, F, { shell, flat: round ? 2 : 4, floor: round ? 0.4 : 0.32, str: 1.1, ...o });
}

/** An irregular ball: small bodies. */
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

/** GROUND: one sparse triangulated terrain. Returns { at(x, z) }. */
export function mossGround(form, shell, r, o) {
  const { x0, x1, z0, z1, height, gap = 0.7, fade, coarse = 0 } = o;
  const flat = [];
  // rows run from the viewer into the distance; further away they are longer and looser
  for (let z = z1, row = 0; z >= z0; row++) {
    const far = Math.max(0, -z - 1), g = gap * (1 + far * coarse), side = far * 0.9;
    for (let x = x0 - side + (row % 2) * g * 0.5; x <= x1 + side; x += g) flat.push([x + r.gauss() * g * 0.15, z + r.gauss() * g * 0.15]);
    z -= g * 0.87;
  }
  const V = flat.map(([x, z]) => [x, height(x, z), z]);
  const F = delaunay(flat).map(([a, b, c]) => [a, c, b]); // x-z plane: flip so normals point up
  form.mesh(V, F, { shell, flat: 1, floor: 0.55, str: 0.9, ...o, fade: (p) => fade(p[0], p[2]) });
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
  const { twist = 3, wander = 0.8, dead = false, tri = false } = o; // tri: facets like the rocks instead of rings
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
        if (!tri) F.push([a, b, b + k, a + k]);
        else if ((i + s) % 2) F.push([a, b, b + k], [a, b + k, a + k]);
        else F.push([a, b, a + k], [b, b + k, a + k]);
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

/**
 * CROWN: one pruned mass of foliage, cut like the rocks: domed on top, almost
 * flat underneath, only vertices and edges. c = centre, rx / ry = half sizes.
 * One closed solid, so every edge ends in a dot and nothing dangles.
 */
export function crown(form, shell, r, o) {
  const { c: [x, y, z], rx, ry, gap = 0.4 } = o;
  const k = Math.max(9, Math.round((rx + ry) * 2.8 / gap)), lobe = r() * 6.283, poly = [];
  for (let i = 0; i < k; i++) {
    const a = (i / k) * Math.PI * 2, q = 1 + 0.085 * Math.sin(a * 3 + lobe) + 0.04 * Math.sin(a * 5 + lobe * 2) + r.gauss() * 0.03, s = Math.sin(a);
    poly.push([x + Math.cos(a) * rx * q, y + (s > 0 ? s * ry : s * ry * 0.55) * q]);
  }
  rock(form, shell, r, { str: 1, ...o, poly, z, depth: Math.min(rx, ry * 1.5), bevel: Math.min(rx, ry) * 1.05, round: 1, gap, seed: r() * 40 });
}
