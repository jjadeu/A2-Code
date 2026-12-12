// STONE — About me (dummy content).
//
// keywords: the floating words. `pos` is optional: [x, y, z] inside the stone
//           landscape (x: -7..7 left/right, y: 2..8 height, z: -3..4 depth).
// combos:   which two words connect, and what the popup says. Order of a/b
//           does not matter. Any pair not listed here is "invalid".
export const about = {
  label: 'About me',
  intro: 'Placeholder Name is a designer who works slowly and looks closely. This text is dummy copy, replace it with a short introduction.',
  hint: 'Hold a word, drag it to another word, release.',

  keywords: [
    { word: 'MUSIC', pos: [-4.6, 6.2, 1.2] },
    { word: 'ART', pos: [-0.8, 7.1, 0.4] },
    { word: 'CULTURE', pos: [3.0, 6.8, 0.8] },
    { word: 'BOOKS', pos: [4.8, 4.9, 1.6] },
    { word: 'DESIGN', pos: [-4.8, 3.6, 2.6] },
    { word: 'PHILOSOPHY', pos: [1.3, 5.2, 2.6] },
    { word: 'OBSERVATION', pos: [-2.0, 4.4, 3.4] },
    { word: 'PHOTOGRAPHY', pos: [3.4, 3.0, 3.4] },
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
