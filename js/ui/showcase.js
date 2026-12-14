// The large project image that appears behind the snake each time it eats.
// One frame for both cases: a work with `image` shows that picture, a work
// without one shows the solid red placeholder. Size, layer, reveal and timing
// are identical, so swapping in real images needs no code change.
const HOLD = 10, FADE_IN = 0.9, FADE_OUT = 1.2;
const ease = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

export function createShowcase({ root, works }) {
  let index = 0;
  const live = []; // { el, t0, out }
  for (const w of works) if (w.image) new Image().src = w.image; // preload

  function next(t) {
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
    live.push({ el, t0: t, out: t + HOLD });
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
        s.el.style.opacity = (a * (1 - b)).toFixed(3);
        s.el.style.transform = reduced ? '' : `translate(-50%, -50%) scale(${(0.965 + 0.035 * a + 0.015 * b).toFixed(4)})`;
      }
    },
  };
}
