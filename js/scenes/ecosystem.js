// THE model. One miniature landscape (rock, bonsai, moss, the land behind it) in
// one coordinate system. Every section of the site is a camera position in or
// around this single object. Canopy and works are close-ups of one of its branches,
// which grove.js draws in more detail.
//
// The composition is traced from the bonsai reference. Coordinates below are
// reference pixels (x → right, y → down) plus a depth; X()/Y() turn them into
// world units, so the silhouette can be compared with the photograph.
import * as THREE from 'three';
import { Form, Shell, makeMaterials, nodeUnder, presence, hash } from '../core/form.js';
import { rock, crown, mossGround, limb } from '../core/shapes.js';
import { makeRand, fbm, smoothstep, clamp } from '../core/rand.js';
import { createGrove, onTree, BRANCH, SCALE, CENTRE, AT } from './grove.js';
import { projects } from '../data/projects.js';

const X = (px) => (px - 400) * 0.0125;
const Y = (py) => (750 - py) * 0.01;
const path = (list) => list.map(([px, py, z, rad]) => [X(px), Y(py), z, rad]);

export const OID = { STONE: 1, CANOPY: 2, MOSS: 3, TRUNK: 4, BACK: 5, BRANCH: 6, FAR: 7, GROUND: 11, PROJECT0: 20 };

// The opening, in seconds: the land gathers first, stones and trunk rise out of
// it, branches follow the trunk, foliage closes the crown. Each vertex then needs
// about 2.5 s to arrive, so neighbouring phases overlap.
export const OPENING = 8.4;
const late = (p, most) => most * hash(p);
const birth = {
  far: (p) => 0.4 + late(p, 1.4),
  ground: (p) => 0.3 + Math.min(1.5, Math.hypot(p[0] - 0.5, p[2] - 0.5) * 0.13) + late(p, 0.5),
  moss: (p) => 1.6 + Math.max(0, p[1]) * 0.3 + late(p, 0.5),
  stone: (p) => 1.9 + Math.max(0, p[1]) * 0.26 + late(p, 0.6),
  wood: (p) => 2.5 + Math.max(0, p[1] - 1.8) * 0.34 + Math.hypot(p[0] + 0.9, p[2] - 0.2) * 0.16 + late(p, 0.35),
  crown: (p) => 3.9 + Math.hypot(p[0] + 0.6, (p[1] - 4) * 0.6, p[2]) * 0.22 + late(p, 0.6),
}

export function createEcosystem() {
  const mats = makeMaterials(), closeMats = makeMaterials(mats.uniforms);
  const r = makeRand(20261213);
  const c = new Form();
  const shells = { stone: new Shell(), wood: new Shell(), canopy: new Shell(), moss: new Shell(), back: new Shell() };

  // =========================================================================
  // ROCK: overlapping slate masses filling the whole left side
  // =========================================================================
  const stone = (poly, o) => rock(c, shells.stone, r, { poly: poly.map(([a, b]) => [X(a), Y(b)]), oid: OID.STONE, born: birth.stone, ...o, gap: (o.gap || 1) * 0.44 });
  // what stands behind is a backdrop: simpler, dimmer, and the pointer ignores it
  const back = (poly, o) => rock(c, shells.back, r, { poly: poly.map(([a, b]) => [X(a), Y(b)]), oid: OID.BACK, born: birth.stone, mute: true, size: 0.6, ...o, gap: (o.gap || 1) * 0.8 });
  // far left, behind
  back([[-560, 790], [-548, 470], [-510, 330], [-462, 262], [-408, 236], [-362, 300], [-322, 372], [-290, 520], [-276, 790]], { z: -1.9, depth: 0.7, bevel: 0.6, seed: 21, gap: 1.2 });
  stone([[-520, 800], [-505, 640], [-452, 560], [-384, 528], [-318, 566], [-282, 660], [-266, 800]], { z: 0.1, depth: 0.7, bevel: 0.6, seed: 23, gap: 1.15, rough: 0.13 });
  back([[-330, 790], [-322, 420], [-285, 300], [-262, 175], [-205, 112], [-150, 128], [-112, 210], [-70, 300], [-52, 790]], { z: -1.5, depth: 0.7, bevel: 0.6, seed: 3, gap: 1.12 });
  back([[-120, 790], [-112, 430], [-78, 300], [-48, 205], [-8, 178], [28, 222], [52, 330], [70, 790]], { z: -1.05, depth: 0.6, bevel: 0.45, seed: 5, gap: 1.05 });
  // the tall slab behind the crown
  back([[46, 790], [40, 232], [52, 160], [45, 90], [60, 50], [126, 34], [199, 16], [205, 96], [208, 236], [250, 285], [254, 450], [262, 790]], { z: -0.75, depth: 0.5, bevel: 0.3, seed: 1, rough: 0.07 });
  // left shoulder
  stone([[-250, 790], [-240, 590], [-196, 505], [-142, 452], [-96, 398], [-52, 420], [-18, 486], [24, 560], [52, 790]], { z: 0.1, depth: 0.85, bevel: 0.7, seed: 8, rough: 0.13 });
  // the great front rock with its pointed crest
  stone([[4, 790], [44, 690], [15, 582], [20, 525], [46, 505], [42, 442], [62, 414], [100, 412], [118, 378], [150, 392], [178, 428], [206, 486], [242, 566], [292, 645], [346, 702], [396, 790]], { z: 0.62, depth: 0.85, bevel: 0.75, seed: 2, rough: 0.09 });
  // low boulders at the foot
  stone([[-150, 800], [-132, 672], [-84, 622], [-22, 606], [38, 640], [82, 704], [112, 800]], { z: 1.35, depth: 0.7, bevel: 0.7, seed: 11, rough: 0.13 });
  stone([[-330, 800], [-318, 690], [-262, 622], [-198, 634], [-160, 700], [-140, 800]], { z: 1.0, depth: 0.6, bevel: 0.6, seed: 13, rough: 0.13 });
  stone([[468, 790], [476, 738], [502, 716], [540, 722], [562, 752], [570, 790]], { z: 0.1, depth: 0.4, bevel: 0.3, seed: 17, rough: 0.12 });

  // =========================================================================
  // THE LAND BEHIND: three far peaks, hardly more than outlines
  // =========================================================================
  const still = (lo) => (p) => lo + (1 - lo) * presence(p); // never sinks completely
  for (const [x, z, w, h, seed] of [[-7.4, -7.6, 1.9, 6.2, 41], [3.4, -9.6, 2.2, 3.9, 43], [8.6, -8.2, 2, 4.8, 45]]) {
    const q = makeRand(seed), poly = [[-1, 0]];
    for (const [a, b] of [[-0.94, 0.42], [-0.7, 0.74], [-0.34, 0.9], [-0.06, 1], [0.3, 0.86], [0.56, 0.6], [0.88, 0.34], [1, 0]]) poly.push([a + q.gauss() * 0.06, b * (1 + q.gauss() * 0.09)]);
    rock(c, null, r, { poly: poly.map(([a, b]) => [x + a * w, b * h - 0.3]), z, depth: 0.9, bevel: 1, seed, gap: 1.5, rough: 0.2, oid: OID.FAR, born: birth.far, mute: true, size: 0.5, vis: 0.34 });
  }

  // =========================================================================
  // MOSS: the boulder the tree stands on, and the ground around everything
  // =========================================================================
  rock(c, shells.moss, r, {
    poly: [[188, 800], [194, 520], [206, 462], [236, 446], [300, 456], [350, 474], [388, 508], [406, 566], [400, 636], [396, 690], [428, 735], [470, 800]].map(([a, b]) => [X(a), Y(b)]),
    z: -0.2, depth: 0.95, bevel: 1, seed: 4, gap: 0.4, round: 1, str: 1.1, oid: OID.MOSS, born: birth.moss, vis: still(0.85),
  });
  const ground = (x, z) => 0.03 + 0.55 * fbm(x * 0.42, z * 0.42, 5.1, 3) * smoothstep(-0.2, 2.6, Math.hypot((x - 2.4) * 0.5, z - 2)) + smoothstep(0.6, -4.2, z) * 0.85 + smoothstep(-3.5, -15, z) * fbm(x * 0.2 + 7, z * 0.2, 2.2, 3) * 3.4;
  mossGround(c, shells.moss, r, {
    x0: -10, x1: 11, z0: -6, z1: 6.4, gap: 0.74, coarse: 0.12, height: ground, oid: OID.GROUND, born: birth.ground, str: 1, vis: still(0.6),
    fade: (x, z) => { const side = Math.max(0, -z) * 0.9; return smoothstep(11.4 + side, 7.5 + side, x) * smoothstep(-10.4 - side, -8 - side, x) * smoothstep(6.8, 4.4, z) * smoothstep(-6.2, -1.5, z); },
  });
  // low mounds gather against the boulder and the rocks, so stone, tree and
  // ground are one continuous mass
  for (const [x, z, rx, ry] of [[-1.5, 2.1, 0.85, 0.42], [0.2, 2.5, 0.7, 0.34], [1.9, 2.2, 1.0, 0.5], [3.5, 1.5, 0.85, 0.46], [5.1, 0.7, 1.05, 0.55], [6.9, 1.5, 0.9, 0.42], [4.6, 2.9, 0.7, 0.3], [3.3, -0.9, 1.1, 0.62], [7.6, -0.6, 1.0, 0.5], [2.4, 3.9, 0.8, 0.34], [0.6, 4.4, 0.6, 0.26], [6.2, 3.4, 0.9, 0.4]]) {
    crown(c, shells.moss, r, { c: [x, ground(x, z) + 0.08, z], rx, ry, gap: 0.34, oid: OID.MOSS, born: birth.moss, vis: still(0.6) });
  }

  // =========================================================================
  // WOOD: twisted multi-strand trunk, roots, three orders of branches
  // =========================================================================
  const wood = (list, o = {}) => limb(c, shells.wood, r, path(list), { oid: OID.TRUNK, born: birth.wood, vis: still(0.35), ...o });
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
    // crown: secondary limbs
    [[326, 252, 0.05, 0.09], [272, 236, 0.15, 0.07], [216, 250, 0.2, 0.055], [170, 276, 0.25, 0.045], [110, 270, 0.25, 0.034], [68, 260, 0.25, 0.018]],
    [[326, 216, 0.05, 0.08], [286, 186, 0.1, 0.06], [240, 166, 0.05, 0.045], [198, 190, 0.1, 0.024]],
    [[350, 142, 0, 0.05], [390, 116, 0.05, 0.036], [432, 108, 0, 0.018]],
    [[336, 180, 0.05, 0.06], [300, 146, 0, 0.042], [274, 124, -0.05, 0.02]],
    [[388, 274, 0.3, 0.085], [442, 256, 0.34, 0.066], [500, 264, 0.3, 0.05], [556, 260, 0.2, 0.036], [604, 264, 0.1, 0.018]],
    [[442, 257, 0.34, 0.055], [482, 286, 0.36, 0.044], [536, 311, 0.28, 0.034], [572, 326, 0.2, 0.026], [602, 342, 0.15, 0.015]],
    [[346, 246, 0.1, 0.08], [330, 226, 0.5, 0.06], [300, 214, 0.75, 0.042], [262, 220, 0.85, 0.02]],
    [[352, 240, -0.1, 0.07], [390, 200, -0.6, 0.045], [430, 160, -0.8, 0.02]],
  ]) wood(b, { wander: 1.1, twist: 4 });
  // the limb the canopy section zooms into: the same curves as in grove.js, small
  for (const b of BRANCH) limb(c, shells.wood, r, b.map(onTree), { oid: OID.TRUNK, born: birth.wood, vis: still(0.35), wander: 0.2 });

  // =========================================================================
  // CROWN: a few broad pruned masses, cut like the rocks, each resting on wood
  // =========================================================================
  for (const [px, py, z, rx, ry] of [ // [px, py, depth, half-width px, half-height px]
    // left arm, top, right arm
    [84, 268, 0.2, 74, 42], [182, 218, 0.15, 74, 46], [218, 262, 0.62, 56, 30],
    [298, 148, 0.05, 78, 50], [400, 128, 0.05, 74, 46], [344, 190, 0.6, 66, 36], [436, 188, 0.45, 70, 38],
    [524, 194, 0.1, 62, 38], [566, 254, 0.15, 68, 32], [498, 290, 0.4, 56, 24], [592, 336, 0.15, 40, 24],
    // cascade
    [548, 524, 0.32, 54, 28], [654, 504, 0.12, 72, 32], [764, 504, 0.05, 68, 32], [806, 560, 0.2, 64, 30], [896, 590, 0.05, 66, 38], [908, 644, 0.15, 48, 24], [806, 650, 0.2, 62, 26], [690, 624, 0.3, 66, 28],
  ]) crown(c, shells.canopy, r, { c: [X(px), Y(py), z], rx: rx * 0.0122, ry: ry * 0.0126, gap: 0.3, oid: OID.CANOPY, born: birth.crown, vis: (p) => 0.3 + 0.75 * presence(p) });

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

  // the close-up lives in a scene of its own at its own scale, seen by a second
  // camera that repeats every move of the first one
  const grove = createGrove(closeMats, projects, OID), targets = grove.targets;
  const closeScene = new THREE.Scene(), closeCam = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  closeScene.add(grove.group);
  const at = AT.clone();
  const toClose = (v) => v.sub(at).divideScalar(SCALE).add(CENTRE), toTree = (v) => v.sub(CENTRE).multiplyScalar(SCALE).add(at);

  // =========================================================================
  // Camera: one object, several viewpoints
  // =========================================================================
  const FOV = 36, TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  // centre, view direction, then the half-height / half-width that must fit
  const view = (target, dir, halfH, halfW, aspect) => {
    const dist = Math.max(halfH / TAN, halfW / (TAN * aspect)), tg = new THREE.Vector3(...target);
    return { target: tg, pos: new THREE.Vector3(...dir).normalize().multiplyScalar(dist).add(tg), fov: FOV };
  };
  const close = (...o) => { const p = view(...o); toTree(p.target); toTree(p.pos); return p; }; // framed in the close-up's own units
  const wide = (a) => clamp((a - 0.46) / 1.1);
  const mixN = (a, b, t) => a + (b - a) * t;
  let chosen = targets[0];
  const poses = {
    main: (m, a) => view([mixN(-0.5, 1.0, clamp((a - 1.1) / 0.75)), mixN(3.0, 3.82, wide(a)), 0], [m.x * 0.13, 0.065 + m.y * 0.05, 1], 3.55, mixN(2.9, 5.4, wide(a)), a),
    // where the opening starts: low and close to the empty ground, a little to the side
    opening: (m, a) => view([0.4, 1.5, 0], [0.34, 0.1, 1], 3.1, mixN(2.6, 4.8, wide(a)), a),
    stone: (m, a) => view([mixN(-3.5, -3.3, wide(a)), 3.3, 0.2], [0.3 + m.x * 0.1, 0.08 + m.y * 0.04, 1], 2.75, mixN(2.1, 3.2, wide(a)), a),
    // close to one branch; works pages lean in to the chosen mass
    canopy: (m, a) => close([mixN(0.5, 0, wide(a)), 3, 0], [-0.04 + m.x * 0.16, 0.02 + m.y * 0.08, 1], 2.55, mixN(2.2, 3.4, wide(a)), a),
    moss: (m, a) => view([2.4, 0.9, 1.2], [m.x * 0.04, 0.3, 1], 1.5, mixN(1.6, 2.2, wide(a)), a), // where the 3D view hands over to the flat board
    works: (m, a) => {
      const hh = 1.7, hw = hh * Math.max(a, 0.6), p = chosen.at;
      return close([p.x - (a > 1 ? 0.62 * hw : 0), p.y, p.z], [0.1 + m.x * 0.1, 0.04 + m.y * 0.05, 1], hh, 0.8, a);
    },
  };

  const toLocal = new THREE.Matrix4(), ray = new THREE.Ray(), v = new THREE.Vector3(), still0 = { x: 0, y: 0 };
  return {
    group, model, mats, grove, closeScene, closeCam, get dots() { return c.dots + grove.form.dots; }, get edges() { return c.edges + grove.form.edges; },
    poses,
    targets: {
      main: [
        { key: 'stone', label: 'Stone — About me', index: '01', oids: [OID.STONE] },
        { key: 'canopy', label: 'Canopy — My work', index: '02', oids: [OID.CANOPY, OID.TRUNK] },
        { key: 'moss', label: 'Moss — Experience', index: '03', oids: [OID.MOSS, OID.GROUND] },
      ],
      stone: [],
      canopy: targets,
      moss: [],
      works: [],
    },
    /** What the works page shows behind it: the mass of that project. */
    choose(id) { chosen = targets.find((x) => x.project === id) || targets[0]; },
    /**
     * Two drawings of one thing: from afar the tree, close by its branch. Which of
     * them shows depends only on the distance, measured in ratios like the zoom
     * itself. alpha: common brightness · dist: camera to its subject.
     */
    zoom(camera, dist, alpha) {
      model.localToWorld(at.copy(AT)); // the branch floats with the tree
      closeCam.position.copy(toClose(v.copy(camera.position)));
      closeCam.quaternion.copy(camera.quaternion);
      closeCam.fov = camera.fov; closeCam.aspect = camera.aspect; closeCam.updateProjectionMatrix(); closeCam.updateMatrixWorld();
      // 0 at the close-up, 1 at the overview; a narrow screen stands further back from both
      const gap = (name, t) => { const p = poses[name](still0, camera.aspect); return p.pos.distanceTo(t); };
      const d0 = gap('canopy', AT) * 1.02, q = Math.log(camera.position.distanceTo(at) / d0) / Math.log(gap('main', AT) / d0);
      const tree = alpha * smoothstep(0.1, 0.46, q), near = alpha * (1 - smoothstep(0.2, 0.56, q));
      mats.uniforms.uAlpha.value = tree; model.visible = tree > 0.002;
      closeMats.uniforms.uAlpha.value = near; closeScene.visible = near > 0.002;
      mats.uniforms.uFocus.value = dist; closeMats.uniforms.uFocus.value = dist / SCALE;
    },
    /** Where the click wave is: view-space position and radius. */
    wave(p, radius) {
      mats.uniforms.uWave.value.set(p.x, p.y, p.z, radius);
      closeMats.uniforms.uWave.value.set(p.x / SCALE, p.y / SCALE, p.z / SCALE, radius);
    },
    /** The node (one dot) under the pointer, or -1. `close`: look at the branch instead of the tree. */
    node(camera, px, size, reach, close) {
      const o = { px, size, reach, uniforms: mats.uniforms };
      return close ? nodeUnder({ ...o, camera: closeCam, nodes: grove.form.nodes, shells: [grove.shell], object: grove.group })
        : nodeUnder({ ...o, camera, nodes: c.nodes, shells: Object.values(shells), object: model });
    },
    /** Where a world-space ray first meets the sculpture: { key, tag, dist, point } (world) or null. */
    surface(worldRay, close) {
      if (close) {
        toClose(ray.copy(worldRay).origin);
        const h = grove.shell.hit(ray);
        return h && { tag: h.tag, dist: h.dist * SCALE, point: toTree(h.point) };
      }
      ray.copy(worldRay).applyMatrix4(toLocal.copy(model.matrixWorld).invert());
      let best = null;
      for (const [k, s] of Object.entries(shells)) {
        const h = s.hit(ray);
        if (h && (!best || h.dist < best.dist)) best = { ...h, key: k === 'wood' ? 'canopy' : k };
      }
      if (best) model.localToWorld(best.point);
      return best;
    },
    /** Quiet everything that is not the subject of the current section. */
    focus(state, out) {
      out.fill(0);
      if (state === 'stone') out[OID.CANOPY] = out[OID.TRUNK] = -0.6;
      if (state === 'moss') { out[OID.STONE] = out[OID.CANOPY] = out[OID.TRUNK] = -0.35; out[OID.GROUND] = out[OID.MOSS] = 0; }
      out[OID.BACK] = -0.5;
      if (state === 'works') out.fill(-0.66);
      return out;
    },

    update(t, time, amount) {
      // it floats: sums of slow sines whose periods never line up, so it does not loop.
      // (Parallax is the camera's job alone: turning the model too would cancel it.)
      const w = (a, b, p) => (Math.sin(time * a + p) + 0.6 * Math.sin(time * b + p * 1.7)) * amount;
      pivot.position.set(w(0.113, 0.071, 0) * 0.07, 3 + w(0.147, 0.089, 2) * 0.075, w(0.097, 0.061, 4) * 0.09);
      pivot.rotation.set(w(0.083, 0.131, 1) * 0.014, w(0.067, 0.109, 3) * 0.052, w(0.091, 0.053, 5) * 0.008);
    },
  };
}
