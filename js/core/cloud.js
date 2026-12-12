// Point-cloud engine shared by every scene.
// Every visible object is THREE.Points (+ optional thin LineSegments) driven by one
// ShaderMaterial per scene. Per-point attributes: colour, size, object id (oid) and
// sway weight. `uHi[oid]` brightens a whole object (hover / highlight) on the GPU.
import * as THREE from 'three';

export const MAX_OBJ = 48;

const SWAY_GLSL = /* glsl */ `
  vec3 swayed(vec3 p, float w) {
    float s = w * uSway;
    float t = uTime;
    p.x += sin(t * 0.9 + p.y * 0.55 + p.z * 0.3) * s;
    p.z += cos(t * 0.7 + p.x * 0.45) * s * 0.6;
    p.y += sin(t * 1.15 + p.x * 0.8 + p.z * 0.5) * s * 0.35;
    return p;
  }
`;

const COMMON = /* glsl */ `
  uniform float uScale, uTime, uAlpha, uFogNear, uFogFar, uSway;
  uniform float uHi[${MAX_OBJ}];
  ${SWAY_GLSL}
`;

export function makeMaterials() {
  const uniforms = {
    uScale: { value: 1 },
    uTime: { value: 0 },
    uAlpha: { value: 0 },
    uFogNear: { value: 6 },
    uFogFar: { value: 60 },
    uSway: { value: 1 },
    uHi: { value: new Float32Array(MAX_OBJ) },
    uLine: { value: 0.3 },
  };

  const points = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute float size;
      attribute float oid;
      attribute float sway;
      ${COMMON}
      varying vec3 vColor;
      varying float vA;
      void main() {
        vec3 p = swayed(position, sway);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float depth = max(-mv.z, 0.01);
        float fog = 1.0 - smoothstep(uFogNear, uFogFar, depth);
        float hi = uHi[int(oid + 0.5)];
        vColor = color * (1.0 + hi * 0.85) + hi * vec3(0.16, 0.2, 0.08);
        float ps = size * (1.0 + hi * 0.35) * uScale / depth;
        vA = uAlpha * (0.08 + 0.92 * fog) * smoothstep(0.05, 0.6, depth) * min(1.0, ps);
        gl_PointSize = clamp(ps, 1.0, 40.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float a = smoothstep(1.0, 0.25, d) * 0.85 + exp(-d * d * 6.0) * 0.25;
        gl_FragColor = vec4(vColor, a * vA);
      }
    `,
  });

  const lines = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute float oid;
      attribute float sway;
      uniform float uLine;
      ${COMMON}
      varying vec3 vColor;
      varying float vA;
      void main() {
        vec3 p = swayed(position, sway);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float depth = max(-mv.z, 0.01);
        float fog = 1.0 - smoothstep(uFogNear, uFogFar, depth);
        float hi = uHi[int(oid + 0.5)];
        vColor = color * (1.0 + hi * 0.8) + hi * vec3(0.14, 0.18, 0.06);
        vA = uAlpha * uLine * (0.05 + 0.95 * fog) * (1.0 + hi * 1.8) * smoothstep(0.05, 0.6, depth);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vA;
      void main() { gl_FragColor = vec4(vColor, vA); }
    `,
  });

  return { uniforms, points, lines };
}

/** Accumulates points and line segments, then builds GPU buffers once. */
export class Cloud {
  constructor() {
    this.P = []; this.C = []; this.S = []; this.O = []; this.W = [];
    this.LP = []; this.LC = []; this.LO = []; this.LW = [];
  }
  get count() { return this.S.length; }

  pt(x, y, z, c, s = 1, o = 0, w = 0) {
    this.P.push(x, y, z); this.C.push(c[0], c[1], c[2]);
    this.S.push(s); this.O.push(o); this.W.push(w);
  }

  ln(a, b, c, o = 0, w = 0) {
    this.LP.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    this.LC.push(c[0], c[1], c[2], c[0], c[1], c[2]);
    this.LO.push(o, o); this.LW.push(w, w);
  }

  polyline(pts, c, o = 0, w = 0) {
    for (let i = 1; i < pts.length; i++) this.ln(pts[i - 1], pts[i], c, o, w);
  }

  build(mats) {
    const group = new THREE.Group();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('size', new THREE.Float32BufferAttribute(this.S, 1));
    g.setAttribute('oid', new THREE.Float32BufferAttribute(this.O, 1));
    g.setAttribute('sway', new THREE.Float32BufferAttribute(this.W, 1));
    const pts = new THREE.Points(g, mats.points);
    pts.frustumCulled = false;
    group.add(pts);
    if (this.LP.length) {
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(this.LP, 3));
      lg.setAttribute('color', new THREE.Float32BufferAttribute(this.LC, 3));
      lg.setAttribute('oid', new THREE.Float32BufferAttribute(this.LO, 1));
      lg.setAttribute('sway', new THREE.Float32BufferAttribute(this.LW, 1));
      const l = new THREE.LineSegments(lg, mats.lines);
      l.frustumCulled = false;
      group.add(l);
    }
    group.userData.count = this.count;
    return group;
  }
}

/** Dynamic point buffer for things that move every frame (worm, bursts). */
export function makeDynamicPoints(capacity, mats) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(capacity * 3);
  const col = new Float32Array(capacity * 3);
  const size = new Float32Array(capacity);
  const oid = new Float32Array(capacity);
  const sway = new Float32Array(capacity);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('size', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('oid', new THREE.BufferAttribute(oid, 1));
  g.setAttribute('sway', new THREE.BufferAttribute(sway, 1));
  g.setDrawRange(0, 0);
  const points = new THREE.Points(g, mats.points);
  points.frustumCulled = false;
  return {
    points, pos, col, size, oid,
    commit(n) {
      g.setDrawRange(0, n);
      g.attributes.position.needsUpdate = true;
      g.attributes.color.needsUpdate = true;
      g.attributes.size.needsUpdate = true;
      g.attributes.oid.needsUpdate = true;
    },
  };
}

/** Invisible mesh used only for raycasting (never rendered). */
const hiddenMat = new THREE.MeshBasicMaterial({ visible: false });
export function proxy(geometry, position, scale = [1, 1, 1], rotation = [0, 0, 0]) {
  const m = new THREE.Mesh(geometry, hiddenMat);
  m.position.set(...position);
  m.scale.set(...scale);
  m.rotation.set(...rotation);
  return m;
}
export const SPHERE = new THREE.SphereGeometry(1, 12, 8);
export const BOX = new THREE.BoxGeometry(1, 1, 1);
