// THE model. One miniature landscape (rock, bonsai, moss) in one coordinate
// system. Every section of the site is a camera position in front of this
// single object; nothing here is ever swapped out.
//
// The composition is traced from the bonsai reference. Coordinates below are
// reference pixels (x → right, y → down) plus a depth; X()/Y() turn them into
// world units, so the silhouette can be compared with the photograph.
import * as THREE from 'three';
import { Form, Shell, makeMaterials, proxy, SPHERE } from '../core/form.js';
import { rock, ball, mossGround, mossCushion, limb, twig, foliage, blade, orchidFlower } from '../core/shapes.js';
import { makeRand, fbm, smoothstep, clamp } from '../core/rand.js';
import { makeBird } from './bird.js';
import { projects } from '../data/projects.js';

const X = (px) => (px - 400) * 0.0125;
const Y = (py) => (750 - py) * 0.01;
const V = (p) => [X(p[0]), Y(p[1]), p[2] || 0];
const path = (list) => list.map(([px, py, z, rad]) => [X(px), Y(py), z, rad]);

export const OID = { STONE: 1, CANOPY: 2, MOSS: 3, TRUNK: 4, BIRD: 5, LADY: 8, ORCHID: 9, GROUND: 11, LEAF0: 20 };

export function createEcosystem() {
  const mats = makeMaterials();
  const r = makeRand(20261213);
  const c = new Form();
  const shells = { stone: new Shell(), wood: new Shell(), canopy: new Shell(), moss: new Shell(), small: new Shell() };

  // =========================================================================
  // ROCK: overlapping slate masses filling the whole left side
  // =========================================================================
  const stone = (poly, o) => rock(c, shells.stone, r, { poly: poly.map(([a, b]) => [X(a), Y(b)]), oid: OID.STONE, ...o, gap: (o.gap || 1) * 0.44 });
  // far left, behind
  stone([[-560, 790], [-548, 470], [-510, 330], [-462, 262], [-408, 236], [-362, 300], [-322, 372], [-290, 520], [-276, 790]], { z: -1.9, depth: 0.7, bevel: 0.6, seed: 21, gap: 1.2 });
  stone([[-520, 800], [-505, 640], [-452, 560], [-384, 528], [-318, 566], [-282, 660], [-266, 800]], { z: 0.1, depth: 0.7, bevel: 0.6, seed: 23, gap: 1.15, rough: 0.13 });
  stone([[-330, 790], [-322, 420], [-285, 300], [-262, 175], [-205, 112], [-150, 128], [-112, 210], [-70, 300], [-52, 790]], { z: -1.5, depth: 0.7, bevel: 0.6, seed: 3, gap: 1.12 });
  stone([[-120, 790], [-112, 430], [-78, 300], [-48, 205], [-8, 178], [28, 222], [52, 330], [70, 790]], { z: -1.05, depth: 0.6, bevel: 0.45, seed: 5, gap: 1.05 });
  // the tall slab behind the crown
  stone([[46, 790], [40, 232], [52, 160], [45, 90], [60, 50], [126, 34], [199, 16], [205, 96], [208, 236], [250, 285], [254, 450], [262, 790]], { z: -0.75, depth: 0.5, bevel: 0.3, seed: 1, rough: 0.07 });
  // left shoulder
  stone([[-250, 790], [-240, 590], [-196, 505], [-142, 452], [-96, 398], [-52, 420], [-18, 486], [24, 560], [52, 790]], { z: 0.1, depth: 0.85, bevel: 0.7, seed: 8, rough: 0.13 });
  // the great front rock with its pointed crest
  stone([[4, 790], [44, 690], [15, 582], [20, 525], [46, 505], [42, 442], [62, 414], [100, 412], [118, 378], [150, 392], [178, 428], [206, 486], [242, 566], [292, 645], [346, 702], [396, 790]], { z: 0.62, depth: 0.85, bevel: 0.75, seed: 2, rough: 0.09 });
  // low boulders at the foot
  stone([[-150, 800], [-132, 672], [-84, 622], [-22, 606], [38, 640], [82, 704], [112, 800]], { z: 1.35, depth: 0.7, bevel: 0.7, seed: 11, rough: 0.13 });
  stone([[-330, 800], [-318, 690], [-262, 622], [-198, 634], [-160, 700], [-140, 800]], { z: 1.0, depth: 0.6, bevel: 0.6, seed: 13, rough: 0.13 });
  stone([[468, 790], [476, 738], [502, 716], [540, 722], [562, 752], [570, 790]], { z: 0.1, depth: 0.4, bevel: 0.3, seed: 17, rough: 0.12 });

  // =========================================================================
  // MOSS: the boulder the tree stands on, and the ground around everything
  // =========================================================================
  rock(c, shells.moss, r, {
    poly: [[188, 800], [194, 520], [206, 462], [236, 446], [300, 456], [350, 474], [388, 508], [406, 566], [400, 636], [396, 690], [428, 735], [470, 800]].map(([a, b]) => [X(a), Y(b)]),
    z: -0.2, depth: 0.95, bevel: 1, seed: 4, gap: 0.4, round: 1, str: 1, oid: OID.MOSS,
  });
  const ground = (x, z) => 0.03 + 0.55 * fbm(x * 0.42, z * 0.42, 5.1, 3) * smoothstep(-0.2, 2.6, Math.hypot((x - 2.4) * 0.5, z - 2)) + smoothstep(0.6, -4.2, z) * 0.85;
  const floor = mossGround(c, shells.moss, r, {
    x0: -9, x1: 11, z0: -4.4, z1: 5, height: ground, oid: OID.GROUND,
    fade: (x, z) => smoothstep(11, 6.5, x) * smoothstep(-9.2, -7, x) * (z > 0 ? smoothstep(5.2, 2.4, z) : smoothstep(-4.6, -2, z)),
  });
  // moss cushions gather against the boulder and the rocks, so stone, tree and
  // ground are one continuous mass
  for (let i = 0, n = 0; n < 34 && i < 900; i++) {
    const x = r.range(-2.6, 8.2), z = r.range(-1.8, 3.6), s = r.range(0.28, 0.66) * (z > 2.6 ? 0.7 : 1);
    if (r() > 1.1 - Math.hypot((x - 1.8) / 6.4, (z - 0.6) / 3.6)) continue;
    mossCushion(c, shells.moss, r, { c: [x, floor.at(x, z) - 0.04, z], rad: [s, s * r.range(0.6, 0.9), s * r.range(0.8, 1.1)], oid: OID.MOSS });
    n++;
  }
  // silvery creeping cushions that spill off the boulder, down to the ground
  for (const [px, py, z, rx, ry] of [[418, 668, 0.35, 16, 14], [436, 690, 0.5, 20, 16], [424, 716, 0.6, 22, 16], [462, 712, 0.4, 20, 15], [486, 736, 0.45, 20, 12], [452, 738, 0.7, 24, 14], [520, 742, 0.6, 18, 10], [412, 640, 0.25, 12, 12], [398, 742, 0.95, 24, 14]]) {
    foliage(c, shells.moss, r, { c: V([px, py, z]), rad: [rx * 0.0125, ry * 0.0105, rx * 0.011], oid: OID.MOSS });
  }

  // =========================================================================
  // WOOD: twisted multi-strand trunk, roots, three orders of branches
  // =========================================================================
  const skeleton = []; // points the twigs can grow from: [x, y, z]
  const wood = (list, o = {}) => {
    const L = limb(c, shells.wood, r, path(list), { oid: OID.TRUNK, ...o });
    if (!o.dead) for (let i = 0; i < L.C.length; i += 2) skeleton.push(L.C[i].toArray());
    return L;
  };
  // trunk: three strands that wind around each other
  wood([[252, 486, 0.3, 0.34], [256, 440, 0.35, 0.36], [276, 396, 0.4, 0.31], [300, 352, 0.32, 0.27], [342, 318, 0.2, 0.25], [366, 282, 0.08, 0.21], [346, 246, 0, 0.18], [322, 214, 0.05, 0.14], [336, 178, 0.05, 0.1], [352, 140, 0, 0.05]], { lobes: 3, twist: 3.4, wander: 0.9 });
  wood([[318, 470, 0.3, 0.2], [282, 428, 0.12, 0.22], [258, 384, 0.18, 0.19], [288, 346, 0.5, 0.18], [326, 332, 0.5, 0.16], [352, 298, 0.42, 0.14], [388, 272, 0.3, 0.11], [408, 238, 0.2, 0.08], [432, 190, 0.1, 0.055], [436, 142, 0.05, 0.03]], { lobes: 2, twist: 5, wander: 1 });
  wood([[222, 470, 0.4, 0.17], [246, 420, 0.62, 0.17], [282, 388, 0.66, 0.15], [312, 352, 0.05, 0.13], [332, 300, -0.12, 0.11], [308, 264, -0.05, 0.085], [268, 234, 0.1, 0.06], [226, 214, 0.2, 0.035]], { lobes: 2, twist: 6, wander: 1 });
  // roots gripping the boulder and the rock beside it
  for (const root of [
    [[248, 456, 0.55, 0.15], [222, 474, 0.78, 0.1], [204, 506, 0.92, 0.06], [196, 548, 0.98, 0.025]],
    [[266, 462, 0.6, 0.14], [272, 496, 0.78, 0.09], [258, 536, 0.86, 0.06], [266, 580, 0.9, 0.02]],
    [[304, 458, 0.5, 0.13], [332, 486, 0.68, 0.08], [342, 524, 0.78, 0.05], [362, 560, 0.76, 0.02]],
    [[320, 452, 0.36, 0.1], [360, 476, 0.45, 0.06], [384, 504, 0.42, 0.02]],
  ]) wood(root, { wander: 0.8, twist: 5 });
  // the cascade: a long limb that changes direction all the way to the right
  wood([[226, 430, 0.5, 0.15], [264, 440, 0.6, 0.2], [312, 440, 0.55, 0.2], [352, 424, 0.48, 0.18], [384, 428, 0.4, 0.17], [396, 462, 0.4, 0.155], [432, 475, 0.38, 0.14], [470, 478, 0.32, 0.125], [506, 494, 0.28, 0.1], [542, 511, 0.28, 0.08], [586, 488, 0.2, 0.06], [632, 485, 0.14, 0.05], [692, 500, 0.12, 0.042], [750, 532, 0.06, 0.036], [802, 580, 0.04, 0.032], [862, 612, 0.04, 0.026], [922, 632, 0, 0.016]], { lobes: 2, twist: 3.6, wander: 0.9 });
  for (const b of [
    [[556, 506, 0.28, 0.06], [616, 520, 0.36, 0.05], [646, 562, 0.4, 0.042], [692, 590, 0.4, 0.036], [742, 602, 0.32, 0.03], [772, 628, 0.28, 0.024], [756, 656, 0.26, 0.014]],
    [[690, 502, 0.14, 0.04], [736, 548, 0.24, 0.034], [792, 572, 0.26, 0.028], [834, 604, 0.22, 0.016]],
    [[646, 562, 0.4, 0.036], [664, 598, 0.36, 0.026], [640, 618, 0.34, 0.014]],
    [[632, 486, 0.14, 0.036], [676, 474, 0.02, 0.026], [726, 482, -0.08, 0.016]],
    [[750, 532, 0.06, 0.03], [790, 518, -0.06, 0.024], [836, 530, -0.1, 0.014]],
    [[802, 580, 0.04, 0.026], [846, 568, 0.12, 0.02], [888, 580, 0.1, 0.012]],
    [[396, 462, 0.4, 0.09], [420, 500, 0.5, 0.06], [446, 512, 0.5, 0.025]],
    // crown: secondary limbs
    [[326, 252, 0.05, 0.09], [272, 236, 0.15, 0.07], [216, 250, 0.2, 0.055], [170, 276, 0.25, 0.045], [110, 270, 0.25, 0.034], [68, 260, 0.25, 0.018]],
    [[218, 250, 0.2, 0.045], [182, 284, 0.35, 0.034], [130, 293, 0.4, 0.018]],
    [[326, 216, 0.05, 0.08], [286, 186, 0.1, 0.06], [240, 166, 0.05, 0.045], [198, 190, 0.1, 0.024]],
    [[350, 142, 0, 0.05], [390, 116, 0.05, 0.036], [432, 108, 0, 0.018]],
    [[336, 180, 0.05, 0.06], [300, 146, 0, 0.042], [274, 124, -0.05, 0.02]],
    [[406, 240, 0.2, 0.07], [450, 216, 0.25, 0.055], [500, 192, 0.15, 0.038], [542, 180, 0.05, 0.02]],
    [[388, 274, 0.3, 0.085], [442, 256, 0.34, 0.066], [500, 264, 0.3, 0.05], [556, 260, 0.2, 0.036], [604, 264, 0.1, 0.018]],
    [[442, 257, 0.34, 0.055], [482, 286, 0.36, 0.044], [536, 311, 0.28, 0.034], [572, 326, 0.2, 0.026], [602, 342, 0.15, 0.015]],
    [[346, 246, 0.1, 0.08], [330, 226, 0.5, 0.06], [300, 214, 0.75, 0.042], [262, 220, 0.85, 0.02]],
    [[352, 240, 0, 0.08], [384, 206, 0.5, 0.055], [420, 196, 0.75, 0.035], [456, 214, 0.85, 0.018]],
    [[352, 240, -0.1, 0.07], [390, 200, -0.6, 0.045], [430, 160, -0.8, 0.02]],
  ]) wood(b, { wander: 1.1, twist: 4 });
  const ladyLimb = wood([[368, 290, 0.42, 0.11], [402, 294, 0.52, 0.1], [418, 326, 0.58, 0.09], [446, 350, 0.58, 0.08], [480, 365, 0.52, 0.06]], { wander: 0.7 });

  // deadwood (jin): bleached, crooked, the brightest strokes in the model
  for (const j of [
    [[250, 412, 0.66, 0.05], [218, 386, 0.8, 0.045], [192, 364, 0.84, 0.038], [162, 367, 0.84, 0.018]],
    [[202, 372, 0.84, 0.03], [186, 354, 0.9, 0.014]],
    [[312, 314, 0.6, 0.05], [286, 296, 0.68, 0.045], [254, 292, 0.7, 0.036], [220, 283, 0.7, 0.016]],
    [[288, 297, 0.68, 0.034], [282, 270, 0.72, 0.026], [260, 266, 0.74, 0.012]],
    [[326, 284, 0.4, 0.04], [304, 262, 0.55, 0.034], [326, 250, 0.6, 0.03], [356, 268, 0.58, 0.014]],
    [[404, 296, 0.68, 0.045], [410, 326, 0.74, 0.042], [396, 354, 0.74, 0.036], [354, 362, 0.72, 0.028], [344, 346, 0.7, 0.012]],
    [[384, 426, 0.6, 0.045], [392, 400, 0.66, 0.036], [426, 410, 0.66, 0.016]],
    [[396, 403, 0.66, 0.028], [414, 391, 0.68, 0.012]],
    [[524, 502, 0.36, 0.036], [512, 478, 0.4, 0.03], [530, 462, 0.43, 0.022], [541, 440, 0.42, 0.01]],
    [[514, 480, 0.4, 0.026], [496, 466, 0.44, 0.02], [488, 452, 0.46, 0.01]],
    [[486, 486, 0.4, 0.034], [482, 506, 0.46, 0.024], [496, 524, 0.48, 0.01]],
    [[548, 512, 0.34, 0.03], [556, 536, 0.44, 0.024], [546, 556, 0.46, 0.018], [552, 576, 0.46, 0.008]],
    [[600, 505, 0.3, 0.026], [588, 478, 0.34, 0.012]],
    [[536, 182, 0.1, 0.034], [584, 192, 0.16, 0.028], [612, 186, 0.18, 0.022], [648, 197, 0.18, 0.01]],
    [[300, 440, 0.82, 0.035], [326, 452, 0.84, 0.03], [352, 462, 0.76, 0.012]],
  ]) wood(j, { dead: true, wander: 1.3 });

  // =========================================================================
  // FOLIAGE: ~55 separate pruned clusters, each carried by its own twigs
  // =========================================================================
  const clusters = [ // [px, py, depth, half-width px, half-height px]
    // left arm of the crown
    [40, 292, 0.3, 24, 17], [78, 284, 0.36, 26, 19], [64, 240, 0.2, 26, 21], [104, 226, 0.1, 30, 23], [118, 300, 0.42, 24, 16], [152, 288, 0.42, 28, 19], [148, 246, 0.15, 24, 18], [176, 198, 0.1, 34, 24], [212, 162, 0, 36, 25], [208, 214, 0.5, 27, 19], [186, 246, 0.35, 22, 16], [240, 246, 0.62, 28, 20], [256, 200, 0.45, 32, 23],
    // top
    [274, 128, -0.1, 28, 21], [282, 164, 0.32, 33, 23], [330, 108, -0.1, 30, 20], [326, 148, 0.42, 34, 23], [334, 196, 0.72, 35, 22], [378, 128, 0.2, 32, 23], [386, 172, 0.6, 34, 23], [430, 108, 0, 31, 21], [436, 154, 0.42, 32, 22], [392, 218, 0.9, 27, 17], [438, 204, 0.64, 32, 21], [396, 252, 0.6, 24, 17], [300, 236, 0.85, 26, 17], [462, 128, -0.2, 22, 17],
    // right arm
    [482, 180, 0.12, 28, 20], [490, 222, 0.5, 35, 21], [528, 170, 0.02, 24, 21], [530, 236, 0.22, 33, 19], [574, 256, 0.12, 31, 19], [610, 268, 0.04, 20, 16], [454, 288, 0.5, 25, 16], [492, 292, 0.32, 29, 17], [534, 314, 0.24, 28, 19], [568, 322, 0.2, 14, 11], [606, 344, 0.14, 29, 24],
    // cascade
    [506, 532, 0.36, 18, 16], [536, 530, 0.32, 24, 20], [586, 532, 0.24, 25, 19], [592, 494, 0.12, 15, 12], [640, 514, 0.24, 28, 19], [676, 532, 0.34, 29, 19], [658, 484, 0, 21, 12], [720, 488, 0.02, 30, 19], [726, 528, 0.32, 25, 18], [776, 494, 0.12, 31, 18], [782, 538, 0.32, 27, 18], [828, 508, -0.1, 18, 13], [832, 552, 0.22, 30, 19], [872, 562, 0.02, 29, 20], [872, 606, 0.3, 31, 19], [908, 588, 0.02, 24, 18], [946, 630, 0.02, 24, 17], [910, 650, 0.2, 24, 17], [860, 656, 0.3, 28, 15], [812, 640, 0.22, 32, 18], [776, 658, 0.12, 20, 13], [692, 618, 0.34, 32, 19], [644, 626, 0.22, 30, 19], [716, 640, 0.26, 18, 12],
  ];
  for (const [px, py, z, rx, ry] of clusters) {
    const p = V([px, py, z]), rad = [rx * 0.0132, ry * 0.0105, rx * 0.0115];
    // attach to the closest wood, preferring wood that is lower than the cluster
    let best = null, bd = 1e9;
    for (const s of skeleton) {
      const d = Math.hypot(s[0] - p[0], (s[1] - p[1]) * 1.1, (s[2] - p[2]) * 0.8) + Math.max(0, s[1] - p[1]) * 1.4;
      if (d < bd) { bd = d; best = s; }
    }
    const dx = p[0] - best[0], dy = p[1] - best[1], dz = p[2] - best[2], dl = Math.hypot(dx, dy, dz) || 1;
    const grow = [dx / dl, Math.max(0, dy / dl), dz / dl];
    const root = [p[0], p[1] - rad[1] * 0.35, p[2]];
    const mid = [best[0] + dx * 0.5 + r.gauss() * 0.06, best[1] + dy * 0.35 - 0.04 + r.gauss() * 0.04, best[2] + dz * 0.5 + r.gauss() * 0.05];
    if (dl > 0.25) limb(c, shells.wood, r, [[...best, 0.032], [...mid, 0.024], [...root, 0.014]], { oid: OID.TRUNK, wander: 1.6 });
    foliage(c, shells.canopy, r, { c: p, rad, grow, oid: OID.CANOPY });
  }

  // =========================================================================
  // CANOPY details: project leaves, orchid, ladybug, bird
  // =========================================================================
  const projectLeaves = [];
  [
    { at: [150, 312, 0.75], from: [152, 292, 0.5], dir: [-0.55, -0.85, 0.25] },
    { at: [226, 128, 0.35], from: [216, 152, 0.2], dir: [-0.5, 0.85, 0.2] },
    { at: [350, 84, 0.3], from: [340, 106, 0.1], dir: [0.2, 1, 0.15] },
    { at: [486, 118, 0.25], from: [466, 134, 0], dir: [0.75, 0.7, 0.2] },
    { at: [566, 222, 0.5], from: [546, 232, 0.4], dir: [0.9, 0.35, 0.3] },
    { at: [636, 278, 0.3], from: [618, 272, 0.1], dir: [0.95, -0.2, 0.3] },
    { at: [520, 334, 0.6], from: [524, 318, 0.4], dir: [-0.25, -1, 0.25] },
    { at: [232, 268, 1.05], from: [240, 252, 0.85], dir: [-0.65, -0.7, 0.3] },
  ].forEach((s, i) => {
    const base = V(s.at), length = 0.44, d = new THREE.Vector3(...s.dir).normalize();
    twig(c, r, [V(s.from), base], { oid: OID.LEAF0 + i, loose: 0.3, vis: 0.62, sway: 0.005, tone: 0.7 });
    blade(c, shells.small, { base, dir: s.dir, nrm: [0.1, 0.25, 1], length, width: 0.115, rows: 4, oid: OID.LEAF0 + i, loose: 0.3, vis: 0.62, sway: 0.005 });
    const project = projects[i % projects.length];
    projectLeaves.push({
      meshes: [proxy(SPHERE, new THREE.Vector3(...base).addScaledVector(d, length * 0.5).toArray(), [0.23, 0.23, 0.23])],
      key: 'leaf', label: project.title, index: String((i % projects.length) + 1).padStart(2, '0'), oids: [OID.LEAF0 + i], project: project.id,
    });
  });

  // orchid rooted on the trunk, arching into the empty space under the crown
  const stemPts = [[352, 396, 0.62], [400, 386, 0.8], [462, 376, 0.86], [530, 388, 0.84], [584, 424, 0.8]].map(V);
  const stem = twig(c, r, stemPts, { oid: OID.ORCHID, loose: 0.3, vis: 0.5, tone: 0.85, sway: 0.006 });
  [[0.5, 0.24], [0.68, 0.225], [0.84, 0.2]].forEach(([t, s], i) => {
    const p = stem.getPointAt(t), fc = [p.x + 0.02, p.y - 0.17 - i * 0.015, p.z + 0.12];
    twig(c, r, [p.toArray(), fc], { oid: OID.ORCHID, loose: 0.3, vis: 0.5, tone: 0.7, sway: 0.006 });
    orchidFlower(c, shells.small, r, { c: fc, facing: [-0.18 + i * 0.1, 0.02, 1], up: [0.1 - i * 0.08, 1, 0], s, oid: OID.ORCHID, loose: 0.3, vis: 0.5 });
  });
  [0.93, 0.985].forEach((t, i) => {
    const p = stem.getPointAt(t);
    ball(c, null, r, { c: [p.x, p.y - 0.06, p.z + 0.03], rad: [0.045 - i * 0.01, 0.06 - i * 0.012, 0.045 - i * 0.01], n: 8, rough: 0, oid: OID.ORCHID, loose: 0.3, vis: 0.5, sway: 0.008 });
  });
  for (const d of [[-0.5, -0.5, 0.7], [0.3, -0.75, 0.7], [0.75, 0.25, 0.5]]) {
    blade(c, shells.small, { base: stemPts[0], dir: d, nrm: [0.1, 0.8, 0.8], length: 0.42, width: 0.09, rows: 4, curl: 0.35, oid: OID.ORCHID, loose: 0.3, vis: 0.5, sway: 0.002 });
  }
  const flower = stem.getPointAt(0.68);

  // ---- assemble: one model, one pivot ------------------------------------
  const group = new THREE.Group();
  const pivot = new THREE.Group(); // everything tilts together around the trunk base
  pivot.position.set(0, 3, 0);
  const model = new THREE.Group();
  model.position.set(0, -3, 0);
  pivot.add(model); group.add(pivot);
  model.add(c.build(mats));
  const mesh = {};
  for (const [k, s] of Object.entries(shells)) { mesh[k] = s.mesh(mats); model.add(mesh[k]); }

  // ladybug ---------------------------------------------------------------
  const lb = new Form(), lr = makeRand(5), lo = { oid: OID.LADY, str: 1.2, size: 0.7, loose: 0.1, vis: 0.8 }, lshell = new Shell();
  ball(lb, lshell, lr, { ...lo, c: [0, 0, 0], rad: [0.1, 0.075, 0.08], n: 14, under: 0.15, rough: 0, turn: 0 });
  ball(lb, null, lr, { ...lo, c: [0.1, 0.015, 0], rad: [0.032, 0.03, 0.036], n: 6, rough: 0 });
  for (const s of [-1, 1]) {
    for (const x of [-0.045, 0, 0.045]) lb.edge([x, 0, s * 0.07], [x + 0.015, -0.03, s * 0.115], 0.9, lo);
    lb.chain([[0.12, 0.03, s * 0.012], [0.165, 0.06, s * 0.035]], 0.6, lo);
  }
  const ladybug = lb.build(mats);
  ladybug.add(lshell.mesh(mats));
  model.add(ladybug);
  const lady = { t: 0.5, from: 0.5, to: 0.5, t0: 0, dur: 1, next: 3 };

  // bird ------------------------------------------------------------------
  const bird = makeBird(mats, { seed: 31, oid: OID.BIRD });
  const perch = new THREE.Vector3(...V([630, 190, 0.18])).add(new THREE.Vector3(0, 0.15, 0));
  model.add(bird.group);
  let flight = null;
  const resetBird = () => {
    flight = null;
    bird.group.visible = true;
    bird.group.position.copy(perch); bird.group.rotation.set(0, 2.75, 0); bird.group.scale.setScalar(0.44);
    bird.setPose(1, 0);
  };
  resetBird();
  const birdTarget = { meshes: [proxy(SPHERE, perch.toArray(), [0.28, 0.24, 0.28])], key: 'bird', label: 'Contact', index: '', oids: [OID.BIRD], anchor: perch.clone().add(new THREE.Vector3(0, 0.24, 0)) };
  const orchidTarget = { meshes: [proxy(SPHERE, [flower.x, flower.y - 0.12, flower.z], [0.72, 0.36, 0.3])], key: 'orchid', label: 'Orchid — Individual works', index: '→', oids: [OID.ORCHID] };
  for (const t of [...projectLeaves, birdTarget, orchidTarget]) for (const m of t.meshes) model.add(m);

  // =========================================================================
  // Camera: one object, several viewpoints
  // =========================================================================
  const FOV = 36, TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  // centre, view direction, then the half-height / half-width that must fit
  const view = (target, dir, halfH, halfW, aspect) => {
    const dist = Math.max(halfH / TAN, halfW / (TAN * aspect)), tg = new THREE.Vector3(...target);
    return { target: tg, pos: new THREE.Vector3(...dir).normalize().multiplyScalar(dist).add(tg), fov: FOV };
  };
  const wide = (a) => clamp((a - 0.46) / 1.1);
  const mixN = (a, b, t) => a + (b - a) * t;
  const poses = {
    main: (m, a) => view([mixN(-0.5, 1.0, clamp((a - 1.1) / 0.75)), mixN(3.0, 3.82, wide(a)), 0], [m.x * 0.075, 0.055 + m.y * 0.035, 1], 3.55, mixN(2.9, 5.4, wide(a)), a),
    stone: (m, a) => view([mixN(-3.5, -3.3, wide(a)), 3.3, 0.2], [0.3 + m.x * 0.1, 0.08 + m.y * 0.04, 1], 2.75, mixN(2.1, 3.2, wide(a)), a),
    canopy: (m, a) => view([mixN(0.95, -0.1, wide(a)), 5.0, 0.2], [-0.06 + m.x * 0.12, -0.03 + m.y * 0.06, 1], 2.4, mixN(2.4, 3.4, wide(a)), a),
    moss: (m, a) => view([2.4, 0.9, 1.2], [m.x * 0.04, 0.3, 1], 1.5, mixN(1.6, 2.2, wide(a)), a), // where the 3D view hands over to the flat board
    orchid: (m, a) => {
      const hh = 0.95, hw = hh * Math.max(a, 0.6);
      return view([flower.x - (a > 1 ? 0.56 * hw : 0), flower.y - 0.16 + (a > 1 ? 0.1 : 0), flower.z], [0.12 + m.x * 0.1, 0.05 + m.y * 0.05, 1], hh, 0.5, a);
    },
  };

  const toLocal = new THREE.Matrix4(), ray = new THREE.Ray();
  const tilt = { x: 0, y: 0, vx: 0, vy: 0 };
  return {
    group, model, mats, get dots() { return c.dots; }, get edges() { return c.edges; },
    poses,
    targets: {
      main: [
        { key: 'stone', label: 'Stone — About me', index: '01', oids: [OID.STONE] },
        { key: 'canopy', label: 'Canopy — My work', index: '02', oids: [OID.CANOPY, OID.TRUNK] },
        { key: 'moss', label: 'Moss — Experience', index: '03', oids: [OID.MOSS, OID.GROUND] },
      ],
      stone: [],
      canopy: [...projectLeaves, orchidTarget, birdTarget],
      moss: [],
      orchid: [],
    },
    /** Where a world-space ray first meets the sculpture: { key, dist, point } (world) or null. */
    surface(worldRay) {
      ray.copy(worldRay).applyMatrix4(toLocal.copy(model.matrixWorld).invert());
      let best = null;
      for (const [k, s] of Object.entries(shells)) {
        const h = s.hit(ray);
        if (h && (!best || h.dist < best.dist)) best = { ...h, key: k === 'wood' || k === 'small' ? 'canopy' : k };
      }
      if (best) model.localToWorld(best.point);
      return best;
    },
    /** Quiet everything that is not the subject of the current section. */
    focus(state, out) {
      out.fill(0);
      if (state === 'stone') { out[OID.CANOPY] = out[OID.TRUNK] = -0.62; out[OID.ORCHID] = -0.5; }
      if (state === 'canopy') { out[OID.STONE] = -0.35; out[OID.GROUND] = out[OID.MOSS] = -0.4; }
      if (state === 'moss') { out[OID.STONE] = out[OID.CANOPY] = out[OID.TRUNK] = -0.35; out[OID.GROUND] = out[OID.MOSS] = 0; }
      if (state === 'orchid') { out.fill(-0.86); out[OID.ORCHID] = -0.1; }
      return out;
    },

    update(t, dt, input, state, time, amount) {
      // it leans a little towards the pointer, on a soft spring's time
      const k0 = state === 'main' ? 1 : 0.35, gx = -input.smooth.y * 0.022 * k0, gy = input.smooth.x * 0.075 * k0;
      tilt.vx += ((gx - tilt.x) * 3 - tilt.vx * 3.4) * dt; tilt.vy += ((gy - tilt.y) * 3 - tilt.vy * 3.4) * dt;
      tilt.x += tilt.vx * dt; tilt.y += tilt.vy * dt;
      // and floats: sums of slow sines whose periods never line up, so it does not loop
      const w = (a, b, p) => (Math.sin(time * a + p) + 0.6 * Math.sin(time * b + p * 1.7)) * amount;
      pivot.position.set(w(0.113, 0.071, 0) * 0.07, 3 + w(0.147, 0.089, 2) * 0.075, w(0.097, 0.061, 4) * 0.09);
      pivot.rotation.set(tilt.x + w(0.083, 0.131, 1) * 0.008, tilt.y + w(0.067, 0.109, 3) * 0.018, w(0.091, 0.053, 5) * 0.006);

      // ladybug: mostly still, now and then a short walk along its limb
      if (t > lady.next && t > lady.t0 + lady.dur) {
        lady.from = lady.t; lady.to = clamp(lady.t + (Math.random() < 0.5 ? -1 : 1) * (0.05 + Math.random() * 0.1), 0.25, 0.85);
        lady.t0 = t; lady.dur = 1.6 + Math.random(); lady.next = t + lady.dur + 2.5 + Math.random() * 4;
      }
      const k = Math.min(1, (t - lady.t0) / lady.dur);
      lady.t = lady.from + (lady.to - lady.from) * (k * k * (3 - 2 * k));
      const p = ladyLimb.at(lady.t), q = ladyLimb.at(Math.min(1, lady.t + 0.03)), dir = Math.sign(lady.to - lady.from) || 1;
      const ang = Math.atan2(q.y - p.y, q.x - p.x);
      ladybug.position.set(p.x - Math.sin(ang) * 0.1, p.y + Math.cos(ang) * 0.1, p.z + 0.05);
      ladybug.rotation.set(0.5, dir < 0 ? Math.PI : 0, dir < 0 ? -ang : ang);
      ladybug.scale.setScalar(1 + Math.sin(t * 2.2) * 0.015);

      // bird: perched, or crossing the overview on its way out
      if (flight) {
        const kb = Math.min(1, (t - flight.t0) / flight.dur), u = kb * kb * (1.6 - 0.6 * kb);
        bird.group.position.copy(flight.curve.getPoint(u));
        const n = flight.curve.getTangent(u);
        bird.group.rotation.set(0, Math.atan2(-n.z, n.x), Math.atan2(n.y, Math.hypot(n.x, n.z)) * 0.6);
        bird.setPose(Math.max(0, 1 - kb * 12), t * 17);
        if (kb >= 1) { bird.group.visible = false; flight = null; }
      } else if (bird.group.visible) bird.group.rotation.z = Math.sin(t * 1.7) * 0.03;

    },

    flyBird(t) {
      const a = perch;
      flight = { t0: t, dur: 6, curve: new THREE.CatmullRomCurve3([a.clone(), new THREE.Vector3(a.x + 0.8, a.y + 0.5, 1), new THREE.Vector3(a.x + 2, 5.3, 2.4), new THREE.Vector3(5.6, 4.2, 1.8), new THREE.Vector3(7.2, 5.4, -1), new THREE.Vector3(13, 9, -6)]) };
    },
    resetBird,
    get birdFlying() { return !!flight; },
  };
}
