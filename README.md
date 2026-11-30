# A2-Code

An interactive 3D network tree: a tree built from glowing nodes and thin lines, rendered with Three.js (WebGL).

- **Drag** to rotate (with inertia)
- **Scroll up** to fly into a branch junction, **scroll down** to return (two fixed zoom states)
- Touch: drag to rotate, pinch out / in or double-tap to switch zoom state
- Keyboard: ↑ / ↓ to zoom, ← / → to spin

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page shell, UI overlay, import map for Three.js |
| `css/style.css` | Monochrome styling and responsive layout |
| `js/tree.js` | Procedural tree generator (nodes, edges, focus point) |
| `js/main.js` | Scene, shaders, rotation, two-state zoom, render loop |
| `.nojekyll` | Tells GitHub Pages to serve files as-is |

No build step. Serve the folder with any static server, or publish with GitHub Pages
(Settings → Pages → Deploy from branch → `main` / root).
