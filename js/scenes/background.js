// The air around the sculpture: free particles, never connected to anything.
// Three volumes at real depths. Each one wraps around the camera, so wherever
// the camera travels there is air in front of it, and parallax is simply what
// perspective does: near particles sweep past, far ones hardly move.
// Positions are a function of time in the vertex shader; nothing is uploaded
// per frame.
import * as THREE from 'three';
import { makeRand } from '../core/rand.js';

const LAYERS = [
  // count, box size, distance of its centre, speed, size, brightness
  { n: 1000, box: [76, 42, 36], ahead: 28, speed: 0.05, size: [1.6, 4.2], tone: [0.28, 0.85] },  // far: tiny, barely there
  { n: 300, box: [28, 16, 13], ahead: 11.5, speed: 0.07, size: [0.55, 1.35], tone: [0.2, 0.7] },  // around the sculpture
  { n: 54, box: [8.5, 5.4, 4.6], ahead: 4.2, speed: 0.06, size: [0.5, 1.05], tone: [0.16, 0.42] },  // foreground: larger, soft, few
];

export function createBackground() {
  const shared = { uTime: { value: 0 }, uAlpha: { value: 0 }, uPx: { value: 3 }, uCam: { value: new THREE.Vector3() } };
  const r = makeRand(41), group = new THREE.Group();
  let dots = 0;
  LAYERS.forEach((L, k) => {
    const pos = [], vel = [], look = [];
    for (let i = 0; i < L.n; i++) {
      pos.push(r() * L.box[0], r() * L.box[1], r() * L.box[2]);
      const d = r.dir(), s = L.speed * r.range(0.25, 1);
      vel.push(d[0] * s, d[1] * s * 0.7, d[2] * s);
      const u = r() ** 2.2; // many faint ones, few clear ones
      look.push(L.size[0] + (L.size[1] - L.size[0]) * r() ** 1.6, L.tone[0] + (L.tone[1] - L.tone[0]) * u, r() * 6.283);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('vel', new THREE.Float32BufferAttribute(vel, 3));
    g.setAttribute('look', new THREE.Float32BufferAttribute(look, 3));
    const m = new THREE.ShaderMaterial({
      uniforms: { ...shared, uBox: { value: new THREE.Vector3(...L.box) }, uAhead: { value: L.ahead }, uSoft: { value: k === 2 ? 0.05 : 0.45 } },
      transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime, uAlpha, uPx, uAhead;
        uniform vec3 uBox, uCam;
        attribute vec3 vel, look;
        varying float vA;
        void main() {
          vec3 c = uCam - vec3(0.0, 0.0, uAhead);
          vec3 p = position + vel * uTime + 0.22 * vec3(sin(uTime * 0.11 + look.z), sin(uTime * 0.09 + look.z * 2.1), cos(uTime * 0.07 + look.z * 1.3));
          p = mod(p - c, uBox) - 0.5 * uBox;                    // wrap around the camera
          vec3 e = abs(p) / (0.5 * uBox);
          float edge = 1.0 - smoothstep(0.78, 1.0, max(e.x, max(e.y, e.z)));   // and never pop
          vec4 mv = viewMatrix * vec4(p + c, 1.0);
          float depth = max(-mv.z, 0.01);
          float ps = look.x * uPx * 11.0 / depth;
          vA = uAlpha * look.y * edge * smoothstep(0.9, 2.2, depth) * mix(1.0, 0.3, smoothstep(8.0, 42.0, depth)) * (0.85 + 0.15 * sin(uTime * 0.4 + look.z * 5.0)) * min(1.0, ps / 1.2);
          gl_PointSize = clamp(ps, 1.2, 12.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uSoft;
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0 || vA < 0.004) discard;
          gl_FragColor = vec4(vec3(1.0), smoothstep(1.0, uSoft, d) * vA);
        }
      `,
    });
    const points = new THREE.Points(g, m);
    points.frustumCulled = false;
    group.add(points);
    dots += L.n;
  });
  return { group, uniforms: shared, dots };
}
