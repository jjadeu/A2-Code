// The pointer speaks the same language as the drawing: one dot, and the lines
// that meet in it. The dot is exactly where the mouse is; the four lines follow
// a moment later. Over something that answers, they turn and open; pressed, they
// close in on the dot. Only for a mouse: touch screens never see it.
export function createCursor() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return { update() {} };
  const el = document.createElement('div');
  el.className = 'cursor'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<i class="c-dot"></i><div class="c-lines"><div><i></i><i></i><i></i><i></i></div></div>';
  document.body.append(el);
  const dot = el.firstChild, lines = el.lastChild;
  let x = -100, y = -100, lx = x, ly = y, seen = false, over = false;

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return hide();
    x = e.clientX; y = e.clientY;
    if (!seen) { seen = true; lx = x; ly = y; el.classList.add('on'); document.documentElement.classList.add('has-cursor'); }
    over = !!e.target.closest?.('a, button, [role="button"]');
    dot.style.transform = `translate(${x}px, ${y}px)`;
  }, { passive: true });
  const hide = () => { seen = false; el.classList.remove('on'); document.documentElement.classList.remove('has-cursor'); };
  document.documentElement.addEventListener('pointerleave', hide);
  window.addEventListener('blur', hide);
  window.addEventListener('pointerdown', () => el.classList.add('down'), { passive: true });
  for (const k of ['pointerup', 'pointercancel']) window.addEventListener(k, () => el.classList.remove('down'), { passive: true });

  return {
    /** target: the scene itself has something clickable under the pointer */
    update(dt, target, instant) {
      const k = instant ? 1 : 1 - Math.exp(-dt * 26);
      lx += (x - lx) * k; ly += (y - ly) * k;
      lines.style.transform = `translate(${lx}px, ${ly}px)`;
      el.classList.toggle('open', over || target);
    },
  };
}
