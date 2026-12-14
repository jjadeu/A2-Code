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
//   atmosphere  real camera depth: farther is smaller, dimmer, softer, but it
//               never reaches zero,
//   character   every vertex has its own size and brightness, so no two match.
// Solids hide what is behind them only partly: a second, faint pass draws the
// hidden dots and edges (far sides, things further back), which is what gives
// the forms volume.
// On top of that come two kinds of light:
//   a node      the ONE vertex under the pointer, and only the edges that meet in it;
//               along those the light runs outwards from the vertex,
//   a wave      spreads from a click over the whole clicked object.
// Movement (a slow shared flow, a tiny drift per vertex, the gust of a passing
// pointer) also lives in the vertex shader, and so does the fall onto one line
// (uSeal) that joins the 3D view to the flat moss. A vertex and the ends of its edges carry the same phase, so
// lines always stay attached to their dots and nothing is rebuilt per frame.
import * as THREE from 'three';
import { fbm, smoothstep } from './rand.js';

export const MAX_OBJ = 48;
export const SETTLED = 99; // uForm value once the opening is over
const TRAVEL = 2.7;          // longest journey of one particle during the opening, seconds
export const HOT = 5; // how many nodes can be fading in or out at once

const MOTION = /* glsl */ `
  uniform float uTime, uFloat;
  uniform vec3 uGust;                 // the air a fast pointer drags along; tops bend, feet stay
  // one slow current running through everything; tops move more than the base
  vec3 flow(vec3 p) {
    float s = uFloat * 0.06 * (0.2 + 0.8 * smoothstep(0.0, 5.5, p.y));
    return s * vec3(
      sin(uTime * 0.23 + p.y * 0.55 + p.z * 0.4) + 0.5 * sin(uTime * 0.137 + p.x * 0.3),
      0.7 * sin(uTime * 0.19 + p.x * 0.45 + 1.7) + 0.3 * sin(uTime * 0.31 + p.z * 0.6),
      cos(uTime * 0.17 + p.x * 0.5 + p.y * 0.3)) + uGust * smoothstep(0.4, 6.0, p.y);
  }
`;

// The opening. uForm counts seconds. Every vertex starts as dust somewhere in
// space, is drawn to the ground its object grows from, and rises to its place
// along a curve. `born` is when that journey starts; see birth() in ecosystem.js.
const GROWTH = /* glsl */ `
  uniform float uForm;
  float journey(float start, float id) { return clamp((uForm - start) / (1.8 + 0.9 * fract(id * 3.7)), 0.0, 1.0); }
  vec3 growing(vec3 q, vec3 p, float start, float id, float obj) {
    float t = journey(start, id), k = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
    vec3 h = fract(vec3(17.13, 29.71, 41.37) * id);
    vec3 dust = vec3(mix(-8.5, 10.0, h.x), mix(-0.8, 7.6, h.y), mix(-7.0, 5.5, h.z));
    dust += 0.35 * vec3(sin(uTime * 0.5 + id * 9.0), sin(uTime * 0.41 + id * 5.0), cos(uTime * 0.46 + id * 7.0));
    dust = mix(dust, vec3(p.x, 0.8, p.z), 0.3 * smoothstep(0.0, 2.6, uForm));   // everything starts leaning inwards
    bool tree = abs(obj - 2.0) < 0.5 || abs(obj - 4.0) < 0.5 || obj > 19.5;
    vec2 foot = tree ? vec2(-1.6, 0.4) : p.xz;                                  // the tree rises out of one spot
    vec3 soil = vec3(foot.x + (h.y - 0.5) * 1.6, min(p.y, 0.2 + 0.7 * h.x), foot.y + (h.z - 0.5) * 1.6);
    vec3 path = mix(mix(dust, soil, k), mix(soil, q, k), k);
    float swirl = sin(3.14159 * k) * 0.55;
    return path + swirl * vec3(sin(id * 3.0 + k * 4.0), 0.25 * sin(id * 7.0), cos(id * 3.0 + k * 4.0));
  }
`;

const COMMON = /* glsl */ `
  ${MOTION}
  ${GROWTH}
  uniform float uAlpha, uFocus, uRest;
  uniform vec3 uKey;
  uniform vec4 uWave;                 // view-space origin, radius
  uniform float uHi[${MAX_OBJ}];
  uniform vec2 uHot[${HOT}];            // (node, strength): the hovered vertex, and those just left
  attribute float tone, oid, sway, vis;
  float hot(float id) {
    float k = 0.0;
    for (int i = 0; i < ${HOT}; i++) if (abs(uHot[i].x - id) < 0.5) k = max(k, uHot[i].y);
    return k;
  }
  attribute vec2 drift;               // phase, amplitude
  attribute vec2 born;                // start of this vertex's journey; latest start along its edge
  uniform vec2 uStray;                // (node, 0..1): now and then one dot wanders off and returns
  uniform float uSeal, uSealY;        // 0 the sculpture .. 1 everything lies on one line at this height
  vec3 moved(vec3 p, float id) {
    float a = 0.016 * uFloat * drift.y, w = sway * 2.2 * uFloat;
    vec3 q = p + flow(p) + uGust * (fract(drift.x * 11.3) - 0.5) * 0.7 * smoothstep(0.4, 6.0, p.y); // no two give way alike
    if (abs(uStray.x - id) < 0.5) q += uStray.y * 0.24 * vec3(sin(uTime * 1.1 + id), cos(uTime * 0.9 + id * 1.7), sin(uTime * 0.8 + id * 2.3));
    q += a * vec3(sin(uTime * 0.41 + drift.x), sin(uTime * 0.33 + drift.x * 2.3), cos(uTime * 0.29 + drift.x * 1.7));
    q += w * vec3(sin(uTime * 0.62 + p.y * 1.1 + p.z * 0.6), 0.4 * sin(uTime * 0.71 + p.x * 1.6), 0.6 * cos(uTime * 0.47 + p.x * 0.9));
    return uForm < born.x + ${TRAVEL.toFixed(1)} ? growing(q, p, born.x, drift.x, oid) : q;
  }
  // 1 = faces the viewer, 0 = faces away; a zero normal means "always visible"
  float facing(vec3 n, vec3 mv) {
  #ifdef GHOST
    return 1.0;
  #else
    if (dot(n, n) < 0.01) return 1.0;
    float f = smoothstep(-0.07, 0.07, dot(normalize(mat3(modelViewMatrix) * n), normalize(-mv)));
    return mix(1.0, f, smoothstep(1.6, 2.7, uForm - born.y)); // while forming, there is no far side yet
  #endif
  }
  float lightOn(vec3 n) {
    if (dot(n, n) < 0.01) return 0.72;
    return mix(0.32, 1.0, smoothstep(-0.45, 0.9, dot(normalize(n), uKey)));
  }
  // depth relative to what the camera looks at: -1 near … 1 far
  float air(float depth) { return (depth - uFocus) / (0.8 + uFocus * 0.36); }
  // a steady falloff that keeps separating things far behind the subject
  float atmosphere(float a) { return a < -0.3 ? 1.0 + 0.2 * min(1.0, -0.3 - a) : 0.25 + 0.75 * exp(-1.1 * (a + 0.3)); }
  #ifdef GHOST
  float pass(float k) { return mix(0.17, 1.0, k); }
  #else
  float pass(float k) { return 1.0; }
  #endif
  // 0..1: how far this vertex has dropped onto the line. The middle goes first,
  // every dot at its own moment, and each one falls faster and faster.
  float fallen(vec4 mv) {
    if (uSeal <= 0.0) return 0.0;
    vec4 c = projectionMatrix * mv;
    float late = 0.28 * fract(drift.x * 5.3) + 0.28 * min(1.0, abs(c.x / max(c.w, 0.01)));
    float t = clamp((uSeal - late) / 0.44, 0.0, 1.0);
    return t * t;
  }
  float lit(vec3 mv) {
    float hi = max(uHi[int(oid + 0.5)], 0.0);
    return hi * smoothstep(0.0, 2.6, uWave.w - distance(mv, uWave.xyz));
  }
  float quiet() { return 1.0 + min(uHi[int(oid + 0.5)], 0.0); }
  // pull the depth (not the position) towards the eye, so that edges lie on
  // top of the faces they belong to
  vec4 place(vec4 mv, float depth, float k) {
    vec4 p = projectionMatrix * mv;
    p.y = mix(p.y, uSealY * p.w, k);
    vec4 q = projectionMatrix * vec4(mv.xyz * (1.0 - min(0.5, 0.06 / depth)), 1.0);
    p.z = q.z / q.w * p.w;
    return p;
  }
`;

export function makeMaterials() {
  const uniforms = {
    uPx: { value: 3 },        // dot diameter in buffer px at the reference depth
    uTime: { value: 0 },
    uFloat: { value: 1 },     // amount of motion
    uAlpha: { value: 0 },
    uFocus: { value: 11 },    // distance from the camera to its subject
    uRest: { value: 1.75 },      // overall visibility at rest
    uLine: { value: 0.42 },   // line opacity
    uKey: { value: new THREE.Vector3(-0.5, 0.68, 0.54).normalize() },
    uHot: { value: Array.from({ length: HOT }, () => new THREE.Vector2(-9, 0)) },
    uForm: { value: SETTLED },
    uGust: { value: new THREE.Vector3() },
    uStray: { value: new THREE.Vector2(-9, 0) },
    uSeal: { value: 0 },
    uSealY: { value: -0.95 },
    uWave: { value: new THREE.Vector4(0, 0, 0, 0) },
    uHi: { value: new Float32Array(MAX_OBJ) },
  };
  const base = { uniforms, transparent: true, depthWrite: false, blending: THREE.NormalBlending };

  const points = new THREE.ShaderMaterial({
    ...base,
    vertexShader: /* glsl */ `
      ${COMMON}
      uniform float uPx;
      attribute float size, node;
      attribute vec3 nA;
      varying float vA, vSoft;
      void main() {
        vec4 mv = modelViewMatrix * vec4(moved(position, node), 1.0);
        float k = fallen(mv), PASS = pass(k);
        float glow = clamp(lit(mv.xyz), 0.0, 1.0), h = hot(node);
        float depth = max(-mv.z, 0.01), a = air(depth);
        // true perspective around the subject, a little stronger than life
        float ps = size * uPx * pow(uFocus / depth, 1.75) * pow(11.0 / uFocus, 0.55) * mix(mix(0.74 + 0.36 * min(vis, 1.0), 1.2, glow), 1.75, h) * (1.0 - 0.6 * k);
        float breath = 0.9 + 0.1 * sin(uTime * 0.5 + drift.x * 3.0);
        float rest = uRest * tone * vis * lightOn(nA) * atmosphere(a) * quiet() * breath;
        vA = uAlpha * PASS * facing(nA, mv.xyz) * smoothstep(0.2, 0.9, depth) * min(1.0, mix(mix(rest, 0.5 + 0.5 * tone, glow), 1.0, h));
        // dust first: faint, uneven, waking up at different moments
        if (uForm < born.x + ${TRAVEL.toFixed(1)}) {
          float wake = smoothstep(0.0, 1.1, uForm - 0.9 * fract(drift.x * 7.7)), here = journey(born.x, drift.x);
          vA = mix(uAlpha * PASS * (0.08 + 0.75 * pow(fract(drift.x * 23.1), 3.0)) * atmosphere(a) * wake, vA, here * here);
        }
        vA *= (1.0 - 0.45 * k) * min(1.0, ps / 1.5);       // a dot smaller than a pixel fades instead of flickering
        vSoft = mix(0.66, 0.08, smoothstep(0.1, 1.2, abs(a)));
        gl_PointSize = clamp(ps, 1.5, 17.0);
        gl_Position = place(mv, depth, k);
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
      attribute vec2 ends;                // the two nodes this edge joins
      attribute float side;               // which of them this vertex is: 0 or 1
      varying float vA, vFull, vAlong;
      varying vec2 vHot;
      void main() {
        vec4 mv = modelViewMatrix * vec4(moved(position, side < 0.5 ? ends.x : ends.y), 1.0);
        float k = fallen(mv), PASS = pass(k);
        float depth = max(-mv.z, 0.01);
        float a = facing(nA, mv.xyz), b = facing(nB, mv.xyz), contour = abs(a - b);
        float show = uAlpha * PASS * str * max(a, b) * smoothstep(0.2, 0.9, depth);
        show *= smoothstep(1.5, ${TRAVEL.toFixed(1)}, uForm - born.y);     // a line appears once both its dots have arrived
        float w = mix(tone, 1.1, contour * 0.85);
        // silhouettes keep a little more presence, so a form never dissolves entirely
        float rest = show * uRest * uLine * w * mix(vis, 1.0, contour * 0.3) * lightOn(nA + nB) * atmosphere(air(depth)) * quiet();
        float full = show * (0.3 + 0.45 * w);
        vA = mix(rest, full, clamp(lit(mv.xyz), 0.0, 1.0)) * (1.0 - 0.75 * k);
        vFull = show * 0.95; vAlong = side; vHot = vec2(hot(ends.x), hot(ends.y));
        gl_Position = place(mv, depth, k);
      }
    `,
    // under the pointer a line is not switched on: light runs along it, out of
    // the hovered dot, and runs back into it afterwards
    fragmentShader: /* glsl */ `
      varying float vA, vFull, vAlong;
      varying vec2 vHot;
      float reach(float h, float at) { return h < 0.01 ? 0.0 : 1.0 - smoothstep(h * 1.12 - 0.12, h * 1.12, at); }
      void main() {
        float a = mix(vA, vFull, max(reach(vHot.x, vAlong), reach(vHot.y, 1.0 - vAlong)));
        if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(1.0), a);
      }
    `,
  });

  // the faces: no colour, only depth, following the same flow as the drawing
  const faces = new THREE.ShaderMaterial({
    uniforms, colorWrite: false, side: THREE.DoubleSide,
    vertexShader: `${MOTION} uniform float uForm; attribute float born; varying float vThere;
      void main() { vThere = uForm - born; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + flow(position), 1.0); }`,
    fragmentShader: `varying float vThere; void main() { if (vThere < ${TRAVEL.toFixed(1)}) discard; gl_FragColor = vec4(0.0); }`,
  });
  // what lies behind a surface: same drawing, faint, only where depth says hidden
  const ghost = (m) => { const g = m.clone(); g.uniforms = uniforms; g.defines = { GHOST: 1 }; g.depthFunc = THREE.GreaterDepth; return g; };
  return { uniforms, points, lines, faces, ghostPoints: ghost(points), ghostLines: ghost(lines) };
}

const attr = (arr, n) => new THREE.Float32BufferAttribute(arr, n);
const NONE = [0, 0, 0];

/** Stable 0..1 number for a position: equal positions always get equal numbers. */
export function hash(p) {
  let h = Math.imul(Math.round(p[0] * 2000), 374761393) ^ Math.imul(Math.round(p[1] * 2000), 668265263) ^ Math.imul(Math.round(p[2] * 2000), 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 0..1: how clearly the sculpture emerges from the dark at this position. */
export function presence([x, y, z]) {
  const patches = smoothstep(0.34, 0.66, fbm(x * 0.36 + 3, y * 0.42, z * 0.4 + 9, 2) * 0.72 + fbm(x * 1.1, y * 1.1 + 5, z * 1.1, 2) * 0.28);
  const pool = 1 - 0.35 * smoothstep(0.4, 1.3, Math.hypot((x + 0.8) / 8.6, (y - 3.6) / 7, (z - 0.6) / 6)); // a little more light around the crown
  return (0.4 + 0.6 * patches) * pool;
}

let nextNode = 1;
const level = (vis, p) => (typeof vis === 'function' ? vis(p) : vis);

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
 * Options shared by all calls: oid (object id), sway (extra movement), loose
 * (amount of individual drift), vis (presence: a number or a function of the
 * position, instead of the field), size, str, born (second of the opening in
 * which it starts to form: a number or a function of the position).
 * Every position is one NODE: the dot there and the edges ending there share a
 * number, which is how hovering a dot finds exactly its own lines.
 */
export class Form {
  constructor() {
    this.D = { position: [], tone: [], size: [], oid: [], sway: [], vis: [], drift: [], born: [], nA: [], node: [] };
    this.ids = new Map();  // position → node
    this.nodes = [];       // what the pointer can find: { id, p, n, phase, loose, sway }
    this.E = { position: [], tone: [], str: [], oid: [], sway: [], vis: [], drift: [], born: [], nA: [], nB: [], ends: [], side: [] };
  }
  get dots() { return this.D.tone.length; }
  get edges() { return this.E.tone.length / 2; }

  node(p) {
    const key = `${Math.round(p[0] * 2000)},${Math.round(p[1] * 2000)},${Math.round(p[2] * 2000)}`;
    if (!this.ids.has(key)) this.ids.set(key, nextNode++);
    return this.ids.get(key);
  }
  /** A vertex. `w` 0..1 is its structural importance: it sets size and brightness. */
  dot(p, w = 0.5, { oid = 0, sway = 0, size = 1, loose = 1, vis = presence, born = 0 } = {}, n = NONE) {
    const D = this.D, h = hash(p), v = level(vis, p), id = this.node(p);
    const start = level(born, p), u = (h * 97.31) % 1, s = (h * 53.17) % 1;
    // character: many small quiet dots, few large clear ones
    const own = 0.5 + 1.25 * s ** 2.4, clear = 0.55 + 0.6 * u;
    D.position.push(p[0], p[1], p[2]); D.nA.push(n[0], n[1], n[2]); D.node.push(id);
    D.tone.push((0.3 + 0.7 * w) * clear); D.size.push((0.55 + 0.7 * w) * own * size); D.born.push(start, start);
    D.oid.push(oid); D.sway.push(sway); D.vis.push(v); D.drift.push(h * 6.283, loose);
    this.nodes.push({ id, p, n, phase: h * 6.283, loose, sway });
  }
  /** An edge. `w` is its importance, nA / nB the normals of its two faces. */
  edge(a, b, w = 0.5, { oid = 0, sway = 0, str = 1, loose = 1, vis = presence, born = 0 } = {}, nA = NONE, nB = nA) {
    const E = this.E, i = this.node(a), j = this.node(b), sa = level(born, a), sb = level(born, b), late = Math.max(sa, sb);
    w *= 0.72 + 0.5 * ((hash(a) * 31.7 + hash(b) * 31.7) % 1); // lines differ too
    E.born.push(sa, late, sb, late);
    E.position.push(a[0], a[1], a[2], b[0], b[1], b[2]); E.ends.push(i, j, i, j); E.side.push(0, 1);
    E.nA.push(nA[0], nA[1], nA[2], nA[0], nA[1], nA[2]); E.nB.push(nB[0], nB[1], nB[2], nB[0], nB[1], nB[2]);
    E.tone.push(w, w); E.str.push(str, str); E.oid.push(oid, oid); E.sway.push(sway, sway);
    E.vis.push(level(vis, a), level(vis, b)); E.drift.push(hash(a) * 6.283, loose, hash(b) * 6.283, loose);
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
    const { shell = null, tag = null, flat = 3, floor = 0.2, str = 1, fade = null } = o;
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
    shell?.add(V, F, tag, o.born);
  }

  build(mats) {
    const group = new THREE.Group(), width = { position: 3, nA: 3, nB: 3, drift: 2, born: 2, ends: 2 };
    const make = (src, Type, mat, ghostMat) => {
      if (!src.tone.length) return;
      const g = new THREE.BufferGeometry();
      for (const [k, v] of Object.entries(src)) g.setAttribute(k, attr(v, width[k] || 1));
      for (const k of [mat, ghostMat]) { const m = new Type(g, k); m.frustumCulled = false; group.add(m); }
    };
    make(this.E, THREE.LineSegments, mats.lines, mats.ghostLines);
    make(this.D, THREE.Points, mats.points, mats.ghostPoints);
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
  constructor() { this.P = []; this.I = []; this.B = []; this.parts = []; }
  /** `tag` comes back from hit(), so a solid can stand for something. */
  add(V, F, tag = null, born = 0) {
    const base = this.P.length / 3, from = this.I.length;
    const box = new THREE.Box3();
    for (const p of V) { this.P.push(p[0], p[1], p[2]); this.B.push(level(born, p)); box.expandByPoint(A.set(...p)); }
    for (const f of F) for (let i = 2; i < f.length; i++) this.I.push(base + f[0], base + f[i - 1], base + f[i]);
    this.parts.push({ from, to: this.I.length, tag, ball: box.getBoundingSphere(new THREE.Sphere()) });
  }
  /** Nearest hit of a ray (in the shell's own space): { dist, point, tag } or null. */
  hit(ray) {
    let dist = Infinity, point = null, tag = null;
    const { P, I } = this, get = (v, i) => v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    for (const s of this.parts) {
      if (!ray.intersectsSphere(s.ball) || ray.origin.distanceTo(s.ball.center) - s.ball.radius > dist) continue;
      for (let i = s.from; i < s.to; i += 3) {
        if (!ray.intersectTriangle(get(A, I[i]), get(B, I[i + 1]), get(C, I[i + 2]), false, HIT)) continue;
        const d = ray.origin.distanceTo(HIT);
        if (d < dist) { dist = d; point = HIT.clone(); tag = s.tag; }
      }
    }
    return point && { dist, point, tag };
  }
  mesh(mats) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', attr(this.P, 3)); g.setAttribute('born', attr(this.B, 1));
    g.setIndex(this.I);
    const m = new THREE.Mesh(g, mats.faces);
    m.frustumCulled = false;
    m.renderOrder = -1;
    return m;
  }
}

// ---------------------------------------------------------------------------
// Which single vertex is the pointer on? Every node is projected where it really
// is right now (same movement as in the shader), the nearest ones are tried in
// order, and a node behind a solid or on its far side does not count.
// ---------------------------------------------------------------------------
const S3 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const { sin, cos } = Math;
function movedTo(out, { p: [x, y, z], phase, loose, sway }, t, f, gust) {
  const s = f * 0.06 * (0.2 + 0.8 * S3(0, 5.5, y)), a = 0.016 * f * loose, w = sway * 2.2 * f, g = S3(0.4, 6, y) * (1 + 0.7 * (((phase * 11.3) % 1) - 0.5));
  return out.set(
    x + s * (sin(t * 0.23 + y * 0.55 + z * 0.4) + 0.5 * sin(t * 0.137 + x * 0.3)) + a * sin(t * 0.41 + phase) + w * sin(t * 0.62 + y * 1.1 + z * 0.6),
    y + s * (0.7 * sin(t * 0.19 + x * 0.45 + 1.7) + 0.3 * sin(t * 0.31 + z * 0.6)) + a * sin(t * 0.33 + phase * 2.3) + w * 0.4 * sin(t * 0.71 + x * 1.6),
    z + s * cos(t * 0.17 + x * 0.5 + y * 0.3) + a * cos(t * 0.29 + phase * 1.7) + w * 0.6 * cos(t * 0.47 + x * 0.9)).addScaledVector(gust, g);
}
const PV = new THREE.Matrix4(), EYE = new THREE.Vector3(), AT = new THREE.Vector3(), RAY = new THREE.Ray();
/** px: pointer in CSS pixels, size: [w, h] of the view, reach: radius in pixels. Returns a node id or -1. */
export function nodeUnder({ nodes, shells, object, camera, uniforms, px, size, reach }) {
  PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(object.matrixWorld);
  EYE.copy(camera.position); object.worldToLocal(EYE);
  const near = [], t = uniforms.uTime.value, f = uniforms.uFloat.value;
  for (const q of nodes) {
    AT.set(q.p[0], q.p[1], q.p[2]).applyMatrix4(PV);
    if (AT.z > 1 || AT.z < -1) continue;
    const rough = Math.hypot((AT.x * 0.5 + 0.5) * size[0] - px.x, (0.5 - AT.y * 0.5) * size[1] - px.y);
    if (rough > reach * 2.5) continue;
    const n = q.n, dx = EYE.x - q.p[0], dy = EYE.y - q.p[1], dz = EYE.z - q.p[2];
    if (n[0] * dx + n[1] * dy + n[2] * dz < 0) continue;
    movedTo(AT, q, t, f, uniforms.uGust.value).applyMatrix4(PV);
    const d = Math.hypot((AT.x * 0.5 + 0.5) * size[0] - px.x, (0.5 - AT.y * 0.5) * size[1] - px.y);
    if (d < reach) near.push({ q, d });
  }
  near.sort((a, b) => a.d - b.d);
  for (const { q } of near.slice(0, 5)) {
    AT.set(q.p[0], q.p[1], q.p[2]);
    const dist = AT.distanceTo(EYE);
    RAY.origin.copy(EYE); RAY.direction.copy(AT).sub(EYE).normalize();
    if (shells.every((s) => { const h = s.hit(RAY); return !h || h.dist > dist - 0.09; })) return q.id;
  }
  return -1;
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
