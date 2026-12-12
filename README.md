# A2-Code — Miniature Ecosystem

An interactive portfolio: a bonsai landscape reconstructed entirely from points of light
(Three.js `Points` + thin `LineSegments`, custom shaders, no meshes are ever drawn).

## Places

| Place | What it is | How you get there |
| --- | --- | --- |
| **Tree** (main) | Bonsai on slate slabs with a moss mound. Tilts toward the pointer. Hover stone / canopy / moss to light them. | Start screen. `A2 — Code` mark or `←` returns here. |
| **01 Stone — About me** | Karst spires, slate path, moss cushions. Floating keywords: hold one, drag to another, release. | Scroll down on the tree, or click the stone. |
| **02 Canopy — My work** | Mossy branch, glowing project leaves, ladybug, orchid, a distant bird (hover → CONTACT). | Click the canopy, or `↑` from Stone. |
| **02.1 Orchid — Individual works** | Two-column works page over swaying dot orchids. | Click the orchid or a glowing leaf in the canopy. |
| **03 Moss — Experience** | Moss field and a worm. Click the worm to play; each apple reveals a work card for 10 s. | Click the moss, or `↓` from Stone. |

Keys: `↑` `↓` `←` move between places, `Esc` goes back, arrow keys steer the worm.
The moon / sun button (top right) switches the whole site between dark and light.

## Edit the content

All dummy content lives in `js/data/`:

- `projects.js`: works for the Orchid page and the canopy leaves (images render as red `#FF0000` squares).
- `aboutData.js`: keywords, their positions, and which pairs connect (with popup text).
- `experienceData.js`: experience list and the works revealed by the worm game.
- `contactData.js`: phone, email, Instagram.

## Code map

```
js/app.js            renderer, camera travel between places, hover/click, navigation, input
js/core/cloud.js     point/line shader + builder (per-object highlight, sway, depth fog)
js/core/shapes.js    point samplers: rock, tube (branch), pad (foliage), moss, leaf, orchid...
js/scenes/*.js       main-tree, stone, canopy, moss, orchid, bird
js/ui/*.js           theme toggle, word connections, worm game, orchid page
```

No build step. Serve the folder with any static server, or GitHub Pages (main / root).
