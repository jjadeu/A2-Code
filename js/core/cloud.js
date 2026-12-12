// Point-cloud engine. Strictly monochrome: a dot carries one scalar `tone`
// (0 black → 1 white), so no colour can reach the screen.
// Per-point attributes: tone, size, oid (object id for highlight / dim),
// sway weight, and `near` (1 = fine detail that only appears when the camera
// has travelled close; the overview stays sparse).
import * as THREE from 'three';

export const MAX_OBJ = 48;

const COMMON = /* glsl */ `
  uniform float uTime, uAlpha, uSway, uDetail, uFogNear, uFogFar;
  uniform float uHi[${MAX_OBJ}];
  attribute float tone, oid, sway, near;
  varying float vTone, vA;
  vec3 swayed(vec3 p, float w) {
    float s = w * uSway;
    p.x += sin(uTime * 0.9 + p.y * 1.1 + p.z * 0.6) * s;
    p.z += cos(uTime * 0.7 + p.x * 0.9) * s * 0.6;
    p.y += sin(uTime * 1.15 + p.x * 1.6 + p.z) * s * 0.4;
    return p;
  }
  float fogAt(float depth) { return 1.0 - 0.72 * smoothstep(uFogNear, uFogFar, depth); }
`;

export function makeMaterials() {
  const uniforms = {
    uPx: { value: 3 },        // dot size in buffer px at the reference depth
    uTime: { value: 0 },
    uAlpha: { value: 0 },
    uDetail: { value: 0 },
    uFogNear: { value: 8 },
    uFogFar: { value: 24 },
    uSway: { value: 1 },
    uLine: { value: 0.2 },
    uHi: { value: new Float32Array(MAX_OBJ) },
  };
  const base = { uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

  const points = new THREE.ShaderMaterial({
    ...base,
    vertexShader: /* glsl */ `
      ${COMMON}
      uniform float uPx;
      attribute float size;
      void main() {
        vec4 mv = modelViewMatrix * vec4(swayed(position, sway), 1.0);
        float depth = max(-mv.z, 0.01);
        float hi = uHi[int(oid + 0.5)];
        float up = max(hi, 0.0);
        // softer than true perspective: dots stay dots when the camera is close
        float ps = size * uPx * pow(11.0 / depth, 0.6) * (1.0 + up * 0.22);
        vTone = min(1.0, pow(tone, 0.72) * (1.0 + up * 0.5) + up * 0.1);
        vA = uAlpha * fogAt(depth) * mix(1.0, uDetail, near) * (1.0 + min(hi, 0.0)) * min(1.0, ps / 1.2) * smoothstep(0.2, 0.9, depth);
        gl_PointSize = clamp(ps, 1.2, 14.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vTone, vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        gl_FragColor = vec4(vec3(vTone), smoothstep(1.0, 0.55, d) * vA);
      }
    `,
  });

  const lines = new THREE.ShaderMaterial({
    ...base,
    vertexShader: /* glsl */ `
      ${COMMON}
      uniform float uLine;
      void main() {
        vec4 mv = modelViewMatrix * vec4(swayed(position, sway), 1.0);
        float depth = max(-mv.z, 0.01);
        float hi = uHi[int(oid + 0.5)];
        vTone = min(1.0, tone * (1.0 + max(hi, 0.0)));
        vA = uAlpha * uLine * fogAt(depth) * mix(1.0, uDetail, near) * (1.0 + hi * 0.9) * smoothstep(0.2, 0.9, depth);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vTone, vA;
      void main() { gl_FragColor = vec4(vec3(vTone), vA); }
    `,
  });
  return { uniforms, points, lines };
}

const attr = (arr, n) => new THREE.Float32BufferAttribute(arr, n);

/** Accumulates dots and thin line segments, then builds GPU buffers once. */
export class Cloud {
  constructor() {
    this.P = []; this.T = []; this.S = []; this.O = []; this.W = []; this.N = [];
    this.LP = []; this.LT = []; this.LO = []; this.LW = []; this.LN = [];
  }
  get count() { return this.S.length; }

  pt(x, y, z, tone, size = 0.7, oid = 0, sway = 0, near = 0) {
    this.P.push(x, y, z);
    this.T.push(tone); this.S.push(size); this.O.push(oid); this.W.push(sway); this.N.push(near);
  }
  ln(a, b, tone, oid = 0, sway = 0, near = 0) {
    this.LP.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    this.LT.push(tone, tone); this.LO.push(oid, oid); this.LW.push(sway, sway); this.LN.push(near, near);
  }
  polyline(pts, tone, oid = 0, sway = 0, near = 0) {
    for (let i = 1; i < pts.length; i++) this.ln(pts[i - 1], pts[i], tone, oid, sway, near);
  }

  build(mats) {
    const group = new THREE.Group();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', attr(this.P, 3)); g.setAttribute('tone', attr(this.T, 1));
    g.setAttribute('size', attr(this.S, 1)); g.setAttribute('oid', attr(this.O, 1));
    g.setAttribute('sway', attr(this.W, 1)); g.setAttribute('near', attr(this.N, 1));
    const pts = new THREE.Points(g, mats.points);
    pts.frustumCulled = false;
    group.add(pts);
    if (this.LP.length) {
      const l = new THREE.BufferGeometry();
      l.setAttribute('position', attr(this.LP, 3)); l.setAttribute('tone', attr(this.LT, 1));
      l.setAttribute('oid', attr(this.LO, 1)); l.setAttribute('sway', attr(this.LW, 1)); l.setAttribute('near', attr(this.LN, 1));
      const seg = new THREE.LineSegments(l, mats.lines);
      seg.frustumCulled = false;
      group.add(seg);
    }
    return group;
  }
}

/** Dynamic dots for things that move every frame (worm, apple burst). */
export function makeDynamicPoints(capacity, mats) {
  const g = new THREE.BufferGeometry();
  const mk = (n) => new Float32Array(capacity * n);
  const pos = mk(3), tone = mk(1), size = mk(1), oid = mk(1);
  const dyn = (a, n) => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', dyn(pos, 3)); g.setAttribute('tone', dyn(tone, 1));
  g.setAttribute('size', dyn(size, 1)); g.setAttribute('oid', dyn(oid, 1));
  g.setAttribute('sway', new THREE.BufferAttribute(mk(1), 1)); g.setAttribute('near', new THREE.BufferAttribute(mk(1), 1));
  g.setDrawRange(0, 0);
  const points = new THREE.Points(g, mats.points);
  points.frustumCulled = false;
  return {
    points, pos, tone, size, oid,
    commit(n) {
      g.setDrawRange(0, n);
      for (const k of ['position', 'tone', 'size', 'oid']) g.attributes[k].needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------------------
// Invisible guide geometry. It never writes colour. It only
//  (a) hides dots that are behind a surface, so sparse dots still read as form
//  (b) receives pointer rays for hover / click.
// ---------------------------------------------------------------------------
const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });

export class Shell {
  constructor() { this.P = []; this.I = []; }
  /** rows×cols grid of points; ok(r,c) === false leaves a hole */
  grid(rows, cols, at, ok = null) {
    const base = this.P.length / 3;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) this.P.push(...at(r, c));
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
      if (ok && !(ok(r, c) && ok(r + 1, c) && ok(r, c + 1) && ok(r + 1, c + 1))) continue;
      const a = base + r * cols + c, b = a + 1, d = a + cols, e = d + 1;
      this.I.push(a, d, b, b, d, e);
    }
  }
  mesh() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', attr(this.P, 3));
    g.setIndex(this.I);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, depthOnly);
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
export const BOX = new THREE.BoxGeometry(1, 1, 1);