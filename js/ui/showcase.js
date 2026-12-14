// The large project image that appears behind the snake each time it eats.
// One frame for both cases: a work with `image` shows that picture, a work
// without one shows the solid red placeholder. Size, layer, reveal and timing
// are identical, so swapping in real images needs no code change.
// The picture belongs to the board: it opens outwards from the apple that was
// just eaten, sits towards that side, and closes back into the same spot.
const HOLD = 10, FADE_IN = 1.1, FADE_OUT = 1.3, SOFT = 120;
const ease = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

export function createShowcase({ root, works }) {
  let index = 0;
  const live = []; // { el, t0, out }
  for (const w of works) if (w.image) new Image().src = w.image; // preload

  /** from: where the apple was, in window pixels */
  function next(t, from = [window.innerWidth / 2, window.innerHeight / 2]) {
    const i = index % works.length, w = works[i];
    index++;
    for (const s of live) s.out = Math.min(s.out, t); // the previous one gives way
    const el = document.createElement('figure');
    el.className = 'showcase-item';
    const pic = document.createElement(w.image ? 'img' : 'div');
    pic.className = 'showcase-pic';
    if (w.image) { pic.src = w.image; pic.alt = w.title; } else pic.setAttribute('aria-hidden', 'true');
    const cap = document.createElement('figcaption');
    const no = document.createElement('span'), ti = document.createElement('span'), de = document.createElement('span');
    no.className = 'mono'; no.textContent = `${String(i + 1).padStart(2, '0')} / ${String(works.length).padStart(2, '0')}`;
    ti.textContent = w.title; de.className = 'desc'; de.textContent = w.desc;
    cap.append(no, ti, de);
    el.append(pic, cap);
    el.style.opacity = 0;
    root.append(el);
    live.push({ el, pic, t0: t, out: t + HOLD, from, mask: '', ...place(el, from) });
  }

  // large, inside the window, leaning towards the apple; the caption takes the side with room
  function place(el, [x, y]) {
    const W = window.innerWidth, H = window.innerHeight, size = el.offsetWidth;
    const lean = (p, full) => { const free = Math.max(0, (full - size) / 2 - full * 0.02); return full / 2 + Math.max(-free, Math.min(free, (p - full / 2) * 0.45)); };
    const cx = lean(x, W), cy = lean(y, H);
    el.style.left = `${cx.toFixed(1)}px`; el.style.top = `${cy.toFixed(1)}px`;
    el.classList.toggle('flip', W - cx - size / 2 < 220 && cx - size / 2 >= 220);
    const ox = x - cx + size / 2, oy = y - cy + size / 2; // the apple, in the picture's own pixels
    return { ox, oy, far: Math.hypot(Math.max(ox, size - ox), Math.max(oy, size - oy)) + SOFT };
  }

  return {
    next,
    get visible() { return live.length; },
    /** Fades out whatever is on screen. */
    dismiss(t) { for (const s of live) s.out = Math.min(s.out, t); },
    clear() { for (const s of live) s.el.remove(); live.length = 0; },
    update(t, reduced) {
      for (let i = live.length - 1; i >= 0; i--) {
        const s = live[i], a = ease((t - s.t0) / FADE_IN), b = ease((t - s.out) / FADE_OUT);
        if (b >= 1) { s.el.remove(); live.splice(i, 1); continue; }
        s.el.style.opacity = (Math.min(1, a * 2.5) * (1 - b) ** 1.4).toFixed(3);
        if (reduced) { s.el.style.transform = 'translate(-50%, -50%)'; continue; }
        const r = s.far * Math.min(a, 1 - 0.75 * b);
        const mask = a >= 1 && b <= 0 ? 'none' : `radial-gradient(circle at ${s.ox.toFixed(0)}px ${s.oy.toFixed(0)}px, #000 ${Math.max(0, r - SOFT).toFixed(0)}px, transparent ${r.toFixed(0)}px)`;
        if (mask !== s.mask) { s.mask = mask; s.pic.style.webkitMaskImage = s.pic.style.maskImage = mask; }
        s.el.style.transform = `translate(-50%, -50%) scale(${(0.985 + 0.015 * a + 0.012 * Math.min(1, (t - s.t0) / HOLD)).toFixed(4)})`;
      }
    },
  };
}
