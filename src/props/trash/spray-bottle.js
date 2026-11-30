import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';
import { group } from '../common.js';

// A kitchen cleaner trigger spray, built standing up: nozzle toward +z, front
// label toward +x, which is up once the scene has laid it on its side. Clean
// print only: the squashed side and the broken trigger are what was done to it,
// and the shared weathering layer does the rest.

export const meta = {
  name: 'spray bottle',
  ready: true,
  size: [0.25, 0.06, 0.1],
  lie: 'side',
  notes: 'Empty trigger spray, one side squashed in, trigger bent or snapped short. One copy in four lies back label up. Three draws: plastic body, paper labels, plastic head.',
};

// Everything is built in millimetres (the crease finder rounds to 0.01 of a unit)
// and scaled to metres at the end.
const MM = 0.001;
const CREASE = THREE.MathUtils.degToRad(34);

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;

// ---------------------------------------------------------------- the bottle

// Cross-sections up the bottle: [height, half width to the back, half width to
// the front, half thickness]. The front is hollowed more, under the trigger.
const SECTIONS = [
  [-125, 42, 42, 24], // base
  [-118, 50, 50, 30],
  [-108, 50, 50, 30], // foot of the labels
  [-84, 50, 50, 30],
  [-60, 50, 50, 30],
  [-38, 49.5, 49.5, 30],
  [-16, 48, 48, 29.5], // head of the labels
  [2, 41, 36, 26],
  [18, 33, 26, 21], // the waist, where a hand goes
  [36, 36, 23, 20],
  [51, 29, 20, 18],
  [61, 16, 16, 15], // neck
  [68, 15, 15, 15],
];
const LABEL = [2, 6]; // sections the labels run between

// Once round the bottle, as [thickness (x), width (z)], from the middle of the
// front face toward the trigger side.
const RING = [
  [1, 0], [0.97, 0.6], [0.79, 0.9], [0.4, 1], [0, 1], [-0.4, 1], [-0.79, 0.9], [-0.97, 0.6],
  [-1, 0], [-0.97, -0.6], [-0.79, -0.9], [-0.4, -1], [0, -1], [0.4, -1], [0.79, -0.9], [0.97, -0.6],
];
const FRONT_FACE = [14, 15, 0, 1];
const BACK_FACE = [6, 7, 8, 9];

// One side crushed in, between `from` and `to` and hardest at `at`: `depth` off
// the width on that side, and the broad faces stoved in beside it.
function squash(x, y, z, a, b, { side, from, at, to, depth, face }) {
  const reach = y < at ? clamp((y - from) / (at - from), 0, 1) : clamp((to - y) / (to - at), 0, 1);
  const near = clamp(b * side, 0, 1);
  // The fold runs aslant: what is on the front goes in a little higher.
  const slant = clamp(reach * (1 + 0.25 * a), 0, 1);
  const inward = depth * slant * near ** 1.5;
  const stove = face * reach * (a > 0 ? 1 : 0.45) * [0.6, 1, 0.35][b * side > 0.7 ? 2 : b * side > -0.2 ? 1 : 0];
  return [x - Math.sign(x) * Math.min(Math.abs(x) * 0.6, stove * Math.abs(a)), y, z - side * inward];
}

function bottleGeometry(dent) {
  const rings = SECTIONS.map(([y, back, front, thick]) =>
    RING.map(([a, b]) => squash(a * thick, y, b * (b > 0 ? front : back), a, b, dent)),
  );
  const body = { positions: [], uvs: [] };
  const labels = { positions: [], uvs: [] };
  const put = (soup, ...corners) => {
    for (const [p, uv] of corners) {
      soup.positions.push(...p);
      soup.uvs.push(...uv);
    }
  };

  // The label texture holds the front on its left half and the back on its right.
  const [low, high] = LABEL.map((i) => SECTIONS[i][0]);
  const printed = (i, k, front) => {
    const across = clamp(RING[k][1] / 0.9, -1, 1) / 2;
    const u = front ? 0.25 - across / 2 : 0.75 + across / 2;
    return [rings[i][k], [u, (SECTIONS[i][0] - low) / (high - low)]];
  };
  const bare = (p) => [p, [0, 0]];

  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < RING.length; k++) {
      const j = (k + 1) % RING.length;
      const front = FRONT_FACE.includes(k);
      const label = i >= LABEL[0] && i < LABEL[1] && (front || BACK_FACE.includes(k));
      const corner = label ? (s, n) => printed(s, n, front) : (s, n) => bare(rings[s][n]);
      const soup = label ? labels : body;
      const [a, b, c, d] = [corner(i, k), corner(i + 1, k), corner(i + 1, j), corner(i, j)];
      put(soup, a, b, c);
      put(soup, a, c, d);
    }
  }
  // The base, a little hollow.
  const middle = bare([0, SECTIONS[0][0] + 3, 0]);
  for (let k = 0; k < RING.length; k++) {
    put(body, middle, bare(rings[0][k]), bare(rings[0][(k + 1) % RING.length]));
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([...body.positions, ...labels.positions], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([...body.uvs, ...labels.uvs], 2));
  const split = body.positions.length / 3;
  geo.addGroup(0, split, 0);
  geo.addGroup(split, labels.positions.length / 3, 1);
  return toCreasedNormals(geo, CREASE).scale(MM, MM, MM);
}

// ---------------------------------------------------------------- the spray head

// A flat part cut to an outline seen from the side, given as [z, y] points, with
// its edges chamfered.
function slab(outline, thick, chamfer) {
  const shape = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)));
  const depth = thick - chamfer * 2;
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelThickness: chamfer,
    bevelSize: chamfer,
    bevelOffset: -chamfer,
    bevelSegments: 1,
  })
    .translate(0, 0, -depth / 2)
    .rotateY(-Math.PI / 2);
}

const HOUSING = [
  [-13, 78], [14, 78], [16, 94], [20, 99], [41, 101], [41, 119], [30, 121],
  [8, 125], [-12, 122], [-28, 112], [-36, 97], [-28, 94], [-20, 103], [-13, 96],
];

// The trigger hangs from under the barrel, clear of the neck. Each has been broken.
const TRIGGERS = [
  { // snapped short
    outline: [[22, 102], [33, 102], [36, 86], [37, 70], [34, 73], [32, 64], [29, 71], [27, 67], [25, 84]],
    wrench: 0,
  },
  { // bent outward and to one side
    outline: [
      [22, 102], [33, 102], [36.5, 84], [38, 70], [47, 56], [49.5, 40],
      [40, 37], [38, 52], [28, 67], [26, 82],
    ],
    wrench: 0.28,
  },
  { // folded back toward the neck
    outline: [
      [22, 102], [33, 102], [37, 84], [38.5, 69], [31, 61], [20, 51],
      [16, 59], [24, 67], [28, 73], [26, 84],
    ],
    wrench: -0.3,
  },
  { // snapped lower down
    outline: [
      [22, 102], [33, 102], [36, 86], [37.5, 66], [40, 52], [36, 56], [34.5, 47], [31, 55],
      [28.5, 51], [28, 66], [26, 84],
    ],
    wrench: 0,
  },
];

function headGeometry({ outline, wrench }) {
  const trigger = slab(outline, 11, 2);
  const pos = trigger.attributes.position;
  // Below the break it is pushed out of line.
  for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) + Math.max(0, 72 - pos.getY(i)) * wrench);

  const parts = [
    new THREE.CylinderGeometry(19.5, 19.5, 5, 12).translate(0, 63.5, 0), // flange
    new THREE.CylinderGeometry(17.5, 18, 14, 12).translate(0, 72.5, 0), // screw collar
    slab(HOUSING, 28, 4),
    new THREE.CylinderGeometry(9.5, 10.5, 9, 8).rotateY(Math.PI / 8).rotateX(Math.PI / 2).translate(0, 110, 45.5), // nozzle
    trigger,
  ].map((part) => (part.index ? part.toNonIndexed() : part));
  const geo = mergeGeometries(parts);
  geo.clearGroups();
  return toCreasedNormals(geo, CREASE).scale(MM, MM, MM);
}

// ---------------------------------------------------------------- shared shapes

const DENTS = [
  { side: -1, from: -100, at: -60, to: -10, depth: 22, face: 9 },
  { side: 1, from: -84, at: -38, to: 4, depth: 21, face: 8 },
  { side: -1, from: -62, at: -16, to: 20, depth: 17, face: 10 },
  { side: 1, from: -110, at: -84, to: -34, depth: 19, face: 10 },
];
const BOTTLES = DENTS.map(bottleGeometry);
const HEADS = TRIGGERS.map(headGeometry);

// ---------------------------------------------------------------- print

const LABEL_W = 90; // mm
const LABEL_H = 92;
const CREAM = '#ece6d3';
const INK = '#26303f';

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

// A glint: a four pointed star.
function glint(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

// The pictures, each about 56 x 36 mm, drawn about (0, 0).
const PICTURES = {
  // A lemon and a cut half.
  citrus(ctx, { rind, pith, flesh }) {
    ctx.fillStyle = '#58803f';
    ctx.beginPath();
    ctx.moveTo(-8, -10);
    ctx.quadraticCurveTo(0, -23, 17, -17);
    ctx.quadraticCurveTo(7, -5, -8, -10);
    ctx.fill();
    ctx.strokeStyle = '#9db376';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(-6, -11);
    ctx.quadraticCurveTo(3, -16, 12, -16);
    ctx.stroke();
    ctx.save();
    ctx.translate(-9, 0);
    ctx.rotate(-0.35);
    oval(ctx, 0, 0, 17, 12.5, rind);
    oval(ctx, 16.5, 0, 3.5, 2.8, rind);
    oval(ctx, -16.5, 0, 3, 2.6, rind);
    oval(ctx, -5, -4.5, 7, 3.4, pith);
    ctx.restore();
    // The cut half.
    const [x, y] = [13, 5];
    oval(ctx, x, y, 14, 14, rind);
    oval(ctx, x, y, 12, 12, '#f6efd2');
    ctx.fillStyle = flesh;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a + TAU / 16) * 1.8, y + Math.sin(a + TAU / 16) * 1.8);
      ctx.arc(x, y, 10.4, a + 0.07, a + TAU / 8 - 0.07);
      ctx.fill();
    }
  },
  // Water thrown up off a surface.
  splash(ctx, { rind, pith, flesh }) {
    const crown = (r, squat, fill, points) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let k = 0; k <= points * 2; k++) {
        const a = (k / (points * 2)) * TAU;
        const d = k % 2 ? r * 0.58 : r * (1 + 0.18 * Math.sin(k * 2.7));
        const next = ((k + 1) / (points * 2)) * TAU;
        const e = k % 2 ? r * (1 + 0.18 * Math.sin((k + 1) * 2.7)) : r * 0.58;
        if (k === 0) ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d * squat);
        ctx.quadraticCurveTo(
          Math.cos((a + next) / 2) * r * 0.62,
          Math.sin((a + next) / 2) * r * 0.62 * squat,
          Math.cos(next) * e,
          Math.sin(next) * e * squat,
        );
      }
      ctx.fill();
    };
    crown(27, 0.66, rind, 11);
    crown(20, 0.66, flesh, 9);
    oval(ctx, 0, 1, 10, 6.5, pith);
    for (const [x, y, r] of [[-25, -13, 2.6], [-16, -17, 1.5], [21, -15, 3.2], [28, -5, 1.4], [25, 13, 2], [-27, 11, 1.7]]) {
      oval(ctx, x, y, r, r, rind);
      oval(ctx, x - r * 0.3, y - r * 0.3, r * 0.35, r * 0.35, CREAM);
    }
    glint(ctx, 1, -1, 9, '#f4f2e8');
    glint(ctx, -12, 7, 4, '#f4f2e8');
  },
};

function front(ctx, { brand, scent, line, picture, main, deep, accent, ...fruit }) {
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, LABEL_W, LABEL_H);
  // The brand on a deep band that dips in the middle.
  ctx.fillStyle = deep;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(LABEL_W, 0);
  ctx.lineTo(LABEL_W, 23);
  ctx.quadraticCurveTo(45, 35, 0, 23);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 24.5);
  ctx.quadraticCurveTo(45, 36.5, LABEL_W, 24.5);
  ctx.stroke();
  text(ctx, brand, 45, 19, 18, CREAM, 76, 'italic bold');
  text(ctx, 'KITCHEN', 45, 40.5, 9.5, INK, 70);
  text(ctx, 'CLEANER  &  DEGREASER', 45, 46, 4.6, deep, 74);
  ctx.save();
  ctx.translate(42, 60.5);
  ctx.scale(0.74, 0.74);
  PICTURES[picture](ctx, fruit);
  ctx.restore();
  // A roundel with the claim in it.
  oval(ctx, 76, 55, 10, 10, accent);
  text(ctx, 'CUTS', 76, 53.5, 4.6, CREAM, 17);
  text(ctx, 'GREASE', 76, 58.5, 4.6, CREAM, 17);
  ctx.fillStyle = main;
  ctx.fillRect(0, 78, LABEL_W, LABEL_H - 78);
  ctx.fillStyle = deep;
  ctx.fillRect(0, 78, LABEL_W, 1.4);
  text(ctx, scent, 40, 87.5, 6.4, INK, 62);
  text(ctx, '750 ml', 80, 87.5, 4.6, INK, 16);
  text(ctx, line, 45, 76.3, 3.8, INK, 66, 'italic bold');
}

function back(ctx, { brand, scent, main, deep, accent }) {
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, LABEL_W, LABEL_H);
  ctx.fillStyle = deep;
  ctx.fillRect(0, 0, LABEL_W, 11);
  text(ctx, `${brand}  ${scent}`, 45, 7.8, 5.4, CREAM, 80);
  const left = (words, y, size = 3.1, face = '') => text(ctx, words, 5, y, size, INK, 80, face, 'left');
  left('HOW TO USE', 16.5, 3.8, 'bold');
  left('Turn nozzle to SPRAY. Mist on to the surface from', 20.8);
  left('20 cm, leave for a minute, then wipe with a damp', 24.4);
  left('cloth. Rinse food areas. Not for bare wood.', 28);
  // The table.
  const rows = [
    ['CONTAINS', 'per 100 g'],
    ['Water', '> 90 g'],
    ['Anionic surfactant', '< 5 g'],
    ['Non-ionic surfactant', '< 5 g'],
    ['Citric acid', '1.8 g'],
    ['Perfume', '0.3 g'],
    ['Preservative', '0.05 g'],
  ];
  const TOP = 31;
  const ROW = 5;
  ctx.fillStyle = main;
  ctx.fillRect(5, TOP, 80, ROW);
  ctx.fillStyle = '#dcd5c0';
  for (let k = 2; k < rows.length; k += 2) ctx.fillRect(5, TOP + k * ROW, 80, ROW);
  rows.forEach(([name, amount], k) => {
    const y = TOP + k * ROW + 3.7;
    const face = k ? '' : 'bold';
    text(ctx, name, 7, y, 3.3, INK, 54, face, 'left');
    text(ctx, amount, 83, y, 3.3, INK, 20, face, 'right');
  });
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.5;
  ctx.strokeRect(5, TOP, 80, rows.length * ROW);
  ctx.beginPath();
  for (let k = 1; k < rows.length; k++) {
    ctx.moveTo(5, TOP + k * ROW);
    ctx.lineTo(85, TOP + k * ROW);
  }
  ctx.moveTo(62, TOP);
  ctx.lineTo(62, TOP + rows.length * ROW);
  ctx.stroke();
  // A warning in a red diamond.
  ctx.save();
  ctx.translate(13, 76);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = '#ab3b31';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(-5.5, -5.5, 11, 11);
  ctx.restore();
  text(ctx, '!', 13, 79, 9, INK, 6);
  const warn = (words, y, face = '') => text(ctx, words, 23, y, 3.1, INK, 31, face, 'left');
  warn('WARNING', 71.5, 'bold');
  warn('Irritates eyes.', 75.5);
  warn('Keep away from', 79.2);
  warn('children.', 82.9);
  // Bar code.
  ctx.fillStyle = '#f8f5ea';
  ctx.fillRect(57, 68, 28, 20);
  ctx.fillStyle = '#1f1d1b';
  for (let k = 0, x = 59; x < 82.5; k++) {
    const bar = [0.5, 1.3, 0.5, 0.9, 0.5][k % 5];
    ctx.fillRect(x, 70, bar, 13);
    x += bar + [0.8, 0.5, 1.1][k % 3];
  }
  text(ctx, '5 018274 663901', 71, 86.8, 3, '#1f1d1b', 26, '');
  left('Sudworth Home Care, Unit 4, Mill Lane', 89.8, 2.6);
  ctx.fillStyle = accent;
  ctx.fillRect(5, 65, 80, 0.8);
}

const labelTexture = (design) =>
  canvasTexture(256, 128, (ctx, w, h) => {
    [front, back].forEach((side, i) => {
      ctx.save();
      ctx.translate((i * w) / 2, 0);
      ctx.beginPath();
      ctx.rect(0, 0, w / 2, h);
      ctx.clip();
      ctx.scale(w / 2 / LABEL_W, h / LABEL_H); // from here on, millimetres on the bottle
      side(ctx, design);
      ctx.restore();
    });
  });

// `bottle` and `head` are the colours of the plastic; the rest are the inks.
const SKINS = [
  {
    bottle: '#d3ae37', head: '#4d7f55', brand: 'ZINDLE', scent: 'FRESH LEMON', line: 'with real citrus oils',
    picture: 'citrus', main: '#dcbc4a', deep: '#3f6b49', accent: '#c4622f',
    rind: '#dcb52f', pith: '#efd878', flesh: '#e5c54c',
  },
  {
    bottle: '#4690a8', head: '#dedacd', brand: 'SQUEAKLY', scent: 'OCEAN BURST', line: 'no scrubbing, no streaks',
    picture: 'splash', main: '#8fbcc6', deep: '#2d5673', accent: '#c34f3c',
    rind: '#4c93ae', pith: '#c5e0e2', flesh: '#85bccb',
  },
  {
    bottle: '#7fa048', head: '#b2483a', brand: 'ZINDLE', scent: 'ZESTY LIME', line: 'with real citrus oils',
    picture: 'citrus', main: '#a9bf63', deep: '#35604f', accent: '#b4532f',
    rind: '#6f9a3c', pith: '#bcd47c', flesh: '#a8c257',
  },
  {
    bottle: '#c96d34', head: '#3b5683', brand: 'SQUEAKLY', scent: 'ORANGE POWER', line: 'for hobs, sinks and tops',
    picture: 'splash', main: '#dc9a4c', deep: '#34487a', accent: '#a83f35',
    rind: '#d3772c', pith: '#f0c474', flesh: '#e49a3e',
  },
].map(({ bottle, head, ...design }) => ({
  body: [
    kind('plastic', { color: bottle, roughness: 0.38 }),
    kind('paper', { map: labelTexture(design), roughness: 0.55 }),
  ],
  head: kind('plastic', { color: head, roughness: 0.45 }),
}));

export default function makeSprayBottle() {
  const skin = pick(SKINS);
  const meshes = [new THREE.Mesh(pick(BOTTLES), skin.body), new THREE.Mesh(pick(HEADS), skin.head)];
  // Now and then it has come down on its front.
  if (Math.random() < 0.25) for (const mesh of meshes) mesh.rotation.y = Math.PI;
  return { obj: group(...meshes), groundY: 0.03, lie: meta.lie };
}
