// App shell: one renderer, one camera, one sculpture made of dots and lines.
// Tree, Stone, Canopy and Works are viewpoints of that sculpture. Moss is the
// exception: on the way there everything drops onto one line, and out of that same
// line grows the flat 2D drawing (the snake game). Leaving, it happens in reverse.
// On the first visit the sculpture assembles itself from dust (see "The opening").
import * as THREE from 'three';
import { createEcosystem, OPENING } from './scenes/ecosystem.js';
import { SETTLED } from './core/form.js';
import { createBackground } from './scenes/background.js';
import { initTheme } from './ui/theme.js';
import { createWords } from './ui/words.js';
import { createMossBoard } from './scenes/moss.js';
import { createWormGame } from './ui/worm-game.js';
import { createShowcase } from './ui/showcase.js';
import { createWorksPage } from './ui/works-page.js';
import { createCursor } from './ui/cursor.js';
import { lines, type } from './ui/text.js';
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
  works: { label: 'Canopy — Individual works', index: '02.1' },
};
// arrows: direction → destination (spatial: canopy above, moss below)
const ARROWS = {
  stone: { up: 'canopy', down: 'moss', back: 'main' },
  canopy: { down: 'stone', back: 'main' },
  moss: { up: 'stone', back: 'main' },
  works: { back: 'canopy' },
};
const NAMES = { main: 'Tree', stone: 'Stone', canopy: 'Canopy', moss: 'Moss', works: 'Works' };

let state = 'main';
let camPose = null;      // live camera pose
let detail = 0;          // 0 overview, 1 close-up (calms the movement)
let shown = 0;           // first-load fade in
let flat = 0;            // 0 the 3D sculpture .. one line .. 1 the flat moss drawing
let tr = null;           // active transition
let lockUntil = 0;       // short quiet time after a transition
let clock = 0;           // animation time: sum of frame deltas, so speed never depends on frame rate
let pending = null;      // a clicked object lighting up, just before the camera leaves
let glowing = null;      // objects kept lit during the first part of the journey
let skew = 0;            // debug only: lets __a2.tick() fast-forward
const T = () => performance.now() / 1000 + skew;

// The opening: `at` runs in seconds through the timeline of ecosystem.js. It plays
// in full once; returning visitors get it in about two seconds, and any input
// hurries it along instead of cutting it off. Add ?intro to the address to replay.
const SEEN = 'a2-opening-seen';
let seen = false;
try { seen = !!localStorage.getItem(SEEN) && !new URLSearchParams(location.search).has('intro'); } catch { /* storage can be blocked */ }
const opening = { at: 0, rate: seen ? 4 : 1, hurry: seen ? 4 : 1, on: !reduced };
function skipOpening() { if (opening.on) opening.hurry = 7; return opening.on; }
function stepOpening(dt) {
  opening.rate += (opening.hurry - opening.rate) * (1 - Math.exp(-dt * 5));
  opening.at += dt * opening.rate;
  if (opening.at < OPENING) return;
  opening.on = false;
  document.body.classList.remove('opening');
  try { localStorage.setItem(SEEN, '1'); } catch { /* then it simply plays again */ }
}

// ---------------------------------------------------------------------------
// Pointer state
// ---------------------------------------------------------------------------
const input = { pointer: new THREE.Vector2(), smooth: new THREE.Vector2(), aim: new THREE.Vector2(), onCanvas: false, lastMove: 0, client: { x: -1, y: -1 }, inside: false };
const ndc = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
let hovered = null;
let wordsBusy = false;

// ---------------------------------------------------------------------------
// Poses
// ---------------------------------------------------------------------------
const aspect = () => window.innerWidth / window.innerHeight;

// Dragging looks around the subject: the camera circles it, with inertia, and
// after a quiet moment drifts back to the composed view.
const orbit = { yaw: 0, pitch: 0, vYaw: 0, vPitch: 0, dragging: false, last: -9 };
const MAX_YAW = 0.62, MAX_PITCH = 0.2;
const canOrbit = () => !opening.on && !tr && !pending && (state === 'main' || state === 'stone' || state === 'canopy');
function orbitBy(yaw, pitch) {
  const soft = (v, d, max) => Math.min(max, Math.max(-max, v + d * (v * d > 0 ? 1 - (v / max) ** 2 : 1))); // harder to push near the limit
  orbit.yaw = soft(orbit.yaw, yaw, MAX_YAW); orbit.pitch = soft(orbit.pitch, pitch, MAX_PITCH);
}
function stepOrbit(t, dt) {
  if (!orbit.dragging) {
    if (!reduced) orbitBy(orbit.vYaw * dt, orbit.vPitch * dt);
    const slow = Math.exp(-dt * 3.4);
    orbit.vYaw *= slow; orbit.vPitch *= slow;
    const idle = t - orbit.last - 4;
    if (idle > 0) { const k = Math.exp(-dt * 0.3 * Math.min(1, idle / 3)); orbit.yaw *= k; orbit.pitch *= k; }
  }
}
const offset = new THREE.Vector3(), ball = new THREE.Spherical();
function poseOf(name) {
  const p = eco.poses[name](input.smooth, aspect());
  if (Math.abs(orbit.yaw) + Math.abs(orbit.pitch) > 1e-4) {
    ball.setFromVector3(offset.copy(p.pos).sub(p.target));
    ball.theta -= orbit.yaw; ball.phi = Math.min(1.72, Math.max(0.6, ball.phi - orbit.pitch));
    p.pos.setFromSpherical(ball).add(p.target);
  }
  return p;
}

// Between two poses the direction turns evenly and the DISTANCE changes by equal
// ratios, not equal steps: approaching feels like walking up to the thing, and
// the way back is exactly the same path in reverse.
const dA = new THREE.Vector3(), dB = new THREE.Vector3();
function blendPose(out, a, b, e) {
  dA.copy(a.pos).sub(a.target); dB.copy(b.pos).sub(b.target);
  const len = Math.max(0.1, dA.length()) ** (1 - e) * Math.max(0.1, dB.length()) ** e;
  dA.normalize().lerp(dB.normalize(), e).normalize();
  out.target.lerpVectors(a.target, b.target, e);
  out.pos.copy(out.target).addScaledVector(dA, len);
  out.fov = a.fov + (b.fov - a.fov) * e;
  return out;
}

// ---------------------------------------------------------------------------
// Transitions: one continuous camera move through the same space
// ---------------------------------------------------------------------------
function go(to, opts = {}) {
  if (skipOpening() || hurry() || pending || to === state || T() < lockUntil) return false;
  const from = state;
  const a = { pos: camPose.pos.clone(), target: camPose.target.clone(), fov: camPose.fov };
  // longer journeys take a little longer
  const travel = a.pos.distanceTo(poseOf(to).pos);
  const dur = reduced ? 0.7 : (opts.dur || Math.min(3.6, 1.9 + travel * 0.11) + (to === 'moss' || from === 'moss' ? 0.9 : 0)); // the fall needs its time
  tr = { from, to, at: 0, rate: 1, hurry: 1, dur, a, arc: from === 'main' || to === 'main' || from === 'works' || to === 'works' ? 0 : travel * 0.16, arrived: false, opts };
  orbit.yaw = orbit.pitch = orbit.vYaw = orbit.vPitch = 0; orbit.dragging = false;
  if (to === 'main') glowing = null;                    // going home: the light simply settles
  else if (!glowing && to !== 'works') lightUp(SUBJECT[to], poseOf(to).target); // wheel, keys and arrows get the same answer as a click
  if (to === 'canopy' && from !== 'works') eco.resetBird();
  setHover(null);
  document.body.classList.add('transitioning');
  if (from === 'stone') words.close();
  if (from === 'moss' && game.active) game.stop();
  return true;
}

// impatience is an answer too: a click or a key on the way speeds the journey up, never cuts it
function hurry() { if (tr && tr.at > 0.25) tr.hurry = 2.8; return !!tr; }
const part = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));
const span = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const easeInOut = (x) => x * x * x * (x * (x * 6 - 15) + 10); // smootherstep: zero speed and zero jerk at both ends

function stepTransition(t, dt) {
  tr.rate += (tr.hurry - tr.rate) * (1 - Math.exp(-dt * 6));
  tr.at += dt * tr.rate;
  const k = Math.min(1, tr.at / tr.dur);
  const e = easeInOut(k);
  blendPose(camPose, tr.a, poseOf(tr.to), e);
  // between two close-ups, drift back slightly so the journey stays readable
  if (tr.arc) camPose.pos.addScaledVector(dA, Math.sin(Math.PI * e) * tr.arc);
  detail = tr.d0 === undefined ? (tr.d0 = detail) : tr.d0 + ((tr.to === 'main' ? 0 : 1) - tr.d0) * e;
  if (tr.f0 === undefined) tr.f0 = flat;
  flat = tr.to === 'moss' ? tr.f0 + (1 - tr.f0) * part(0.24, 0.98, k) : tr.f0 * (1 - part(0, 0.74, k));
  if (k > 0.6) glowing = null; // the light fades back while we arrive
  if (!tr.arrived && k >= 0.5) { tr.arrived = true; setState(tr.to); }
  if (k >= 1) {
    const { after } = tr.opts;
    tr = null;
    lockUntil = t + 0.35;
    document.body.classList.remove('transitioning');
    after?.();
  }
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
  if (s === 'works') worksPage.open(pendingProject);
}

// contact
const cEl = $('#contact');
cEl.innerHTML = ['phone', 'email', 'instagram'].map((k) => `<a href="${contact[k].href}" ${k === 'instagram' ? 'target="_blank" rel="noopener"' : ''}><span class="k">${k}</span>${contact[k].label}</a>`).join('');

// stone + moss copy
$('#about-intro').textContent = about.intro;
$('#about-hint').textContent = about.hint;
$('#exp-list').innerHTML = experience.roles.map((r) => `<li><span class="mono">${r.period}</span><span>${r.title}</span><span class="org">${r.org}</span></li>`).join('');
$('#exp-hint').textContent = coarse ? experience.hintTouch : experience.hint;

if (coarse) $('.intro .sub').innerHTML = 'Tap the stone, the canopy or the moss.<br />Drag sideways to look around, swipe up to enter.';

initTheme($('#theme-toggle'));
['.intro h1', '.intro .sub', '#about-intro', '#about-hint', '#exp-list', '#exp-hint'].forEach((s) => lines($(s)));
const pointerMark = createCursor();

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
const worksPage = createWorksPage({ root: $('#works-page'), projects });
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
  type(elLabel.querySelector('.name'), target.label, reduced);
  elLabel.classList.toggle('contact-label', target.key === 'bird');
  elLabel.classList.add('show');
}

// The pointer in 3D: which object it is over (label, click), and which single dot
// it is on. That dot and the lines that meet in it light up, nothing else.
const cursor = { to: new THREE.Vector3(), dist: 0, node: -1 };
const hot = eco.mats.uniforms.uHot.value; // (node, strength) slots: one coming, the others going
const VIEW = [0, 0];
function stepNode(dt) {
  const on = input.inside && !opening.on && !tr && !pending && !orbit.dragging && state !== 'moss' && state !== 'works' && !wordsBusy;
  VIEW[0] = window.innerWidth; VIEW[1] = window.innerHeight;
  cursor.node = on ? eco.node(camera, input.client, VIEW, state === 'main' ? 40 : 64) : -1;
  if (pending && popped >= 0) cursor.node = popped;
  let slot = hot.find((h) => h.x === cursor.node);
  if (!slot && cursor.node >= 0) { slot = hot.reduce((a, b) => (b.y < a.y ? b : a)); slot.set(cursor.node, 0); }
  // clicked, the dot itself answers first: it swells once, then the light leaves it
  const swell = pending ? 1.5 * Math.sin(Math.PI * part(0, 0.34, clock - pending.t0)) : 0;
  for (const h of hot) h.y += ((h === slot ? 1 + swell : 0) - h.y) * (1 - Math.exp(-dt * (h === slot ? 14 : 6)));
}

// A fast pointer drags the air along: the tree bends that way and swings back on
// a soft spring. The roots hold, the tips give most, each one a little differently.
const gust = eco.mats.uniforms.uGust.value, gustV = new THREE.Vector3(), push = new THREE.Vector3(), was = { x: 0, y: 0, ok: false };
function stepGust(dt) {
  const { x, y } = input.pointer, free = input.inside && !coarse && !reduced && !orbit.dragging && !tr && !opening.on;
  push.set(0, 0, 0);
  if (free && was.ok && dt > 0) push.set(x - was.x, (y - was.y) * 0.5, 0).divideScalar(dt).clampLength(0, 4).multiplyScalar(1.1 * (1 - 0.45 * detail)).applyQuaternion(camera.quaternion);
  was.x = x; was.y = y; was.ok = free;
  gustV.addScaledVector(push, dt).addScaledVector(gust, -30 * dt).multiplyScalar(Math.exp(-dt * 4.2));
  gust.addScaledVector(gustV, dt).clampLength(0, 0.3);
}

// Left alone, the sculpture stays alive: every few seconds one dot lets go,
// wanders a little with its lines, and returns.
const stray = eco.mats.uniforms.uStray.value, wander = { t0: 4, next: 0 };
function stepStray() {
  const k = (clock - wander.t0) / 3.4;
  stray.y = k > 0 && k < 1 ? Math.sin(Math.PI * k) ** 2 : 0;
  if (k < 1) return;
  if (!wander.next) wander.next = clock + 2.5 + Math.random() * 3;
  if (clock < wander.next || opening.on || tr || reduced || state === 'moss' || state === 'works') return;
  for (let i = 0; i < 24; i++) {
    const n = eco.nodes[Math.floor(Math.random() * eco.nodes.length)];
    proj.set(...n.p).project(camera);
    if (Math.abs(proj.x) > 0.8 || Math.abs(proj.y) > 0.8 || proj.z > 1 || n.id === cursor.node) continue;
    stray.set(n.id, 0); wander.t0 = clock; wander.next = 0;
    return;
  }
}
let pickedAt = -9;

function pick() {
  if (labelHover && hovered?.key === 'bird') return;
  if (opening.on || tr || pending || !input.inside || state === 'moss') return setHover(null);
  pickedAt = T();
  ndc.set((input.client.x / window.innerWidth) * 2 - 1, -(input.client.y / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const s = eco.surface(raycaster.ray);
  if (s) { cursor.to.copy(s.point); cursor.dist = s.dist; }
  else raycaster.ray.at(cursor.dist || camera.position.distanceTo(camPose.target), cursor.to); // keep the last depth: no jump at an outline
  if (!input.onCanvas || wordsBusy || orbit.dragging) return setHover(null); // lit, but not a target
  if (state === 'main') return setHover(s ? eco.targets.main.find((x) => x.key === s.key) : null);
  if (state !== 'canopy') return setHover(null);
  const { birdTarget } = eco, h = raycaster.intersectObjects(birdTarget.meshes, false)[0];
  setHover(h && (!s || h.distance < s.dist + 0.4) ? birdTarget : s?.tag || null);
}

// A click first lights the whole object, spreading from the clicked point; the
// camera leaves while the light is still travelling, so both read as one gesture.
const wave = { at: new THREE.Vector3(), view: new THREE.Vector3(), r: 0, t0: -9 };
const LEAD = 0.6, SPREAD = 1.3;
const SUBJECT = Object.fromEntries(eco.targets.main.map((x) => [x.key, x.oids]));
function lightUp(oids, at) { glowing = oids; wave.at.copy(at); wave.r = 0; wave.t0 = clock; }
let popped = -1;
function ignite(target, then) {
  popped = cursor.node >= 0 ? cursor.node : eco.node(camera, input.client, VIEW, 140); // the nearest dot, if none is lit
  lightUp(target.oids, cursor.to);
  pending = { t0: clock, then };
}

function activate(target) {
  if (!target || opening.on || tr || pending || T() < lockUntil) return;
  const t = T();
  if (state === 'main') return ignite(target, () => go(target.key));
  if (state === 'canopy') {
    if (target.key === 'project') { return ignite(target, () => { pendingProject = target.project; eco.choose(target.project); go('works'); }); }
    if (target.key === 'bird' && !eco.birdFlying) {
      eco.flyBird(t);
      setHover(null);
      setTimeout(() => go('main', { after: () => { cEl.classList.add('pulse'); setTimeout(() => cEl.classList.remove('pulse'), 5200); } }), 700);
    }
  }
}

// The light and the parallax follow the pointer everywhere, also over text and
// buttons; only the bare scene can be picked or dragged.
let labelHover = false, downAt = null;
window.addEventListener('pointermove', (e) => {
  input.client.x = e.clientX; input.client.y = e.clientY; input.inside = true;
  input.onCanvas = e.target === canvas || downAt !== null;
  input.pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  input.lastMove = T();
  elLabel.style.transform = `translate(${Math.max(8, Math.min(e.clientX + 16, window.innerWidth - elLabel.offsetWidth - 8))}px, ${e.clientY + 14}px)`; // never past the edge
  if (!downAt) return;
  if (!orbit.dragging && canOrbit() && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8) {
    orbit.dragging = true; downAt.px = e.clientX; downAt.py = e.clientY; downAt.t = T();
    document.body.classList.add('looking'); setHover(null);
  }
  if (!orbit.dragging) return;
  const t = T(), dt = Math.max(0.008, t - downAt.t), s = 0.0032;
  const dx = (e.clientX - downAt.px) * s, dy = coarse ? 0 : (e.clientY - downAt.py) * s * 0.6; // on touch, vertical swipes travel
  orbitBy(dx, -dy);
  const mix = Math.min(1, dt * 18);
  orbit.vYaw += (Math.max(-1.4, Math.min(1.4, dx / dt)) - orbit.vYaw) * mix;
  orbit.vPitch += (Math.max(-0.5, Math.min(0.5, -dy / dt)) - orbit.vPitch) * mix;
  downAt.px = e.clientX; downAt.py = e.clientY; downAt.t = t; orbit.last = t;
});
function pointerGone() { input.inside = input.onCanvas = false; setHover(null); }
document.documentElement.addEventListener('pointerleave', pointerGone);
window.addEventListener('blur', pointerGone);
elLabel.addEventListener('pointerenter', () => { labelHover = true; });
elLabel.addEventListener('pointerleave', () => { labelHover = false; });
canvas.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || skipOpening() || hurry()) return;
  downAt = { x: e.clientX, y: e.clientY };
  orbit.vYaw = orbit.vPitch = 0;
  input.client.x = e.clientX; input.client.y = e.clientY; input.inside = input.onCanvas = true;
  try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic events have no pointer to capture */ }
  pick();
});
function release(e) {
  if (!downAt) return;
  const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y), looked = orbit.dragging;
  if (looked && T() - downAt.t > 0.09) orbit.vYaw = orbit.vPitch = 0; // held still before letting go
  downAt = null;
  orbit.dragging = false; orbit.last = T();
  document.body.classList.remove('looking');
  if (e.pointerType === 'touch') setTimeout(() => { if (!downAt) pointerGone(); }, 900); // the light lingers, then fades
  if (looked || moved >= 10 || e.type === 'pointercancel') return;
  pick();
  if (state === 'moss') { if (!tr && !game.running && T() - swipedAt > 0.3) game.start(); return; }
  activate(hovered);
}
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);
// the bird's CONTACT label is itself clickable
elLabel.addEventListener('click', () => { if (hovered?.key === 'bird') activate(hovered); });

// ---------------------------------------------------------------------------
// Wheel / keys / touch swipe (one gesture = one move)
// ---------------------------------------------------------------------------
let wheelAcc = 0, wheelLast = 0;
window.addEventListener('wheel', (e) => {
  if (state === 'works') return; // native scrolling inside the works page
  e.preventDefault();
  const t = T();
  if (skipOpening()) return;
  if (tr || t < lockUntil) { wheelAcc = 0; wheelLast = t; return; }
  if (t - wheelLast > 0.25) wheelAcc = 0;
  wheelLast = t;
  wheelAcc += e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1);
  if (Math.abs(wheelAcc) < 40 || orbit.dragging) return;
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
canvas.addEventListener('touchstart', (e) => { steer0 = { x: e.touches[0].clientX, y: e.touches[0].clientY }; if (e.touches.length === 1) touch0 = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: T() }; }, { passive: true });
canvas.addEventListener('touchend', (e) => {
  if (!touch0) return;
  const dy = touch0.y - e.changedTouches[0].clientY, dx = touch0.x - e.changedTouches[0].clientX;
  const fast = T() - touch0.t < 0.6;
  touch0 = null;
  if (!fast || Math.abs(dy) < 70 || Math.abs(dy) < Math.abs(dx) * 1.2) return;
  if (state === 'main' && dy > 0) go('stone');
  else if (state === 'stone' && dy < 0) go('main');
});

window.addEventListener('keydown', (e) => {
  if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key !== 'Tab' && e.key !== 'Shift' && skipOpening()) return;
  if (hurry()) { if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault(); return; }
  if (state === 'moss' && game.onKey(e)) { e.preventDefault(); return; }
  if (e.target.closest?.('input, textarea')) return;
  if (e.key === 'Escape') {
    if (state === 'works') go('canopy');
    else if (state !== 'main') go('main');
    return;
  }
  if (state === 'works') return;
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

camPose = poseOf(opening.on ? 'opening' : 'main');
document.body.classList.toggle('opening', opening.on);
$('#skip').addEventListener('click', skipOpening);
setState('main');
let last = T();
const proj = new THREE.Vector3(), centre = new THREE.Vector2();

function step() {
  const t = T();
  const dt = Math.min(0.05, t - last);
  last = t;
  clock += dt * (reduced ? 0.3 : 1);

  // parallax target: the pointer, or the centre once it has left
  input.aim.copy(input.inside && !coarse ? input.pointer : centre);
  input.smooth.lerp(input.aim, 1 - Math.exp(-dt * 2.4));
  stepOrbit(t, dt);
  stepGust(dt); stepStray();

  // camera
  if (opening.on) {
    stepOpening(dt);
    blendPose(camPose, poseOf('opening'), poseOf('main'), easeInOut(Math.min(1, opening.at / OPENING)));
  } else if (tr) stepTransition(t, dt);
  else blendPose(camPose, camPose, poseOf(state), 1 - Math.exp(-dt * (orbit.dragging ? 12 : 4)));
  camera.position.copy(camPose.pos);
  camera.lookAt(camPose.target);
  camera.fov = camPose.fov;
  camera.updateProjectionMatrix();

  pointerMark.update(dt, !tr && !pending && !opening.on && (!!hovered || (state === 'moss' && !game.running && input.onCanvas)), reduced);
  if (!tr && input.inside && (t - input.lastMove < 0.1 || t - pickedAt > 0.2)) pick();
  if (pending && clock - pending.t0 > LEAD * (reduced ? 0.3 : 1)) { const { then } = pending; pending = null; then(); }

  eco.update(t, clock, reduced ? 0.15 : 1 - 0.55 * detail);
  world.updateMatrixWorld(); camera.updateMatrixWorld();
  shown = Math.min(1, shown + dt / (reduced ? 0.2 : 2.2));

  const px = renderer.domElement.height * 0.004;
  const camDist = camera.position.distanceTo(camPose.target);
  const u = eco.mats.uniforms;
  u.uTime.value = clock;
  u.uFloat.value = reduced ? 0.15 : 1 - 0.5 * detail; // closer up, the same movement would look larger
  u.uAlpha.value = (opening.on ? 1 : shown * shown) * (1 - (reduced ? span(0, 0.7, flat) : span(0.56, 0.7, flat)));
  eco.model.visible = flat < 0.7;
  u.uSeal.value = reduced ? 0 : part(0, 0.6, flat);
  u.uSealY.value = -1 + (2 * board.EARTH) / window.innerHeight; // the very line the moss grows from
  u.uPx.value = px;
  u.uForm.value = opening.on ? opening.at : SETTLED;
  u.uFocus.value = camDist;

  stepNode(dt);

  // quiet whatever is not the subject; light what was clicked
  eco.focus(tr ? tr.to : state, hiTarget);
  if (glowing) for (const o of glowing) hiTarget[o] = 1;
  wave.r = 0.4 + 17 * easeInOut(Math.min(1, (clock - wave.t0 + 0.25) / (SPREAD + 0.25)));
  wave.view.copy(wave.at).applyMatrix4(camera.matrixWorldInverse);
  u.uWave.value.set(wave.view.x, wave.view.y, wave.view.z, wave.r);
  for (let i = 0; i < hiTarget.length; i++) {
    const up = hiTarget[i] > u.uHi.value[i];
    u.uHi.value[i] += (hiTarget[i] - u.uHi.value[i]) * (1 - Math.exp(-dt * (up ? 5 : 2.2)));
  }

  const air = background.uniforms;
  air.uTime.value = clock; air.uPx.value = px;
  air.uAlpha.value = shown * (1 - span(0.1, 0.8, flat)) * (state === 'works' ? 0.6 : 1);
  air.uCam.value.copy(camera.position);
  game.update(t, dt, reduced);
  if (flat > 0) {
    const o = reduced ? span(0.35, 1, flat) : span(0.5, 0.6, flat);
    boardEl.style.opacity = showcaseEl.style.opacity = o.toFixed(3);
    game.draw(t, input.inside ? input.client : null, reduced ? 1 : grown(part(0.62, 1, flat)), reduced ? 1 : part(0.6, 1, flat));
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
// up out of the line, a little too far, and settling
const grown = (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;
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
  opening, go, eco, cursor, get pending() { return !!pending; }, background, game, board, showcase, camera, get flat() { return flat; }, get state() { return state; }, get moving() { return !!tr; } };
