// Two ways for words to arrive.
//   lines(el)        every word gets a mask; the words of one line rise together,
//                    the next line a moment later. CSS decides when (see "Copy
//                    that rises" in style.css).
//   type(el, text)   letter by letter, a small block running ahead. The full text
//                    is in the page from the start, so its width never jumps.
const all = new Set();

export function lines(el) {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), texts = [];
  while (walk.nextNode()) texts.push(walk.currentNode);
  for (const n of texts) {
    const out = document.createDocumentFragment();
    for (const part of n.data.split(/(\s+)/)) {
      if (!part.trim()) { if (part) out.append(' '); continue; }
      const mask = document.createElement('span'), word = document.createElement('span');
      mask.className = 'w'; word.textContent = part; mask.append(word); out.append(mask);
    }
    n.replaceWith(out);
  }
  all.add(el); number(el);
  return el;
}
function number(el) {
  let top = null, i = -1;
  for (const w of el.querySelectorAll('.w')) {
    const y = w.getBoundingClientRect().top;
    if (top === null || Math.abs(y - top) > 4) { top = y; i++; }
    w.style.setProperty('--i', i);
  }
}
const renumber = () => all.forEach(number);
window.addEventListener('resize', renumber);
document.fonts?.ready.then(renumber);

const running = new WeakMap();
export function type(el, text, instant = false) {
  clearInterval(running.get(el));
  el.textContent = text; el.classList.remove('typing');
  if (instant || !text) return;
  const on = document.createElement('span'), off = document.createElement('span');
  off.className = 'off'; el.replaceChildren(on, off); el.classList.add('typing');
  const t0 = performance.now();
  const step = () => {
    const n = Math.min(text.length, Math.floor((performance.now() - t0) / 26));
    on.textContent = text.slice(0, n); off.textContent = text.slice(n);
    if (n === text.length) { clearInterval(running.get(el)); el.classList.remove('typing'); }
  };
  step(); running.set(el, setInterval(step, 26));
}
