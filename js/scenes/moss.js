// MOSS: a flat drawing, not a place in 3D. Everything here is plotted straight
// onto a 2D canvas in screen pixels: no camera, no depth, no rotation.
// It shares the site's vocabulary (dots, thin lines, one ink). Snake and apple are
// pixel art: every board cell holds N x N dots, and the two are drawn by switching
// those dots on, so they always sit on the same grid and step along it.
import { makeRand } from '../core/rand.js';

const TAU = Math.PI * 2;

export function createMossBoard(canvas) {
  const ctx = canvas.getContext('2d');
  const still = document.createElement('canvas'), sctx = still.getContext('2d'); // everything that never moves
  let W = 0, H = 0, dpr = 1, theme = null, locked = false;
  const grid = { cols: 20, rows: 12, cell: 30, x: 0, y: 0 };
  const bursts = [], air = [];
  const EARTH = 22;        // the line everything falls onto and the moss grows from, px above the bottom edge
  let mounds = [];         // { rim, core, k } of every moss mound
  let knots = [], at0 = 0; // knots: the moss vertices, { x, y, to: [neighbours], on }

  const light = () => document.documentElement.dataset.theme === 'light';
  const ink = (a) => `rgba(${light() ? '17,17,17' : '255,255,255'},${a})`;
  const paper = (a) => `rgba(${light() ? '255,255,255' : '0,0,0'},${a})`;
  const dot = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const path = (g, pts, close) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); if (close) g.closePath(); };

  // ---- layout --------------------------------------------------------------
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [canvas, still]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const small = W <= 760, side = small ? 14 : 40;
    const top = small ? 118 : 108, bottom = small ? 252 : 100;
    const w = W - side * 2, h = Math.max(160, H - top - bottom);
    if (!locked) {
      const c = Math.max(22, Math.min(44, Math.min(w, h) / (small ? 12.5 : 14)));
      grid.cols = Math.max(10, Math.floor(w / c)); grid.rows = Math.max(7, Math.floor(h / c));
    }
    // during a game the number of cells is fixed; only their size follows the window
    grid.cell = Math.min(w / grid.cols, h / grid.rows);
    grid.x = (W - grid.cols * grid.cell) / 2;
    grid.y = top + (h - grid.rows * grid.cell) / 2;
    drawStill();
  }

  // ---- the quiet part: corner marks, a line of moss -----
  function drawStill() {
    theme = document.documentElement.dataset.theme;
    const g = sctx, r = makeRand(77);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    // free dots, unconnected, each with its own slow course
    air.length = 0; knots = []; mounds = [];
    const n = Math.round((W * H) / 6500);
    for (let i = 0; i < n; i++) { const d = r() ** 2, a = r() * TAU; air.push([r() * W, r() * H, Math.cos(a) * (1 + 4 * d), Math.sin(a) * (1 + 4 * d), 0.5 + 0.9 * d, 0.1 + 0.28 * d]); }
    // board corners
    const { x, y, cell, cols, rows } = grid, X = x + cols * cell, Y = y + rows * cell, l = cell * 0.7;
    g.lineWidth = 1; g.strokeStyle = ink(0.4); g.fillStyle = ink(0.7);
    for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [X, y, -1, 1], [x, Y, 1, -1], [X, Y, -1, -1]]) {
      path(g, [[cx + l * sx, cy], [cx, cy], [cx, cy + l * sy]]); g.stroke();
      dot(g, cx, cy, 1.5);
    }
    // moss along the bottom edge: flat mounds
    for (let mx = -30; mx < W + 40;) {
      const w = r.range(50, 130), h = r.range(16, 44), rim = [], k = r.int(6, 8), cx = mx + w / 2;
      for (let i = 0; i <= k; i++) { const a = Math.PI * (1 - i / k); rim.push([cx + Math.cos(a) * w / 2 + r.gauss(), H + 2 - Math.sin(a) * h * r.range(0.88, 1.08)]); }
      const core = [[cx - w * 0.16, H - h * 0.4], [cx + w * 0.18, H - h * 0.36]];
      const K = new Map([...rim, ...core].map((p) => [p, { x: p[0], y: p[1], to: [], on: 0 }])), thread = (p, q) => { K.get(p).to.push(q); K.get(q).to.push(p); };
      knots.push(...K.values());
      rim.forEach((p, i) => { if (i) thread(rim[i - 1], p); thread(p, core[i > k / 2 ? 1 : 0]); });
      thread(core[0], core[1]);
      mounds.push({ rim, core, k });
      mx += w * r.range(0.55, 0.95);
    }
  }

  /** grow 0: one straight line · 1: the mounds. Same dots, same lines. */
  function drawMoss(g, grow) {
    const y0 = H - EARTH, flat = (p) => [p[0], y0 + (p[1] - y0) * grow];
    g.lineWidth = 1;
    for (const m of mounds) {
      const rim = m.rim.map(flat), core = m.core.map(flat);
      g.strokeStyle = ink(0.26 + 0.5 * Math.max(0, 1 - grow * 2)); path(g, rim); g.stroke();
      g.strokeStyle = ink(0.12);
      rim.forEach((p, i) => { path(g, [p, core[i > m.k / 2 ? 1 : 0]]); g.stroke(); });
      path(g, core); g.stroke();
      g.fillStyle = ink(0.5);
      for (const p of [...rim, ...core]) dot(g, p[0], p[1], 1.1);
    }
  }

  // ---- hover: the one dot under the pointer, with the lines that meet in it -----
  function drawLight(t, at) {
    const dt = Math.min(0.05, Math.max(0, t - at0)), g = ctx; at0 = t;
    for (const [x0, y0, vx, vy, s, a] of air) { g.fillStyle = ink(a); dot(g, (((x0 + vx * t) % W) + W) % W, (((y0 + vy * t) % H) + H) % H, s); }
    let best = null, bd = 40;
    if (at) for (const k of knots) { const d = Math.hypot(k.x - at[0], k.y - at[1]); if (d < bd) { bd = d; best = k; } }
    g.lineWidth = 1;
    for (const k of knots) {
      k.on += ((k === best ? 1 : 0) - k.on) * (1 - Math.exp(-dt * (k === best ? 14 : 6)));
      if (k.on < 0.01) continue;
      g.strokeStyle = ink(0.9); g.fillStyle = ink(k.on); // the light runs out of the dot along its lines
      for (const q of k.to) { g.beginPath(); g.moveTo(k.x, k.y); g.lineTo(k.x + (q[0] - k.x) * k.on, k.y + (q[1] - k.y) * k.on); g.stroke(); }
      dot(g, k.x, k.y, 1.1 + 1.5 * k.on);
    }
  }

  // ---- pixel art ------------------------------------------------------------
  const px = (c) => [grid.x + (c[0] + 0.5) * grid.cell, grid.y + (c[1] + 0.5) * grid.cell];
  const N = 6; // dots per cell side
  // lit dots of this frame: key → [column, row, weight 0..1 (size), tone 0..1, dx, dy]
  const lit = new Map();
  function put(i, j, w, a, dx = 0, dy = 0) {
    const W6 = grid.cols * N, H6 = grid.rows * N;
    i = ((i % W6) + W6) % W6; j = ((j % H6) + H6) % H6; // out one side, in the other
    lit.set(j * W6 + i, [i, j, w, a, dx, dy]);
  }
  let risen = 1; // 0..1 while the board opens: the pixels fly up out of the line, the head first
  function flush(alpha = 1) {
    const p = grid.cell / N, earth = H - EARTH;
    const at = (d) => {
      const x = grid.x + (d[0] + 0.5 + d[4]) * p, y = grid.y + (d[1] + 0.5 + d[5]) * p;
      if (risen >= 1) return [x, y];
      const late = 0.45 * (1 - d[0] / (grid.cols * N)) + 0.12 * ((d[0] * 7 + d[1] * 13) % 5) / 5, u = 1 - Math.min(1, Math.max(0, (risen - late) / 0.43));
      return [x, earth + (y - earth) * (1 - u * u * u)];
    };
    // paper first: it keeps the dots apart from a project image behind them
    ctx.fillStyle = paper(0.94);
    for (const d of lit.values()) { const [x, y] = at(d); dot(ctx, x, y, p * 1.15); }
    for (const d of lit.values()) { const [x, y] = at(d); ctx.fillStyle = ink(d[3] * alpha); dot(ctx, x, y, Math.max(0.7, p * 0.42 * d[2])); }
    lit.clear();
  }

  // Seen from above, looking right. # bright, + softer, o eye (an empty dot).
  const HEAD = ['.###...', '###o##.', '#######', '#######', '###o##.', '.###...'];
  function drawSnake(body, prev, alpha, t, idle, over) {
    const { cols, rows } = grid;
    const near = (c, ref) => [c[0] + cols * Math.round((ref[0] - c[0]) / cols), c[1] + rows * Math.round((ref[1] - c[1]) / rows)];
    // the path from head to tail in dots; it advances in whole dots, never between them
    const step = Math.round(alpha * N), mid = (c) => [c[0] * N + N / 2, c[1] * N + N / 2];
    const un = [body[0]];
    for (let i = 1; i < body.length; i++) un.push(near(body[i], un[i - 1]));
    const slide = (from, to) => { const a = mid(near(from, to)), b = mid(to); return [a[0] + ((b[0] - a[0]) * step) / N, a[1] + ((b[1] - a[1]) * step) / N]; };
    const line = [slide(prev[0], un[0]), ...un.slice(1).map(mid), slide(prev[prev.length - 1], un[un.length - 1])];
    const spine = []; // [x, y, dirX, dirY] one entry per dot of length
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1], [bx, by] = line[i], n = Math.round(Math.abs(bx - ax) + Math.abs(by - ay));
      if (n) for (let k = 0; k < n; k++) spine.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n, Math.sign(ax - bx), Math.sign(ay - by)]);
    }
    const len = spine.length, a = over ? 0.45 : 1;
    const bob = (s) => (idle ? Math.round(Math.sin(t * 2.6 - s * 0.26) * Math.min(1, s / 8)) : 0);
    for (let s = len - 1; s >= 3; s--) {
      const [x, y, dx, dy] = spine[s], left = len - s, half = left < 5 ? 0.5 : 1.5, b = bob(s);
      for (let q = -half; q <= half; q++) {
        const edge = Math.abs(q) > 1, band = s % 8 < 2; // two soft rows every eight: scales
        put(Math.floor(x - dy * q), Math.floor(y + dx * (q + b)), edge ? 1 : band ? 0.45 : 0.82, (edge ? 1 : band ? 0.4 : 0.72));
      }
    }
    const [hx, hy, dx, dy] = spine[0] || [...line[0], 1, 0];
    const turn = (u, v) => [Math.floor(hx + dx * u - dy * v), Math.floor(hy + dy * u + dx * v)]; // u ahead, v to the side
    HEAD.forEach((row, j) => [...row].forEach((c, i) => {
      if (c === '.') return;
      const [x, y] = turn(i - 3, j - 2.5);
      if (c === 'o') put(x, y, 0, 0); else put(x, y, c === '#' ? 1.04 : 0.6, c === '#' ? 1 : 0.5);
    }));
    if (!over && Math.sin(t * 3.1) > 0.82) for (const [u, v] of [[4, -0.5], [5, 0.5], [6, -0.5], [6, 1.5]]) put(...turn(u, v), 0.6, 0.85); // tongue
    flush(a);
  }

  // a round fruit, lit from the upper left: dots shrink towards the shadow
  const APPLE = ['....#...', '...#.##.', '.##..##.', '########', '########', '########', '########', '.######.', '..####..'];
  const fruit = [];
  APPLE.forEach((row, j) => [...row].forEach((c, i) => {
    if (c === '.') return;
    const u = (i - 2.4) / 5, v = (j - 4.2) / 5, body = j > 2 || (j === 2 && c === '#');
    const shade = body ? Math.max(0, 1 - Math.hypot(u, v) * 0.62) : 0.8, glint = (i === 1 && j === 4) || (i === 2 && j === 3);
    const h = (i * 7.3 + j * 3.7) % 6.28;
    fruit.push({ i: i - 1, j: j - 2, w: glint ? 0.5 : 0.5 + 0.55 * shade, a: glint ? 0.4 : 0.45 + 0.55 * shade, h });
  }));
  function drawApple(cell, t, t0) {
    const age = Math.min(1, Math.max(0, (t - t0) / 0.7)), k = 1 - age, loose = k * k * k;
    // it gathers from loose dots, then breathes very slightly
    for (const d of fruit) put(cell[0] * N + d.i, cell[1] * N + d.j, d.w * (0.94 + 0.08 * Math.sin(t * 2.2 + d.h)) * (0.3 + 0.7 * age), d.a * age, Math.cos(d.h * 5) * 9 * loose, Math.sin(d.h * 5) * 9 * loose);
    flush();
  }

  // eaten: its dots fly apart
  function drawBursts(t) {
    const p = grid.cell / N;
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i], e = (t - b.t) / 0.9;
      if (e >= 1) { bursts.splice(i, 1); continue; }
      const go = 1 - (1 - e) ** 3;
      ctx.fillStyle = ink(1 - e);
      for (const d of fruit) {
        const ax = d.i - 2.5, ay = d.j - 2.5, k = 1 + go * (1.6 + 1.2 * Math.sin(d.h * 9));
        dot(ctx, grid.x + (b.cell[0] * N + 3 + ax * k) * p, grid.y + (b.cell[1] * N + 3 + ay * k) * p, p * 0.42 * d.w * (1 - 0.5 * e));
      }
    }
  }

  resize();
  return {
    grid, resize, px,
    /** While a game runs the grid keeps its size in cells. */
    lock(on) { locked = on; if (!on) resize(); },
    burst(cell, t) { bursts.push({ cell, t }); },
    clear() { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); },
    EARTH,
    draw(t, { grow = 1, rise = 1, pointer, running, body, prev, alpha, apple, appleT, idle, over }) {
      if (theme !== document.documentElement.dataset.theme) drawStill();
      const g = ctx;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      risen = rise;
      g.globalAlpha = rise; g.drawImage(still, 0, 0); g.globalAlpha = 1;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawMoss(g, grow);
      if (rise < 0.02) return;
      drawLight(t, pointer && !running ? [pointer.x, pointer.y] : null);
      if (apple) drawApple(apple, t, appleT);
      drawBursts(t);
      drawSnake(body, prev, alpha, t, idle, over);
    },
  };
}
