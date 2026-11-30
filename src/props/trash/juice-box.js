import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';

export const meta = {
  name: 'juice box',
  ready: true,
  size: [0.11, 0.04, 0.07],
  lie: 'flat',
  notes: 'Small carton squeezed in the middle, corners crushed, bendy straw still in and bent over. Lies front up. One mesh, two draws (card and plastic straw).',
};

// ---------------------------------------------------------------- shape
// Built in millimetres (the crease finder rounds to 0.01 of a unit) and scaled
// to metres at the end. The carton lies on its back: +x is toward its top, +y is
// out of its front, z is across it.

const W = 256; // the print atlas, square
const FACE_H = 168; // canvas pixels for the 102 mm height of the carton
const FOOT = -52; // x of the carton's bottom end
const TALL = 102;
const HALF_W = 32.5;
const HALF_T = 20;

const px = (x, y) => [x / W, 1 - y / W];
// Where each panel sits in the atlas: [left, top, width, height].
const PANELS = {
  front: [0, 0, 104, FACE_H],
  back: [104, 0, 104, FACE_H],
  side: [208, 0, 48, FACE_H],
  top: [0, FACE_H, 104, 64],
  bottom: [104, FACE_H, 104, 64],
  flap: [208, FACE_H, 48, 64],
  seam: [0, 232, 104, 24],
};
// u and v run 0..1 across and down a panel.
const on = (panel, u, v) => {
  const [left, top, w, h] = PANELS[panel];
  return px(left + 0.5 + u * (w - 1), top + 0.5 + v * (h - 1));
};

// The straw goes in here, on the top end: [y, z].
const HOLE = [3, 15];

// Round a cross-section: [across (z), through (y)], each -1..1. Five points over
// the front, one down the side, five under the back, one up the other side.
const RING = [
  [-1, 1], [-0.5, 1], [0, 1], [0.5, 1], [1, 1], [1, 0],
  [1, -1], [0.5, -1], [0, -1], [-0.5, -1], [-1, -1], [-1, 0],
];
const MIRRORED = [4, 3, 2, 1, 0, 11, 10, 9, 8, 7, 6, 5];
// The face between each point and the next, and how far across it they are.
const BANDS = [
  ['front', 0, 0.25], ['front', 0.25, 0.5], ['front', 0.5, 0.75], ['front', 0.75, 1],
  ['side', 0, 0.5], ['side', 0.5, 1],
  ['back', 0, 0.25], ['back', 0.25, 0.5], ['back', 0.5, 0.75], ['back', 0.75, 1],
  ['side', 0, 0.5], ['side', 0.5, 1],
];

// Cross-sections from the bottom end to the top.
//   x     along the carton
//   w     half width; t and b how high the front and back stand
//   skew  how far the fold line slants from one edge to the other
//   dent  ring point: [along, up, across]
const STATIONS = [
  { x: FOOT, w: 31.5, t: 20, b: -20, skew: 0, dent: { 0: [7, -9, 6], 4: [2, -2, -2], 10: [3, 3, 3], 6: [1, 0, -1] } },
  { x: -40, w: 32.5, t: 20, b: -20, skew: 2, dent: { 0: [0, -3, 2], 2: [0, 0.8, 0] } },
  { x: -19, w: 33.5, t: 18, b: -19.5, skew: -3, dent: { 2: [0, -2, 0], 3: [2, -5, 0], 5: [0, 0, 1.5] } },
  { x: -3, w: 24.5, t: 15, b: -16.5, skew: 5, dent: { 1: [0, -4, 0], 2: [2, -8.5, 0], 3: [0, -2, 0], 5: [0, -2, -3], 11: [0, 3, 2], 8: [0, 2.5, 0] } },
  { x: 14, w: 31, t: 19, b: -19.5, skew: -4, dent: { 1: [-3, -6, 0], 2: [0, -2.5, 0], 4: [0, -2, 0], 11: [0, 0, -1.5] } },
  { x: 36, w: 32.5, t: 20, b: -20, skew: 1.5, dent: { 4: [0, -2.5, -1.5], 2: [0, 0.5, 0] } },
  { x: FOOT + TALL, w: 31.5, t: 19.5, b: -20, skew: 0, dent: { 4: [-8, -10, -7], 0: [-2, -2, 2], 10: [-4, 4, 4], 6: [-1, 0, -1], 3: [-1, -2, 0] } },
];

// `k` scales how hard it was squeezed and crushed, `mirror` which hand did it.
function ringOf(station, k, mirror) {
  const w = HALF_W + (station.w - HALF_W) * k;
  const t = HALF_T + (station.t - HALF_T) * k;
  const b = -HALF_T + (station.b + HALF_T) * k;
  return RING.map(([a, c], i) => {
    // A mirrored copy takes the dents from the other side of the carton.
    const [dx, dy, dz] = station.dent[mirror > 0 ? i : MIRRORED[i]] ?? [0, 0, 0];
    return [
      station.x + a * station.skew * mirror + dx * k,
      (c > 0 ? t : c < 0 ? b : (t + b) / 2) + dy * k,
      a * w + dz * mirror * k,
    ];
  });
}

const at = (p, uv) => ({ p, uv });
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function soup() {
  const positions = [];
  const uvs = [];
  const tri = (...corners) => {
    for (const c of corners) {
      positions.push(...c.p);
      uvs.push(...c.uv);
    }
  };
  // Split along the shorter way across, as stiff board folds.
  const quad = (a, b, c, d) => {
    if (gap(a.p, c.p) <= gap(b.p, d.p)) {
      tri(a, b, c);
      tri(a, c, d);
    } else {
      tri(a, b, d);
      tri(b, c, d);
    }
  };
  // A thin flap, seen from both sides.
  const sheet = (a, b, c) => {
    tri(a, b, c);
    tri(a, c, b);
  };
  return { positions, uvs, tri, quad, sheet };
}

function body(card, { k, mirror, ear }) {
  const rings = STATIONS.map((s) => ringOf(s, k, mirror));

  // ---- the four long faces
  for (let s = 0; s < rings.length - 1; s++) {
    const v0 = 1 - (STATIONS[s].x - FOOT) / TALL;
    const v1 = 1 - (STATIONS[s + 1].x - FOOT) / TALL;
    BANDS.forEach(([face, u0, u1], i) => {
      const j = (i + 1) % RING.length;
      card.quad(
        at(rings[s][i], on(face, u0, v0)),
        at(rings[s][j], on(face, u1, v0)),
        at(rings[s + 1][j], on(face, u1, v1)),
        at(rings[s + 1][i], on(face, u0, v1)),
      );
    });
  }

  // ---- the two ends, each pushed in a little
  const end = (ring, panel, out) => {
    const middle = ring.reduce((sum, p) => sum.map((v, i) => v + p[i] / ring.length), [0, 0, 0]);
    middle[0] = (out > 0 ? FOOT + TALL : FOOT) - out * 1.5 * k;
    const uv = (i) => on(panel, (1 - out * RING[i][0]) / 2, (1 - RING[i][1]) / 2);
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      const [first, second] = out > 0 ? [i, j] : [j, i];
      card.tri(at(middle, on(panel, 0.5, 0.5)), at(ring[first], uv(first)), at(ring[second], uv(second)));
    }
    return middle;
  };
  const top = rings[rings.length - 1];
  const crown = end(top, 'top', 1);
  end(rings[0], 'bottom', -1);

  // ---- the sealed seam across the top, bent over to one side
  const seam = [top[11], crown, top[5]].map(([x, y, z]) => [x, y, z * 0.97]);
  const lip = seam.map(([x, y, z], i) => [x + [3.5, 5, 3][i], y - [1, 2.5, 1.5][i], z * 0.96]);
  for (let i = 0; i < 2; i++) {
    const a = at(seam[i], on('seam', i / 2, 1));
    const b = at(seam[i + 1], on('seam', (i + 1) / 2, 1));
    const c = at(lip[i + 1], on('seam', (i + 1) / 2, 0));
    const d = at(lip[i], on('seam', i / 2, 0));
    card.sheet(a, b, c);
    card.sheet(a, c, d);
  }

  // ---- the ears: corner flaps folded down the sides from the top, one come
  // unstuck and standing out
  const last = rings.length - 1;
  for (const [side, front, back] of [[5, 4, 6], [11, 0, 10]]) {
    const out = side === 5 ? 1 : -1;
    const loose = out === mirror ? ear : 1;
    const a = [top[front][0], top[front][1], top[front][2] + out * 0.4];
    const b = [top[back][0], top[back][1], top[back][2] + out * 0.4];
    const under = rings[last - 1][side];
    const tip = [top[side][0] - 18, (a[1] + b[1]) / 2 - 1, under[2] + out * loose];
    card.sheet(at(a, on('flap', 0, 0)), at(b, on('flap', 1, 0)), at(tip, on('flap', 0.5, 1)));
  }
}

// ---------------------------------------------------------------- straw
// A path of [x, y, z, radius]. The pleats of the bend are rings in and out.

const SIDES = 6;
const THIN = 3;
const PLEAT = 4.1;
const STEM = [[42, HOLE[0], HOLE[1], THIN], [55, 5.5, HOLE[1], THIN]];

const STRAWS = {
  // Over and out to one side, its end resting on the sand.
  out: [
    ...STEM,
    [56.8, 6.8, 15.4, PLEAT], [58.2, 7.8, 16.2, THIN], [59.8, 8.8, 17.6, PLEAT], [61, 9, 19.4, THIN],
    [62.2, 8.6, 21.4, PLEAT], [63, 7.4, 23.4, THIN],
    [64.5, -3, 31, THIN], [65.5, -16.8, 41, THIN],
  ],
  // Doubled back across the end.
  across: [
    ...STEM,
    [57, 6.6, 14.6, PLEAT], [58.6, 7.4, 13.4, THIN], [60.2, 7.8, 11.6, PLEAT], [61.2, 7.6, 9.4, THIN],
    [61.8, 6.8, 7, PLEAT], [62, 5.6, 4.8, THIN],
    [62.5, -5, -4, THIN], [63, -16.8, -17, THIN],
  ],
  // Barely bent, kinked down near its end.
  kinked: [
    ...STEM,
    [56.8, 6.2, 15.6, PLEAT], [58.4, 6.8, 16.2, THIN], [60, 7.2, 17, PLEAT], [61.6, 7.2, 17.8, THIN],
    [63.2, 6.8, 18.8, PLEAT], [64.8, 6, 20, THIN],
    [69, 2, 26, THIN], [62, -16.8, 40, THIN],
  ],
};

function drinkingStraw(plastic, path) {
  const points = path.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const way = (i) => points[Math.min(i + 1, points.length - 1)].clone().sub(points[Math.max(i - 1, 0)]).normalize();
  const across = new THREE.Vector3(0, 0, 1);
  const rings = points.map((point, i) => {
    const tangent = way(i);
    across.addScaledVector(tangent, -across.dot(tangent)).normalize();
    const other = tangent.clone().cross(across);
    return Array.from({ length: SIDES }, (_, s) => {
      const turn = (s / SIDES) * TAU;
      return point
        .clone()
        .addScaledVector(across, Math.cos(turn) * path[i][3])
        .addScaledVector(other, Math.sin(turn) * path[i][3])
        .toArray();
    });
  });
  for (let i = 0; i < rings.length - 1; i++) {
    for (let s = 0; s < SIDES; s++) {
      const t = (s + 1) % SIDES;
      // The stripe runs along two of the six faces.
      const u = (s + 0.5) / SIDES;
      const v = i / (rings.length - 1);
      const skin = (p) => at(p, [u, v]);
      plastic.quad(skin(rings[i][s]), skin(rings[i][t]), skin(rings[i + 1][t]), skin(rings[i + 1][s]));
    }
  }
  // The open mouth of it, seen as a dark hole.
  const mouth = rings[rings.length - 1];
  const dark = (p) => at(p, [0.97, 0.5]);
  const deep = points[points.length - 1].clone().addScaledVector(way(points.length - 1), -3).toArray();
  for (let s = 0; s < SIDES; s++) plastic.tri(dark(deep), dark(mouth[s]), dark(mouth[(s + 1) % SIDES]));
}

function boxGeometry(shape) {
  const card = soup();
  const plastic = soup();
  body(card, shape);
  drinkingStraw(plastic, STRAWS[shape.straw]);

  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([...card.positions, ...plastic.positions], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([...card.uvs, ...plastic.uvs], 2));
  const cards = card.positions.length / 3;
  geo.addGroup(0, cards, 0);
  geo.addGroup(cards, plastic.positions.length / 3, 1);
  // Folds in the board stay sharp; the pleats of the straw too.
  geo = toCreasedNormals(geo, THREE.MathUtils.degToRad(28));
  geo.computeBoundingBox();
  const centre = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-centre.x, -centre.y, -centre.z).scale(0.001, 0.001, 0.001);
  geo.computeBoundingBox();
  return { geo, groundY: geo.boundingBox.max.y };
}

// ---------------------------------------------------------------- shared

const SHAPES = [
  { k: 1, mirror: 1, ear: 5, straw: 'out' },
  { k: 0.85, mirror: -1, ear: 6, straw: 'across' },
  { k: 1.12, mirror: -1, ear: 4.5, straw: 'out' },
  { k: 0.95, mirror: 1, ear: 6, straw: 'kinked' },
].map(boxGeometry);

// ---------------------------------------------------------------- print

const CREAM = '#f0e9d2';
const INK = '#2b2723';

function words(ctx, text, x, y, size, fill, { max = 96, font = 'sans-serif', weight = 'bold' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y, max);
}

function disc(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function oval(ctx, x, y, rx, ry, turn, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
  ctx.fill();
}

function leaf(ctx, x, y, long, turn) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.fillStyle = '#4f7d34';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(long * 0.5, -long * 0.45, long, 0);
  ctx.quadraticCurveTo(long * 0.5, long * 0.45, 0, 0);
  ctx.fill();
  ctx.strokeStyle = '#a9c26a';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(2, 0);
  ctx.lineTo(long * 0.82, 0);
  ctx.stroke();
  ctx.restore();
}

// The pictures, each about 90 px wide round (x, y).
const FRUIT = {
  orange(ctx, x, y) {
    leaf(ctx, x - 8, y - 27, 28, -2.6);
    leaf(ctx, x - 8, y - 27, 32, -0.55);
    disc(ctx, x - 10, y - 2, 28, '#e07d1f');
    disc(ctx, x - 19, y - 13, 7, '#f0a23c');
    for (const [dx, dy] of [[-24, 4], [-12, 12], [-2, -16], [-18, -4], [2, -4], [-28, -8]]) disc(ctx, x + dx, y + dy, 0.9, '#b9601a');
    disc(ctx, x - 10, y - 27, 2.5, '#6b5a24');
    // A cut half in front.
    const cx = x + 17;
    const cy = y + 11;
    disc(ctx, cx, cy, 24, '#e07d1f');
    disc(ctx, cx, cy, 21, CREAM);
    ctx.fillStyle = '#f09a26';
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a + 0.35) * 3.5, cy + Math.sin(a + 0.35) * 3.5);
      ctx.arc(cx, cy, 18.5, a + 0.07, a + TAU / 9 - 0.07);
      ctx.fill();
    }
    disc(ctx, cx, cy, 2.5, CREAM);
  },
  apple(ctx, x, y) {
    const apple = (cx, cy, r, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.68);
      ctx.bezierCurveTo(cx + r * 1.4, cy - r * 1.3, cx + r * 1.25, cy + r * 0.9, cx + r * 0.3, cy + r);
      ctx.quadraticCurveTo(cx, cy + r * 0.82, cx - r * 0.3, cy + r);
      ctx.bezierCurveTo(cx - r * 1.25, cy + r * 0.9, cx - r * 1.4, cy - r * 1.3, cx, cy - r * 0.68);
      ctx.fill();
    };
    ctx.strokeStyle = '#6a4526';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 9, y - 18);
    ctx.quadraticCurveTo(x - 9, y - 30, x - 3, y - 35);
    ctx.stroke();
    leaf(ctx, x - 8, y - 28, 30, -0.25);
    apple(x - 10, y, 28, '#b8362c');
    oval(ctx, x - 24, y - 7, 4, 10, 0.4, '#d66a4c');
    // A cut half in front.
    apple(x + 18, y + 13, 22, '#b8362c');
    apple(x + 18, y + 13.5, 18.5, '#f1e6bd');
    for (const side of [-1, 1]) oval(ctx, x + 18 + side * 4, y + 13, 2.2, 4.5, side * -0.4, '#5a3a22');
    ctx.fillStyle = '#6a4526';
    ctx.fillRect(x + 17.3, y - 3, 1.4, 8);
  },
  berry(ctx, x, y) {
    leaf(ctx, x - 4, y - 22, 36, -2.75);
    leaf(ctx, x - 4, y - 22, 40, -0.4);
    leaf(ctx, x - 4, y - 24, 22, -1.5);
    ctx.strokeStyle = '#5c7436';
    ctx.lineWidth = 2;
    const berries = [[-22, -6, 12], [2, -10, 13], [23, -3, 11], [-12, 11, 13], [12, 12, 14], [-1, 29, 11]];
    for (const [dx, dy] of berries) {
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 24);
      ctx.quadraticCurveTo(x + dx * 0.4, y - 14, x + dx, y + dy);
      ctx.stroke();
    }
    for (const [dx, dy, r] of berries) {
      disc(ctx, x + dx, y + dy, r, '#2f2140');
      disc(ctx, x + dx, y + dy, r - 1.5, '#4a2f66');
      disc(ctx, x + dx - r * 0.35, y + dy - r * 0.35, r * 0.24, '#a98fc4');
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        disc(ctx, x + dx + 2 + Math.cos(a) * 2.2, y + dy + 3 + Math.sin(a) * 2.2, 0.9, '#c7a66a');
      }
    }
  },
  strawberry(ctx, x, y) {
    const berry = (cx, cy, r, turn) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(turn);
      ctx.fillStyle = '#c2332f';
      ctx.beginPath();
      ctx.moveTo(0, r * 1.2);
      ctx.bezierCurveTo(-r * 0.6, r * 0.95, -r * 1.35, -r * 0.2, -r * 0.85, -r * 0.7);
      ctx.quadraticCurveTo(0, -r * 1.2, r * 0.85, -r * 0.7);
      ctx.bezierCurveTo(r * 1.35, -r * 0.2, r * 0.6, r * 0.95, 0, r * 1.2);
      ctx.fill();
      for (let row = 0; row < 4; row++) {
        for (let i = -1.5 + (row % 2) * 0.5; i <= 1.5; i++) {
          oval(ctx, i * r * 0.46 * (1 - row * 0.17), -r * 0.4 + row * r * 0.36, 1, 1.7, 0, '#f0cd6c');
        }
      }
      for (let i = 0; i < 5; i++) leaf(ctx, 0, -r * 0.85, r * 0.75, -Math.PI * (i / 4) * 1.2 + 0.32);
      ctx.restore();
    };
    berry(x - 13, y - 5, 24, -0.25);
    berry(x + 18, y + 9, 20, 0.3);
    // Blossom beside them.
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      disc(ctx, x - 24 + Math.cos(a) * 6, y + 24 + Math.sin(a) * 6, 4.8, CREAM);
    }
    disc(ctx, x - 24, y + 24, 3.5, '#d9a52c');
  },
};

function barcode(ctx, x, y, w, h) {
  ctx.fillStyle = CREAM;
  ctx.fillRect(x - 3, y - 3, w + 6, h + 11);
  ctx.fillStyle = INK;
  let at = x;
  for (let i = 0; at < x + w - 2; i++) {
    const bar = [1, 2, 1, 1, 3, 1, 2][i % 7] * 0.8;
    ctx.fillRect(at, y, bar, h);
    at += bar + [1, 1, 2, 1][i % 4] * 0.8;
  }
  words(ctx, '5 027 113 0928', x + w / 2, y + h + 6, 6, INK, { max: w, weight: 'normal' });
}

// A wavy band across a panel, from `y` down to `bottom`.
function wave(ctx, left, w, y, bottom, rise, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.bezierCurveTo(left + w * 0.35, y - rise, left + w * 0.65, y + rise, left + w, y - rise * 0.3);
  ctx.lineTo(left + w, bottom);
  ctx.lineTo(left, bottom);
  ctx.fill();
}

function drawCarton(ctx, flavour) {
  const { sky, deep, accent, brand, name, fruit, share } = flavour;
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, W);

  // ---- front: brand across the top, the fruit, the flavour on a deep band
  ctx.save();
  ctx.beginPath();
  ctx.rect(...PANELS.front);
  ctx.clip();
  // Rays behind the fruit.
  ctx.fillStyle = accent;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    ctx.beginPath();
    ctx.moveTo(52, 80);
    ctx.arc(52, 80, 130, a, a + TAU / 34);
    ctx.fill();
  }
  disc(ctx, 52, 80, 40, CREAM);
  wave(ctx, 0, 104, 34, 0, 7, deep);
  words(ctx, brand, 52, 22, 18, CREAM, { font: 'serif', max: 78 });
  words(ctx, '· PRESSED & POURED ·', 52, 29, 6, accent, { max: 88 });
  wave(ctx, 0, 104, 119, FACE_H, 6, accent);
  wave(ctx, 0, 104, 123, FACE_H, 6, deep);
  FRUIT[fruit](ctx, 52, 80);
  words(ctx, name, 52, 140, 19, CREAM, { max: 94 });
  words(ctx, 'JUICE DRINK', 52, 152, 9.5, accent, { max: 90 });
  words(ctx, share, 40, 163, 7, CREAM, { max: 66 });
  words(ctx, '200 ml', 87, 163, 7.5, CREAM, { max: 30 });
  // The flash in the corner.
  ctx.fillStyle = deep;
  ctx.beginPath();
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU;
    const r = i % 2 ? 16 : 13.5;
    ctx.lineTo(85 + Math.cos(a) * r, 46 + Math.sin(a) * r);
  }
  ctx.fill();
  words(ctx, 'NO ADDED', 85, 44.5, 5.5, CREAM, { max: 23 });
  words(ctx, 'SUGAR', 85, 51.5, 6.5, CREAM, { max: 23 });
  ctx.restore();

  // ---- back: the story, what is in it, the bar code
  wave(ctx, 104, 104, 30, 0, -6, deep);
  words(ctx, brand, 156, 20, 16, CREAM, { font: 'serif', max: 90 });
  words(ctx, 'Hello, thirsty one!', 156, 42, 9, INK, { font: 'serif' });
  words(ctx, 'We squeeze it, we box it,', 156, 52, 6.5, INK, { weight: 'normal' });
  words(ctx, 'you drink the lot.', 156, 60, 6.5, INK, { weight: 'normal' });
  ctx.fillStyle = CREAM;
  ctx.fillRect(112, 66, 88, 52);
  words(ctx, 'NUTRITION per 100 ml', 156, 75, 7, INK, { max: 82 });
  [['Energy', '188 kJ'], ['Fat', '0 g'], ['Carbohydrate', '10.4 g'], ['  of which sugars', '9.8 g'], ['Salt', '0.01 g']].forEach(([what, much], i) => {
    ctx.fillStyle = deep;
    ctx.fillRect(115, 79 + i * 7.6, 82, 0.8);
    words(ctx, what, 134, 85.4 + i * 7.6, 6, INK, { max: 38, weight: 'normal' });
    words(ctx, much, 184, 85.4 + i * 7.6, 6, INK, { max: 24, weight: 'normal' });
  });
  words(ctx, 'SHAKE WELL BEFORE OPENING', 156, 128, 6.5, INK, { max: 90 });
  barcode(ctx, 134, 136, 44, 16);

  // ---- sides: the brand running up, with the small print
  const [side, , wide, tall] = PANELS.side;
  ctx.fillStyle = deep;
  ctx.fillRect(side, 0, wide, tall);
  ctx.fillStyle = accent;
  ctx.fillRect(side + 5, 0, 2, tall);
  ctx.fillRect(side + wide - 7, 0, 2, tall);
  ctx.save();
  ctx.translate(side + wide / 2, tall / 2);
  ctx.rotate(-Math.PI / 2);
  // Set toward the bottom end, clear of the squeezed middle and the ears.
  words(ctx, brand, -45, -2, 12, CREAM, { font: 'serif', max: 36 });
  words(ctx, name, -45, 8, 7.5, accent, { max: 36 });
  words(ctx, 'FROM CONCENTRATE', -45, 15, 5.5, CREAM, { max: 36 });
  ctx.restore();

  // ---- top end: the foil spot the straw goes through
  const [tl, tt, tw, th] = PANELS.top;
  ctx.fillStyle = deep;
  ctx.fillRect(tl, tt, tw, th);
  const spot = [tl + ((HALF_W - HOLE[1]) / (2 * HALF_W)) * tw, tt + ((HALF_T - HOLE[0]) / (2 * HALF_T)) * th];
  disc(ctx, spot[0], spot[1], 10, '#b9bcb8');
  disc(ctx, spot[0], spot[1], 6.5, '#d6d8d3');
  disc(ctx, spot[0], spot[1], 4, '#3a3532');
  words(ctx, 'PUSH STRAW', 74, tt + 24, 7, CREAM, { max: 50 });
  words(ctx, 'IN HERE', 74, tt + 33, 7, CREAM, { max: 50 });
  words(ctx, 'BEST BEFORE 14 MAY', 52, tt + 54, 6, accent, { max: 90 });

  // ---- bottom end: the folded flaps and the maker's marks
  const [bl, bt, bw, bh] = PANELS.bottom;
  ctx.fillStyle = CREAM;
  ctx.fillRect(bl, bt, bw, bh);
  ctx.strokeStyle = deep;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(bl, bt);
  ctx.lineTo(bl + 26, bt + bh / 2);
  ctx.lineTo(bl, bt + bh);
  ctx.moveTo(bl + bw, bt);
  ctx.lineTo(bl + bw - 26, bt + bh / 2);
  ctx.lineTo(bl + bw, bt + bh);
  ctx.moveTo(bl + 26, bt + bh / 2);
  ctx.lineTo(bl + bw - 26, bt + bh / 2);
  ctx.stroke();
  words(ctx, 'L 2208  07:41', bl + 52, bt + 22, 6.5, INK, { max: 50 });
  words(ctx, 'CARTON · RECYCLE', bl + 52, bt + 46, 6, deep, { max: 56 });

  // ---- the ears: a deep triangle edged in the accent
  const [fl, ft, fw, fh] = PANELS.flap;
  ctx.fillStyle = accent;
  ctx.fillRect(fl, ft, fw, fh);
  ctx.fillStyle = deep;
  ctx.beginPath();
  ctx.moveTo(fl + 5, ft);
  ctx.lineTo(fl + fw - 5, ft);
  ctx.lineTo(fl + fw / 2, ft + fh - 9);
  ctx.fill();

  // ---- the top seam, pressed in ridges
  const [sl, st, sw, sh] = PANELS.seam;
  ctx.fillStyle = CREAM;
  ctx.fillRect(sl, st, sw, sh);
  ctx.fillStyle = '#cfc8b2';
  for (let x = sl + 3; x < sl + sw; x += 6) ctx.fillRect(x, st, 2, sh);
  ctx.fillStyle = deep;
  ctx.fillRect(sl, st + sh - 7, sw, 7);
}

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

const FLAVOURS = [
  { brand: 'SUNHATCH', name: 'ORANGE', fruit: 'orange', share: '100% SUNSHINE', sky: '#ecc03f', accent: '#f2d677', deep: '#2c5079' },
  { brand: 'PIPKIN', name: 'APPLE', fruit: 'apple', share: '40% FRUIT JUICE', sky: '#8fb04a', accent: '#b9cd6e', deep: '#3d5e2c' },
  { brand: 'HEDGELY', name: 'BLACKCURRANT', fruit: 'berry', share: '25% FRUIT JUICE', sky: '#a784ab', accent: '#c6a8c4', deep: '#533562' },
  { brand: 'PIPKIN', name: 'STRAWBERRY', fruit: 'strawberry', share: '30% FRUIT JUICE', sky: '#7fb7c0', accent: '#a9d2d3', deep: '#9c3440' },
];

const CARTONS = FLAVOURS.map((flavour) =>
  kind('card', { map: canvasTexture(W, W, (ctx) => drawCarton(ctx, flavour)), roughness: 0.45 }),
);

// White, with a stripe up two of its faces; a dark patch for the mouth.
const STRAW_MATS = ['#b8433a', '#3d6a9e', '#4f8a55'].map((stripe) => {
  const map = canvasTexture(96, 8, (ctx, w, h) => {
    ctx.fillStyle = '#e8e4d8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = stripe;
    for (const face of [0, 3]) ctx.fillRect((face / SIDES) * w, 0, w / SIDES, h);
    ctx.fillStyle = '#4a4540';
    ctx.fillRect(w - 5, 0, 5, h);
  });
  return kind('plastic', { map, roughness: 0.35 });
});

export default function makeJuiceBox() {
  const { geo, groundY } = pick(SHAPES);
  const obj = new THREE.Mesh(geo, [pick(CARTONS), pick(STRAW_MATS)]);
  return { obj, groundY, lie: meta.lie };
}
