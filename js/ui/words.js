// WordConnectionInteraction — floating keywords in the stone landscape.
// Hold a word, drag to another, release: valid pairs (aboutData.combos) draw a
// line and open a small popup; invalid pairs get a subtle shake.
import * as THREE from 'three';

export function createWords({ layer, svg, popup, about, onBusy }) {
  const comboKey = (a, b) => [a, b].sort().join('+');
  const combos = new Map(about.combos.map((c) => [comboKey(c.a, c.b), c]));

  const words = about.keywords.map((k, i) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'word';
    el.textContent = k.word;
    el.setAttribute('aria-label', `${k.word}: hold and drag to another word`);
    layer.appendChild(el);
    const base = new THREE.Vector3(...(k.pos || [Math.cos(i) * 5, 3 + (i % 4), Math.sin(i) * 3]));
    return { word: k.word, el, base, p: base.clone(), sx: 0, sy: 0, i };
  });

  const NS = 'http://www.w3.org/2000/svg';
  const mkLine = (cls) => { const l = document.createElementNS(NS, 'line'); l.setAttribute('class', cls); svg.appendChild(l); return l; };
  const dragLine = mkLine('drag-line');
  dragLine.style.display = 'none';
  let drag = null;
  let link = null; // { a, b, line }

  const nearest = (x, y, except) => {
    let best = null, bd = 56;
    for (const w of words) {
      if (w === except) continue;
      const rect = w.el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      const d = Math.max(0, Math.hypot(x - cx, y - cy) - rect.width / 2);
      if (d < bd) { bd = d; best = w; }
    }
    return best;
  };

  function closePopup() {
    popup.classList.remove('open');
    if (link) {
      link.a.el.classList.remove('linked'); link.b.el.classList.remove('linked');
      link.line.classList.add('fade');
      const l = link.line; setTimeout(() => l.remove(), 600);
      link = null;
    }
  }
  popup.querySelector('.popup-close').addEventListener('click', closePopup);

  function openPopup(combo, a, b) {
    closePopup();
    const line = mkLine('link-line');
    link = { a, b, line };
    a.el.classList.add('linked'); b.el.classList.add('linked');
    popup.querySelector('.popup-title').textContent = combo.title || `${a.word} + ${b.word}`;
    popup.querySelector('.popup-text').textContent = combo.text;
    popup.classList.add('open');
  }

  for (const w of words) {
    w.el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      drag = { from: w, x: e.clientX, y: e.clientY, over: null, id: e.pointerId };
      try { w.el.setPointerCapture(e.pointerId); } catch {}
      w.el.classList.add('holding');
      dragLine.style.display = '';
      dragLine.classList.remove('invalid');
      onBusy?.(true);
    });
    w.el.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      drag.x = e.clientX; drag.y = e.clientY;
      const o = nearest(e.clientX, e.clientY, w);
      if (o !== drag.over) { drag.over?.el.classList.remove('target'); o?.el.classList.add('target'); drag.over = o; }
    });
    const end = (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const from = drag.from, to = drag.over;
      from.el.classList.remove('holding');
      to?.el.classList.remove('target');
      drag = null;
      onBusy?.(false);
      if (!to) { dragLine.style.display = 'none'; return; }
      const combo = combos.get(comboKey(from.word, to.word));
      if (combo) {
        dragLine.style.display = 'none';
        openPopup(combo, from, to);
      } else {
        dragLine.classList.add('invalid');
        to.el.classList.add('nope'); from.el.classList.add('nope');
        setTimeout(() => { to.el.classList.remove('nope'); from.el.classList.remove('nope'); dragLine.style.display = 'none'; dragLine.classList.remove('invalid'); }, 520);
      }
    };
    w.el.addEventListener('pointerup', end);
    w.el.addEventListener('pointercancel', end);
  }

  const v = new THREE.Vector3();
  return {
    /** project: (Vector3 local) -> {x, y, z} in CSS px; called every frame while visible */
    update(t, project, reduced, squeeze = 1) {
      for (const w of words) {
        const a = reduced ? 0 : 1;
        w.p.set(
          -3.4 + (w.base.x + 3.4) * squeeze + // squeeze towards the middle of the rock
             Math.sin(t * 0.37 + w.i * 1.7) * 0.28 * a,
          w.base.y + Math.sin(t * 0.52 + w.i * 2.3) * 0.34 * a,
          w.base.z + Math.cos(t * 0.31 + w.i) * 0.22 * a,
        );
        const s = project(v.copy(w.p));
        // whatever the screen shape, a word never leaves the viewport
        const mx = Math.min(96, window.innerWidth * 0.17);
        s.x = Math.min(window.innerWidth - mx, Math.max(mx, s.x));
        s.y = Math.min(window.innerHeight - 110, Math.max(128, s.y));
        w.sx = s.x; w.sy = s.y;
        const depth = Math.max(0.65, Math.min(1.15, 1.2 - (s.z - 0.92) * 6));
        w.el.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -50%) scale(${depth.toFixed(3)})`;
      }
      if (drag) {
        const a = drag.from;
        const tx = drag.over ? drag.over.sx : drag.x, ty = drag.over ? drag.over.sy : drag.y;
        dragLine.setAttribute('x1', a.sx); dragLine.setAttribute('y1', a.sy);
        dragLine.setAttribute('x2', tx); dragLine.setAttribute('y2', ty);
      }
      if (link) {
        link.line.setAttribute('x1', link.a.sx); link.line.setAttribute('y1', link.a.sy);
        link.line.setAttribute('x2', link.b.sx); link.line.setAttribute('y2', link.b.sy);
        const mx = (link.a.sx + link.b.sx) / 2, my = (link.a.sy + link.b.sy) / 2;
        popup.style.transform = `translate(${mx}px, ${my}px) translate(-50%, 24px)`;
      }
    },
    close: closePopup,
  };
}
