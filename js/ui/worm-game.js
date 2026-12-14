// Snake on the moss. Arrow keys (or WASD, swipe, on-screen pad) steer; the body
// glides between cells. Every apple reveals a project image behind the game.
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
const opposite = (a, b) => DIRS[a][0] === -DIRS[b][0] && DIRS[a][1] === -DIRS[b][1];
const LENGTH = 5, START_STEP = 0.105, MIN_STEP = 0.062;

export function createWormGame({ board, showcase, root, now, onState }) {
  const scoreEl = root.querySelector('.game-score'), msgEl = root.querySelector('.game-msg');
  root.querySelectorAll('[data-dir]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); turn(b.dataset.dir); }));
  root.querySelector('.game-exit').addEventListener('click', () => stop());
  root.querySelector('.game-start').addEventListener('click', () => start());

  const { grid } = board;
  let running = false, over = false;
  let body = [], prev = [], dir = 'right', queue = [], apple = null, appleT = 0;
  let acc = 0, step = START_STEP, score = 0;

  const wrap = ([x, y]) => [(x + grid.cols) % grid.cols, (y + grid.rows) % grid.rows];
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];

  function lay(d) { // a fresh snake in the middle, heading in direction d
    dir = d; queue = []; acc = 0;
    const [dx, dy] = DIRS[d], cx = Math.floor(grid.cols / 2) + dx * 2, cy = Math.floor(grid.rows / 2) + dy * 2;
    body = Array.from({ length: LENGTH }, (_, i) => wrap([cx - dx * i, cy - dy * i]));
    prev = body.map((c) => c.slice());
  }
  lay('right');

  function spawnApple() {
    const h = body[0], free = [];
    for (let x = 1; x < grid.cols - 1; x++) for (let y = 1; y < grid.rows - 1; y++)
      if (!body.some((c) => c[0] === x && c[1] === y) && Math.abs(x - h[0]) + Math.abs(y - h[1]) > 3) free.push([x, y]);
    apple = free[Math.floor(Math.random() * free.length)] || null;
    appleT = now();
  }

  function start(d = 'right') {
    board.lock(false); board.lock(true); // size the board for the current window, then keep it
    lay(d);
    step = START_STEP; score = 0; running = true; over = false;
    spawnApple();
    scoreEl.textContent = '00';
    msgEl.textContent = matchMedia('(pointer: coarse)').matches ? 'Swipe to steer' : 'Arrow keys to steer · Esc to stop';
    root.classList.add('active'); root.classList.remove('over', 'scored');
    onState?.(true);
  }

  function stop() {
    running = over = false;
    apple = null;
    showcase.dismiss(now());
    board.lock(false);
    lay('right');
    root.classList.remove('active', 'over', 'scored');
    onState?.(false);
  }

  function turn(d) {
    if (!running) return;
    const last = queue.length ? queue[queue.length - 1] : dir;
    if (d === last || opposite(d, last)) return; // never back into itself
    if (queue.length < 2) queue.push(d);
  }

  function advance() {
    if (queue.length) dir = queue.shift();
    const head = wrap([body[0][0] + DIRS[dir][0], body[0][1] + DIRS[dir][1]]);
    const eating = apple && same(head, apple);
    // the tail cell frees up in this same step, unless the snake is growing
    if (body.slice(0, eating ? body.length : -1).some((c) => same(c, head))) {
      running = false; over = true;
      root.classList.add('over');
      msgEl.textContent = 'Caught its own tail. Press an arrow key or tap to play again.';
      return;
    }
    prev = body;
    body = [head, ...body];
    if (!eating) { body.pop(); return; }
    prev = [...prev, prev[prev.length - 1]];
    score++;
    scoreEl.textContent = String(score).padStart(2, '0');
    step = Math.max(MIN_STEP, step * 0.975);
    root.classList.add('scored');
    board.burst(apple, now());
    showcase.next(now(), board.px(apple));
    spawnApple();
  }

  return {
    get running() { return running; },
    get active() { return running || over; },
    /** Read-only snapshot, for tests and debugging. */
    get snapshot() { return { body, dir, apple, score, running, over, step, cols: grid.cols, rows: grid.rows }; },
    start, stop, turn,
    update(t, dt, reduced) {
      if (running) { acc += dt; while (acc >= step && running) { acc -= step; advance(); } }
      showcase.update(t, reduced);
    },
    /** pointer: window pixels or null. In play the snake's head is the light. */
    draw(t, pointer, grow, rise) { board.draw(t, { grow, rise, pointer, running, body, prev, alpha: running ? Math.min(1, acc / step) : 1, apple, appleT, idle: !running && !over, over }); },
    /** The window changed size while no game is running: re-centre the snake. */
    relayout() { if (!running && !over) lay('right'); },
    onKey(e) {
      const d = KEYS[e.key] || KEYS[e.key.toLowerCase?.()];
      if (running) {
        if (e.key === 'Escape') { stop(); return true; }
        if (d) { turn(d); return true; }
        return false;
      }
      if (over && e.key === 'Escape') { stop(); return true; }
      if (d && !e.repeat) { start(d); return true; } // in this section the arrows belong to the snake
      if ((e.key === ' ' || e.key === 'Enter') && !e.target.closest?.('button, a')) { start(); return true; }
      return !!d;
    },
  };
}
