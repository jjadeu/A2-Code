// WorksPage — two-column individual-works page. Left: sticky list of
// projects with an active state. Right: scrollable sections, one per project.
// Built entirely from data/projects.js (ProjectCard = one <section>).
import { lines } from './text.js';

export function createWorksPage({ root, projects }) {
  const list = root.querySelector('.op-list');
  const content = root.querySelector('.op-content');

  for (const [i, p] of projects.entries()) {
    const li = document.createElement('li');
    li.innerHTML = `<button type="button" data-id="${p.id}"><span class="mono">${String(i + 1).padStart(2, '0')}</span><span class="t"></span></button>`;
    li.querySelector('.t').textContent = p.title;
    list.appendChild(li);

    const s = document.createElement('section');
    s.className = 'op-project';
    s.id = `work-${p.id}`;
    s.dataset.id = p.id;
    const meta = [
      ['Year', p.year], ['Role', p.role], ['Client', p.client], ['Tags', (p.tags || []).join(', ')],
    ].filter(([, v]) => v);
    s.innerHTML = `
      <header>
        <p class="mono">${String(i + 1).padStart(2, '0')} / ${String(projects.length).padStart(2, '0')}</p>
        <h2></h2>
        <p class="summary"></p>
      </header>
      <dl class="meta">${meta.map(() => '<div><dt></dt><dd></dd></div>').join('')}</dl>
      <div class="imgs">${Array.from({ length: p.images || 1 }, () => '<div class="ph" role="img" aria-label="Image placeholder"></div>').join('')}</div>
      <div class="body"></div>`;
    s.querySelector('h2').textContent = p.title;
    s.querySelector('.summary').textContent = p.summary || '';
    s.querySelectorAll('.meta > div').forEach((d, k) => { d.querySelector('dt').textContent = meta[k][0]; d.querySelector('dd').textContent = meta[k][1]; });
    const body = s.querySelector('.body');
    for (const para of p.body || []) { const el = document.createElement('p'); el.textContent = para; body.appendChild(el); }
    content.appendChild(s);
    lines(s.querySelector('h2')); lines(s.querySelector('.summary')); lines(body);
  }

  const buttons = [...list.querySelectorAll('button')];
  const sections = [...content.querySelectorAll('.op-project')];
  const setActive = (id) => buttons.forEach((b) => b.classList.toggle('active', b.dataset.id === id));
  setActive(projects[0]?.id);

  const scrollTo = (id, smooth = true) => {
    const s = sections.find((x) => x.dataset.id === id);
    if (!s) return;
    content.scrollTo({ top: s.offsetTop - 8, behavior: smooth ? 'smooth' : 'auto' });
    setActive(id);
  };
  buttons.forEach((b) => b.addEventListener('click', () => scrollTo(b.dataset.id)));

  // each project arrives once, when it is first scrolled into view
  const arrive = new IntersectionObserver((list) => { for (const x of list) if (x.isIntersecting) { x.target.classList.add('in'); arrive.unobserve(x.target); } }, { root: content, rootMargin: '0px 0px -12% 0px' });
  content.querySelectorAll('.op-project header, .op-project .meta, .op-project .ph, .op-project .body').forEach((el) => arrive.observe(el));

  // active item follows natural scrolling
  content.addEventListener('scroll', () => {
    const mid = content.scrollTop + content.clientHeight * 0.35;
    let cur = sections[0];
    for (const s of sections) if (s.offsetTop <= mid) cur = s;
    if (content.scrollTop + content.clientHeight >= content.scrollHeight - 4) cur = sections[sections.length - 1];
    setActive(cur.dataset.id);
  }, { passive: true });

  return { open(id) { scrollTo(id || projects[0].id, false); } };
}
