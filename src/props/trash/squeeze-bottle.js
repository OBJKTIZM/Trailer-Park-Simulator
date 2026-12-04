import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';
import { group } from '../common.js';

// A squeezy ketchup or mustard bottle, empty, built standing up: the oval body is
// thin along x and wide along z, so the scene lays it on a broad face with the
// front label (+x) up. The flip-top was screwed on with its hinge somewhere
// between the top and a narrow side, so an open lid stands up off the lying bottle
// at a slant and shows from above and from the side. Clean print only:
// the hand that squeezed it flat and kinked it is in the shape, and the shared
// weathering layer does the rest.

export const meta = {
  name: 'squeeze bottle',
  ready: true,
  size: [0.215, 0.052, 0.088],
  lie: 'side',
  notes:
    'Empty ketchup (red, white or dark red cap) or mustard (yellow) squeeze bottle, squeezed flat across the middle and kinked there; flip-top lid shut or standing open off the top. One copy in three lies back label up. Two draws: printed plastic body, plastic cap.',
};

// Everything is built in millimetres (the crease finder rounds to 0.01 of a unit)
// and scaled to metres at the end.
const MM = 0.001;
const CREASE = THREE.MathUtils.degToRad(32);
const clamp = THREE.MathUtils.clamp;

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

// ---------------------------------------------------------------- the body

// Cross-sections up the bottle: [height, half width (z), half thickness (x)].
const SECTIONS = [
  [-104, 33.5, 22], // the rim of the base, a little hollow inside it
  [-98, 37.5, 25],
  [-70, 37.6, 25],
  [-14, 35, 23.6],
  [6, 32.6, 22], // the waist, where a hand goes
  [32, 32.6, 22.2],
  [46, 25.5, 19],
  [53, 16, 15.4], // neck
  [62, 15.2, 15.2], // inside the cap
];
const BOTTOM = SECTIONS[0][0];
const TOP = SECTIONS[SECTIONS.length - 1][0];

// Width and thickness at any height, between the sections.
function sectionAt(y) {
  let i = 0;
  while (i < SECTIONS.length - 2 && y > SECTIONS[i + 1][0]) i++;
  const [y0, w0, t0] = SECTIONS[i];
  const [y1, w1, t1] = SECTIONS[i + 1];
  const t = clamp((y - y0) / (y1 - y0), 0, 1);
  return [w0 + (w1 - w0) * t, t0 + (t1 - t0) * t];
}

// Once round, starting at the +z side and going over the front (+x), so that the
// print reads the right way round from outside. A rounded oval.
const N = 16;
const POWER = 0.8;
const curve = (c) => Math.sign(c) * Math.abs(c) ** POWER;
const RING = Array.from({ length: N + 1 }, (_, k) => {
  const a = Math.PI / 2 - (k / N) * TAU;
  return [curve(Math.cos(a)), curve(Math.sin(a))]; // [x, z] on a unit oval
});

// How far round each ring point is, 0..1, on the widest section: the print's u.
const AROUND = RING.reduce((sum, [x, z], k) => {
  if (k === 0) return [0];
  const [px, pz] = RING[k - 1];
  return [...sum, sum[k - 1] + Math.hypot((x - px) * 25, (z - pz) * 37.5)];
}, []);
const PERIMETER = AROUND[N];
const U = AROUND.map((d) => d / PERIMETER);

// A hand squeezed it flat across the middle: both broad faces pressed in, the
// front more than the back, flat between two slanted folds and easing out beyond
// them; at the middle of the flat the bottle is kinked to one side.
function bodyGeometry({ at, flat, reach, depth, bias, slant, kink, spread }) {
  // Rings: the sections, with the folds, the crease and the ends of the squeeze added.
  const heights = SECTIONS.map(([y]) => ({ y, slanted: false }));
  const half = (flat + reach) / 2;
  for (const y of [at - reach, at - half, at - flat, at, at + flat, at + half, at + reach]) heights.push({ y, slanted: true, crease: y === at });
  const rings = heights
    // Inside the squeeze the added rings carry the shape: drop the sections there.
    .filter((h) => h.slanted || h.y < -95 || h.y > 45 || Math.abs(h.y - at) > reach + 6)
    .sort((a, b) => a.y - b.y);

  const bend = kinker(at, kink, SECTIONS[4][1]);
  const creaseIndex = rings.findIndex((h) => h.crease);
  const points = rings.map((h, i) => {
    const [w, t] = sectionAt(h.y);
    return RING.map(([ux, uz]) => {
      const z0 = uz * w;
      const y = h.slanted ? h.y + slant * z0 : h.y;
      const s = clamp((reach - Math.abs(y - (at + slant * z0))) / (reach - flat), 0, 1);
      const f = s * (2 - s); // folds in sharply, then eases into the flat
      const side = ux > 0 ? 1 + bias : 1 - bias;
      const x = ux * t * (1 - depth * side * f * (1 - 0.45 * uz * uz));
      const z = z0 * (1 + spread * f);
      return i > creaseIndex ? bend(x, y, z) : [x, y, z];
    });
  });

  const positions = [];
  const uvs = [];
  const put = (p, uv) => {
    positions.push(...p);
    uvs.push(...uv);
  };
  const v = (h) => (h.y - BOTTOM) / (TOP - BOTTOM);
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < N; k++) {
      const a = [points[i][k], [U[k], v(rings[i])]];
      const b = [points[i + 1][k], [U[k], v(rings[i + 1])]];
      const c = [points[i + 1][k + 1], [U[k + 1], v(rings[i + 1])]];
      const d = [points[i][k + 1], [U[k + 1], v(rings[i])]];
      for (const corner of [a, c, b, a, d, c]) put(...corner);
    }
  }
  // The base, pushed up a little in the middle.
  const middle = [[0, BOTTOM + 3, 0], [0.5, 0]];
  for (let k = 0; k < N; k++) {
    put(...middle);
    put(points[0][k + 1], [U[k + 1], 0]);
    put(points[0][k], [U[k], 0]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return toCreasedNormals(geo, CREASE).scale(MM, MM, MM);
}

// Above the crease everything is turned toward +z or -z, about the inside of
// the bend, so that the outside opens and nothing folds through itself.
function kinker(at, angle, width) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const pivot = Math.sign(angle) * width * 0.85;
  return (x, y, z) => {
    const dy = y - at;
    const dz = z - pivot;
    return [x, at + dy * c - dz * s, pivot + dy * s + dz * c];
  };
}

// ---------------------------------------------------------------- the flip-top cap

const CAP_SEGMENTS = 10;
const lathe = (profile) =>
  new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), CAP_SEGMENTS).toNonIndexed();

const HINGE = { z: -17.8, y: 86.6 };
// The cap that screws on, its deck closed over when the lid is down.
const SKIRT_SHUT = [[14.6, 59], [17.8, 59.6], [17.8, 86.3], [0, 86.3]];
// With the lid up, the deck and the spout show.
const SKIRT_OPEN = [[14.6, 59], [17.8, 59.6], [17.8, 86], [4.8, 86.4], [3.2, 92.4], [0, 91.2]];
// The lid, with a thumb tab at the front.
const LID = [[0, 86.6], [17.8, 86.6], [17.8, 91.3], [16.2, 93], [0, 93]];

function capGeometry({ at, kink, hinge }, open) {
  const lid = mergeGeometries([
    lathe(LID),
    new THREE.BoxGeometry(10, 2.6, 3.2).translate(0, 87.9, 19.2).toNonIndexed(), // thumb tab
  ]);
  if (open) {
    // Turned up about the hinge at the back until it stands.
    lid.translate(0, -HINGE.y, -HINGE.z).rotateX(THREE.MathUtils.degToRad(-96)).translate(0, HINGE.y, HINGE.z);
  }
  const parts = [lathe(open ? SKIRT_OPEN : SKIRT_SHUT), lid];
  if (open) parts.push(new THREE.BoxGeometry(9, 3.4, 2.2).translate(0, HINGE.y - 0.4, HINGE.z - 0.6).toNonIndexed()); // the strap
  const geo = mergeGeometries(parts.map((g) => (g.deleteAttribute('uv'), g.deleteAttribute('normal'), g)));
  // Built with the hinge at -z; screwed round until it is `hinge` turns from the top (+x).
  geo.rotateY(-(hinge + 0.25) * TAU);
  const bend = kinker(at, kink, SECTIONS[4][1]);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, ...bend(pos.getX(i), pos.getY(i), pos.getZ(i)));
  return toCreasedNormals(geo, CREASE).scale(MM, MM, MM);
}

// ---------------------------------------------------------------- shared shapes

const SQUEEZES = [
  { at: -30, flat: 9, reach: 36, depth: 0.48, bias: 0.3, slant: 0.22, kink: 0.2, spread: 0.1, hinge: 0.12 },
  { at: -8, flat: 7, reach: 32, depth: 0.54, bias: 0.2, slant: -0.25, kink: -0.24, spread: 0.12, hinge: -0.14 },
  { at: -48, flat: 12, reach: 38, depth: 0.42, bias: 0.4, slant: 0.12, kink: -0.15, spread: 0.08, hinge: 0.17 },
];
const SHAPES = SQUEEZES.map((squeeze) => ({
  body: bodyGeometry(squeeze),
  shut: capGeometry(squeeze, false),
  // Open, and the same with the hinge mirrored to the back, for a copy that lies
  // front down: either way the lid stands up off the top, not into the ground.
  open: [capGeometry(squeeze, true), capGeometry({ ...squeeze, hinge: 0.5 - squeeze.hinge }, true)],
}));

// ---------------------------------------------------------------- print

// The texture is the whole body: u once round (mm of arc), v from the base to the
// neck (mm of height). The front label is centred a quarter of the way round.
const FRONT = PERIMETER * 0.25;
const BACK = PERIMETER * 0.75;
const row = (y) => TOP - y; // canvas y for a height on the bottle
const LABEL = { half: 31, low: -90, shoulder: -24, high: 0 };

function oval(ctx, x, y, rx, ry, fill, turn = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
  ctx.fill();
}

function text(ctx, words, x, y, size, fill, max, face = 'bold', align = 'center') {
  ctx.font = `${face} ${size}px sans-serif`;
  ctx.fillStyle = fill;
  ctx.textAlign = align;
  ctx.fillText(words, x, y, max);
}

// The label's outline: square at the foot, a shield's arch at the head.
function shield(ctx, cx, inset = 0) {
  const { half, low, shoulder, high } = LABEL;
  const l = cx - half + inset;
  const r = cx + half - inset;
  ctx.beginPath();
  ctx.moveTo(l, row(low) - inset);
  ctx.lineTo(r, row(low) - inset);
  ctx.lineTo(r, row(shoulder));
  ctx.quadraticCurveTo(r, row(high) + inset, cx, row(high) + inset);
  ctx.quadraticCurveTo(l, row(high) + inset, l, row(shoulder));
  ctx.closePath();
}

const PICTURES = {
  // A whole tomato, a cut half and a leaf.
  tomato(ctx, { fruit, light, leaf }) {
    ctx.fillStyle = leaf;
    ctx.beginPath();
    ctx.moveTo(-20, 2);
    ctx.quadraticCurveTo(-16, -11, -3, -9);
    ctx.quadraticCurveTo(-9, 2, -20, 2);
    ctx.fill();
    // The cut half, behind.
    const [hx, hy] = [9, 3];
    oval(ctx, hx, hy, 10.5, 9.5, fruit);
    oval(ctx, hx, hy, 8.6, 7.7, light);
    ctx.fillStyle = fruit;
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + 0.4;
      oval(ctx, hx + Math.cos(a) * 4.4, hy + Math.sin(a) * 3.9, 2.6, 2, fruit, a);
    }
    oval(ctx, hx, hy, 1.8, 1.8, light);
    ctx.fillStyle = '#efe4c4';
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + 0.4;
      oval(ctx, hx + Math.cos(a) * 4.6, hy + Math.sin(a) * 4.1, 0.6, 0.4, '#efe4c4', a);
    }
    // The whole one, in front.
    const [wx, wy] = [-6, 4];
    oval(ctx, wx, wy, 12, 10.5, fruit);
    oval(ctx, wx - 4.5, wy - 4, 3.6, 2.2, light, -0.5);
    ctx.fillStyle = leaf;
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU - Math.PI / 2;
      const r = k % 2 ? 1.6 : 5;
      ctx.lineTo(wx + Math.cos(a) * r, wy - 8.5 + Math.sin(a) * r * 0.6);
    }
    ctx.fill();
    ctx.fillRect(wx - 0.6, wy - 13, 1.2, 4);
  },
  // A heap of mustard seed and a sprig of its flowers.
  seed(ctx, { fruit, light, leaf }) {
    ctx.strokeStyle = leaf;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(10, 12);
    ctx.quadraticCurveTo(12, -2, 6, -13);
    ctx.moveTo(11.3, 1);
    ctx.quadraticCurveTo(16, -5, 20, -8);
    ctx.stroke();
    for (const [x, y] of [[6, -13], [20, -8], [3, -6], [14, -14]]) {
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * TAU + 0.7;
        oval(ctx, x + Math.cos(a) * 2, y + Math.sin(a) * 2, 1.9, 1.3, '#dcb23a', a);
      }
      oval(ctx, x, y, 0.9, 0.9, '#8a6a2a');
    }
    // The heap, seed by seed from the back.
    let n = 0;
    for (let yy = -2; yy <= 10; yy += 2.1) {
      const across = 4 + (yy + 2) * 1.35;
      for (let xx = -across; xx <= across; xx += 2.3) {
        const x = xx - 6 + ((n * 7) % 5) * 0.2;
        const y = yy + ((n * 3) % 4) * 0.25;
        oval(ctx, x, y, 1.25, 1.15, fruit);
        oval(ctx, x - 0.35, y - 0.35, 0.45, 0.4, light);
        n++;
      }
    }
  },
};

function front(ctx, d) {
  const cx = FRONT;
  shield(ctx, cx);
  ctx.fillStyle = d.paper;
  ctx.fill();
  // The crest band with the brand on it.
  ctx.save();
  shield(ctx, cx);
  ctx.clip();
  ctx.fillStyle = d.band;
  ctx.fillRect(cx - 40, row(4), 80, row(-21) - row(4));
  ctx.fillStyle = d.accent;
  ctx.fillRect(cx - 40, row(-21), 80, 1);
  ctx.fillStyle = d.band;
  ctx.fillRect(cx - 40, row(-80), 80, 12);
  ctx.restore();
  ctx.strokeStyle = d.band;
  ctx.lineWidth = 0.8;
  shield(ctx, cx, 1.6);
  ctx.stroke();
  text(ctx, d.since, cx, row(-3.5), 2.6, d.paper, 20);
  text(ctx, d.brand, cx, row(-15), 9.5, d.paper, 54, 'italic bold');
  text(ctx, d.what, cx, row(-27.5), 5, d.ink, 50);
  text(ctx, d.name, cx, row(-37), 10.5, d.ink, 56);
  ctx.save();
  ctx.translate(cx - 5, row(-54));
  PICTURES[d.picture](ctx, d);
  ctx.restore();
  text(ctx, d.line, cx, row(-71.5), 4, d.ink, 50, 'italic bold');
  text(ctx, '20 OZ', cx - 13, row(-87.3), 6, d.paper, 22);
  text(ctx, '(1 LB 4 OZ) 567 g', cx + 11, row(-86.4), 3, d.paper, 28, '');
  // A roundel with the claim in it.
  oval(ctx, cx + 21, row(-61), 8.2, 8.2, d.paper);
  oval(ctx, cx + 21, row(-61), 7.2, 7.2, d.accent);
  text(ctx, d.claim[0], cx + 21, row(-60), 3, d.paper, 12);
  text(ctx, d.claim[1], cx + 21, row(-63.6), 3, d.paper, 12);
}

function back(ctx, d) {
  const cx = BACK;
  const l = cx - 27;
  ctx.fillStyle = d.paper;
  ctx.fillRect(cx - 30, row(-6), 60, row(-90) - row(-6));
  ctx.fillStyle = d.band;
  ctx.fillRect(cx - 30, row(-6), 60, 8);
  text(ctx, `${d.brand}  ${d.name}`, cx, row(-11.8), 4.4, d.paper, 54);
  // Nutrition facts in a box.
  const box = { top: row(-17), w: 30 };
  ctx.strokeStyle = d.ink;
  ctx.lineWidth = 0.5;
  ctx.strokeRect(l, box.top, box.w, 41);
  text(ctx, 'Nutrition Facts', l + 1, box.top + 4.6, 4, d.ink, 28, 'bold', 'left');
  text(ctx, d.serving, l + 1, box.top + 8, 2.3, d.ink, 28, '', 'left');
  ctx.fillStyle = d.ink;
  ctx.fillRect(l + 1, box.top + 9.2, box.w - 2, 1.4);
  text(ctx, 'Calories', l + 1, box.top + 14, 3.6, d.ink, 18, 'bold', 'left');
  text(ctx, d.calories, l + box.w - 1, box.top + 14, 4.2, d.ink, 10, 'bold', 'right');
  ctx.fillRect(l + 1, box.top + 15.4, box.w - 2, 0.8);
  d.facts.forEach(([name, amount], k) => {
    const y = box.top + 19.5 + k * 3.6;
    text(ctx, name, l + 1, y, 2.5, d.ink, 20, k % 2 ? '' : 'bold', 'left');
    text(ctx, amount, l + box.w - 1, y, 2.5, d.ink, 8, 'bold', 'right');
    ctx.fillRect(l + 1, y + 1, box.w - 2, 0.25);
  });
  // Ingredients beside it.
  const r = l + 33;
  text(ctx, 'INGREDIENTS', r, box.top + 3.5, 2.8, d.ink, 22, 'bold', 'left');
  d.ingredients.forEach((line, k) => text(ctx, line, r, box.top + 7 + k * 3, 2.4, d.ink, 22, '', 'left'));
  text(ctx, 'REFRIGERATE', r, box.top + 27, 2.6, d.accent, 22, 'bold', 'left');
  text(ctx, 'AFTER OPENING', r, box.top + 30, 2.6, d.accent, 22, 'bold', 'left');
  // Bar code.
  ctx.fillStyle = '#f6f2e6';
  ctx.fillRect(r, row(-63), 22, 16);
  ctx.fillStyle = '#1f1d1b';
  for (let k = 0, x = r + 1.5; x < r + 20.5; k++) {
    const bar = [0.45, 1.1, 0.45, 0.8, 0.45][k % 5];
    ctx.fillRect(x, row(-64), bar, 10);
    x += bar + [0.7, 0.45, 0.95][k % 3];
  }
  text(ctx, '0 41829 33620 5', r + 11, row(-76.2), 2.3, '#1f1d1b', 21, '');
  text(ctx, d.maker, cx, row(-82), 2.4, d.ink, 54, '');
  ctx.fillStyle = d.band;
  ctx.fillRect(cx - 30, row(-85), 60, row(-90) - row(-85));
  text(ctx, d.squeeze, cx, row(-88.6), 3, d.paper, 54);
}

const bodyTexture = (design) =>
  canvasTexture(256, 256, (ctx, w, h) => {
    ctx.scale(w / PERIMETER, h / (TOP - BOTTOM)); // from here on, millimetres on the bottle
    ctx.fillStyle = design.body;
    ctx.fillRect(0, 0, PERIMETER, TOP - BOTTOM);
    front(ctx, design);
    back(ctx, design);
  });

const DESIGNS = {
  ketchup: {
    body: '#a8362c', paper: '#ece3c9', band: '#3f5a3b', accent: '#a8362c', ink: '#8f2d25',
    fruit: '#c0402f', light: '#dc7a5c', leaf: '#557c3d',
    brand: 'RED RANCH', since: 'EST. 1961', what: 'TOMATO', name: 'KETCHUP', picture: 'tomato',
    line: 'thick & rich', claim: ['RIPE', 'RED'],
    serving: 'Serving size 1 Tbsp (17 g)', calories: '20',
    facts: [['Total Fat 0g', '0%'], ['Sodium 160mg', '7%'], ['Total Carb. 5g', '2%'], ['Total Sugars 4g', ''], ['Protein 0g', '']],
    ingredients: ['Tomato concentrate,', 'distilled vinegar,', 'sugar, salt, onion', 'powder, spice.'],
    maker: 'Red Ranch Foods Co., Amarillo TX 79101',
    squeeze: 'SQUEEZE  ·  POUR  ·  ENJOY',
  },
  mustard: {
    body: '#cfa431', paper: '#efe7cd', band: '#2f4567', accent: '#b0463a', ink: '#2f4567',
    fruit: '#b9862e', light: '#e2c271', leaf: '#5d7f3c',
    brand: 'GOLD STAR', since: '★  SINCE 1948  ★', what: 'CLASSIC YELLOW', name: 'MUSTARD', picture: 'seed',
    line: 'stone ground seed', claim: ['ZERO', 'CAL'],
    serving: 'Serving size 1 tsp (5 g)', calories: '0',
    facts: [['Total Fat 0g', '0%'], ['Sodium 55mg', '2%'], ['Total Carb. 0g', '0%'], ['Total Sugars 0g', ''], ['Protein 0g', '']],
    ingredients: ['Distilled vinegar,', 'water, mustard', 'seed, salt,', 'turmeric, paprika.'],
    maker: 'Gold Star Condiments, Joplin MO 64801',
    squeeze: 'SQUEEZE  ·  SPREAD  ·  ENJOY',
  },
};

const BODIES = Object.fromEntries(
  Object.entries(DESIGNS).map(([name, design]) => [name, kind('plastic', { map: bodyTexture(design), roughness: 0.4 })]),
);
const cap = (color) => kind('plastic', { color, roughness: 0.45 });
const WHITE = cap('#e7e2d5');
const SKINS = [
  { body: BODIES.ketchup, cap: WHITE },
  { body: BODIES.ketchup, cap: cap('#8e2c25') },
  { body: BODIES.ketchup, cap: WHITE },
  { body: BODIES.mustard, cap: cap('#cba035') },
];

export default function makeSqueezeBottle() {
  const skin = pick(SKINS);
  const shape = pick(SHAPES);
  const open = Math.random() < 0.55;
  // Now and then it has come down on its front.
  const down = Math.random() < 0.33;
  const meshes = [new THREE.Mesh(shape.body, skin.body), new THREE.Mesh(open ? shape.open[down ? 1 : 0] : shape.shut, skin.cap)];
  if (down) for (const mesh of meshes) mesh.rotation.y = Math.PI;
  return { obj: group(...meshes), groundY: 0.025, lie: meta.lie };
}
