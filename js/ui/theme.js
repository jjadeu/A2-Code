// Moon / Sun theme toggle. The whole site flips between near-black and
// near-white: DOM via CSS variables, the WebGL canvas via a CSS filter
// (invert: the drawing is pure black and white, so light mode is its negative).
export function initTheme(button) {
  let theme = 'dark';
  try { theme = localStorage.getItem('a2-theme') || 'dark'; } catch {}
  const apply = (t) => {
    document.documentElement.dataset.theme = t;
    button.setAttribute('aria-pressed', String(t === 'light'));
    button.setAttribute('aria-label', t === 'light' ? 'Switch to dark mode' : 'Switch to light mode');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = t === 'light' ? '#ffffff' : '#000000';
  };
  apply(theme);
  button.addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    apply(theme);
    try { localStorage.setItem('a2-theme', theme); } catch {}
  });
}
