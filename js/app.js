// App shell: one renderer, one camera, one sculpture made of dots and lines.
// Tree, Stone, Canopy and Orchid are viewpoints of that sculpture. Moss is the
// exception: the camera sinks into the moss, the 3D view dissolves and a flat 2D
// drawing (the snake game) takes its place.
import * as THREE from 'three';
import { createEcosystem } from './scenes/ecosystem.js';
import { createBackground } from './scenes/background.js';
import { initTheme } from './ui/theme.js';
import { createWords } from './ui/words.js';
import { createMossBoard } from './scenes/moss.js';
import { createWormGame } from './ui/worm-game.js';
import { createShowcase } from './ui/showcase.js';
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
renderer.setClearColor(0x000000, 1);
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
let flat = 0;            // 0 the 3D sculpture, 1 the flat moss drawing
let tr = null;           // active transition
let lockUntil = 0;       // short quiet time after a transition
let clock = 0;           // animation time: sum of frame deltas, so speed never depends on frame rate
let pending = null;      // a clicked object lighting up, just before the camera leaves
let glowing = null;      // objects kept lit during the first part of the journey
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
  if (tr || pending || to === state || T() < lockUntil) return false;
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

const span = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const easeInOut = (x) => x * x * x * (x * (x * 6 - 15) + 10); // smootherstep: zero speed and zero jerk at both ends

function stepTransition(t) {
  const k = Math.min(1, (t - tr.t0) / tr.dur);
  const e = easeInOut(k);
  const pose = lerpPose(tr.a, poseOf(tr.to), e);
  // between two close-ups, drift back slightly so the journey stays readable
  if (tr.arc) pose.pos.addScaledVector(pose.pos.clone().sub(pose.target).normalize(), Math.sin(Math.PI * e) * tr.arc);
  detail = tr.d0 === undefined ? (tr.d0 = detail) : tr.d0 + ((tr.to === 'main' ? 0 : 1) - tr.d0) * e;
  if (tr.f0 === undefined) tr.f0 = flat;
  flat = tr.to === 'moss' ? tr.f0 + (1 - tr.f0) * span(0.42, 0.96, k) : tr.f0 * (1 - span(0, 0.5, k));
  if (k > 0.6) glowing = null; // the light fades back while we arrive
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
$('#exp-hint').textContent = coarse ? experience.hintTouch : experience.hint;

if (coarse) $('.intro .sub').innerHTML = 'Tap the stone, the canopy or the moss.<br />Swipe up to enter.';

initTheme($('#theme-toggle'));

const words = createWords({
  layer: $('#words'), svg: $('#word-lines'), popup: $('#word-popup'), about,
  onBusy: (b) => { wordsBusy = b; },
});
const boardEl = $('#board'), showcaseEl = $('#showcase');
const board = createMossBoard(boardEl);
const showcase = createShowcase({ root: showcaseEl, works: experience.works });
const game = createWormGame({
  board, showcase, root: $('#game'), now: T,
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

// The pointer in 3D: the surface under it, or (over empty space) a point on its
// ray at the subject's distance. Everything near that point brightens; the
// distance test itself runs on the GPU (see cursorLight in core/form.js).
const cursor = { to: new THREE.Vector3(), at: new THREE.Vector3(), view: new THREE.Vector3(), on: 0, dist: 0 };
let pickedAt = -9;

function pick() {
  if (labelHover && hovered?.key === 'bird') return;
  if (tr || pending || !input.inside || wordsBusy || state === 'moss') return setHover(null);
  pickedAt = T();
  ndc.set((input.client.x / window.innerWidth) * 2 - 1, -(input.client.y / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const s = eco.surface(raycaster.ray);
  if (s) { cursor.to.copy(s.point); cursor.dist = s.dist; }
  else raycaster.ray.at(cursor.dist || camera.position.distanceTo(camPose.target), cursor.to); // keep the last depth: no jump at an outline
  if (state === 'main') return setHover(s ? eco.targets.main.find((x) => x.key === s.key) : null);
  let best = null, bd = Infinity;
  for (const tg of eco.targets[state]) {
    const hits = raycaster.intersectObjects(tg.meshes, false);
    if (hits.length && hits[0].distance < bd) { bd = hits[0].distance; best = tg; }
  }
  setHover(best);
}

// A click first lights the whole object, spreading from the clicked point, and
// only then does the camera leave.
const wave = { at: new THREE.Vector3(), view: new THREE.Vector3(), r: 0 };
const IGNITE = 0.95;
function ignite(target, then) {
  wave.at.copy(cursor.to); wave.r = 0;
  pending = { oids: target.oids, t0: clock, then };
  glowing = target.oids;
}

function activate(target) {
  if (!target || tr || pending || T() < lockUntil) return;
  const t = T();
  if (state === 'main') return ignite(target, () => go(target.key));
  if (state === 'canopy') {
    if (target.key === 'orchid') { return ignite(target, () => { pendingProject = null; go('orchid'); }); }
    if (target.key === 'leaf') { return ignite(target, () => { pendingProject = target.project; go('orchid'); }); }
    if (target.key === 'bird' && !eco.birdFlying) {
      eco.flyBird(t);
      setHover(null);
      setTimeout(() => go('main', { after: () => { cEl.classList.add('pulse'); setTimeout(() => cEl.classList.remove('pulse'), 5200); } }), 700);
    }
  }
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
    if (state === 'moss') { if (!tr && !game.running && T() - swipedAt > 0.3) game.start(); return; }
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

let touch0 = null, steer0 = null, swipedAt = -9;
// in the moss a swipe steers the snake, without lifting the finger between turns
canvas.addEventListener('touchmove', (e) => {
  if (state !== 'moss' || !steer0) return;
  const p = e.touches[0], dx = p.clientX - steer0.x, dy = p.clientY - steer0.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
  const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  if (game.running) game.turn(d); else if (!tr) game.start(d);
  steer0 = { x: p.clientX, y: p.clientY }; swipedAt = T();
}, { passive: true });
canvas.addEventListener('touchstart', (e) => { steer0 = { x: e.touches[0].clientX, y: e.touches[0].clientY }; if (e.touches.length === 1) touch0 = { y: e.touches[0].clientY, t: T() }; }, { passive: true });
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
  if (state === 'moss' && !tr && game.onKey(e)) { e.preventDefault(); return; }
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
// Sharpness adapts to the machine: if frames stay slow, render fewer pixels.
let quality = 1.75;
const pace = { sum: 0, n: 0 };
function watchPace(dt) {
  if (dt > 0.1 || document.hidden) { pace.sum = pace.n = 0; return; } // a hidden or stalled tab says nothing
  pace.sum += dt;
  if (++pace.n < 90) return;
  const slow = pace.sum / pace.n > 1 / 48, now = Math.min(window.devicePixelRatio || 1, quality);
  pace.sum = pace.n = 0;
  if (slow && now > 1) { quality = Math.max(1, now - 0.25); sizeRenderer(); }
}
function sizeRenderer() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
}
function resize() {
  sizeRenderer();
  board.resize(); game.relayout();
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
  clock += dt * (reduced ? 0.3 : 1);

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

  if (!tr && input.inside && (t - input.lastMove < 0.1 || t - pickedAt > 0.2)) pick();
  if (pending && clock - pending.t0 > IGNITE * (reduced ? 0.3 : 1)) { const { then } = pending; pending = null; then(); }

  eco.update(t, dt, input, tr ? tr.to : state, clock, reduced ? 0.15 : 1 - 0.55 * detail);
  world.updateMatrixWorld(); camera.updateMatrixWorld();
  shown = Math.min(1, shown + dt / (reduced ? 0.2 : 2.2));

  const px = renderer.domElement.height * 0.004;
  const camDist = camera.position.distanceTo(camPose.target);
  const u = eco.mats.uniforms;
  u.uTime.value = clock;
  u.uFloat.value = reduced ? 0.15 : 1 - 0.5 * detail; // closer up, the same movement would look larger
  u.uAlpha.value = shown * shown * (1 - span(0, 0.7, flat));
  u.uPx.value = px;
  u.uDetail.value = detail;
  u.uFocus.value = camDist;

  // the local light eases in, trails the pointer slightly, and eases out
  const lightOn = input.inside && !tr && !pending && !wordsBusy && state !== 'moss' && state !== 'orchid' ? 1 : 0;
  if (cursor.on < 0.02) cursor.at.copy(cursor.to);
  cursor.at.lerp(cursor.to, 1 - Math.exp(-dt * 8));
  cursor.on += (lightOn - cursor.on) * (1 - Math.exp(-dt * (lightOn ? 4.5 : 2.6)));
  cursor.view.copy(cursor.at).applyMatrix4(camera.matrixWorldInverse);
  u.uCursor.value.set(cursor.view.x, cursor.view.y, cursor.view.z, cursor.on);
  u.uRadius.value = camDist * 0.115 * Math.min(1, 0.55 + aspect() * 0.45);

  // quiet whatever is not the subject; light what was clicked
  eco.focus(tr ? tr.to : state, hiTarget);
  if (glowing) for (const o of glowing) hiTarget[o] = 1;
  if (pending) wave.r = 0.4 + 17 * easeInOut(Math.min(1, (clock - pending.t0 + 0.25) / (IGNITE + 0.25)));
  wave.view.copy(wave.at).applyMatrix4(camera.matrixWorldInverse);
  u.uWave.value.set(wave.view.x, wave.view.y, wave.view.z, wave.r);
  for (let i = 0; i < hiTarget.length; i++) {
    const up = hiTarget[i] > u.uHi.value[i];
    u.uHi.value[i] += (hiTarget[i] - u.uHi.value[i]) * (1 - Math.exp(-dt * (up ? 5 : 2.2)));
  }

  const air = background.uniforms;
  air.uTime.value = clock; air.uPx.value = px;
  air.uAlpha.value = shown * (1 - span(0.1, 0.8, flat)) * (state === 'orchid' ? 0.6 : 1);
  air.uCam.value.copy(camera.position);
  game.update(t, dt, reduced);
  if (flat > 0) {
    const o = span(0.35, 1, flat);
    boardEl.style.opacity = showcaseEl.style.opacity = o.toFixed(3);
    game.draw(t);
  } else if (boardEl.style.opacity !== '0') { boardEl.style.opacity = showcaseEl.style.opacity = '0'; showcase.clear(); }
  if (state === 'stone' && !tr) {
    words.update(t, (v) => {
      proj.copy(v).project(camera);
      return { x: (proj.x * 0.5 + 0.5) * window.innerWidth, y: (-proj.y * 0.5 + 0.5) * window.innerHeight, z: proj.z };
    }, reduced, Math.min(1, Math.max(0.5, aspect() / 1.2)));
  }
  if (hovered?.anchor && state === 'canopy') {
    eco.model.localToWorld(proj.copy(hovered.anchor)).project(camera);
    elLabel.style.transform = `translate(${(proj.x * 0.5 + 0.5) * window.innerWidth}px, ${(-proj.y * 0.5 + 0.5) * window.innerHeight}px) translate(-50%, -100%)`;
  }

  // once the flat drawing has taken over, the (now empty) 3D view needs no frames
  if (flat < 1 || tr) renderer.render(world, camera);
}
let lastFrame = 0;
function frame(now) {
  watchPace((now - lastFrame) / 1000); lastFrame = now;
  step();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// expose a tiny debug handle
window.__a2 = {
  tick(sec) { for (let i = 0; i < sec * 60; i++) { skew += 1 / 60; step(); } },
  go, eco, cursor, get pending() { return !!pending; }, background, game, board, showcase, camera, get flat() { return flat; }, get state() { return state; }, get moving() { return !!tr; } };
