import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';

// An aluminium takeaway tray, lying open. Clean print only: the crushed corner,
// the bent lid and what is left in the bottom are what was done to it, and the
// shared weathering layer does the rest.

export const meta = {
  name: 'foil tray',
  ready: true,
  size: [0.2, 0.045, 0.14],
  lie: 'flat',
  notes: 'Takeaway tray, one corner crushed, card lid still held at the left end and folded back, dried sauce and rice inside. One mesh, three draws: aluminium, card, food.',
};

// ---------------------------------------------------------------- shape
// Built in millimetres (the crease finder rounds to 0.01 of a unit) and scaled
// to metres at the end. y is up from the bottom of the tray, +z is the front.

const CORNER = 26; // radius of the rim's corners
const CORE = { x: 100 - CORNER, z: 70 - CORNER }; // the rectangle the corners turn about
const AROUND = 64; // points round the tray: every other one is the ridge of a flute

// Points round the rim, anticlockwise seen from above, as [cx, cz, nx, nz]:
// a point `d` in from the edge of the tray is c + n * (CORNER - d).
const RING = (() => {
  const arc = (CORNER * Math.PI) / 2;
  const corner = (cx, cz, from) => ({
    length: arc,
    at: (t) => {
      const a = from + (t * Math.PI) / 2;
      return [cx, cz, Math.cos(a), -Math.sin(a)];
    },
  });
  const side = (x0, z0, x1, z1, nx, nz) => ({
    length: Math.hypot(x1 - x0, z1 - z0),
    at: (t) => [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, nx, nz],
  });
  const { x, z } = CORE;
  const path = [
    side(x, 0, x, -z, 1, 0), corner(x, -z, 0),
    side(x, -z, -x, -z, 0, -1), corner(-x, -z, Math.PI / 2),
    side(-x, -z, -x, z, -1, 0), corner(-x, z, Math.PI),
    side(-x, z, x, z, 0, 1), corner(x, z, Math.PI * 1.5),
    side(x, z, x, 0, 1, 0),
  ];
  const total = path.reduce((sum, p) => sum + p.length, 0);
  return Array.from({ length: AROUND }, (_, i) => {
    let s = (i / AROUND) * total;
    const part = path.find((p) => (s < p.length ? true : ((s -= p.length), false)));
    return part.at(s / part.length);
  });
})();

// From the middle of the underside, up the fluted wall, over the rolled rim and
// down the inside: d in from the edge, height y, and how deep the flutes are.
const LEVELS = [
  { d: 17, y: 0, flute: 1.3 },
  { d: 6.5, y: 33, flute: 1.7 },
  { d: 0.3, y: 33.5, flute: 0 }, // the lip curled under
  { d: 1.4, y: 37.8, flute: 0 }, // top of the roll
  { d: 6.8, y: 35.8, flute: 0.4 },
  { d: 18.2, y: 1.2, flute: 1.3 },
];

const LID_Y = 37; // the middle of the card, tucked just under the top of the roll
const LID = { x: 94, z: 64, r: 20 };

const W = 256; // the lid's print
const H = 256;
const FACE_H = 174; // the printed face; the back of the board below it

const px = (x, y) => [x / W, 1 - y / H];
const printed = ([x, z]) => px(((x + LID.x) / (2 * LID.x)) * W, ((z + LID.z) / (2 * LID.z)) * FACE_H);
// The underside: the grey back of the board.
const under = ([x, z]) => px(((x + LID.x) / (2 * LID.x)) * W, FACE_H + 4 + ((z + LID.z) / (2 * LID.z)) * (H - FACE_H - 8));
const EDGE = px(2, 120); // the cut edge shows white

// Triangle soup, one for each material. Corners are {p, uv}.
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

const at = (p, uv = [0, 0]) => ({ p, uv });

// The corner that was trodden on. `side` 1 is the front right, -1 the back right.
// Everything near it is pushed in toward the middle and down, and what stuck out
// past the fold line is flattened back against it.
function crusher({ side, hard }) {
  const tip = [CORE.x + CORNER * 0.72, side * (CORE.z + CORNER * 0.72)];
  const ux = 0.66;
  const uz = side * 0.75;
  const fold = tip[0] * ux + tip[1] * uz - 25 * hard;
  return ([x, y, z]) => {
    const near = Math.max(0, 1 - Math.hypot(x - tip[0], z - tip[1]) / 62);
    if (near === 0) return [x, y, z];
    const out = x * ux + z * uz - fold;
    const back = (out > 0 ? out * 0.75 : 0) + near * 9 * hard;
    const up = y / 38;
    // The roll buckles up and down where it gave.
    const buckle = Math.sin((x - z * side) * 0.21) * 5 * near * up * hard;
    const lean = 0.35 + 0.65 * up; // the base is stiffer than the rim
    return [x - ux * back * lean, y * (1 - 0.62 * near * hard) + buckle, z - uz * back * lean];
  };
}

function tray(s, crush) {
  const rings = LEVELS.map(({ d, y, flute }) =>
    RING.map(([cx, cz, nx, nz], i) => {
      const r = CORNER - d + (i % 2 ? flute : -flute);
      return at(crush([cx + nx * r, y, cz + nz * r]));
    }),
  );
  for (let l = 0; l < rings.length - 1; l++) {
    const a = rings[l];
    const b = rings[l + 1];
    for (let i = 0; i < AROUND; i++) {
      const j = (i + 1) % AROUND;
      s.quad(a[i], a[j], b[j], b[i]);
    }
  }
  const under = at([0, 0.6, 0]);
  const floor = at([0, 1.2, 0]);
  const base = rings[0];
  const inside = rings[rings.length - 1];
  for (let i = 0; i < AROUND; i++) {
    const j = (i + 1) % AROUND;
    s.tri(under, base[j], base[i]);
    s.tri(floor, inside[i], inside[j]);
  }
}

// The roll still crimped down over the left end of the lid.
function crimp(s) {
  const steps = 10;
  const point = (i, d, y) => at([-100 + d, y, -CORE.z - 3 + ((2 * CORE.z + 6) * i) / steps]);
  for (let i = 0; i < steps; i++) {
    const rise = (k) => (k % 2 ? 0.9 : 0);
    const reach = (k) => (k === 0 || k === steps ? 9 : k % 2 ? 15.5 : 13.5);
    const a = point(i, 2, 38.2 + rise(i));
    const b = point(i + 1, 2, 38.2 + rise(i + 1));
    const c = point(i + 1, reach(i + 1), 37.9 + rise(i + 1));
    const d = point(i, reach(i), 37.9 + rise(i));
    s.quad(a, b, c, d);
  }
}

// The card lid. It is creased from `back` (x on the back edge) to `front`, and
// all to the right of that is folded over: rising at `lift` degrees, then at
// `curl` further out. `skew` curls the front corner of the fold higher.
function lid(s, { back, front, lift, curl, skew }) {
  const { x, z, r } = LID;
  const c = Math.SQRT1_2 * r;
  const length = Math.hypot(front - back, 2 * z);
  const along = [(front - back) / length, (2 * z) / length];
  const over = [along[1], -along[0]]; // square to the crease, toward +x
  const KINK = 27;

  // A point on the flat card, `t` through its thickness (1 the printed face).
  const flat = ([px_, pz], t) => [px_, LID_Y + t * 0.35, pz];
  const folded = ([px_, pz], t) => {
    const dx = px_ - back;
    const dz = pz + z;
    const v = dx * along[0] + dz * along[1];
    const u = Math.max(0, dx * over[0] + dz * over[1]);
    const first = THREE.MathUtils.degToRad(lift);
    const then = THREE.MathUtils.degToRad(curl);
    const a = Math.min(u, KINK);
    const b = Math.max(0, u - KINK);
    const reach = a * Math.cos(first) + b * Math.cos(then);
    const height = 1.5 + a * Math.sin(first) + b * Math.sin(then) + (u / 62) * (v / length) * skew;
    const slope = u > KINK ? then : first;
    // Folded over, the printed face looks down.
    return [
      back + along[0] * v - over[0] * (reach + t * 0.35 * Math.sin(slope)),
      LID_Y + height - t * 0.35 * Math.cos(slope),
      -z + along[1] * v - over[1] * (reach + t * 0.35 * Math.sin(slope)),
    ];
  };

  // One flat panel of the card, outline anticlockwise seen from above.
  const panel = (outline, move) => {
    const faces = THREE.ShapeUtils.triangulateShape(outline.map(([a, b]) => new THREE.Vector2(a, -b)), []);
    for (const face of faces) {
      const [i, j, k] = face;
      s.tri(...[i, j, k].map((n) => at(move(outline[n], 1), printed(outline[n]))));
      s.tri(...[k, j, i].map((n) => at(move(outline[n], -1), under(outline[n]))));
    }
  };
  // Its cut edge, along the points given.
  const edge = (points, move) => {
    for (let i = 0; i < points.length - 1; i++) {
      s.quad(
        at(move(points[i], 1), EDGE), at(move(points[i], -1), EDGE),
        at(move(points[i + 1], -1), EDGE), at(move(points[i + 1], 1), EDGE),
      );
    }
  };

  const held = [
    [back, -z], [-x + r, -z], [-x + r - c, -z + r - c], [-x, -z + r],
    [-x, z - r], [-x + r - c, z - r + c], [-x + r, z], [front, z],
  ];
  panel(held, flat);
  edge(held, flat);

  const kinkBack = [back + KINK / over[0], -z];
  const kinkFront = [front + KINK / over[0], z];
  // The kink meets the front and back edges, which run along x.
  const near = [[back, -z], [front, z], kinkFront, kinkBack];
  const far = [
    kinkBack, kinkFront, [x - r, z], [x - r + c, z - r + c], [x, z - r],
    [x, -z + r], [x - r + c, -z + r - c], [x - r, -z],
  ];
  panel(near, folded);
  panel(far, folded);
  edge([[front, z], kinkFront, ...far.slice(2), kinkBack, [back, -z]], folded);

  // The bend itself, standing proud of the crease.
  const bulge = ([px_, pz], t) => [px_ + over[0] * 1.6, LID_Y + 0.9 + t * 0.2, pz + over[1] * 1.6];
  const ends = [[back, -z], [front, z]];
  for (const [from, to] of [[flat, bulge], [bulge, folded]]) {
    const a = at(from(ends[0], 1), printed(ends[0]));
    const b = at(from(ends[1], 1), printed(ends[1]));
    const d = at(to(ends[0], to === folded ? -1 : 1), printed(ends[0]));
    const e = at(to(ends[1], to === folded ? -1 : 1), printed(ends[1]));
    s.quad(a, b, e, d);
    s.quad(d, e, b, a);
  }
}

// A steady scatter, the same every time the file loads.
const noise = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

const SAUCE_UV = (x, z) => [0.02 + ((x + 100) / 200) * 0.7, 0.05 + ((z + 70) / 140) * 0.9];
const RICE_UV = [0.9, 0.5];

// Dried sauce pooled in the open end, a smaller splash beside it, and rice.
function leftovers(s, { side, seed }) {
  const pool = (cx, cz, rx, rz, n, thick, salt) => {
    const rim = [];
    const crust = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const k = 0.76 + 0.38 * noise(seed + salt + i);
      const x = cx + Math.cos(a) * rx * k;
      const z = cz - Math.sin(a) * rz * k;
      rim.push(at([x, 1.5, z], SAUCE_UV(x, z)));
      const ix = cx + (x - cx) * 0.72;
      const iz = cz + (z - cz) * 0.72;
      crust.push(at([ix, 1.5 + thick * (0.5 + noise(seed + salt + i + 40)), iz], SAUCE_UV(ix, iz)));
    }
    const middle = at([cx, 1.8 + thick * 0.5, cz], SAUCE_UV(cx, cz));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      s.quad(rim[i], rim[j], crust[j], crust[i]);
      s.tri(middle, crust[i], crust[j]);
    }
  };
  pool(57, -side * 12, 24, 30, 17, 2.4, 0);
  pool(36, side * 27, 17, 13, 10, 1.4, 70);

  // Grains: a long eight-sided sliver each, in a loose heap and a few strays.
  const grain = (x, y, z, turn) => {
    const c = Math.cos(turn);
    const d = Math.sin(turn);
    const p = (u, v, w) => at([x + c * u - d * w, y + v, z + d * u + c * w], RICE_UV);
    const [e, w, t, b, f, k] = [p(5, 0, 0), p(-5, 0, 0), p(0, 1.5, 0), p(0, -1.5, 0), p(0, 0, 1.7), p(0, 0, -1.7)];
    s.tri(t, f, e);
    s.tri(t, e, k);
    s.tri(t, k, w);
    s.tri(t, w, f);
    s.tri(b, e, f);
    s.tri(b, k, e);
    s.tri(b, w, k);
    s.tri(b, f, w);
  };
  const spots = [
    [58, -8], [63, -14], [55, -17], [66, -5], [60, -21], [52, -6], [61, -11],
    [48, 20], [70, 12], [41, 31], [72, -27], [50, -33], [64, 2], [46, -1], [75, -9],
  ];
  spots.forEach(([x, z], i) => {
    const top = i === 6 ? 7 : i < 6 ? 5 : 3;
    grain(x + noise(seed + i) * 4 - 2, top, -side * z, noise(seed + i + 90) * TAU);
  });
}

function trayGeometry(shape) {
  const foil = soup();
  const card = soup();
  const food = soup();
  tray(foil, crusher(shape));
  crimp(foil);
  lid(card, shape);
  leftovers(food, shape);

  const parts = [foil, card, food];
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(parts.flatMap((p) => p.positions), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(parts.flatMap((p) => p.uvs), 2));
  let from = 0;
  parts.forEach((p, i) => {
    geo.addGroup(from, p.positions.length / 3, i);
    from += p.positions.length / 3;
  });
  geo = toCreasedNormals(geo, THREE.MathUtils.degToRad(25));
  geo.computeBoundingBox();
  const centre = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-centre.x, -centre.y, -centre.z).scale(0.001, 0.001, 0.001);
  geo.computeBoundingBox();
  return { geo, groundY: geo.boundingBox.max.y };
}

// ---------------------------------------------------------------- shared

const SHAPES = [
  { side: 1, hard: 1.1, back: 49, front: 37, lift: 5, curl: 13, skew: 1, seed: 1 },
  { side: -1, hard: 1, back: 38, front: 49, lift: 7, curl: 11, skew: -1, seed: 17 },
  { side: 1, hard: 1.2, back: 43, front: 45, lift: 4, curl: 14, skew: 0.5, seed: 33 },
  { side: -1, hard: 1.15, back: 48, front: 41, lift: 9, curl: 9, skew: 1, seed: 58 },
].map(trayGeometry);

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

const ALUMINIUM = kind('aluminium', { color: '#b7babb', roughness: 0.34, metalness: 0.75 });

// ---------------------------------------------------------------- print

const BOARD = '#e7e3d6';
const INK = '#2b2723';
const BIRO = '#27448c';

function words(ctx, text, x, y, size, fill, { max = 100, font = 'sans-serif', align = 'center', weight = 'bold' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y, max);
}

function shapeFill(ctx, fill, points) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.fill();
}

function disc(ctx, x, y, rx, ry, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

// A line drawn by hand with a ballpoint.
function pen(ctx, points, width = 1.7) {
  ctx.strokeStyle = BIRO;
  ctx.lineWidth = width;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  points.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.stroke();
}

// The pictures, each about 70 px across round (x, y).
const PICTURES = {
  lantern(ctx, x, y, { band, accent, gold }) {
    ctx.fillStyle = gold;
    ctx.fillRect(x - 0.75, y - 38, 1.5, 10);
    ctx.fillRect(x - 13, y - 29, 26, 6);
    disc(ctx, x, y, 30, 25, accent);
    ctx.strokeStyle = gold;
    ctx.lineWidth = 1.5;
    for (const rx of [8, 19]) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, 25, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.fillStyle = gold;
    ctx.fillRect(x - 13, y + 23, 26, 6);
    for (let i = -3; i <= 3; i++) ctx.fillRect(x + i * 3 - 0.6, y + 29, 1.2, 11 - Math.abs(i));
    for (const dx of [-42, 42]) disc(ctx, x + dx, y + 6, 4, 4, band);
  },
  arch(ctx, x, y, { band, accent, gold }) {
    ctx.fillStyle = band;
    ctx.beginPath();
    ctx.moveTo(x - 34, y + 34);
    ctx.lineTo(x - 34, y - 4);
    ctx.bezierCurveTo(x - 40, y - 24, x - 8, y - 22, x, y - 40);
    ctx.bezierCurveTo(x + 8, y - 22, x + 40, y - 24, x + 34, y - 4);
    ctx.lineTo(x + 34, y + 34);
    ctx.fill();
    // A bowl of rice, steaming.
    disc(ctx, x, y + 8, 22, 11, '#f0ead8');
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.ellipse(x, y + 10, 26, 18, 0, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillRect(x - 26, y + 9, 52, 3);
    ctx.strokeStyle = gold;
    ctx.lineWidth = 2;
    for (const dx of [-9, 1, 11]) {
      ctx.beginPath();
      ctx.moveTo(x + dx, y - 5);
      ctx.bezierCurveTo(x + dx - 7, y - 11, x + dx + 7, y - 15, x + dx, y - 22);
      ctx.stroke();
    }
  },
  skewer(ctx, x, y, { band, accent, gold }) {
    disc(ctx, x, y, 34, 34, gold);
    disc(ctx, x, y, 30, 30, BOARD);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.55);
    ctx.fillStyle = INK;
    ctx.fillRect(-46, -1.2, 92, 2.4);
    disc(ctx, 46, 0, 4, 4, INK);
    const bits = ['#8a4a26', '#5f7f3a', '#8a4a26', accent, '#8a4a26'];
    bits.forEach((fill, i) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(-30 + i * 12.4, -9, 11, 18, 4);
      ctx.fill();
    });
    ctx.restore();
    for (const [dx, dy] of [[-18, -18], [19, 18]]) {
      disc(ctx, x + dx, y + dy, 7, 3.5, band);
    }
  },
};

function drawLid(ctx, shop) {
  const { band, accent, gold, name, sub, picture, menu, ticks, street, number } = shop;
  ctx.fillStyle = BOARD;
  ctx.fillRect(0, 0, W, H);

  // The band across the top, and a rule inside the edge.
  ctx.fillStyle = band;
  ctx.fillRect(0, 0, W, 49);
  ctx.fillStyle = gold;
  ctx.fillRect(0, 49, W, 3);
  ctx.strokeStyle = band;
  ctx.lineWidth = 2;
  ctx.strokeRect(5, 56, W - 10, FACE_H - 61);

  // The left of the lid is what stays in sight: the name and the menu.
  disc(ctx, 26, 25, 16, 16, BOARD);
  ctx.save();
  ctx.translate(26, 25);
  ctx.scale(0.36, 0.36);
  PICTURES[picture](ctx, 0, 0, shop);
  ctx.restore();
  words(ctx, name[0], 72, 23, 18, BOARD, { max: 54, font: shop.font });
  words(ctx, name[1], 72, 42, 18, BOARD, { max: 54, font: shop.font });
  words(ctx, sub, 40, 66, 8.5, accent, { max: 54 });
  menu.forEach(([dish, price], i) => {
    const y = 82 + i * 12.6;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.strokeRect(15, y - 7, 7.5, 7.5);
    words(ctx, dish, 26, y, 8.6, INK, { max: 50, align: 'left' });
    words(ctx, price, 99, y, 8.6, INK, { max: 20, align: 'right', weight: 'normal' });
  });
  for (const i of ticks) {
    const y = 82 + i * 12.6;
    pen(ctx, [[15.5, y - 4], [18.5, y + 0.5], [27, y - 11]], 2);
  }
  words(ctx, 'TEL 01632 960 418', 57, 163, 9, band, { max: 84 });

  // The rest: picture, offer and where to find them.
  words(ctx, 'TAKE AWAY', 180, 24, 17, BOARD, { max: 130, font: shop.font });
  words(ctx, 'COOKED TO ORDER', 180, 40, 9, gold, { max: 130 });
  PICTURES[picture](ctx, 180, 100, shop);
  ctx.fillStyle = accent;
  ctx.fillRect(116, 143, 130, 13);
  words(ctx, 'FREE DELIVERY OVER £12', 181, 153, 9, BOARD, { max: 122 });
  words(ctx, street, 181, 166, 7.5, INK, { max: 126 });

  // Scribbled on at the counter: the order number, ringed.
  ctx.save();
  ctx.translate(70, 61);
  ctx.rotate(-0.12);
  words(ctx, number, 17, 9, 13, BIRO, { font: 'cursive', weight: 'normal', max: 22 });
  pen(ctx, [[5, 1], [18, -5], [30, 1], [27, 11], [12, 13], [4, 7], [8, -1]], 1.1);
  ctx.restore();

  // The back of the board, grey with the paper it was pulped from.
  ctx.fillStyle = '#bdb7a8';
  ctx.fillRect(0, FACE_H + 1, W, H - FACE_H - 1);
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = ['#a29a89', '#d3cebf', '#918876'][i % 3];
    ctx.fillRect(noise(i + 900) * W, FACE_H + 1 + noise(i + 1700) * (H - FACE_H - 2), 1 + noise(i + 2500) * 2, 0.8);
  }
}

// What is left in the bottom: the dried sauce with its bits, and white for rice.
function drawFood(ctx, w, h, { sauce, bits }) {
  ctx.fillStyle = sauce;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {
    const x = noise(i) * w * 0.76;
    const y = noise(i + 200) * h;
    disc(ctx, x, y, 0.7 + noise(i + 400) * 1.6, 0.6 + noise(i + 600), bits[i % bits.length]);
  }
  ctx.fillStyle = '#e6dfc8';
  ctx.fillRect(w * 0.78, 0, w * 0.22, h);
}

const SHOPS = [
  {
    name: ['JADE', 'LANTERN'], sub: 'CHINESE KITCHEN', font: 'serif', picture: 'lantern',
    band: '#2f6351', accent: '#a43a2d', gold: '#c29a4c',
    menu: [['Spring rolls', '2.80'], ['Sweet & sour', '5.40'], ['Chow mein', '4.90'], ['Egg fried rice', '2.60'], ['Black bean', '5.20'], ['Prawn crackers', '1.50']],
    ticks: [1, 3, 5], street: '14 HARBOUR ROW', number: '47',
    sauce: '#8e341c', bits: ['#b5562a', '#6d2414', '#647532', '#c28a36'],
  },
  {
    name: ['SAFFRON', 'HOUSE'], sub: 'INDIAN CUISINE', font: 'serif', picture: 'arch',
    band: '#7d2f3a', accent: '#b3641f', gold: '#cfa24a',
    menu: [['Onion bhaji', '2.40'], ['Korma', '5.90'], ['Madras', '5.90'], ['Pilau rice', '2.20'], ['Garlic naan', '2.10'], ['Saag aloo', '3.30']],
    ticks: [0, 1, 3, 4], street: '3 CORN MARKET', number: '12',
    sauce: '#a6651a', bits: ['#c48a24', '#7a4310', '#5c6a2c', '#d5a845'],
  },
  {
    name: ['BLUE', 'OLIVE'], sub: 'KEBAB & GRILL', font: 'sans-serif', picture: 'skewer',
    band: '#2f4a73', accent: '#a8462f', gold: '#bf9440',
    menu: [['Doner', '4.50'], ['Chicken shish', '6.20'], ['Falafel wrap', '3.90'], ['Rice box', '3.40'], ['Chips', '1.80'], ['Chilli sauce', '0.50']],
    ticks: [1, 3, 5], street: '88 STATION PARADE', number: '63',
    sauce: '#7c271c', bits: ['#a43826', '#561a10', '#6b7a36', '#c4743a'],
  },
].map((shop) => {
  const lidMat = kind('card', { map: canvasTexture(W, H, (ctx) => drawLid(ctx, shop)), roughness: 0.62 });
  const foodMat = kind('food', { map: canvasTexture(128, 64, (ctx, w, h) => drawFood(ctx, w, h, shop)), roughness: 0.55 });
  return [ALUMINIUM, lidMat, foodMat];
});

export default function makeFoilTray() {
  const { geo, groundY } = pick(SHAPES);
  const obj = new THREE.Mesh(geo, pick(SHOPS));
  return { obj, groundY, lie: meta.lie };
}
