// MOSS: a flat drawing, not a place in 3D. Everything here is plotted straight
// onto a 2D canvas in screen pixels: no camera, no depth, no rotation.
// It shares the site's vocabulary (dots joined by thin lines, one ink).
import { makeRand } from '../core/rand.js';

const TAU = Math.PI * 2;

export function createMossBoard(canvas) {
  const ctx = canvas.getContext('2d');
  const still = document.createElement('canvas'), sctx = still.getContext('2d'); // everything that never moves
  let W = 0, H = 0, dpr = 1, theme = null, locked = false;
  const grid = { cols: 20, rows: 12, cell: 30, x: 0, y: 0 };
  const bursts = [], air = [];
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
      const c = Math.max(20, Math.min(40, Math.min(w, h) / (small ? 15 : 15.5)));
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
    air.length = 0; knots = [];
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
      g.strokeStyle = ink(0.26); path(g, rim); g.stroke();
      g.strokeStyle = ink(0.12);
      rim.forEach((p, i) => { path(g, [p, core[i > k / 2 ? 1 : 0]]); g.stroke(); });
      path(g, core); g.stroke();
      for (const p of [...rim, ...core]) { g.fillStyle = ink(0.5); dot(g, p[0], p[1], 1.1); }
      mx += w * r.range(0.55, 0.95);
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
      g.strokeStyle = ink(0.9 * k.on); g.fillStyle = ink(k.on);
      for (const q of k.to) { g.beginPath(); g.moveTo(k.x, k.y); g.lineTo(q[0], q[1]); g.stroke(); }
      dot(g, k.x, k.y, 1.1 + 1.5 * k.on);
    }
  }

  // ---- snake: a flat truss between two contour lines --------------------------
  const px = (c) => [grid.x + (c[0] + 0.5) * grid.cell, grid.y + (c[1] + 0.5) * grid.cell];
  function snakePoints(body, prev, alpha, t, idle) {
    const { cols, rows } = grid;
    // unwrap: neighbours are always one cell apart, even across an edge
    const near = (c, ref) => [c[0] + cols * Math.round((ref[0] - c[0]) / cols), c[1] + rows * Math.round((ref[1] - c[1]) / rows)];
    const un = [body[0]];
    for (let i = 1; i < body.length; i++) un.push(near(body[i], un[i - 1]));
    const mix = (a, b) => [a[0] + (b[0] - a[0]) * alpha, a[1] + (b[1] - a[1]) * alpha];
    const line = [mix(near(prev[0], un[0]), un[0]), ...un.slice(1), mix(near(prev[prev.length - 1], un[un.length - 1]), un[un.length - 1])];
    const seg = [0];
    for (let i = 1; i < line.length; i++) seg.push(seg[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    const len = seg[seg.length - 1];
    const at = (s) => {
      s = Math.max(0, Math.min(len, s));
      let i = 1; while (i < line.length - 1 && seg[i] < s) i++;
      const d = seg[i] - seg[i - 1] || 1, k = (s - seg[i - 1]) / d;
      return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * k, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * k];
    };
    const soft = (s) => { const a = at(s - 0.32), b = at(s), c = at(s + 0.32); return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3]; };
    const out = [], n = Math.max(6, Math.round(len / 0.36));
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * len, p = soft(s), a = soft(s - 0.15), b = soft(s + 0.15);
      let dx = a[0] - b[0], dy = a[1] - b[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      const wave = idle ? Math.sin(t * 2.4 - s * 1.5) * 0.13 * Math.min(1, s) : 0;
      out.push({ p: px([p[0] - dy * wave, p[1] + dx * wave]), dx, dy, u: i / n });
    }
    return out;
  }

  function drawSnake(S, t, over) {
    const c = grid.cell, g = ctx, L = [], R = [];
    S.forEach(({ p, dx, dy, u }, i) => {
      if (!i) return;
      const w = c * 0.29 * Math.min(1, 0.72 + i * 0.12) * Math.min(1, (1 - u) * 3.2 + 0.05);
      L.push([p[0] + dy * w, p[1] - dx * w]); R.push([p[0] - dy * w, p[1] + dx * w]);
    });
    const a = over ? 0.45 : 1, hd = S[0], f = (q, s) => [hd.p[0] + hd.dx * c * q - hd.dy * c * s, hd.p[1] + hd.dy * c * q + hd.dx * c * s];
    const head = [f(0.5, 0), f(0.3, 0.24), f(-0.06, 0.34), L.length ? R[0] : f(-0.3, 0.2), L.length ? L[0] : f(-0.3, -0.2), f(-0.06, -0.34), f(0.3, -0.24)];
    // an opaque body keeps the drawing legible in front of any project image
    // and a rim of the same paper cuts it out of the picture
    g.fillStyle = paper(0.94); g.strokeStyle = paper(0.94); g.lineWidth = 7;
    path(g, [...L, ...R.slice().reverse()], true); g.stroke(); g.fill();
    path(g, head, true); g.stroke(); g.fill();
    g.lineWidth = 0.8; g.strokeStyle = ink(0.4 * a);
    for (let i = 0; i < L.length - 1; i++) { path(g, i % 2 ? [L[i], R[i + 1]] : [R[i], L[i + 1]]); g.stroke(); }
    g.lineWidth = 1.2; g.strokeStyle = ink(0.9 * a);
    path(g, L); g.stroke(); path(g, R); g.stroke();
    path(g, head, true); g.stroke();
    g.strokeStyle = ink(0.4 * a); g.lineWidth = 0.8;
    path(g, [head[2], f(0.12, 0), head[5]]); g.stroke(); path(g, [f(0.12, 0), head[0]]); g.stroke();
    g.fillStyle = ink(a);
    for (let i = 0; i < L.length; i++) { const q = i % 2 ? L[i] : R[i]; dot(g, q[0], q[1], 1.7); }
    for (const p of head) dot(g, p[0], p[1], 1.9);
    for (const s of [-1, 1]) { const e = f(0.14, s * 0.16); dot(g, e[0], e[1], Math.max(2, c * 0.07)); }
    // tongue flicks now and then
    const k = Math.max(0, Math.sin(t * 3.1)) ** 6;
    if (k > 0.05 && !over) {
      g.lineWidth = 1; g.strokeStyle = ink(0.9);
      const q = 0.5 + 0.22 * k;
      path(g, [f(0.5, 0), f(q, 0)]); g.stroke(); path(g, [f(q + 0.1 * k, 0.07), f(q, 0), f(q + 0.1 * k, -0.07)]); g.stroke();
    }
  }

  // ---- apple: an eight-sided outline, a stem and a leaf -----------------------
  const APPLE = [[0, -0.2], [0.2, -0.3], [0.35, -0.1], [0.3, 0.17], [0.13, 0.34], [-0.13, 0.34], [-0.3, 0.17], [-0.35, -0.1], [-0.2, -0.3]];
  function drawApple(cell, t, t0) {
    const g = ctx, age = Math.min(1, Math.max(0, (t - t0) / 0.4)), [x, y] = px(cell);
    const s = grid.cell * (age * (2 - age)) * (1 + Math.sin(t * 3) * 0.035);
    const P = APPLE.map(([a, b]) => [x + a * s, y + b * s]), core = [x, y + 0.04 * s];
    g.fillStyle = paper(0.94); g.strokeStyle = paper(0.94); g.lineWidth = 7; path(g, P, true); g.stroke(); g.fill();
    g.lineWidth = 0.8; g.strokeStyle = ink(0.4);
    P.forEach((p, i) => { if (i !== 1 && i !== 8) { path(g, [p, core]); g.stroke(); } });
    g.lineWidth = 1.2; g.strokeStyle = ink(0.95); path(g, P, true); g.stroke();
    const top = [x + 0.05 * s, y - 0.46 * s];
    path(g, [P[0], top]); g.stroke();
    path(g, [top, [x + 0.2 * s, y - 0.56 * s], [x + 0.34 * s, y - 0.46 * s], [x + 0.18 * s, y - 0.4 * s]], true); g.stroke();
    g.fillStyle = ink(1);
    for (const p of [...P, core, top]) dot(g, p[0], p[1], 1.8);
  }

  function drawBursts(t) {
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i], e = (t - b.t) / 0.8;
      if (e >= 1) { bursts.splice(i, 1); continue; }
      const [x, y] = px(b.cell), k = 1 + (1 - (1 - e) ** 3) * 2.6, P = APPLE.map(([p, q]) => [x + p * grid.cell * k, y + q * grid.cell * k]);
      ctx.strokeStyle = ink(0.5 * (1 - e)); ctx.lineWidth = 0.8; path(ctx, P, true); ctx.stroke();
      ctx.fillStyle = ink(1 - e); for (const p of P) dot(ctx, p[0], p[1], 2);
    }
  }

  resize();
  return {
    grid, resize, px,
    /** While a game runs the grid keeps its size in cells. */
    lock(on) { locked = on; if (!on) resize(); },
    burst(cell, t) { bursts.push({ cell, t }); },
    clear() { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); },
    draw(t, { pointer, running, body, prev, alpha, apple, appleT, idle, over }) {
      if (theme !== document.documentElement.dataset.theme) drawStill();
      const g = ctx;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.drawImage(still, 0, 0);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const S = snakePoints(body, prev, alpha, t, idle);
      drawLight(t, pointer && !running ? [pointer.x, pointer.y] : null);
      g.lineJoin = g.lineCap = 'round';
      if (apple) drawApple(apple, t, appleT);
      drawBursts(t);
      const bw = grid.cols * grid.cell, bh = grid.rows * grid.cell;
      // leaving through one edge means entering through the opposite one: draw the
      // snake once per side it touches, clipped to the board
      const xs = S.map((s) => s.p[0]), ys = S.map((s) => s.p[1]), m = grid.cell * 0.8;
      const shifts = (lo, hi, a, size) => [0, ...(lo < a + m ? [size] : []), ...(hi > a + size - m ? [-size] : [])];
      g.save();
      g.beginPath(); g.rect(grid.x - 1, grid.y - 1, bw + 2, bh + 2); g.clip();
      for (const ox of shifts(Math.min(...xs), Math.max(...xs), grid.x, bw)) for (const oy of shifts(Math.min(...ys), Math.max(...ys), grid.y, bh)) {
        g.save(); g.translate(ox, oy); drawSnake(S, t, over); g.restore();
      }
      g.restore();
    },
  };
}
