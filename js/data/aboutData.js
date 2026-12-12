// STONE — About me (dummy content).
//
// keywords: the floating words. `pos` is optional: [x, y, z] inside the stone
//           close-up (x: -7..1 left/right, y: 1.5..5.6 height, z: 1.5..2.5 depth).
// combos:   which two words connect, and what the popup says. Order of a/b
//           does not matter. Any pair not listed here is "invalid".
export const about = {
  label: 'About me',
  intro: 'Placeholder Name is a designer who works slowly and looks closely. This text is dummy copy, replace it with a short introduction.',
  hint: 'Hold a word, drag it to another word, release.',

  keywords: [
    { word: 'MUSIC', pos: [-6.0, 5.35, 1.6] },
    { word: 'ART', pos: [-3.9, 5.5, 1.7] },
    { word: 'CULTURE', pos: [-0.8, 4.6, 1.4] },
    { word: 'BOOKS', pos: [0.1, 3.5, 1.6] },
    { word: 'DESIGN', pos: [-5.9, 3.35, 2.0] },
    { word: 'PHILOSOPHY', pos: [-2.3, 3.9, 2.1] },
    { word: 'OBSERVATION', pos: [-3.9, 2.55, 2.3] },
    { word: 'PHOTOGRAPHY', pos: [-0.9, 2.2, 2.2] },
  ],

  combos: [
    { a: 'MUSIC', b: 'ART', title: 'Music + Art', text: 'I love listening to music while working. Who doesn’t?' },
    { a: 'BOOKS', b: 'CULTURE', title: 'Books + Culture', text: 'I find inspiration in the way stories reflect the society and the time they were created in.' },
    { a: 'DESIGN', b: 'PHILOSOPHY', title: 'Design + Philosophy', text: 'Every design decision is a small argument about how people should live. I try to make mine gentle.' },
    { a: 'OBSERVATION', b: 'PHOTOGRAPHY', title: 'Observation + Photography', text: 'A camera is an excuse to stand still long enough to really notice something.' },
    { a: 'ART', b: 'CULTURE', title: 'Art + Culture', text: 'I collect exhibition leaflets from every city I visit. Placeholder sentence.' },
    { a: 'MUSIC', b: 'OBSERVATION', title: 'Music + Observation', text: 'Some days I listen to one album on repeat and only notice the quiet parts. Placeholder sentence.' },
  ],
};
