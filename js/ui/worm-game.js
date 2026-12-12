// WormGame — snake-style mini game on the moss. Each apple eaten reveals the
// next work card (experienceData.works) for ~10 s.
import { GRID } from '../scenes/moss.js';

const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
const CARD_MS = 10000;

export function createWormGame({ moss, works, root, onState }) {
  const scoreEl = root.querySelector('.game-score');
  const msgEl = root.querySelector('.game-msg');
  const cardsEl = root.querySelector('.work-cards');
  root.querySelectorAll('[data-dir]').forEach((b) => {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); turn(b.dataset.dir); });
  });
  root.querySelector('.game-exit').addEventListener('click', () => stop());

  let running = false, over = false;
  let body = [], prev = [], dir = 'left', queue = [], apple = null;
  let acc = 0, step = 0.15, score = 0, shown = 0, completed = false;

  const key = (c) => c[0] + ',' + c[1];
  function spawnApple(t) {
    const taken = new Set(body.map(key));
    let c;
    do { c = [Math.floor(Math.random() * GRID.cols), Math.floor(Math.random() * GRID.rows)]; } while (taken.has(key(c)));
    apple = c;
    moss.setApple(apple, t);
  }

  function start(t) {
    body = [];
    for (let i = 0; i < 5; i++) body.push([13 + i, 7]);
    prev = body.map((c) => c.slice());
    dir = 'left'; queue = []; acc = 0; step = 0.15; score = 0;
    running = true; over = false;
    spawnApple(t);
    scoreEl.textContent = '00';
    msgEl.textContent = 'Arrow keys to move · Esc to leave';
    root.classList.add('active'); root.classList.remove('over');
    onState?.(true);
  }

  function stop() {
    running = false; over = false;
    apple = null; moss.setApple(null, 0);
    moss.resetWorm();
    root.classList.remove('active', 'over');
    onState?.(false);
  }

  function turn(d) {
    if (!running) return;
    const last = queue.length ? queue[queue.length - 1] : dir;
    const [lx, ly] = DIRS[last], [nx, ny] = DIRS[d];
    if (lx === -nx && ly === -ny) return; // no reversing into yourself
    if (d === last) return;
    if (queue.length < 3) queue.push(d);
  }

  function showCard() {
    const w = works[shown % works.length];
    shown++;
    const card = document.createElement('article');
    card.className = 'work-card';
    card.innerHTML = `<div class="ph" aria-hidden="true"></div><div><p class="mono">${String(((shown - 1) % works.length) + 1).padStart(2, '0')} / ${String(works.length).padStart(2, '0')}</p><h3></h3><p class="desc"></p></div>`;
    card.querySelector('h3').textContent = w.title;
    card.querySelector('.desc').textContent = w.desc;
    cardsEl.prepend(card);
    requestAnimationFrame(() => card.classList.add('in'));
    setTimeout(() => card.classList.add('out'), CARD_MS - 800);
    setTimeout(() => card.remove(), CARD_MS);
    while (cardsEl.children.length > 3) cardsEl.lastElementChild.remove();
    if (!completed && shown === works.length) {
      completed = true;
      msgEl.textContent = 'You have seen every work. They will cycle again.';
    }
  }

  function tick(t) {
    if (queue.length) dir = queue.shift();
    const [dx, dy] = DIRS[dir];
    const h = body[0];
    const nh = [(h[0] + dx + GRID.cols) % GRID.cols, (h[1] + dy + GRID.rows) % GRID.rows];
    prev = body.map((c) => c.slice());
    const eating = apple && nh[0] === apple[0] && nh[1] === apple[1];
    const hitsSelf = body.slice(0, eating ? body.length : body.length - 1).some((c) => c[0] === nh[0] && c[1] === nh[1]);
    if (hitsSelf) {
      running = false; over = true;
      root.classList.add('over');
      msgEl.textContent = 'The worm curled up. Space or tap the worm to play again.';
      return;
    }
    body.unshift(nh);
    if (eating) {
      moss.eat(apple, t);
      prev.push(prev[prev.length - 1].slice()); // grow: keep the tail
      score++;
      scoreEl.textContent = String(score).padStart(2, '0');
      step = Math.max(0.085, step * 0.97);
      showCard();
      spawnApple(t);
    } else {
      body.pop();
    }
  }

  return {
    get running() { return running; },
    get active() { return running || over; },
    start, stop,
    update(t, dt) {
      if (!running && !over) return;
      if (running) {
        acc += dt;
        while (acc >= step && running) { acc -= step; tick(t); }
      }
      moss.setWorm(prev, body, running ? Math.min(1, acc / step) : 1, true);
    },
    // debug helper: put the apple right in front of the worm's head
    _appleAhead() {
      if (!running) return;
      const [dx, dy] = DIRS[queue[0] || dir];
      apple = [(body[0][0] + dx * 2 + GRID.cols) % GRID.cols, (body[0][1] + dy * 2 + GRID.rows) % GRID.rows];
      moss.setApple(apple, performance.now() / 1000);
    },
    onKey(e) {
      if (!(running || over)) return false;
      if (e.key === 'Escape') { stop(); return true; }
      if (over && (e.key === ' ' || e.key === 'Enter')) { start(performance.now() / 1000); return true; }
      const d = KEYS[e.key];
      if (d) { turn(d); return true; }
      return false;
    },
  };
}
