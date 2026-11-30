import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';

export const meta = {
  name: 'cereal box',
  ready: true,
  size: [0.3, 0.06, 0.2],
  lie: 'flat',
  notes: 'Empty, lying on its broad side: bottom end stove in, top flaps torn open, crumpled inner bag poking out. Three brands. One mesh, two draws (card and bag).',
};

// ---------------------------------------------------------------- print atlas
// Where each panel sits in the 256 x 256 atlas: [left, top, width, height].

const ATLAS = 256;
const PANEL = {
  front: [0, 0, 150, 200],
  nutrition: [150, 0, 46, 200],
  ingredients: [196, 0, 46, 200],
  base: [242, 0, 14, 200], // the box colour alone, for the small flaps
  end: [0, 200, 156, 48],
  flap: [156, 200, 100, 24],
  board: [156, 226, 100, 30], // unprinted board: insides and torn edges
};

// A point on a panel, u across it and v down it, both 0..1.
function uvOn(panel, u, v) {
  const [x, y, w, h] = PANEL[panel];
  return [(x + 0.5 + u * (w - 1)) / ATLAS, 1 - (y + 0.5 + v * (h - 1)) / ATLAS];
}

// ---------------------------------------------------------------- shape
// Built in millimetres (the crease finder rounds to 0.01 of a unit) and scaled
// to metres at the end. The box lies on its back: +x is toward its open top,
// +y is out of its front, z is across it. Its stove-in bottom is at x = 0.

const LONG = 262;
const HALF = 98; // half the width
const DEEP = 60;
const XS = [0, 52, 100, 178, LONG];
const ZS = [-HALF, -50, 0, 50, HALF];
const LAST = XS.length - 1;
const SIDE = ZS.length - 1;

// How high the front panel stands at each (along, across) point of a box that has
// taken a blow on one corner of its bottom end.
const HEIGHTS = [
  [52, 36, 17, 29, 12],
  [60, 56, 31, 52, 24],
  [59, 56, 54, 36, 48],
  [59, 54, 50, 53, 58],
  [54, 49, 44, 50, 55],
];
const PUSH = [2, 13, 38, 22, 33]; // how far in the bottom edge has been driven
const STOVE = [1, 10, 13, 12, 4]; // and how much further its middle has gone

function soup() {
  const positions = [];
  const uvs = [];
  const tri = (...corners) => {
    for (const c of corners) {
      positions.push(...c.p);
      uvs.push(...c.uv);
    }
  };
  const quad = (a, b, c, d) => {
    tri(a, b, c);
    tri(a, c, d);
  };
  return { positions, uvs, tri, quad };
}

const at = (p, uv) => ({ p, uv });
const board = (p) => at(p, uvOn('board', 0.5 + p[2] / 220, 0.5 + (p[1] - 30) / 140));

// Steady "random" numbers, -1..1, so a shape is the same every time it is built.
const jitter = (n) => {
  const s = Math.sin(n * 127.1 + 31.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};

function boxBody(card, { crush, mirror }) {
  // A mirrored copy was hit on the other corner.
  const own = (j) => (mirror > 0 ? j : SIDE - j);
  const height = (i, j) => DEEP - (DEEP - HEIGHTS[i][own(j)]) * (i < LAST ? crush : 1);
  const push = (i, j) => (i === 0 ? PUSH[own(j)] * crush : 0);

  const top = (i, j) => [XS[i] + push(i, j), height(i, j), ZS[j]];
  const bottom = (i, j) => [XS[i] + push(i, j) * 0.55, 0, ZS[j]];
  // Halfway up the walls, which have buckled.
  const middle = (i, j) => {
    const wall = j === 0 ? -1 : j === SIDE ? 1 : 0;
    const bulge = [1, 6, -3, -2, 0][i] * (own(j) === SIDE ? crush : 0.4);
    const in_ = i === 0 ? STOVE[own(j)] * crush : 0;
    return [(top(i, j)[0] + bottom(i, j)[0]) / 2 + in_, height(i, j) * 0.5, ZS[j] + wall * bulge];
  };

  // Where each point was on the flat box, so the print follows the card.
  const onFront = (p, i, j) => at(p, uvOn('front', (ZS[j] + HALF) / (2 * HALF), 1 - XS[i] / LONG));

  // Front and back. Each square folds along whichever diagonal lies lower, which
  // is where card creases.
  for (let i = 0; i < LAST; i++) {
    for (let j = 0; j < SIDE; j++) {
      const corners = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]];
      const f = corners.map(([a, b]) => onFront(top(a, b), a, b));
      if (height(i, j) + height(i + 1, j + 1) <= height(i, j + 1) + height(i + 1, j)) card.quad(...f);
      else card.quad(f[1], f[2], f[3], f[0]);
      const b = corners.map(([a, c]) => onFront(bottom(a, c), a, c));
      card.quad(b[3], b[2], b[1], b[0]);
    }
  }

  // The two narrow sides, with their small print.
  for (const [j, panel] of [[SIDE, 'nutrition'], [0, 'ingredients']]) {
    // `deep` is 0 at the back of the box and 1 at its front.
    const on = (p, i, deep) => at(p, uvOn(panel, j === SIDE ? 1 - deep : deep, 1 - XS[i] / LONG));
    for (let i = 0; i < LAST; i++) {
      const rows = [bottom, middle, top];
      for (let r = 0; r < 2; r++) {
        const q = [
          on(rows[r](i, j), i, r / 2),
          on(rows[r](i + 1, j), i + 1, r / 2),
          on(rows[r + 1](i + 1, j), i + 1, (r + 1) / 2),
          on(rows[r + 1](i, j), i, (r + 1) / 2),
        ];
        if (j === SIDE) card.quad(...q);
        else card.quad(q[3], q[2], q[1], q[0]);
      }
    }
  }

  // The bottom end, stove in.
  const onEnd = (p, j, deep) => at(p, uvOn('end', (ZS[j] + HALF) / (2 * HALF), 1 - deep));
  const rows = [bottom, middle, top];
  for (let r = 0; r < 2; r++) {
    for (let j = 0; j < SIDE; j++) {
      card.quad(
        onEnd(rows[r](0, j), j, r / 2),
        onEnd(rows[r](0, j + 1), j + 1, r / 2),
        onEnd(rows[r + 1](0, j + 1), j + 1, (r + 1) / 2),
        onEnd(rows[r + 1](0, j), j, (r + 1) / 2),
      );
    }
  }

  // The open top: the cut edge of the board, then the inside going back into the dark.
  const mouth = [
    ...ZS.map((_, j) => top(LAST, j)),
    middle(LAST, SIDE),
    ...ZS.map((_, j) => bottom(LAST, SIDE - j)),
    middle(LAST, 0),
  ];
  const inset = (p, x, t) => [x, 1.2 + (p[1] - 1.2) * (1 - t) + (p[1] > 40 ? -1.4 : 0), p[2] * (1 - t * 0.4) * 0.985];
  const lip = mouth.map((p) => inset(p, p[0] - 0.2, 0));
  const deep = mouth.map((p) => inset(p, LONG - 66, 0.06));
  const core = [LONG - 66, 26, 0];
  for (let k = 0; k < mouth.length; k++) {
    const n = (k + 1) % mouth.length;
    card.quad(board(mouth[k]), board(mouth[n]), board(lip[n]), board(lip[k]));
    card.quad(board(lip[k]), board(lip[n]), board(deep[n]), board(deep[k]));
    card.tri(board(core), board(deep[k]), board(deep[n]));
  }

  return ZS.map((_, j) => top(LAST, j));
}

// Height of the mouth's top edge at any z.
function edgeHeight(mouthTop, z) {
  let j = 0;
  while (j < SIDE - 1 && z > ZS[j + 1]) j++;
  const t = (z - ZS[j]) / (ZS[j + 1] - ZS[j]);
  return THREE.MathUtils.lerp(mouthTop[j][1], mouthTop[j + 1][1], t);
}

// The two long flaps. Each is a list of [z, how far the torn card still reaches].
const TOP_FLAP = [
  [-98, 29], [-84, 36], [-56, 38], [-36, 35], [-24, 37], [-13, 13], [0, 19], [20, 5], [43, 11], [61, 3], [79, 9], [98, 2],
];
const FOOT_FLAP = [[-98, 26], [-82, 12], [-60, 16], [-44, 38], [-12, 44], [30, 41], [66, 45], [88, 40], [98, 28]];

// A sheet of card: `outer` is its printed face, wound to be seen from that side.
function sheet(card, outer) {
  card.quad(...outer.map(([p, uv]) => at(p, uv)));
  card.quad(...outer.map(([p]) => board(p)).reverse());
}

function flaps(card, mouthTop, { mirror, lift, curl, splay, stub }) {
  // ---- the front flap, torn half away, standing out from the front panel
  const reach = TOP_FLAP.map(([z, far]) => [z * mirror, far]).sort((a, b) => a[0] - b[0]);
  const up = THREE.MathUtils.degToRad(lift);
  const bend = THREE.MathUtils.degToRad(lift - curl);
  const KNEE = 15; // where the flap itself is creased over
  const along = ([z, far], t) => {
    const first = Math.min(far * t, KNEE);
    const rest = Math.max(0, far * t - KNEE);
    const y = edgeHeight(mouthTop, z) + first * Math.sin(up) + rest * Math.sin(bend);
    return [LONG + first * Math.cos(up) + rest * Math.cos(bend), y, z];
  };
  const printed = (p, far) => [p, uvOn('flap', (p[2] + HALF) / (2 * HALF), 1 - far / 40)];
  for (let k = 0; k < reach.length - 1; k++) {
    const a = reach[k];
    const b = reach[k + 1];
    for (const [from, to] of [[0, 0.5], [0.5, 1]]) {
      sheet(card, [
        printed(along(a, from), a[1] * from),
        printed(along(b, from), b[1] * from),
        printed(along(b, to), b[1] * to),
        printed(along(a, to), a[1] * to),
      ]);
    }
  }

  // ---- the back flap, flat on the ground; its plain inside is what shows
  const foot = FOOT_FLAP.map(([z, far]) => [z * mirror, far]).sort((a, b) => a[0] - b[0]);
  for (let k = 0; k < foot.length - 1; k++) {
    const [z0, f0] = foot[k];
    const [z1, f1] = foot[k + 1];
    const corners = [
      [LONG, 0, z0],
      [LONG + f0, 0.6 + f0 * 0.05, z0],
      [LONG + f1, 0.6 + f1 * 0.05, z1],
      [LONG, 0, z1],
    ];
    card.quad(...corners.map((p) => at(p, uvOn('base', 0.5, 0.5)))); // underneath
    card.quad(...corners.map(board).reverse());
  }

  // ---- the two little side flaps: one splayed wide, one ripped to a stub
  for (const side of [-1, 1]) {
    const z = side * HALF;
    const high = edgeHeight(mouthTop, z);
    const ripped = side === stub * mirror;
    const out = Math.tan(THREE.MathUtils.degToRad(ripped ? -14 : splay));
    // [how far out from the mouth, how high as a share of the wall]
    const shape = ripped
      ? [[0, 0.04], [13, 0.1], [6, 0.38], [15, 0.52], [0, 0.97]]
      : [[0, 0.02], [31, 0.14], [37, 0.52], [29, 0.88], [0, 0.98]];
    const points = shape.map(([x, share]) => [LONG + x, high * share, z + side * x * out]);
    const plain = uvOn('base', 0.5, 0.5);
    for (let k = 1; k < points.length - 1; k++) {
      const face = [points[0], points[k], points[k + 1]];
      if (side < 0) face.reverse();
      card.tri(...face.map((p) => at(p, plain)));
      card.tri(...face.map(board).reverse());
    }
  }
}

// The inner bag: a loose sleeve of film dragged out of the mouth, crumpled and
// torn open. Each ring is [x, middle z, middle y, half width, half height, how crumpled].
const ROUND = 11;
const BAG = [
  [-34, 0, 22, 70, 18, 0.05],
  [-2, 8, 23, 60, 17, 0.14],
  [14, 20, 30, 40, 24, 0.34],
  [31, 31, 25, 52, 20, 0.4],
  [48, 36, 19, 47, 19, 0.34],
];

function innerBag(film, { mirror, sway, seed }) {
  const rings = BAG.map(([x, cz, cy, rz, ry, rough], s) =>
    Array.from({ length: ROUND }, (_, k) => {
      const a = (k / ROUND) * TAU;
      const n = seed * 100 + s * 17 + k;
      const r = 1 + jitter(n) * rough;
      const y = cy + Math.sin(a) * ry * r + jitter(n + 41) * rough * 9;
      const z = (cz * sway + Math.cos(a) * rz * (1 + jitter(n + 7) * rough * 0.5)) * mirror;
      const back = s === BAG.length - 1 ? (k % 2 ? -9 : 3) : 0; // the torn rim
      return [LONG + x + jitter(n + 83) * rough * 12 + back, THREE.MathUtils.clamp(y, 1, 60), z];
    }),
  );
  const plain = (p) => at(p, [0, 0]);
  for (let s = 0; s < rings.length - 1; s++) {
    for (let k = 0; k < ROUND; k++) {
      const n = (k + 1) % ROUND;
      const q = [rings[s][k], rings[s][n], rings[s + 1][n], rings[s + 1][k]];
      // Winding goes round z then out along x; mirroring turns it over.
      if (mirror > 0) q.reverse();
      const turned = (k + s) % 2 ? [q[1], q[2], q[3], q[0]] : q; // creases both ways
      film.quad(...turned.map(plain));
      if (s > 0) film.quad(...turned.map(plain).reverse()); // seen from inside too
    }
  }
}

function boxGeometry(shape) {
  const card = soup();
  const film = soup();
  const mouthTop = boxBody(card, shape);
  flaps(card, mouthTop, shape);
  innerBag(film, shape);

  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([...card.positions, ...film.positions], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([...card.uvs, ...film.uvs], 2));
  const cards = card.positions.length / 3;
  geo.addGroup(0, cards, 0);
  geo.addGroup(cards, film.positions.length / 3, 1);
  geo = toCreasedNormals(geo, THREE.MathUtils.degToRad(26));
  geo.computeBoundingBox();
  const centre = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-centre.x, -centre.y, -centre.z).scale(0.001, 0.001, 0.001);
  geo.computeBoundingBox();
  return { geo, groundY: geo.boundingBox.max.y };
}

// ---------------------------------------------------------------- shared shapes

const SHAPES = [
  { crush: 1, mirror: 1, lift: 34, curl: 38, splay: 15, stub: -1, sway: 1, seed: 1 },
  { crush: 0.85, mirror: -1, lift: 30, curl: 22, splay: 11, stub: -1, sway: 0.9, seed: 2 },
  { crush: 1.1, mirror: 1, lift: 36, curl: 52, splay: 9, stub: 1, sway: 0.5, seed: 3 },
  { crush: 0.95, mirror: -1, lift: 32, curl: 30, splay: 14, stub: 1, sway: 0.75, seed: 4 },
].map(boxGeometry);

// ---------------------------------------------------------------- the print

const CREAM = '#ece4cc';
const INK = '#33261c';

function words(ctx, text, x, y, size, fill, { max = 140, align = 'center', weight = 'bold', font = 'sans-serif' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y, max);
}

// Fat lettering with a dark edge and a second colour set a little low behind it.
function title(ctx, text, x, y, size, { fill, behind, edge }) {
  ctx.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = edge;
  ctx.lineWidth = 7;
  ctx.strokeText(text, x, y + 3, 136);
  ctx.fillStyle = behind;
  ctx.fillText(text, x, y + 3, 136);
  ctx.lineWidth = 3;
  ctx.strokeText(text, x, y, 136);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y, 136);
}

function oval(ctx, x, y, rx, ry, fill, turn = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
  ctx.fill();
}

function poly(ctx, fill, points) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.closePath();
  ctx.fill();
}

function star(ctx, x, y, outer, inner, points, fill, turn = 0) {
  poly(ctx, fill, Array.from({ length: points * 2 }, (_, i) => {
    const a = (i / (points * 2)) * TAU + turn;
    const r = i % 2 ? inner : outer;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  }));
}

// One piece of the cereal itself, about 2r across.
const PIECES = {
  halo(ctx, x, y, r, turn) {
    ctx.lineWidth = r * 0.75;
    for (const [colour, width] of [['#8a5a1e', r * 0.85], ['#e0a63c', r * 0.6]]) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 0.75, r * 0.52, turn, 0, TAU);
      ctx.stroke();
    }
  },
  comet(ctx, x, y, r, turn) {
    star(ctx, x, y, r * 1.3, r * 0.65, 5, '#3f2414', turn);
    star(ctx, x, y, r * 0.95, r * 0.5, 5, '#7a4a28', turn);
  },
  orbit(ctx, x, y, r, turn) {
    const colour = Math.sin(turn * 7) > 0 ? '#c4513a' : '#a9bd4e';
    ctx.strokeStyle = '#4a3a20';
    ctx.lineWidth = r * 0.8;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 0.75, r * 0.55, turn, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = colour;
    ctx.lineWidth = r * 0.55;
    ctx.stroke();
  },
};

// The cartoon animals: a head about 60 wide round (x, y), paws added by the bowl.
function eyes(ctx, x, y, gap) {
  for (const side of [-1, 1]) {
    oval(ctx, x + side * gap, y, 5.6, 7.2, INK);
    oval(ctx, x + side * gap, y, 4.4, 6, '#f6f2e6');
    oval(ctx, x + side * gap + 1, y + 1.4, 2.7, 3.4, INK);
    oval(ctx, x + side * gap + 2, y, 0.9, 1.1, '#f6f2e6');
  }
}

function grin(ctx, x, y) {
  oval(ctx, x, y - 5, 5, 3.4, INK); // nose
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x, y + 1, 9, 0, Math.PI);
  ctx.fill();
  oval(ctx, x, y + 7, 4.8, 2.6, '#cf6a62'); // tongue
}

const ANIMALS = {
  bear(ctx, x, y) {
    for (const side of [-1, 1]) {
      oval(ctx, x + side * 23, y - 22, 13, 13, INK);
      oval(ctx, x + side * 23, y - 22, 11, 11, '#9a6236');
      oval(ctx, x + side * 23, y - 22, 5.5, 5.5, '#dfb98a');
    }
    oval(ctx, x, y, 33, 30, INK);
    oval(ctx, x, y, 31, 28, '#9a6236');
    oval(ctx, x, y + 11, 18, 14, '#e6c79a');
    eyes(ctx, x, y - 7, 11);
    grin(ctx, x, y + 11);
  },
  fox(ctx, x, y) {
    for (const side of [-1, 1]) {
      poly(ctx, INK, [[x + side * 9, y - 20], [x + side * 34, y - 42], [x + side * 31, y - 6]]);
      poly(ctx, '#d2702c', [[x + side * 12, y - 20], [x + side * 31, y - 37], [x + side * 29, y - 9]]);
      poly(ctx, '#ecd9b8', [[x + side * 18, y - 20], [x + side * 28, y - 31], [x + side * 27, y - 15]]);
    }
    const face = (grow) => [
      [x - 24 - grow, y - 22 - grow], [x, y - 28 - grow], [x + 24 + grow, y - 22 - grow],
      [x + 36 + grow, y + 6], [x + 15, y + 22 + grow], [x, y + 29 + grow],
      [x - 15, y + 22 + grow], [x - 36 - grow, y + 6],
    ];
    poly(ctx, INK, face(2));
    poly(ctx, '#d2702c', face(0));
    poly(ctx, '#f1e7d0', [[x - 36, y + 6], [x - 10, y + 3], [x, y - 8], [x + 10, y + 3], [x + 36, y + 6], [x + 15, y + 22], [x, y + 29], [x - 15, y + 22]]);
    eyes(ctx, x, y - 8, 12);
    grin(ctx, x, y + 12);
  },
  rabbit(ctx, x, y) {
    for (const side of [-1, 1]) {
      oval(ctx, x + side * 15, y - 31, 10, 23, INK, side * 0.25);
      oval(ctx, x + side * 15, y - 31, 8, 21, '#e6e0d2', side * 0.25);
      oval(ctx, x + side * 15, y - 31, 3.8, 15, '#d79a92', side * 0.25);
    }
    oval(ctx, x, y, 30, 28, INK);
    oval(ctx, x, y, 28, 26, '#e6e0d2');
    for (const side of [-1, 1]) oval(ctx, x + side * 18, y + 8, 6, 4, '#dfaaa0');
    eyes(ctx, x, y - 6, 10);
    grin(ctx, x, y + 10);
    ctx.fillStyle = '#fbf8ee';
    ctx.fillRect(x - 5, y + 11, 4.5, 5.5);
    ctx.fillRect(x + 0.5, y + 11, 4.5, 5.5);
  },
};

function bowl(ctx, brand) {
  const cx = 75;
  const rim = 154;
  // The bowl, its foot and a stripe.
  ctx.fillStyle = brand.bowl;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 62, rim);
  ctx.bezierCurveTo(cx - 56, rim + 42, cx + 56, rim + 42, cx + 62, rim);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(cx - 24, rim + 28, 48, 6);
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 55, rim + 14);
  ctx.quadraticCurveTo(cx, rim + 33, cx + 55, rim + 14);
  ctx.stroke();
  // Milk, with the cereal heaped in it.
  oval(ctx, cx, rim, 63, 13, INK);
  oval(ctx, cx, rim, 61, 11.4, CREAM);
  oval(ctx, cx, rim + 0.5, 55, 9, '#f8f5ea');
  const heap = [
    [-38, 1, 0.3], [-22, -3, 1.9], [-5, 0, 0.8], [13, -4, 2.6], [31, 0, 1.2], [44, 2, 0.1],
    [-30, 6, 2.2], [-12, 6, 0.5], [6, 5, 1.6], [23, 6, 2.9], [-14, -6, 1.1], [3, -9, 0.4], [20, -8, 2.0],
  ];
  for (const [dx, dy, turn] of heap) PIECES[brand.piece](ctx, cx + dx, rim + dy, 8, turn);
  // Pieces and drops leaping out.
  for (const [x, y, turn] of [[16, 134, 0.9], [134, 142, 2.2], [27, 116, 2.7]]) PIECES[brand.piece](ctx, x, y, 7, turn);
  for (const [x, y] of [[10, 150], [140, 156], [128, 130]]) oval(ctx, x, y, 2.4, 3.6, '#f8f5ea', 0.5);
}

function drawFront(ctx, brand) {
  const { bg, ray, name, tag, animal, burst, band } = brand;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 150, 200);
  // Rays fanning out from behind the animal.
  for (let i = 0; i < 18; i += 2) {
    const a = (i / 18) * TAU;
    const b = ((i + 1) / 18) * TAU;
    poly(ctx, ray, [
      [75, 120],
      [75 + Math.cos(a) * 200, 120 + Math.sin(a) * 200],
      [75 + Math.cos(b) * 200, 120 + Math.sin(b) * 200],
    ]);
  }

  // The maker's badge.
  oval(ctx, 75, 12, 36, 10, CREAM);
  oval(ctx, 75, 12, 33.5, 8, band);
  words(ctx, 'Millbrook', 75, 16, 12, CREAM, { max: 56, font: 'serif', weight: 'italic bold' });

  title(ctx, name[0], 75, 47, 28, brand);
  title(ctx, name[1], 75, 74, 31, brand);
  // The animal, a little under full size so its ears clear the line above the bowl.
  ctx.save();
  ctx.translate(70, 152);
  ctx.scale(0.84, 0.84);
  ANIMALS[animal](ctx, 0, -27);
  ctx.restore();
  ctx.fillStyle = band;
  ctx.fillRect(16, 80, 118, 11);
  words(ctx, tag, 75, 88, 8, CREAM, { max: 112 });
  bowl(ctx, brand);
  // Paws over the rim, and a spoon.
  const paw = { bear: '#9a6236', fox: '#5a3624', rabbit: '#e6e0d2' }[animal];
  for (const side of [-1, 1]) {
    oval(ctx, 70 + side * 27, 148, 10, 8, INK);
    oval(ctx, 70 + side * 27, 148, 8.4, 6.4, paw);
    ctx.fillStyle = INK;
    for (const dx of [-3, 2]) ctx.fillRect(70 + side * 27 + dx, 150, 1, 4);
  }
  ctx.strokeStyle = '#8d9396';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(110, 153);
  ctx.lineTo(139, 126);
  ctx.stroke();
  oval(ctx, 141, 123, 5, 8, '#aab0b2', 0.75);
  ctx.lineCap = 'butt';

  // A flash on one side.
  star(ctx, 124, 108, 21, 17, 14, CREAM);
  oval(ctx, 124, 108, 15, 15, band);
  words(ctx, burst[0], 124, 107, 8.5, CREAM, { max: 27 });
  words(ctx, burst[1], 124, 116, 8.5, CREAM, { max: 27 });

  ctx.fillStyle = band;
  ctx.fillRect(0, 189, 150, 11);
  words(ctx, 'WHOLE GRAIN · 7 VITAMINS & IRON', 6, 197, 6.5, CREAM, { max: 104, align: 'left' });
  words(ctx, '375 g ℮', 144, 197, 7.5, CREAM, { max: 32, align: 'right' });
}

function drawNutrition(ctx, brand) {
  const [x, , w] = PANEL.nutrition;
  const mid = x + w / 2;
  ctx.fillStyle = brand.bg;
  ctx.fillRect(x, 0, w, 200);
  ctx.fillStyle = brand.band;
  ctx.fillRect(x, 0, w, 24);
  words(ctx, brand.name[0], mid, 11, 8.5, CREAM, { max: w - 5 });
  words(ctx, brand.name[1], mid, 20, 8.5, CREAM, { max: w - 5 });
  ctx.fillStyle = CREAM;
  ctx.fillRect(x + 3, 30, w - 6, 116);
  words(ctx, 'NUTRITION', mid, 39, 7, INK, { max: w - 9 });
  words(ctx, 'per 30 g bowl', mid, 45.5, 4.5, INK, { max: w - 9, weight: 'normal' });
  ctx.fillStyle = INK;
  ctx.fillRect(x + 5, 48, w - 10, 2);
  const rows = [
    ['Energy', '481 kJ'], ['', '114 kcal'], ['Fat', '1.2 g'], ['saturates', '0.3 g'], ['Carbs', '23 g'],
    ['sugars', brand.sugar], ['Fibre', '2.1 g'], ['Protein', '2.4 g'], ['Salt', '0.25 g'], ['Iron', '2.4 mg'],
    ['Vit. D', '1.3 µg'], ['B12', '0.4 µg'],
  ];
  rows.forEach(([label, value], i) => {
    const y = 57 + i * 7.4;
    words(ctx, label, x + 5.5, y, 4.8, INK, { max: 19, align: 'left', weight: 'normal' });
    words(ctx, value, x + w - 5.5, y, 4.8, INK, { max: 18, align: 'right' });
    ctx.fillStyle = '#9b907a';
    ctx.fillRect(x + 5, y + 1.8, w - 10, 0.6);
  });
  for (const [dx, y, turn] of [[-10, 161, 0.4], [8, 170, 2.1], [-4, 183, 1.2]]) PIECES[brand.piece](ctx, mid + dx, y, 7, turn);
  ctx.fillStyle = brand.band;
  ctx.fillRect(x, 192, w, 8);
}

function drawIngredients(ctx, brand) {
  const [x, , w] = PANEL.ingredients;
  const mid = x + w / 2;
  ctx.fillStyle = brand.bg;
  ctx.fillRect(x, 0, w, 200);
  ctx.fillStyle = brand.band;
  ctx.fillRect(x, 0, w, 14);
  words(ctx, 'Millbrook', mid, 10.5, 9, CREAM, { max: w - 6, font: 'serif', weight: 'italic bold' });
  ctx.fillStyle = CREAM;
  ctx.fillRect(x + 3, 19, w - 6, 90);
  words(ctx, 'INGREDIENTS', mid, 27, 5.5, INK, { max: w - 9 });
  const lines = [...brand.made, 'Vitamins: niacin,', 'B6, riboflavin,', 'folic acid, D.', '', 'Contains gluten.', 'May contain nuts.'];
  lines.forEach((line, i) => words(ctx, line, x + 5, 35 + i * 6.6, 4.6, INK, { max: w - 10, align: 'left', weight: 'normal' }));
  // Where it is made, and the bar code.
  words(ctx, 'BAKED AT', mid, 119, 5.5, CREAM, { max: w - 8 });
  words(ctx, 'THE OLD MILL', mid, 126, 5.5, CREAM, { max: w - 8 });
  words(ctx, 'since 1958', mid, 133, 4.8, CREAM, { max: w - 8, weight: 'normal' });
  ctx.fillStyle = CREAM;
  ctx.fillRect(x + 4, 140, w - 8, 38);
  ctx.fillStyle = INK;
  for (let i = 0, bx = x + 7; bx < x + w - 8; i++) {
    const bar = [0.8, 1.6, 0.8, 0.8, 2.2, 0.8, 1.4][i % 7];
    ctx.fillRect(bx, 144, bar, 25);
    bx += bar + [0.9, 0.9, 1.7, 0.9][i % 4];
  }
  words(ctx, '5 023 117 0486', mid, 175, 4.5, INK, { max: w - 10, weight: 'normal' });
  words(ctx, 'PLEASE', mid, 187, 5.5, CREAM, { max: w - 8 });
  words(ctx, 'RECYCLE', mid, 194, 5.5, CREAM, { max: w - 8 });
}

function drawBox(ctx, brand) {
  drawFront(ctx, brand);
  drawNutrition(ctx, brand);
  drawIngredients(ctx, brand);

  const [bx, by, bw, bh] = PANEL.base;
  ctx.fillStyle = brand.bg;
  ctx.fillRect(bx, by, bw, bh);

  // The bottom end.
  const [ex, ey, ew, eh] = PANEL.end;
  ctx.fillStyle = brand.band;
  ctx.fillRect(ex, ey, ew, eh);
  title(ctx, brand.name.join(' '), ex + ew / 2, ey + 22, 15, brand);
  words(ctx, 'BEST BEFORE END: SEE TOP OF PACK', ex + ew / 2, ey + 34, 5.5, CREAM, { max: ew - 20 });
  words(ctx, 'Store in a cool, dry place · Millbrook Foods', ex + ew / 2, ey + 42, 5, CREAM, { max: ew - 20, weight: 'normal' });

  // The outside of the top flap.
  const [fx, fy, fw, fh] = PANEL.flap;
  ctx.fillStyle = brand.band;
  ctx.fillRect(fx, fy, fw, fh);
  ctx.fillStyle = CREAM;
  for (let x = fx + 3; x < fx + fw - 4; x += 7) ctx.fillRect(x, fy + 17, 4, 1.2);
  words(ctx, 'Millbrook', fx + 28, fy + 12, 11, CREAM, { max: 46, font: 'serif', weight: 'italic bold' });
  words(ctx, 'LIFT TO OPEN ▲', fx + 76, fy + 11, 6.5, CREAM, { max: 42 });

  // Uncoated board, flecked with what it was pulped from.
  const [ux, uy, uw, uh] = [156, 224, 100, 32];
  ctx.fillStyle = '#b2a387';
  ctx.fillRect(ux, uy, uw, uh);
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = i % 3 ? 'rgba(86, 72, 52, 0.28)' : 'rgba(222, 212, 190, 0.35)';
    ctx.fillRect(ux + Math.abs(jitter(i)) * (uw - 2), uy + Math.abs(jitter(i + 500)) * (uh - 1), 1.8, 0.8);
  }
}

const BRANDS = [
  {
    name: ['HONEY', 'HALOS'], tag: 'crunchy golden oat rings', animal: 'bear', piece: 'halo',
    burst: ['REAL', 'HONEY'], bg: '#d8a238', ray: '#e0b252', band: '#a8432f', bowl: '#3f6a8c',
    fill: '#f0e8cc', behind: '#a8432f', edge: INK, sugar: '6.9 g',
    made: ['Whole oats 64%,', 'wheat flour,', 'sugar, honey 5%,', 'barley malt,', 'sunflower oil,', 'salt.'],
  },
  {
    name: ['COCOA', 'COMETS'], tag: 'chocolatey wheat stars', animal: 'fox', piece: 'comet',
    burst: ['TURNS MILK', 'CHOCCY!'], bg: '#34587a', ray: '#406688', band: '#b3532f', bowl: '#c99a3a',
    fill: '#e8bf52', behind: '#b3532f', edge: '#241a14', sugar: '7.4 g',
    made: ['Whole wheat 58%,', 'rice flour,', 'sugar, cocoa 7%,', 'glucose syrup,', 'rapeseed oil,', 'salt.'],
  },
  {
    name: ['APPLE', 'ORBITS'], tag: 'fruity multigrain hoops', animal: 'rabbit', piece: 'orbit',
    burst: ['MORE', 'FIBRE'], bg: '#678f4e', ray: '#759c5a', band: '#a93f35', bowl: '#d0a847',
    fill: '#f1ead0', behind: '#a93f35', edge: '#24331e', sugar: '5.8 g',
    made: ['Maize, oats 31%,', 'wheat, sugar,', 'apple juice 6%,', 'barley malt,', 'cinnamon,', 'salt.'],
  },
];

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

const BOX_MATS = BRANDS.map((brand) =>
  kind('card', { map: canvasTexture(ATLAS, ATLAS, (ctx) => drawBox(ctx, brand)), roughness: 0.55 }),
);

// The liner: waxy, off-white film.
const LINER = kind('bag', { color: '#d6d3c6', roughness: 0.34 });

export default function makeCerealBox() {
  const { geo, groundY } = pick(SHAPES);
  const obj = new THREE.Mesh(geo, [pick(BOX_MATS), LINER]);
  return { obj, groundY, lie: meta.lie };
}
