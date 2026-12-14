// MOSS — Experience (dummy content).
// roles: shown as a small list in the moss section.
// works: each apple the snake eats shows the next one, large, behind the game for
//        10 seconds (cycles). `image` is the picture to show, e.g.
//        'images/poster.jpg' (square works best). Without it, a solid red
//        placeholder of exactly the same size and timing is used.
export const experience = {
  label: 'Experience',
  hint: 'Press an arrow key, or click anywhere, to play.',
  hintTouch: 'Swipe, or tap anywhere, to play.',
  roles: [
    { period: '2025 — now', title: 'Designer', org: 'Placeholder Studio' },
    { period: '2023 — 2025', title: 'Junior designer', org: 'Example Agency' },
    { period: '2022', title: 'Intern', org: 'Sample Collective' },
    { period: '2019 — 2023', title: 'BA Design', org: 'Placeholder University' },
  ],
  works: [
    { image: null, title: 'Work 01 — Placeholder', desc: 'Short description of a portfolio piece. Replace with real copy.' },
    { image: null, title: 'Work 02 — Placeholder', desc: 'A poster series about slow growth and small ecosystems.' },
    { image: null, title: 'Work 03 — Placeholder', desc: 'Identity system for a fictional botanical garden.' },
    { image: null, title: 'Work 04 — Placeholder', desc: 'Interactive installation built from light and paper.' },
    { image: null, title: 'Work 05 — Placeholder', desc: 'Editorial design for an imaginary quarterly magazine.' },
    { image: null, title: 'Work 06 — Placeholder', desc: 'Photography book printed in a small edition.' },
  ],
};
