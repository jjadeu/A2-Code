import * as THREE from 'three';
import { generateTree } from './tree.js';

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------
const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
let reduced = reduceMQ.matches;
reduceMQ.addEventListener?.('change', (e) => { reduced = e.matches; });

const canvas = document.getElementById('scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  document.body.classList.add('no-webgl');
  throw err;
}
renderer.setClearColor(0x050505, 1);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x050505, 10, 50);
const camera = new THREE.PerspectiveCamera(36, 1, 0.02, 400);

const T = generateTree();

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------
const uniforms = {
  uScale: { value: 1 },
  uTime: { value: 0 },
  uFogNear: { value: 10 },
  uFogFar: { value: 50 },
  uFocus: { value: T.focus.clone() },
  uFocusAmt: { value: 0 },
  uTwinkle: { value: reduced ? 0 : 1 },
};

const pointsMat = new THREE.ShaderMaterial({
  uniforms,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */ `
    attribute float size;
    attribute float bright;
    attribute float phase;
    uniform float uScale, uTime, uFogNear, uFogFar, uFocusAmt, uTwinkle;
    uniform vec3 uFocus;
    varying float vAlpha;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      float depth = max(-mv.z, 0.001);
      float fog = 1.0 - smoothstep(uFogNear, uFogFar, depth);
      float fd = distance(position, uFocus);
      float f = smoothstep(2.4, 0.0, fd) * uFocusAmt;
      float isolate = mix(1.0, 0.18 + 0.82 * smoothstep(5.0, 1.5, fd), uFocusAmt);
      float tw = 1.0 + uTwinkle * 0.22 * sin(uTime * 1.2 + phase * 6.2831);
      float nearFade = smoothstep(0.08, 0.9, depth);
      vAlpha = bright * tw * (0.12 + 0.88 * fog) * (1.0 + f * 0.7) * nearFade * isolate;
      gl_PointSize = clamp(size * (1.0 + f * 0.35) * uScale / depth, 1.0, 42.0);
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */ `
    varying float vAlpha;
    void main() {
      float d = length(gl_PointCoord - 0.5) * 2.0;
      if (d > 1.0) discard;
      float core = smoothstep(0.42, 0.14, d);
      float glow = exp(-d * d * 5.0) * 0.32;
      gl_FragColor = vec4(vec3(0.94, 0.95, 0.97), (core + glow) * vAlpha);
    }
  `,
});

// Lines share the same depth-fog and focus-isolation logic as the nodes.
const lineMat = new THREE.ShaderMaterial({
  uniforms: { ...uniforms, uOpacity: { value: 0.26 } },
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */ `
    attribute vec3 color;
    uniform float uFogNear, uFogFar, uFocusAmt;
    uniform vec3 uFocus;
    varying float vA;
    varying vec3 vC;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      float depth = max(-mv.z, 0.001);
      float fog = 1.0 - smoothstep(uFogNear, uFogFar, depth);
      float fd = distance(position, uFocus);
      float isolate = mix(1.0, 0.12 + 0.88 * smoothstep(5.0, 1.5, fd), uFocusAmt);
      vA = (0.08 + 0.92 * fog) * isolate * smoothstep(0.08, 0.9, depth);
      vC = color;
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uOpacity;
    varying float vA;
    varying vec3 vC;
    void main() { gl_FragColor = vec4(vC, uOpacity * vA); }
  `,
});

// ---------------------------------------------------------------------------
// Geometry (one shared position buffer for points and lines)
// ---------------------------------------------------------------------------
const posAttr = new THREE.BufferAttribute(T.positions, 3);
const pointGeo = new THREE.BufferGeometry();
pointGeo.setAttribute('position', posAttr);
pointGeo.setAttribute('size', new THREE.BufferAttribute(T.sizes, 1));
pointGeo.setAttribute('bright', new THREE.BufferAttribute(T.brights, 1));
pointGeo.setAttribute('phase', new THREE.BufferAttribute(T.phases, 1));

const lineGeo = new THREE.BufferGeometry();
lineGeo.setAttribute('position', posAttr);
lineGeo.setAttribute('color', new THREE.BufferAttribute(T.lineColors, 3));
lineGeo.setIndex(new THREE.BufferAttribute(T.indices, 1));

const points = new THREE.Points(pointGeo, pointsMat);
const lines = new THREE.LineSegments(lineGeo, lineMat);
points.frustumCulled = lines.frustumCulled = false;

// Rotation happens around a pivot that slides from the tree's centre (overview)
// to the focus junction (close-up): world = P + R·(x − P).
const outer = new THREE.Group();
const inner = new THREE.Group();
inner.add(lines, points);
outer.add(inner);
scene.add(outer);

// Very sparse, very faint deep-space dust for parallax (not part of the tree).
{
  const n = 420, p = new Float32Array(n * 3), s = new Float32Array(n), b = new Float32Array(n), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 60;
    const q = Math.sqrt(1 - u * u);
    p[i * 3] = Math.cos(a) * q * r; p[i * 3 + 1] = u * r; p[i * 3 + 2] = Math.sin(a) * q * r;
    s[i] = 0.8 + Math.random() * 1.2; b[i] = 0.5 + Math.random() * 0.5; ph[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('size', new THREE.BufferAttribute(s, 1));
  g.setAttribute('bright', new THREE.BufferAttribute(b, 1));
  g.setAttribute('phase', new THREE.BufferAttribute(ph, 1));
  var dust = new THREE.Points(g, pointsMat);
  dust.frustumCulled = false;
  scene.add(dust);
}

// Initial, composed angle: slight turn plus a gentle downward tilt.
outer.quaternion.setFromEuler(new THREE.Euler(0.1, -0.55, 0, 'XYZ'));

// ---------------------------------------------------------------------------
// Camera framing
// ---------------------------------------------------------------------------
const FOV_OVER = 36, FOV_CLOSE = 44;
const DIST_CLOSE = 5.6;
let distOver = 30;

function fitOverview() {
  const aspect = window.innerWidth / window.innerHeight;
  const t = Math.tan(THREE.MathUtils.degToRad(FOV_OVER / 2));
  const h = T.height * 0.5 * 1.18;
  const w = T.radius * 1.12;
  distOver = Math.max(h / t, w / (t * aspect)) + T.radius * 0.3;
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  fitOverview();
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------------------
// Two-state zoom
// ---------------------------------------------------------------------------
let zoom = 0;          // 0 = overview, 1 = close-up (eased, continuous during transitions)
let target = 0;        // committed state
let anim = null;
let lockedUntil = 0;
const LOCK_AFTER = 420; // ms of quiet after a transition finishes

const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

function setZoom(to) {
  const now = performance.now();
  if (anim || now < lockedUntil || to === target) return false;
  target = to;
  anim = { from: zoom, to, start: now, dur: reduced ? 650 : 1900 };
  document.body.classList.add('transitioning');
  updateUI();
  return true;
}
const toggleZoom = () => setZoom(target ? 0 : 1);

// ---------------------------------------------------------------------------
// Rotation with inertia
// ---------------------------------------------------------------------------
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0);
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
const vel = { x: 0, y: 0 }; // rad/s
let dragging = false, lastMove = 0, lastInteract = performance.now();
let idle = 0;

function rotateBy(yaw, pitch) {
  qa.setFromAxisAngle(AY, yaw);
  qb.setFromAxisAngle(AX, pitch);
  outer.quaternion.premultiply(qa).premultiply(qb).normalize();
}
const rotPerPx = () => (Math.PI * 1.1) / Math.min(window.innerWidth, window.innerHeight);

const pointers = new Map();
let pinch0 = 0, pinchDone = false, lastTap = 0;

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  const now = performance.now();
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: now });
  lastInteract = now;
  if (pointers.size === 1) {
    dragging = true; vel.x = vel.y = 0; lastMove = now;
    document.body.classList.add('grabbing');
  } else if (pointers.size === 2) {
    dragging = false;
    const [a, b] = [...pointers.values()];
    pinch0 = Math.hypot(a.x - b.x, a.y - b.y); pinchDone = false;
  }
});

canvas.addEventListener('pointermove', (e) => {
  const pt = pointers.get(e.pointerId);
  if (!pt) return;
  const now = performance.now();
  const dx = e.clientX - pt.x, dy = e.clientY - pt.y;
  pt.x = e.clientX; pt.y = e.clientY;
  lastInteract = now;

  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (!pinchDone && pinch0 > 0) {
      if (d / pinch0 > 1.22) { setZoom(1); pinchDone = true; }
      else if (d / pinch0 < 0.8) { setZoom(0); pinchDone = true; }
    }
    return;
  }
  if (!dragging) return;
  const k = rotPerPx();
  rotateBy(dx * k, dy * k);
  const dt = Math.max(8, now - lastMove) / 1000;
  vel.x = vel.x * 0.55 + ((dx * k) / dt) * 0.45;
  vel.y = vel.y * 0.55 + ((dy * k) / dt) * 0.45;
  lastMove = now;
});

function endPointer(e) {
  const pt = pointers.get(e.pointerId);
  if (!pt) return;
  pointers.delete(e.pointerId);
  const now = performance.now();
  if (pointers.size === 0) {
    dragging = false;
    document.body.classList.remove('grabbing');
    if (now - lastMove > 90) vel.x = vel.y = 0;
    const m = Math.hypot(vel.x, vel.y), max = 5;
    if (m > max) { vel.x *= max / m; vel.y *= max / m; }
    // double-tap toggles zoom (touch / mouse alike)
    const moved = Math.hypot(e.clientX - pt.sx, e.clientY - pt.sy);
    if (moved < 8 && now - pt.t < 260) {
      if (now - lastTap < 320) { toggleZoom(); lastTap = 0; } else lastTap = now;
    }
  } else {
    dragging = false; // leftover finger after pinch should not spin the tree
  }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

// Wheel: one gesture = one transition. Scroll up → in, scroll down → out.
let wheelAcc = 0, wheelLast = 0;
window.addEventListener('wheel', (e) => {
  e.preventDefault();
  const now = performance.now();
  if (anim || now < lockedUntil) { wheelAcc = 0; wheelLast = now; return; }
  if (now - wheelLast > 220) wheelAcc = 0;
  wheelLast = now;
  wheelAcc += e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1);
  if (wheelAcc <= -36) { setZoom(1); wheelAcc = 0; }
  else if (wheelAcc >= 36) { setZoom(0); wheelAcc = 0; }
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'PageUp', '+', '='].includes(e.key)) { setZoom(1); e.preventDefault(); }
  else if (['ArrowDown', 'PageDown', '-', '_', 'Escape'].includes(e.key)) { setZoom(0); e.preventDefault(); }
  else if (e.key === 'ArrowLeft') { vel.x -= 1.2; lastInteract = performance.now(); }
  else if (e.key === 'ArrowRight') { vel.x += 1.2; lastInteract = performance.now(); }
});

document.getElementById('zoom-toggle').addEventListener('click', toggleZoom);

// ---------------------------------------------------------------------------
// UI
// ---------------------------------------------------------------------------
const elIndex = document.getElementById('state-index');
const elLabel = document.getElementById('state-label');
const elHint = document.getElementById('hint');
const elReadout = document.getElementById('readout');
const elToggle = document.getElementById('zoom-toggle');
const isTouch = window.matchMedia('(pointer: coarse)').matches;

function updateUI() {
  const close = target === 1;
  document.body.classList.toggle('is-close', close);
  elIndex.textContent = close ? '02' : '01';
  elLabel.textContent = close ? 'Close-up' : 'Overview';
  elHint.textContent = close
    ? (isTouch ? 'Drag to explore · Pinch in to return' : 'Drag to explore · Scroll down to return')
    : (isTouch ? 'Drag to rotate · Pinch out to enter' : 'Drag to rotate · Scroll up to enter');
  elToggle.setAttribute('aria-label', close ? 'Zoom out to overview' : 'Zoom in to close-up');
  elToggle.setAttribute('aria-pressed', String(close));
}
updateUI();
document.getElementById('stats').textContent =
  `${T.count.toLocaleString('en-US')} nodes · ${T.edgeCount.toLocaleString('en-US')} links`;

const eul = new THREE.Euler();
let readoutT = 0;
const fmt = (r) => {
  let d = THREE.MathUtils.radToDeg(r) % 360; if (d < 0) d += 360;
  return d.toFixed(1).padStart(5, '0');
};

// ---------------------------------------------------------------------------
// Frame loop
// ---------------------------------------------------------------------------
const pivot = new THREE.Vector3();
let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  // zoom transition
  if (anim) {
    const k = Math.min(1, (now - anim.start) / anim.dur);
    zoom = anim.from + (anim.to - anim.from) * easeInOutCubic(k);
    if (k >= 1) {
      zoom = anim.to; anim = null; lockedUntil = now + LOCK_AFTER;
      document.body.classList.remove('transitioning');
    }
  }

  // rotation: inertia + gentle idle drift
  if (!dragging) {
    rotateBy(vel.x * dt, vel.y * dt);
    const decay = Math.exp(-dt * 2.6);
    vel.x *= decay; vel.y *= decay;
  }
  const idleTarget = !reduced && !dragging && now - lastInteract > 3500 ? 1 : 0;
  idle += (idleTarget - idle) * Math.min(1, dt * 0.8);
  if (idle > 0.001) rotateBy(0.045 * idle * dt * (1 - zoom * 0.5), 0);

  // camera + pivot
  pivot.lerpVectors(T.center, T.focus, zoom);
  outer.position.copy(pivot);
  inner.position.copy(pivot).negate();

  const dist = distOver * Math.pow(DIST_CLOSE / distOver, zoom); // exponential = constant perceived speed
  const arc = Math.sin(Math.PI * zoom);                          // cinematic sweep mid-flight
  camera.position.set(pivot.x + arc * dist * 0.22, pivot.y + arc * dist * 0.08, pivot.z + dist);
  camera.lookAt(pivot);
  camera.fov = FOV_OVER + (FOV_CLOSE - FOV_OVER) * zoom;
  camera.updateProjectionMatrix();
  dust.quaternion.copy(outer.quaternion);

  // depth cues
  const fogNear = Math.max(0.1, dist - (T.radius * 0.6) * (1 - zoom) - 0.6 * zoom);
  const fogFar = dist + T.radius * 1.9 * (1 - zoom) + 5.0 * zoom;
  scene.fog.near = fogNear; scene.fog.far = fogFar;
  uniforms.uFogNear.value = fogNear; uniforms.uFogFar.value = fogFar;
  uniforms.uFocusAmt.value = zoom;
  uniforms.uTime.value = now / 1000;
  uniforms.uTwinkle.value = reduced ? 0 : 1;
  const bufH = renderer.domElement.height;
  uniforms.uScale.value = (bufH / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))) * 0.032;
  lineMat.uniforms.uOpacity.value = 0.26 + 0.2 * zoom;

  if (now - readoutT > 120) {
    readoutT = now;
    eul.setFromQuaternion(outer.quaternion, 'YXZ');
    elReadout.textContent = `θ ${fmt(eul.y)}°  φ ${fmt(eul.x)}°  z ${(1 + zoom * 7).toFixed(2)}×`;
  }

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
