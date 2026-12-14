// Dot-and-line geometry engine.
//
// Every object is a real polyhedron: dots are its VERTICES, thin lines are its
// EDGES. Strictly monochrome: the GPU only receives scalar weights, no colours.
//
// How visible a vertex or an edge is at rest is the product of
//   structure   sharper folds and silhouettes are stronger,
//   light       faces towards one imaginary key light are clearer,
//   presence    a slow field over the sculpture: dense, lit regions and sparse
//               ones that sink into the dark (also decides where dots exist),
//   atmosphere  real camera depth: farther is smaller, dimmer, softer.
// On top of that come two kinds of light, both computed on the GPU from
// positions, so no pair of points is ever compared on the CPU:
//   the cursor  a soft local radius around the pointer in 3D,
//   a wave      spreads from a click over the whole clicked object.
// Movement (a slow shared flow plus a tiny drift per vertex) also lives in the
// vertex shader. A vertex and the ends of its edges carry the same phase, so
// lines always stay attached to their dots and nothing is rebuilt per frame.
import * as THREE from 'three';
import { fbm, smoothstep } from './rand.js';

export const MAX_OBJ = 48;

const MOTION = /* glsl */ `
  uniform float uTime, uFloat;
  // one slow current running through everything; tops move more than the base
  vec3 flow(vec3 p) {
    float s = uFloat * 0.06 * (0.2 + 0.8 * smoothstep(0.0, 5.5, p.y));
    return s * vec3(
      sin(uTime * 0.23 + p.y * 0.55 + p.z * 0.4) + 0.5 * sin(uTime * 0.137 + p.x * 0.3),
      0.7 * sin(uTime * 0.19 + p.x * 0.45 + 1.7) + 0.3 * sin(uTime * 0.31 + p.z * 0.6),
      cos(uTime * 0.17 + p.x * 0.5 + p.y * 0.3));
  }
`;

const COMMON = /* glsl */ `
  ${MOTION}
  uniform float uAlpha, uDetail, uFocus, uRest;
  uniform vec3 uKey;
  uniform vec4 uWave;                 // view-space origin, radius
  uniform float uHi[${MAX_OBJ}];
  attribute float tone, oid, sway, near, vis;
  attribute vec2 drift;               // phase, amplitude
  vec3 moved(vec3 p) {
    float a = 0.016 * uFloat * drift.y, w = sway * 2.2 * uFloat;
    vec3 q = p + flow(p);
    q += a * vec3(sin(uTime * 0.41 + drift.x), sin(uTime * 0.33 + drift.x * 2.3), cos(uTime * 0.29 + drift.x * 1.7));
    q += w * vec3(sin(uTime * 0.62 + p.y * 1.1 + p.z * 0.6), 0.4 * sin(uTime * 0.71 + p.x * 1.6), 0.6 * cos(uTime * 0.47 + p.x * 0.9));
    return q;
  }
  // 1 = faces the viewer, 0 = faces away; a zero normal means "always visible"
  float facing(vec3 n, vec3 mv) {
    if (dot(n, n) < 0.01) return 1.0;
    return smoothstep(-0.07, 0.07, dot(normalize(mat3(modelViewMatrix) * n), normalize(-mv)));
  }
  float lightOn(vec3 n) {
    if (dot(n, n) < 0.01) return 0.72;
    return mix(0.2, 1.0, smoothstep(-0.45, 0.9, dot(normalize(n), uKey)));
  }
  // depth relative to what the camera looks at: -1 near … 1 far
  float air(float depth) { return (depth - uFocus) / (0.8 + uFocus * 0.36); }
  float atmosphere(float a) { return mix(1.18, 0.1, smoothstep(-0.75, 1.0, a)); }
  float lit(vec3 mv) {
    float hi = max(uHi[int(oid + 0.5)], 0.0);
    return hi * smoothstep(0.0, 2.6, uWave.w - distance(mv, uWave.xyz));
  }
  float quiet() { return 1.0 + min(uHi[int(oid + 0.5)], 0.0); }
  // pull the depth (not the position) towards the eye, so that edges lie on
  // top of the faces they belong to
  vec4 place(vec4 mv, float depth) {
    vec4 p = projectionMatrix * mv;
    vec4 q = projectionMatrix * vec4(mv.xyz * (1.0 - min(0.5, 0.06 / depth)), 1.0);
    p.z = q.z / q.w * p.w;
    return p;
  }
`;

// closeness to the pointer: distance to its ray, with a looser window in depth
const CURSOR = /* glsl */ `
  uniform vec4 uCursor;               // view-space point, strength
  uniform float uRadius;
  float cursorLight(vec3 v) {
    if (uCursor.w < 0.003) return 0.0;
    float len = length(uCursor.xyz);
    vec3 d = uCursor.xyz / len;
    float along = dot(v, d);
    float q = clamp(1.0 - length(vec2(length(v - d * along), (along - len) * 0.35)) / uRadius, 0.0, 1.0);
    return q * q * (3.0 - 2.0 * q) * uCursor.w;
  }
`;

export function makeMaterials() {
  const uniforms = {
    uPx: { value: 3 },        // dot diameter in buffer px at the reference depth
    uTime: { value: 0 },
    uFloat: { value: 1 },     // amount of motion
    uAlpha: { value: 0 },
    uDetail: { value: 0 },    // 0 overview, 1 close-up (reveals `near` parts)
    uFocus: { value: 11 },    // distance from the camera to its subject
    uRest: { value: 1.5 },      // overall visibility at rest
    uLine: { value: 0.42 },   // line opacity
    uKey: { value: new THREE.Vector3(-0.5, 0.68, 0.54).normalize() },
    uCursor: { value: new THREE.Vector4(0, 0, -1, 0) },
    uRadius: { value: 1 },
    uWave: { value: new THREE.Vector4(0, 0, 0, 0) },
    uHi: { value: new Float32Array(MAX_OBJ) },
  };
  const base = { uniforms, transparent: true, depthWrite: false, blending: THREE.NormalBlending };

  const points = new THREE.ShaderMaterial({
    ...base,
    vertexShader: /* glsl */ `
      ${COMMON}
      ${CURSOR}
      uniform float uPx;
      attribute float size;
      attribute vec3 nA;
      varying float vA, vSoft;
      void main() {
        vec4 mv = modelViewMatrix * vec4(moved(position), 1.0);
        float depth = max(-mv.z, 0.01), a = air(depth);
        float glow = clamp(cursorLight(mv.xyz) + lit(mv.xyz), 0.0, 1.0);
        // true perspective around the subject, a little stronger than life
        float ps = size * uPx * pow(uFocus / depth, 1.5) * pow(11.0 / uFocus, 0.55) * mix(0.74 + 0.36 * vis, 1.2, glow);
        float breath = 0.9 + 0.1 * sin(uTime * 0.5 + drift.x * 3.0);
        float rest = uRest * tone * vis * lightOn(nA) * atmosphere(a) * quiet() * breath;
        vA = uAlpha * facing(nA, mv.xyz) * mix(1.0, uDetail, near) * smoothstep(0.2, 0.9, depth) * min(1.0, mix(rest, 0.5 + 0.5 * tone, glow));
        vA *= min(1.0, ps / 1.5);       // a dot smaller than a pixel fades instead of flickering
        vSoft = mix(0.62, 0.1, smoothstep(0.0, 1.0, abs(a)));
        gl_PointSize = clamp(ps, 1.5, 13.0);
        gl_Position = place(mv, depth);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vA, vSoft;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0 || vA < 0.004) discard;
        gl_FragColor = vec4(vec3(1.0), smoothstep(1.0, vSoft, d) * vA);
      }
    `,
  });

  const lines = new THREE.ShaderMaterial({
    ...base,
    vertexShader: /* glsl */ `
      ${COMMON}
      uniform float uLine;
      attribute float str;
      attribute vec3 nA, nB;
      varying float vRest, vFull, vLit;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(moved(position), 1.0);
        float depth = max(-mv.z, 0.01);
        float a = facing(nA, mv.xyz), b = facing(nB, mv.xyz), contour = abs(a - b);
        float show = uAlpha * str * max(a, b) * mix(1.0, uDetail, near) * smoothstep(0.2, 0.9, depth);
        float w = mix(tone, 1.1, contour * 0.85);
        // silhouettes keep a little more presence, so a form never dissolves entirely
        vRest = show * uRest * uLine * w * mix(vis, 1.0, contour * 0.3) * lightOn(nA + nB) * atmosphere(air(depth)) * quiet();
        vFull = show * (0.3 + 0.45 * w);
        vLit = lit(mv.xyz);
        vView = mv.xyz;
        gl_Position = place(mv, depth);
      }
    `,
    fragmentShader: /* glsl */ `
      ${CURSOR}
      varying float vRest, vFull, vLit;
      varying vec3 vView;
      void main() {
        // per fragment: a long edge brightens only where the pointer is
        float a = mix(vRest, vFull, clamp(cursorLight(vView) + vLit, 0.0, 1.0));
        if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(1.0), a);
      }
    `,
  });

  // the faces: no colour, only depth, following the same flow as the drawing
  const faces = new THREE.ShaderMaterial({
    uniforms, colorWrite: false, side: THREE.DoubleSide,
    vertexShader: `${MOTION} void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + flow(position), 1.0); }`,
    fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
  });
  return { uniforms, points, lines, faces };
}

const attr = (arr, n) => new THREE.Float32BufferAttribute(arr, n);
const NONE = [0, 0, 0];

/** Stable 0..1 number for a position: equal positions always get equal numbers. */
function hash(p) {
  let h = Math.imul(Math.round(p[0] * 2000), 374761393) ^ Math.imul(Math.round(p[1] * 2000), 668265263) ^ Math.imul(Math.round(p[2] * 2000), 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 0..1: how much of the sculpture emerges from the dark at this position. */
export function presence([x, y, z]) {
  const patches = smoothstep(0.36, 0.66, fbm(x * 0.36 + 3, y * 0.42, z * 0.4 + 9, 2) * 0.72 + fbm(x * 1.1, y * 1.1 + 5, z * 1.1, 2) * 0.28);
  const pool = 1 - 0.62 * smoothstep(0.25, 1.15, Math.hypot((x + 0.8) / 8.6, (y - 4.2) / 5.8, (z - 0.6) / 5)); // a pool of light around the crown
  return (0.26 + 0.74 * patches) * pool;
}

/** Face normal of any planar-ish polygon (Newell). */
function normalOf(V, f) {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < f.length; i++) {
    const a = V[f[i]], b = V[f[(i + 1) % f.length]];
    x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

/**
 * Collects vertices and edges of many objects, then builds GPU buffers once.
 * Options shared by all calls: oid (object id), sway (extra movement), near
 * (1 = only in close-ups), loose (amount of individual drift), vis (fixed
 * presence instead of the field), size, str.
 */
export class Form {
  constructor() {
    this.D = { position: [], tone: [], size: [], oid: [], sway: [], near: [], vis: [], drift: [], nA: [] };
    this.E = { position: [], tone: [], str: [], oid: [], sway: [], near: [], vis: [], drift: [], nA: [], nB: [] };
  }
  get dots() { return this.D.tone.length; }
  get edges() { return this.E.tone.length / 2; }

  /** A vertex. `w` 0..1 is its structural importance: it sets size and brightness. */
  dot(p, w = 0.5, { oid = 0, sway = 0, near = 0, size = 1, loose = 1, vis = presence(p) } = {}, n = NONE) {
    const D = this.D, h = hash(p);
    if (vis < 0.34 && w < 0.62 && h < 0.5) return; // sparse regions keep only some of their dots
    D.position.push(p[0], p[1], p[2]); D.nA.push(n[0], n[1], n[2]);
    D.tone.push(0.3 + 0.7 * w); D.size.push((0.5 + 0.85 * w) * size);
    D.oid.push(oid); D.sway.push(sway); D.near.push(near); D.vis.push(vis); D.drift.push(h * 6.283, loose);
  }
  /** An edge. `w` is its importance, nA / nB the normals of its two faces. */
  edge(a, b, w = 0.5, { oid = 0, sway = 0, near = 0, str = 1, loose = 1, vis = null, size = 1 } = {}, nA = NONE, nB = nA) {
    const E = this.E, va = vis ?? presence(a), vb = vis ?? presence(b), len = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    E.position.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    E.nA.push(nA[0], nA[1], nA[2], nA[0], nA[1], nA[2]); E.nB.push(nB[0], nB[1], nB[2], nB[0], nB[1], nB[2]);
    E.tone.push(w, w); E.str.push(str, str); E.oid.push(oid, oid); E.sway.push(sway, sway); E.near.push(near, near);
    E.vis.push(va, vb); E.drift.push(hash(a) * 6.283, loose, hash(b) * 6.283, loose);
    // concentrated regions: fine particles gather along the stronger edges
    if (vis === null && len > 0.17 && w > 0.42 && Math.min(va, vb) > 0.5) {
      const n = Math.min(3, Math.round(len / 0.16)), h = hash([b[0], a[1], b[2]]);
      const N = [nA[0] + nB[0], nA[1] + nB[1], nA[2] + nB[2]], l = Math.hypot(...N);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.25 + 0.5 * ((h * (i + 3) * 7.13) % 1)) / n;
        this.dot([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], 0.12 + 0.2 * h, { oid, sway, near, size: 0.62 * size, loose }, l > 0.1 ? N.map((v) => v / l) : NONE);
      }
    }
  }
  /** Dots joined in a row: thin branches, stems, outlines. */
  chain(pts, w = 0.5, o = {}, closed = false) {
    pts.forEach((p, i) => this.dot(p, i === 0 || i === pts.length - 1 ? w : w * 0.75, o));
    for (let i = 1; i < pts.length; i++) this.edge(pts[i - 1], pts[i], w, o);
    if (closed) this.edge(pts[pts.length - 1], pts[0], w, o);
  }
  /**
   * A solid: vertices V, outward (counter-clockwise) polygon faces F.
   * floor: weight of an almost flat edge · flat: folds below this angle (deg)
   * are not drawn · fade(p): optional 0..1 strength per position.
   */
  mesh(V, F, o = {}) {
    const { shell = null, flat = 3, floor = 0.2, str = 1, fade = null } = o;
    const N = F.map((f) => normalOf(V, f)), edges = new Map();
    const vn = V.map(() => [0, 0, 0]), vw = V.map(() => []);
    F.forEach((f, k) => {
      for (let i = 0; i < f.length; i++) {
        const a = f[i], b = f[(i + 1) % f.length], key = a < b ? a * 65536 + b : b * 65536 + a;
        if (edges.has(key)) edges.get(key).f.push(k); else edges.set(key, { a, b, f: [k] });
        for (let j = 0; j < 3; j++) vn[a][j] += N[k][j];
      }
    });
    for (const { a, b, f } of edges.values()) {
      const n0 = N[f[0]], n1 = N[f[1] ?? f[0]];
      const deg = f.length < 2 ? 45 : Math.acos(Math.min(1, Math.max(-1, n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2]))) * 57.2958;
      if (deg < flat) continue;
      const w = floor + (1 - floor) * smoothstep(8, 58, deg);
      vw[a].push(w); vw[b].push(w);
      const s = fade ? str * Math.min(fade(V[a]), fade(V[b])) : str;
      if (s > 0.02) this.edge(V[a], V[b], w, { ...o, str: s }, n0, n1);
    }
    V.forEach((p, i) => {
      if (!vw[i].length) return;
      const top = vw[i].sort((x, y) => y - x), w = (top[0] + (top[1] ?? top[0])) / 2, s = fade ? fade(p) : 1;
      if (s < 0.05) return;
      const l = Math.hypot(...vn[i]) || 1;
      this.dot(p, Math.max(0, w * s * Math.min(1, str + 0.2)), o, vn[i].map((x) => x / l));
    });
    shell?.add(V, F);
  }

  build(mats) {
    const group = new THREE.Group(), width = { position: 3, nA: 3, nB: 3, drift: 2 };
    const make = (src, Type, mat) => {
      if (!src.tone.length) return;
      const g = new THREE.BufferGeometry();
      for (const [k, v] of Object.entries(src)) g.setAttribute(k, attr(v, width[k] || 1));
      const m = new Type(g, mat);
      m.frustumCulled = false;
      group.add(m);
    };
    make(this.E, THREE.LineSegments, mats.lines);
    make(this.D, THREE.Points, mats.points);
    return group;
  }
}

// ---------------------------------------------------------------------------
// The faces of the solids. Never coloured: they write depth (so nothing shows
// through a form) and answer pointer rays. Each solid remembers its bounding
// sphere, so a ray only looks at the triangles of the few solids it passes.
// ---------------------------------------------------------------------------
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), HIT = new THREE.Vector3();

export class Shell {
  constructor() { this.P = []; this.I = []; this.parts = []; }
  add(V, F) {
    const base = this.P.length / 3, from = this.I.length;
    const box = new THREE.Box3();
    for (const p of V) { this.P.push(p[0], p[1], p[2]); box.expandByPoint(A.set(...p)); }
    for (const f of F) for (let i = 2; i < f.length; i++) this.I.push(base + f[0], base + f[i - 1], base + f[i]);
    this.parts.push({ from, to: this.I.length, ball: box.getBoundingSphere(new THREE.Sphere()) });
  }
  /** Nearest hit of a ray (in the shell's own space): { dist, point } or null. */
  hit(ray) {
    let dist = Infinity, point = null;
    const { P, I } = this, get = (v, i) => v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    for (const s of this.parts) {
      if (!ray.intersectsSphere(s.ball) || ray.origin.distanceTo(s.ball.center) - s.ball.radius > dist) continue;
      for (let i = s.from; i < s.to; i += 3) {
        if (!ray.intersectTriangle(get(A, I[i]), get(B, I[i + 1]), get(C, I[i + 2]), false, HIT)) continue;
        const d = ray.origin.distanceTo(HIT);
        if (d < dist) { dist = d; point = HIT.clone(); }
      }
    }
    return point && { dist, point };
  }
  mesh(mats) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', attr(this.P, 3));
    g.setIndex(this.I);
    const m = new THREE.Mesh(g, mats.faces);
    m.frustumCulled = false;
    m.renderOrder = -1;
    return m;
  }
}

/** Ray target only (no depth, no colour). */
const hiddenMat = new THREE.MeshBasicMaterial({ visible: false });
export function proxy(geometry, position, scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geometry, hiddenMat);
  m.position.set(...position);
  m.scale.set(...scale);
  return m;
}
export const SPHERE = new THREE.SphereGeometry(1, 12, 8);

// ---------------------------------------------------------------------------
// Triangulation helpers
// ---------------------------------------------------------------------------
/** 2D Delaunay triangulation (Bowyer–Watson). Returns CCW index triples. */
export function delaunay(pts) {
  const n = pts.length, P = [...pts, [-900, -800], [900, -800], [0, 1000]];
  const circ = (a, b, c) => {
    const [ax, ay] = P[a], bx = P[b][0] - ax, by = P[b][1] - ay, cx = P[c][0] - ax, cy = P[c][1] - ay;
    const d = 2 * (bx * cy - by * cx) || 1e-12, B = bx * bx + by * by, C = cx * cx + cy * cy;
    const x = (cy * B - by * C) / d, y = (bx * C - cx * B) / d;
    return { v: d > 0 ? [a, b, c] : [a, c, b], x: ax + x, y: ay + y, r: x * x + y * y };
  };
  let T = [circ(n, n + 1, n + 2)];
  for (let i = 0; i < n; i++) {
    const [x, y] = P[i], rim = new Map(), keep = [];
    for (const t of T) {
      if ((t.x - x) ** 2 + (t.y - y) ** 2 >= t.r) { keep.push(t); continue; }
      for (let k = 0; k < 3; k++) {
        const a = t.v[k], b = t.v[(k + 1) % 3], back = b * 65536 + a;
        if (rim.has(back)) rim.delete(back); else rim.set(a * 65536 + b, [a, b]);
      }
    }
    for (const [a, b] of rim.values()) keep.push(circ(a, b, i));
    T = keep;
  }
  return T.map((t) => t.v).filter((v) => v.every((i) => i < n));
}

const sphereCache = new Map();
/** n well-spread directions on a sphere, triangulated (3D convex hull). */
export function sphereNet(n) {
  if (sphereCache.has(n)) return sphereCache.get(n);
  const V = Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n, q = Math.sqrt(1 - y * y), a = i * 2.399963;
    return [Math.cos(a) * q, y, Math.sin(a) * q];
  });
  const plane = (a, b, c) => {
    const N = normalOf(V, [a, b, c]);
    let d = N[0] * V[a][0] + N[1] * V[a][1] + N[2] * V[a][2];
    return d < 0 ? { f: [a, c, b], n: N.map((x) => -x), d: -d } : { f: [a, b, c], n: N, d };
  };
  // every point is extreme, so a face is any triple with nothing in front of it
  const F = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) {
    const p = plane(a, b, c);
    if (V.every((v, i) => i === a || i === b || i === c || p.n[0] * v[0] + p.n[1] * v[1] + p.n[2] * v[2] < p.d + 1e-9)) F.push(p.f);
  }
  const net = { V, F };
  sphereCache.set(n, net);
  return net;
}
