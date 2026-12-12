# A2-Code — Miniature Ecosystem

An interactive portfolio: one bonsai landscape (rock, tree, moss) reconstructed from sparse
white points in a black void (Three.js `Points` + a few hair-thin `LineSegments`).

Rock, trunk, branches, foliage and moss are a **single 3D model**. Sections are not separate
scenes: navigating only moves the camera to another region of the same object.

## Places

| Place | Region of the model | What happens there |
| --- | --- | --- |
| **Tree** (main) | Overview. Leans toward the pointer; hover lights up stone / canopy / moss. | Click a region, or scroll down. |
| **01 Stone: About me** | The rock masses on the left. | Floating keywords: hold one, drag to another, release. |
| **02 Canopy: My work** | Foliage and branches. | Eight project leaves, the orchid, a ladybug, a bird (hover for CONTACT). |
| **02.1 Orchid: Individual works** | Close-up of the orchid on the trunk. | Two-column works page. |
| **03 Moss: Experience** | The moss clearing at the foot of the tree. | Click the worm to play; each apple reveals a work card for 10 s. |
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
js/app.js                 renderer, camera travel, hover/click, navigation, input
js/core/cloud.js          monochrome point/line shader, builder, invisible occluder shells
js/core/shapes.js         samplers (Poisson-spaced): rock, limb, foliage, moss, leaf, orchid
js/scenes/ecosystem.js    THE model, its composition, and every camera viewpoint (`poses`)
js/scenes/background.js   dim dust and constellation behind the model
js/scenes/moss.js         worm, apples, burst (the game world inside the clearing)
js/scenes/bird.js         the contact bird
js/ui/*.js                theme toggle, word connections, worm game, orchid page
```

No build step. Serve the folder with any static server, or GitHub Pages (main / root).
