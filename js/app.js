// App shell: one renderer, one camera, ONE point-cloud model.
// Sections are viewpoints. Navigating only ever moves the camera through the
// same landscape; the model is never swapped, hidden or rebuilt.
import * as THREE from 'three';
import { createEcosystem } from './scenes/ecosystem.js';
import { createBackground } from './scenes/background.js';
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
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120);

const eco = createEcosystem();
const background = createBackground();
world.add(background.group, eco.group);
const hiTarget = new Float32Array(48);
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

let state = 'main';
let camPose = null;      // live camera pose
let detail = 0;          // 0 overview, 1 close-up (fades the fine dots in)
let shown = 0;           // first-load fade in
let tr = null;           // active transition
let lockUntil = 0;       // short quiet time after a transition
let skew = 0;            // debug only: lets __a2.tick() fast-forward
const T = () => performance.now() / 1000 + skew;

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
const poseOf = (name, m = input.smooth) => eco.poses[name](m, aspect());
const lerpPose = (a, b, e) => ({
  pos: a.pos.clone().lerp(b.pos, e),
  target: a.target.clone().lerp(b.target, e),
  fov: a.fov + (b.fov - a.fov) * e,
});

// ---------------------------------------------------------------------------
// Transitions: one continuous camera move through the same space
// ---------------------------------------------------------------------------
function go(to, opts = {}) {
  if (tr || to === state || T() < lockUntil) return false;
  const from = state;
  const a = { pos: camPose.pos.clone(), target: camPose.target.clone(), fov: camPose.fov };
  // longer journeys take a little longer
  const travel = a.pos.distanceTo(poseOf(to).pos);
  const dur = reduced ? 0.7 : (opts.dur || Math.min(3, 1.9 + travel * 0.11));
  tr = { from, to, t0: T(), dur, a, arc: from === 'main' || to === 'main' ? 0 : travel * 0.16, arrived: false, opts };
  if (to === 'canopy' && !eco.birdFlying) eco.resetBird();
  setHover(null);
  document.body.classList.add('transitioning');
  if (from === 'stone') words.close();
  if (from === 'moss' && game.active) game.stop();
  return true;
}

const easeInOut = (x) => x * x * x * (x * (x * 6 - 15) + 10); // smootherstep: zero speed and zero jerk at both ends

function stepTransition(t) {
  const k = Math.min(1, (t - tr.t0) / tr.dur);
  const e = easeInOut(k);
  const pose = lerpPose(tr.a, poseOf(tr.to), e);
  // between two close-ups, drift back slightly so the journey stays readable
  if (tr.arc) pose.pos.addScaledVector(pose.pos.clone().sub(pose.target).normalize(), Math.sin(Math.PI * e) * tr.arc);
  detail = tr.d0 === undefined ? (tr.d0 = detail) : tr.d0 + ((tr.to === 'main' ? 0 : 1) - tr.d0) * e;
  if (!tr.arrived && k >= 0.5) { tr.arrived = true; setState(tr.to); }
  if (k >= 1) {
    const { after } = tr.opts;
    tr = null;
    lockUntil = t + 0.35;
    document.body.classList.remove('transitioning');
    after?.();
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

if (coarse) $('.intro .sub').innerHTML = 'Tap the stone, the canopy or the moss.<br />Swipe up to enter.';

initTheme($('#theme-toggle'));

const words = createWords({
  layer: $('#words'), svg: $('#word-lines'), popup: $('#word-popup'), about,
  onBusy: (b) => { wordsBusy = b; },
});
const game = createWormGame({
  moss: eco.worm, works: experience.works, root: $('#game'),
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
  const targets = eco.targets[state];
  if (!targets.length || (state === 'moss' && game.active)) return setHover(null);
  ndc.set((input.client.x / window.innerWidth) * 2 - 1, -(input.client.y / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  let best = null, bd = Infinity;
  for (const tg of targets) {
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
    if (target.key === 'bird' && !eco.birdFlying) {
      eco.flyBird(t);
      setHover(null);
      setTimeout(() => go('main', { after: () => { cEl.classList.add('pulse'); setTimeout(() => cEl.classList.remove('pulse'), 5200); } }), 700);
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

camPose = poseOf('main');
setState('main');
let last = T();
const proj = new THREE.Vector3();

function step() {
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

  // highlight the hovered region, quiet the rest
  eco.focus(tr ? tr.to : state, game.active, hiTarget);
  if (hovered) {
    if (state === 'main') hiTarget.fill(-0.3);
    for (const o of hovered.oids) hiTarget[o] = 1;
  }
  shown = Math.min(1, shown + dt / (reduced ? 0.2 : 1.6));

  const px = renderer.domElement.height * 0.004;
  const camDist = camera.position.distanceTo(camPose.target);
  const u = eco.mats.uniforms;
  u.uTime.value = t;
  u.uAlpha.value = shown * shown;
  u.uPx.value = px;
  u.uDetail.value = detail;
  u.uSway.value = reduced ? 0.15 : 1;
  u.uFogNear.value = camDist - 0.5;
  u.uFogFar.value = camDist + 6.5;
  for (let i = 0; i < hiTarget.length; i++) u.uHi.value[i] += (hiTarget[i] - u.uHi.value[i]) * (1 - Math.exp(-dt * 5));
  const ub = background.mats.uniforms;
  ub.uTime.value = t; ub.uPx.value = px; ub.uFogNear.value = 24; ub.uFogFar.value = 60;
  eco.update(t, dt, input, tr ? tr.to : state);
  game.update(t, dt);
  if (state === 'stone' && !tr) {
    words.update(t, (v) => {
      proj.copy(v).project(camera);
      return { x: (proj.x * 0.5 + 0.5) * window.innerWidth, y: (-proj.y * 0.5 + 0.5) * window.innerHeight, z: proj.z };
    }, reduced, Math.min(1, Math.max(0.5, aspect() / 1.2)));
  }
  if (hovered?.anchor && state === 'canopy') {
    proj.copy(hovered.anchor).project(camera);
    elLabel.style.transform = `translate(${(proj.x * 0.5 + 0.5) * window.innerWidth}px, ${(-proj.y * 0.5 + 0.5) * window.innerHeight}px) translate(-50%, -100%)`;
  }

  renderer.render(world, camera);
}
function frame() { step(); requestAnimationFrame(frame); }
requestAnimationFrame(frame);

// expose a tiny debug handle
window.__a2 = {
  tick(sec) { for (let i = 0; i < sec * 60; i++) { skew += 1 / 60; step(); } },
  go, eco, background, game, camera, get state() { return state; }, get moving() { return !!tr; } };
