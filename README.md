# A2-Code — Miniature Ecosystem

An interactive portfolio: one bonsai landscape (rock, tree, moss) built as a geometric sculpture.
Dots are the vertices of real polyhedra, thin lines are their edges (Three.js `Points` +
`LineSegments`). There is no surface shading: sharper folds draw stronger, silhouettes light up per
frame from any angle, and the far side is hidden. Every dot is a vertex; there are no loose
decorative strokes. The whole site is about 4,700 dots.

Rock, trunk, branches, foliage and moss are a **single 3D model**. Clicking the tree flies the camera
through the crown into a **second space** behind it: one branch, with foliage near, around and far
behind. The Moss section is the exception: the 3D view dissolves into a **flat 2D
drawing** with a snake game.

## Places

| Place | What it is | What happens there |
| --- | --- | --- |
| **Tree** (main) | Overview. Floats slowly; drag to look around; the dot under the pointer lights up together with the lines that meet in it. | Click a region (the whole object lights up, then the camera moves in), or scroll down. |
| **01 Stone: About me** | The faceted rocks on the left. | Floating keywords: hold one, drag to another, release. |
| **02 Canopy: My work** | Another space: one branch among masses of foliage. | Each mass on the branch is a project; a bird (hover for CONTACT). |
| **02.1 Individual works** | Close to the chosen mass. | Two-column works page. |
| **03 Moss: Experience** | Flat 2D canvas. | Snake: every apple opens a project image behind the game, from the spot it was eaten, for 10 s. |

Keys: `↑` `↓` `←` move between places, `Esc` goes back. In Moss the arrow keys (or WASD, swipe, on-screen pad) steer the snake; `Esc` stops the game, then leaves.
The moon / sun button (top right) switches the whole site between dark and light.

## Depth, light and motion

All of it is computed in the shaders from real 3D positions (`js/core/form.js`), so nothing is
rebuilt per frame:

- **Resting visibility** = structure (folds) x light (one imaginary key light) x presence (a slow
  field: some regions emerge, others stay sparse) x atmosphere (farther is smaller, dimmer, softer).
- **Hover** finds the one vertex under the pointer (`nodeUnder`); the shaders light that dot and the edges
  that share its number (`uHot`). Nothing is magnified or moved.
- **Click, wheel, keys and arrows** all answer the same way: a wave of light crosses the destination
  (`lightUp`, `LEAD`, `SPREAD` in `js/app.js`) while the camera walks up to it (`blendPose`). Going back
  is the same path in reverse.
- **Dragging** circles the subject (`orbit` in `js/app.js`), with inertia; after a quiet moment the view
  drifts back to the composition.
- **Motion** = slow float of the whole model (`update` in `ecosystem.js`) + a shared current + a tiny
  drift per vertex. Lines carry the phase of their end dots, so they always stay attached. Mouse
  parallax is done by the camera only; turning the model as well would cancel it.
- **Moss** answers the pointer the same way in 2D.
- Main dials: `uRest` (overall brightness), `uLine` (lines), `BEHIND` and `IN_FRONT` in `grove.js` (the canopy's layers), `LAYERS` in
  `background.js` (ambient particles). Reduced-motion settings are respected.

## Edit the content

All dummy content lives in `js/data/`:

- `projects.js`: works page sections; the first five are also masses on the canopy branch (images render as red `#FF0000` squares).
- `aboutData.js`: keywords, their positions, and which pairs connect (with popup text).
- `experienceData.js`: experience list and the works revealed by the snake. Set `image: 'images/file.jpg'` on a work to replace its red placeholder; size, layering and timing stay the same.
- `contactData.js`: phone, email, Instagram.

## Code map

```
js/app.js                 renderer, camera travel, hover/click, navigation, input
js/core/form.js           engine: vertices + edges, silhouette-aware shader, triangulation, hidden faces
js/core/shapes.js         reusable sculptures: rock, crown (foliage, mounds), limb, ground, ball
js/scenes/ecosystem.js    THE model, its composition, and every camera viewpoint (`poses`)
js/scenes/grove.js        the canopy space: branch, foliage layers, bird
js/scenes/background.js   free drifting particles at three depths, never connected
js/scenes/moss.js         the flat 2D board: moss line, snake, apple (Canvas 2D)
js/scenes/bird.js         the contact bird
js/ui/worm-game.js        snake rules and controls
js/ui/showcase.js         the large project image behind the game
js/ui/*.js                theme toggle, word connections, works page
```

No build step. Serve the folder with any static server, or GitHub Pages (main / root).
