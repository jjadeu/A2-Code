// App shell: one renderer, one camera, five point-cloud places in one world.
// The camera travels between places (dive in / rise up / pull out) while the
// places cross-fade, so the sections feel like parts of one ecosystem.
import * as THREE from 'three';
import { createMainTree } from './scenes/main-tree.js';
import { createStone } from './scenes/stone.js';
import { createCanopy } from './scenes/canopy.js';
import { createMoss } from './scenes/moss.js';
import { createOrchid } from './scenes/orchid.js';
import { initTheme } from './ui/theme.js';
import { createWords } from './ui/words.js';
import { createWormGame } from './ui/worm-game.js';
import { createOrchidPage } from './ui/orchid-page.js';
import { about } from './data/aboutData.js';
import { experience } from './data/experienceData.js';
import { contact } from './data/contactData.js';
import { projects } from './data/projects.js';

const $ = (s) => document.querySelector(s);
const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
let reduced = reduceMQ.matches;
reduceMQ.addEventListener?.('change', (e) => { reduced = e.matches; });
const coarse = window.matchMedia('(pointer: coarse)').matches;

// ---------------------------------------------------------------------------
// Renderer + world
// ---------------------------------------------------------------------------
const canvas = $('#scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  document.body.classList.add('no-webgl');
  throw err;
}
renderer.setClearColor(0x050505, 1);
const world = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 400);

const S = {
  main: createMainTree(),
  stone: createStone(),
  canopy: createCanopy(),
  moss: createMoss(),
  orchid: createOrchid(),
};
// Places sit far apart in one world so cross-fades never overlap.
const OFFSET = {
  main: [0, 0, 0], stone: [0, -220, -120], canopy: [0, 220, -60], moss: [0, -440, 0], orchid: [300, 220, -60],
};
for (const [k, s] of Object.entries(S)) {
  s.group.position.set(...OFFSET[k]);
  s.group.visible = false;
  s.alpha = 0;
  s.hiTarget = new Float32Array(48);
  world.add(s.group);
}

// ---------------------------------------------------------------------------
// Navigation model
// ---------------------------------------------------------------------------
const SECTIONS = {
  main: { label: '', index: '' },
  stone: { label: 'Stone — About me', index: '01' },
  canopy: { label: 'Canopy — My work', index: '02' },
  moss: { label: 'Moss — Experience', index: '03' },
  orchid: { label: 'Orchid — Individual works', index: '02.1' },
};
// arrows: direction → destination (spatial: canopy above, moss below)
const ARROWS = {
  stone: { up: 'canopy', down: 'moss', back: 'main' },
  canopy: { down: 'stone', back: 'main' },
  moss: { up: 'stone', back: 'main' },
  orchid: { back: 'canopy' },
};
const NAMES = { main: 'Tree', stone: 'Stone', canopy: 'Canopy', moss: 'Moss', orchid: 'Orchid' };
const VERTICAL = { canopy: 2, orchid: 2, stone: 1, moss: 0 };

let state = 'main';
let tr = null;           // active transition
let lockUntil = 0;       // short quiet time after a transition
const T = () => performance.now() / 1000;

// ---------------------------------------------------------------------------
// Pointer state
// ---------------------------------------------------------------------------
const input = { pointer: new THREE.Vector2(), smooth: new THREE.Vector2(), pointerIdle: 99, lastMove: 0, client: { x: -1, y: -1 }, inside: false };
const ndc = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
let hovered = null;
let wordsBusy = false;

// ---------------------------------------------------------------------------
// Poses
// ---------------------------------------------------------------------------
const aspect = () => window.innerWidth / window.innerHeight;
function poseOf(name, m = input.smooth) {
  const p = S[name].pose(m, aspect());
  const o = S[name].group.position;
  return { pos: p.pos.clone().add(o), target: p.target.clone().add(o), fov: p.fov };
}
const lerpPose = (a, b, e) => ({
  pos: a.pos.clone().lerp(b.pos, e),
  target: a.target.clone().lerp(b.target, e),
  fov: a.fov + (b.fov - a.fov) * e,
});
const shift = (p, v) => ({ pos: p.pos.clone().add(v), target: p.target.clone().add(v), fov: p.fov });
const toward = (p, point, k) => {
  const pos = p.pos.clone().lerp(point, k);
  const dir = point.clone().sub(p.pos).normalize();
  return { pos, target: point.clone().addScaledVector(dir, 4), fov: p.fov + 8 };
};

// ---------------------------------------------------------------------------
// Transitions
// ---------------------------------------------------------------------------
function go(to, opts = {}) {
  if (tr || to === state || T() < lockUntil) return false;
  const from = state;
  const a0 = poseOf(from), b1 = poseOf(to);
  let a1, b0;
  const mainFocus = (k) => S.main.focus[k].clone().add(S.main.group.position);

  if (from === 'main') {
    a1 = toward(a0, mainFocus(to === 'orchid' ? 'canopy' : to), 0.92);   // dive into the compartment
    b0 = shift(b1, new THREE.Vector3(0, 0, 9));                          // arrive from "outside"
  } else if (to === 'main') {
    a1 = shift(a0, new THREE.Vector3(0, 0, 14));                         // pull out of the section
    const f = mainFocus(from === 'orchid' ? 'canopy' : from);
    b0 = toward(b1, f, 0.8);                                             // emerge from that compartment
    b0.target = b1.target.clone();
  } else if (to === 'orchid' || from === 'orchid') {
    const dz = to === 'orchid' ? -10 : 10;
    a1 = shift(a0, new THREE.Vector3(0, 0, dz));
    b0 = shift(b1, new THREE.Vector3(0, 0, -dz));
  } else {
    const dy = Math.sign(VERTICAL[to] - VERTICAL[from]) * 12;         // rise / sink through the tree
    a1 = shift(a0, new THREE.Vector3(0, dy, 0));
    b0 = shift(b1, new THREE.Vector3(0, -dy, 0));
  }

  const dur = reduced ? 0.7 : (opts.dur || 2.0);
  tr = { from, to, t0: T(), dur, a0, a1, b0, b1, swapped: false, opts };
  S[to].group.visible = true;
  setHover(null);
  document.body.classList.add('transitioning');
  if (from === 'stone') words.close();
  if (from === 'moss' && game.active) game.stop();
  return true;
}

const easeIn = (x) => x * x * x;
const easeOut = (x) => 1 - Math.pow(1 - x, 3);

function stepTransition(t) {
  const k = Math.min(1, (t - tr.t0) / tr.dur);
  let pose;
  if (k < 0.5) {
    const e = easeIn(k * 2);
    pose = lerpPose(tr.a0, tr.a1, e);
    S[tr.from].alpha = 1 - e;
    S[tr.to].alpha = 0;
  } else {
    if (!tr.swapped) {
      tr.swapped = true;
      setState(tr.to);
      S[tr.from].alpha = 0;
      S[tr.from].group.visible = false;
      if (tr.to === 'canopy') S.canopy.resetBird();
      if (tr.opts.bird && tr.to === 'main') S.main.launchBird(t);
    }
    const e = easeOut((k - 0.5) * 2);
    tr.b1 = poseOf(tr.to); // keep following parallax target
    pose = lerpPose(tr.b0, tr.b1, e);
    S[tr.to].alpha = Math.min(1, e * 1.25);
  }
  if (k >= 1) {
    S[tr.to].alpha = 1;
    tr.opts.after?.();
    tr = null;
    lockUntil = t + 0.45;
    document.body.classList.remove('transitioning');
  }
  return pose;
}

// ---------------------------------------------------------------------------
// DOM: chrome, arrows, sections
// ---------------------------------------------------------------------------
const elLabel = $('#hover-label');
const elSection = $('#section-label');
const arrows = {
  up: $('#nav-up'), down: $('#nav-down'), back: $('#nav-back'),
};
for (const [dir, el] of Object.entries(arrows)) {
  el.addEventListener('click', () => { const to = ARROWS[state]?.[dir]; if (to) go(to); });
}
$('#mark').addEventListener('click', (e) => { e.preventDefault(); if (state !== 'main') go('main'); });

function setState(s) {
  state = s;
  document.body.dataset.state = s;
  const sec = SECTIONS[s];
  elSection.querySelector('.idx').textContent = sec.index;
  elSection.querySelector('.name').textContent = sec.label;
  for (const [dir, el] of Object.entries(arrows)) {
    const to = ARROWS[s]?.[dir];
    el.hidden = !to;
    if (to) {
      el.querySelector('.to').textContent = NAMES[to];
      el.setAttribute('aria-label', `Go to ${NAMES[to]}${SECTIONS[to].label ? ' — ' + SECTIONS[to].label.split('— ')[1] : ''}`);
    }
  }
  if (s === 'orchid') orchidPage.open(pendingProject);
}

// contact
const cEl = $('#contact');
cEl.innerHTML = ['phone', 'email', 'instagram'].map((k) => `<a href="${contact[k].href}" ${k === 'instagram' ? 'target="_blank" rel="noopener"' : ''}><span class="k">${k}</span>${contact[k].label}</a>`).join('');

// stone + moss copy
$('#about-intro').textContent = about.intro;
$('#about-hint').textContent = about.hint;
$('#exp-list').innerHTML = experience.roles.map((r) => `<li><span class="mono">${r.period}</span><span>${r.title}</span><span class="org">${r.org}</span></li>`).join('');
$('#exp-hint').textContent = coarse ? 'Tap the worm to play.' : experience.hint;

initTheme($('#theme-toggle'));

const words = createWords({
  layer: $('#words'), svg: $('#word-lines'), popup: $('#word-popup'), about,
  onBusy: (b) => { wordsBusy = b; },
});
const game = createWormGame({
  moss: S.moss, works: experience.works, root: $('#game'),
  onState: (on) => document.body.classList.toggle('playing', on),
});
const orchidPage = createOrchidPage({ root: $('#orchid-page'), projects });
let pendingProject = null;

// ---------------------------------------------------------------------------
// Hover / click on 3D targets
// ---------------------------------------------------------------------------
function setHover(target) {
  if (hovered === target) return;
  hovered = target;
  document.body.classList.toggle('pointing', !!target);
  if (!target) { elLabel.classList.remove('show'); return; }
  elLabel.querySelector('.idx').textContent = target.index || '';
  elLabel.querySelector('.name').textContent = target.label;
  elLabel.classList.toggle('contact-label', target.key === 'bird');
  elLabel.classList.add('show');
}

function pick() {
  if (labelHover && hovered?.key === 'bird') return;
  if (tr || !input.inside || wordsBusy) return setHover(null);
  const s = S[state];
  if (!s.targets.length || (state === 'moss' && game.active)) return setHover(null);
  ndc.set((input.client.x / window.innerWidth) * 2 - 1, -(input.client.y / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  let best = null, bd = Infinity;
  for (const tg of s.targets) {
    const hits = raycaster.intersectObjects(tg.meshes, false);
    if (hits.length && hits[0].distance < bd) { bd = hits[0].distance; best = tg; }
  }
  setHover(best);
}

function activate(target) {
  if (!target || tr) return;
  const t = T();
  if (state === 'main') return go(target.key);
  if (state === 'canopy') {
    if (target.key === 'orchid') { pendingProject = null; return go('orchid'); }
    if (target.key === 'leaf') { pendingProject = target.project; return go('orchid'); }
    if (target.key === 'bird' && !S.canopy.birdFlying) {
      S.canopy.flyBird(t);
      setHover(null);
      setTimeout(() => go('main', { bird: true, after: () => cEl.classList.add('pulse') }), 900);
      setTimeout(() => cEl.classList.remove('pulse'), 6500);
    }
  }
  if (state === 'moss' && target.key === 'worm') { setHover(null); game.start(t); }
}

canvas.addEventListener('pointermove', (e) => {
  input.client.x = e.clientX; input.client.y = e.clientY; input.inside = true;
  input.pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  input.lastMove = T();
  elLabel.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 14}px)`;
});
let labelHover = false;
canvas.addEventListener('pointerleave', (e) => {
  if (e.relatedTarget === elLabel || elLabel.contains(e.relatedTarget)) return;
  input.inside = false; setHover(null);
});
elLabel.addEventListener('pointerenter', () => { labelHover = true; });
elLabel.addEventListener('pointerleave', () => { labelHover = false; input.inside = true; });
let downAt = null;
canvas.addEventListener('pointerdown', (e) => {
  downAt = { x: e.clientX, y: e.clientY };
  input.client.x = e.clientX; input.client.y = e.clientY; input.inside = true;
  pick();
});
canvas.addEventListener('pointerup', (e) => {
  if (!downAt) return;
  const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
  downAt = null;
  if (moved < 10) {
    pick();
    if (state === 'moss' && game.active && !game.running) { game.start(T()); return; }
    activate(hovered);
    if (coarse) setTimeout(() => setHover(null), 1200);
  }
});
// the bird's CONTACT label is itself clickable
elLabel.addEventListener('click', () => { if (hovered?.key === 'bird') activate(hovered); });

// ---------------------------------------------------------------------------
// Wheel / keys / touch swipe (one gesture = one move)
// ---------------------------------------------------------------------------
let wheelAcc = 0, wheelLast = 0;
window.addEventListener('wheel', (e) => {
  if (state === 'orchid') return; // native scrolling inside the works page
  e.preventDefault();
  const t = T();
  if (tr || t < lockUntil) { wheelAcc = 0; wheelLast = t; return; }
  if (t - wheelLast > 0.25) wheelAcc = 0;
  wheelLast = t;
  wheelAcc += e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1);
  if (Math.abs(wheelAcc) < 40) return;
  const down = wheelAcc > 0;
  wheelAcc = 0;
  if (state === 'main' && down) go('stone');
  else if (state === 'stone' && !down) go('main');
}, { passive: false });

let touch0 = null;
canvas.addEventListener('touchstart', (e) => { if (e.touches.length === 1) touch0 = { y: e.touches[0].clientY, t: T() }; }, { passive: true });
canvas.addEventListener('touchend', (e) => {
  if (!touch0) return;
  const dy = touch0.y - e.changedTouches[0].clientY;
  const fast = T() - touch0.t < 0.6;
  touch0 = null;
  if (!fast || Math.abs(dy) < 70) return;
  if (state === 'main' && dy > 0) go('stone');
  else if (state === 'stone' && dy < 0) go('main');
});

window.addEventListener('keydown', (e) => {
  if (state === 'moss' && game.onKey(e)) { e.preventDefault(); return; }
  if (e.target.closest?.('input, textarea')) return;
  if (e.key === 'Escape') {
    if (state === 'orchid') go('canopy');
    else if (state !== 'main') go('main');
    return;
  }
  if (state === 'orchid') return;
  const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'back' };
  const dir = map[e.key];
  if (!dir) return;
  if (state === 'main' && dir === 'down') { e.preventDefault(); go('stone'); return; }
  const to = ARROWS[state]?.[dir];
  if (to) { e.preventDefault(); go(to); }
});

// ---------------------------------------------------------------------------
// Resize + loop
// ---------------------------------------------------------------------------
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
}
window.addEventListener('resize', resize);
resize();

setState('main');
S.main.alpha = 1;
S.main.group.visible = true;
let camPose = poseOf('main');
let last = T();
const proj = new THREE.Vector3();

function frame() {
  const t = T();
  const dt = Math.min(0.05, t - last);
  last = t;

  input.pointerIdle = t - input.lastMove;
  const follow = coarse ? 0 : 1;
  input.smooth.lerp(input.pointer.clone().multiplyScalar(follow), 1 - Math.exp(-dt * 2.2));

  // camera
  if (tr) camPose = stepTransition(t);
  else {
    const target = poseOf(state);
    camPose = lerpPose(camPose, target, 1 - Math.exp(-dt * 4));
  }
  camera.position.copy(camPose.pos);
  camera.lookAt(camPose.target);
  camera.fov = camPose.fov;
  camera.updateProjectionMatrix();

  if (!tr && input.inside && (t - input.lastMove < 0.1 || !hovered)) pick();

  // hover highlight targets
  for (const [k, s] of Object.entries(S)) {
    s.hiTarget.fill(0);
    if (k === state && hovered) for (const o of hovered.oids) s.hiTarget[o] = 1;
  }

  const bufH = renderer.domElement.height;
  const scale = (bufH / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))) * 0.021;
  for (const [k, s] of Object.entries(S)) {
    if (!s.group.visible) continue;
    const u = s.mats.uniforms;
    u.uTime.value = t;
    u.uAlpha.value = s.alpha;
    u.uScale.value = scale;
    u.uSway.value = reduced ? 0.15 : 1;
    const camDist = camera.position.distanceTo(s.group.position);
    u.uFogNear.value = s.fog[0];
    u.uFogFar.value = s.fog[1] + Math.max(0, camDist - 20) * 0.5;
    const hi = u.uHi.value;
    for (let i = 0; i < hi.length; i++) hi[i] += (s.hiTarget[i] - hi[i]) * (1 - Math.exp(-dt * 7));
    s.update(t, dt, input);
  }
  game.update(t, dt);

  if (state === 'stone' && !tr) {
    words.update(t, (v) => {
      proj.copy(v).add(S.stone.group.position).project(camera);
      return { x: (proj.x * 0.5 + 0.5) * window.innerWidth, y: (-proj.y * 0.5 + 0.5) * window.innerHeight, z: proj.z };
    }, reduced, Math.min(1, Math.max(0.5, aspect() / 1.2)));
  }
  if (hovered?.anchor && state === 'canopy') {
    proj.copy(hovered.anchor).add(S.canopy.group.position).project(camera);
    elLabel.style.transform = `translate(${(proj.x * 0.5 + 0.5) * window.innerWidth}px, ${(-proj.y * 0.5 + 0.5) * window.innerHeight}px) translate(-50%, -100%)`;
  }

  renderer.render(world, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// expose a tiny debug handle
window.__a2 = { go, S, game, get state() { return state; } };
