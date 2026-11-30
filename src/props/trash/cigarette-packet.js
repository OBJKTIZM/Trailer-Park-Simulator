import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';

export const meta = {
  name: 'cigarette packet',
  ready: true,
  size: [0.088, 0.022, 0.055],
  lie: 'flat',
  notes: 'Empty flip-top, one end twisted flat in a fist, lid torn round on one corner, foil lining showing. Lies front up. One mesh, two draws (card and foil).',
};

// ---------------------------------------------------------------- shape
// Built in millimetres (the crease finder rounds to 0.01 of a unit) and scaled
// to metres at the end. The pack lies on its back: +x is toward its lid, +y is
// out of its front, z is across it.

const W = 256; // the print atlas
const H = 200;
const FACE_H = 160; // canvas pixels for the 88 mm height of the pack
const PER_MM = FACE_H / 88;

const px = (x, y) => [x / W, 1 - y / H];
// Where each face sits in the atlas: [left, width].
const FACES = { front: [0, 100], back: [100, 100], side: [200, 40] };
// u runs 0..1 across a face, h is millimetres up the pack from its bottom.
const printed = (face, u, h) => px(FACES[face][0] + u * FACES[face][1], FACE_H - h * PER_MM);
const WHITE = px(248, 80); // plain board: insides and cut edges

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
  // A thin sheet, seen from both sides.
  const sheet = (a, b, c) => {
    tri(a, b, c);
    tri(a, c, b);
  };
  return { positions, uvs, tri, quad, sheet };
}

const at = (p, uv = WHITE) => ({ p, uv });
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Round a cross-section of the pack: [across (z), through (y)], each -1..1.
const RING = [
  [-1, 1], [-0.34, 1], [0.34, 1], [1, 1], [1, 0],
  [1, -1], [0.34, -1], [-0.34, -1], [-1, -1], [-1, 0],
];
// The face between each point and the next, and how far across it they are.
const BANDS = [
  ['front', 0, 0.33], ['front', 0.33, 0.67], ['front', 0.67, 1],
  ['side', 0, 0.5], ['side', 0.5, 1],
  ['back', 0, 0.33], ['back', 0.33, 0.67], ['back', 0.67, 1],
  ['side', 0, 0.5], ['side', 0.5, 1],
];

// Cross-sections from the crushed bottom end to just below the mouth.
//   x     where it is now, h where it was on the flat pack
//   w, t  half width and half thickness
//   twist degrees about the long axis
//   skew  how far the fold line slants from one edge to the other
//   dent  [ring point, how far it is pushed in or out]
const BODY = [
  { x: 0, h: 0, w: 28, t: 1.3, twist: 20, skew: 2.5, dent: [[1, 1.6], [7, 1.2]] },
  { x: 7, h: 10, w: 26, t: 2.6, twist: 17, skew: -4, dent: [[2, -1.6], [6, -1], [4, -3]] },
  { x: 16, h: 22, w: 23, t: 7.5, twist: 9, skew: 4.5, dent: [[1, -4.5], [9, 3.5]] },
  { x: 27, h: 35, w: 26, t: 8, twist: 3, skew: -5, dent: [[2, -3.5], [4, -2.5], [1, 0.8]] },
  { x: 40, h: 50, w: 27.5, t: 10.8, twist: 0, skew: 2, dent: [[1, -1.8], [9, -1.5]] },
];

// The mouth is cut lower on the front than at the hinge on the back.
const MOUTH = { x: 54, back: 5, w: 27.5, t: 10.3 };

function bodyRing({ x, w, t, twist, skew, dent }, k, mirror) {
  const turn = THREE.MathUtils.degToRad(twist) * mirror;
  return RING.map(([a, b], i) => {
    // A mirrored copy takes the dents from the other side of the pack.
    const own = mirror > 0 ? i : [3, 2, 1, 0, 9, 8, 7, 6, 5, 4][i];
    const push = dent.reduce((sum, [j, d]) => (j === own ? sum + d * k : sum), 0);
    const isSide = b === 0;
    const z = a * (w + (isSide ? push : 0));
    const y = b * t + (isSide ? 0 : push);
    return [x + a * skew * mirror, y * Math.cos(turn) - z * Math.sin(turn), y * Math.sin(turn) + z * Math.cos(turn)];
  });
}

// `k` scales the dents, `mirror` which way it was wrung, `swing` and `lift` how
// the lid hangs (degrees), `flap` how high the torn corner of foil stands.
function packetGeometry({ k, mirror, swing, lift, flap, ragged }) {
  const card = soup();
  const foil = soup();

  // ---- body
  const rings = BODY.map((s) => bodyRing(s, k, mirror));
  const mouth = RING.map(([a, b]) => [MOUTH.x + ((1 - b) / 2) * MOUTH.back, b * MOUTH.t, a * MOUTH.w]);
  rings.push(mouth);
  const heights = RING.map(([, b]) => 64 + ((1 - b) / 2) * 6);

  for (let s = 0; s < rings.length - 1; s++) {
    const last = s === rings.length - 2;
    BANDS.forEach(([face, u0, u1], i) => {
      const j = (i + 1) % RING.length;
      const next = (n) => (last ? heights[n] : BODY[s + 1].h);
      card.quad(
        at(rings[s][i], printed(face, u0, BODY[s].h)),
        at(rings[s][j], printed(face, u1, BODY[s].h)),
        at(rings[s + 1][j], printed(face, u1, next(j))),
        at(rings[s + 1][i], printed(face, u0, next(i))),
      );
    });
  }

  // The bottom, pressed to a seam.
  const foot = rings[0];
  const middle = foot.reduce((sum, p) => sum.map((v, i) => v + p[i] / foot.length), [0, 0, 0]);
  middle[0] -= 0.8;
  const footUv = ([, , z]) => px(150 + (z / 28) * 48, 180);
  for (let i = 0; i < RING.length; i++) {
    const j = (i + 1) % RING.length;
    card.tri(at(middle, footUv(middle)), at(foot[j], footUv(foot[j])), at(foot[i], footUv(foot[i])));
  }

  // The cut edge of the board round the mouth.
  const inner = mouth.map(([x, y, z]) => [x, y * 0.9, z * 0.96]);
  for (let i = 0; i < RING.length; i++) {
    const j = (i + 1) % RING.length;
    card.quad(at(mouth[i]), at(mouth[j]), at(inner[j]), at(inner[i]));
  }

  // ---- foil lining, torn and bunched, filling the mouth
  const foilAt = (p) => at(p, [p[2] / 36, (p[0] + p[1]) / 36]);
  const end = inner.map(([x, y, z], i) => [x + ragged[i], y * (i % 2 ? 0.45 : 0.72) - 0.8, z * (i % 3 ? 0.9 : 0.8)]);
  const core = [MOUTH.x + 3.5, -1, 0];
  for (let i = 0; i < RING.length; i++) {
    const j = (i + 1) % RING.length;
    foil.quad(foilAt(inner[i]), foilAt(inner[j]), foilAt(end[j]), foilAt(end[i]));
    foil.tri(foilAt(core), foilAt(end[i]), foilAt(end[j]));
  }
  // One corner of it torn up and folded back over the front.
  const root = [MOUTH.x + 6, MOUTH.t - 1.4, 7];
  const edge = [MOUTH.x + 3, MOUTH.t - 0.3, 26];
  const fold = [MOUTH.x - 5, MOUTH.t + flap * 0.25, 25];
  const tip = [MOUTH.x - 12, MOUTH.t + flap * 0.4, 11];
  foil.sheet(foilAt(root), foilAt(edge), foilAt(fold));
  foil.sheet(foilAt(root), foilAt(fold), foilAt(tip));

  // ---- the inner frame, standing proud on the front with its thumb notch
  const frame = [[-26, 0], [-25, 7], [-11, 7.5], [-6, 2.5], [6, 2.5], [11, 7], [22, 6], [26, 0]];
  const frameAt = frame.map(([z, out]) => [MOUTH.x - 0.3 + out, MOUTH.t - 0.5 - out * 0.12, z]);
  for (const face of THREE.ShapeUtils.triangulateShape(frame.map(([z, out]) => new THREE.Vector2(z, out)), [])) {
    card.sheet(...face.map((i) => at(frameAt[i])));
  }

  // ---- lid: an open shell, slanted at the mouth like the cut it came from
  const LW = 27.5;
  const LONG = 23;
  const shell = (inset) => {
    const w = LW - inset;
    const t = 7.6 - inset;
    const far = LONG - inset;
    const tail = 5.6 - inset; // half thickness at the top end, squashed a little
    return [
      [0, t, -w], [0, t, w], [5.5, -t, w], [5.5, -t, -w], // the open edge
      [far, tail, -w], [far, tail, w], [far - 1, -tail, w], [far - 1, -tail, -w], // the top end
    ];
  };
  // Swung round on the one corner of the hinge that held, and tipped up a bit.
  const hinge = new THREE.Vector3(5.5, -7.6, -LW);
  const turn = new THREE.Euler(0, THREE.MathUtils.degToRad(swing), THREE.MathUtils.degToRad(lift), 'ZYX');
  const to = new THREE.Vector3(MOUTH.x + MOUTH.back + 1, -MOUTH.t - 0.6, -MOUTH.w + 3);
  const place = (p) => new THREE.Vector3(...p).sub(hinge).applyEuler(turn).add(to).toArray();
  const outer = shell(0);
  const lining = shell(0.8);
  const dentAt = [11, 7.6 - 3.2 * k, 5 * mirror];
  const o = outer.map(place);
  const n = lining.map(place);
  const dented = place(dentAt);

  // The front panel, creased in.
  const frontUv = (p) => printed('front', (p[2] + LW) / (2 * LW), 64 + p[0]);
  const top = [0, 1, 5, 4];
  top.forEach((i, s) => {
    const j = top[(s + 1) % 4];
    card.tri(at(dented, frontUv(dentAt)), at(o[i], frontUv(outer[i])), at(o[j], frontUv(outer[j])));
  });
  const face = (corners, name, us) =>
    card.quad(...corners.map((i, s) => at(o[i], printed(name, us[s], 64 + outer[i][0]))));
  face([1, 2, 6, 5], 'side', [0, 1, 1, 0]);
  face([2, 3, 7, 6], 'back', [0, 1, 1, 0]);
  face([3, 0, 4, 7], 'side', [0, 1, 1, 0]);
  const cap = (i, u, v) => at(o[i], px(u * 100, 160 + v * 40));
  card.quad(cap(4, 0, 0), cap(5, 1, 0), cap(6, 1, 1), cap(7, 0, 1));
  // Inside it, plain board.
  for (const [p, q, r, s] of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]]) {
    card.quad(at(n[s]), at(n[r]), at(n[q]), at(n[p]));
  }
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    card.quad(at(o[i]), at(n[i]), at(n[j]), at(o[j]));
  }

  // ---- one mesh, card then foil
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([...card.positions, ...foil.positions], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([...card.uvs, ...foil.uvs], 2));
  const cards = card.positions.length / 3;
  geo.addGroup(0, cards, 0);
  geo.addGroup(cards, foil.positions.length / 3, 1);
  geo = toCreasedNormals(geo, THREE.MathUtils.degToRad(28));
  geo.computeBoundingBox();
  const centre = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-centre.x, -centre.y, -centre.z).scale(0.001, 0.001, 0.001);
  geo.computeBoundingBox();
  return { geo, groundY: geo.boundingBox.max.y };
}

// ---------------------------------------------------------------- shared

const SHAPES = [
  { k: 1, mirror: 1, swing: 17, lift: 10, flap: 7.5, ragged: [4, 7, 5, 9, 6, 3, 5, 3, 4, 6] },
  { k: 0.8, mirror: -1, swing: 21, lift: 6, flap: 6.5, ragged: [5, 4, 8, 7, 7, 4, 3, 5, 3, 4] },
  { k: 1.2, mirror: 1, swing: 13, lift: 15, flap: 7, ragged: [3, 6, 7, 10, 5, 4, 4, 3, 5, 5] },
  { k: 1.1, mirror: -1, swing: 18, lift: 12, flap: 8, ragged: [4, 5, 6, 8, 8, 5, 4, 4, 3, 3] },
].map(packetGeometry);

// ---------------------------------------------------------------- print

const CREAM = '#e4dcc6';
const INK = '#26231f';

function words(ctx, text, x, y, size, fill, { max = 92, font = 'sans-serif', weight = 'bold' } = {}) {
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

function shapeFill(ctx, fill, points) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.fill();
}

// The pictures, each about 56 px wide round (x, y).
const EMBLEMS = {
  // A nightjar crossing a low moon, with a few stars.
  bird(ctx, x, y, { accent, light }) {
    disc(ctx, x, y, 21, accent);
    disc(ctx, x, y, 18, light);
    shapeFill(ctx, INK, [
      [x - 30, y - 12], [x - 12, y - 6], [x - 3, y - 3], [x + 4, y - 7], [x + 9, y - 5], [x + 14, y - 3],
      [x + 8, y], [x + 30, y - 14], [x + 14, y + 4], [x + 4, y + 6], [x - 8, y + 16], [x - 14, y + 17],
      [x - 7, y + 5], [x - 8, y + 2], [x - 18, y - 4],
    ]);
    for (const [dx, dy] of [[-27, 8], [27, 6], [22, -20], [-20, -21]]) disc(ctx, x + dx, y + dy, 1.4, accent);
  },
  // A shield with a chevron, between two sprigs.
  crest(ctx, x, y, { accent, light, base }) {
    shapeFill(ctx, accent, [[x - 17, y - 20], [x + 17, y - 20], [x + 17, y + 3], [x, y + 21], [x - 17, y + 3]]);
    shapeFill(ctx, base, [[x - 14, y - 17], [x + 14, y - 17], [x + 14, y + 2], [x, y + 17], [x - 14, y + 2]]);
    shapeFill(ctx, light, [[x - 14, y + 2], [x, y - 10], [x + 14, y + 2], [x + 10, y + 6], [x, y - 3], [x - 10, y + 6]]);
    for (const dx of [-7, 7]) disc(ctx, x + dx, y - 11, 2.5, accent);
    disc(ctx, x, y + 7, 2.5, accent);
    ctx.fillStyle = accent;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const a = 0.35 + i * 0.36;
        ctx.beginPath();
        ctx.ellipse(x + side * Math.sin(a) * 27, y + Math.cos(a) * 22, 5, 2.2, side * -a, 0, TAU);
        ctx.fill();
      }
    }
  },
  // A lighthouse on the flats.
  light(ctx, x, y, { accent, light, base }) {
    disc(ctx, x, y - 2, 22, light);
    shapeFill(ctx, accent, [[x, y - 12], [x + 30, y - 20], [x + 30, y - 8]]);
    shapeFill(ctx, accent, [[x, y - 12], [x - 30, y - 20], [x - 30, y - 8]]);
    shapeFill(ctx, INK, [[x - 7, y + 14], [x - 4, y - 8], [x + 4, y - 8], [x + 7, y + 14]]);
    shapeFill(ctx, light, [[x - 5.6, y + 4], [x - 5, y - 1], [x + 5, y - 1], [x + 5.6, y + 4]]);
    shapeFill(ctx, INK, [[x - 6, y - 15], [x, y - 21], [x + 6, y - 15]]);
    ctx.fillStyle = accent;
    ctx.fillRect(x - 4, y - 15, 8, 7);
    shapeFill(ctx, base, [[x - 28, y + 20], [x - 14, y + 10], [x + 8, y + 15], [x + 20, y + 11], [x + 28, y + 20]]);
    ctx.fillStyle = INK;
    for (const dx of [-22, -19, -16, 16, 20]) ctx.fillRect(x + dx, y + 6 + (dx % 3), 1.2, 12);
  },
  // A sunburst behind a monogram.
  sun(ctx, x, y, { accent, light, base }) {
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU;
      const r = i % 2 ? 22 : 29;
      shapeFill(ctx, accent, [
        [x + Math.cos(a - 0.1) * 12, y + Math.sin(a - 0.1) * 12],
        [x + Math.cos(a) * r, y + Math.sin(a) * r * 0.82],
        [x + Math.cos(a + 0.1) * 12, y + Math.sin(a + 0.1) * 12],
      ]);
    }
    disc(ctx, x, y, 15, base);
    disc(ctx, x, y, 13, light);
    words(ctx, 'H', x, y + 7, 21, base, { font: 'serif' });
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
  words(ctx, '5 018 442 7306', x + w / 2, y + h + 6, 6, INK, { max: w, weight: 'normal' });
}

// The black-bordered box every packet has to carry.
function warning(ctx, x, y, w, h, first, second) {
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#e9e5d8';
  ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
  words(ctx, first, x + w / 2, y + h * 0.45, 11, INK, { max: w - 12 });
  words(ctx, second, x + w / 2, y + h * 0.8, 11, INK, { max: w - 12 });
}

function drawPack(ctx, brand) {
  const { base, accent, light, name, sub, blend, emblem, strength } = brand;
  const row = (h) => FACE_H - h * PER_MM;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  // Front and back: the top band on the lid, rules, and the warning below.
  for (const left of [FACES.front[0], FACES.back[0]]) {
    const x = left + 50;
    ctx.fillStyle = accent;
    ctx.fillRect(left, row(72), 100, 4);
    ctx.fillRect(left, row(72) + 6, 100, 1.5);
    ctx.fillRect(left, row(85), 100, 2);
    words(ctx, name, x, row(77.5), 14, light, { max: 80, font: brand.font });
    words(ctx, '· FILTER KINGS ·', x, row(73.5), 6, accent, { max: 80 });
    ctx.fillStyle = accent;
    ctx.fillRect(left + 5, row(62), 90, 1);
    ctx.fillRect(left + 5, row(23.5), 90, 1);
    ctx.fillRect(left + 5, row(62), 1, row(23.5) - row(62));
    ctx.fillRect(left + 94, row(62), 1, row(23.5) - row(62));
  }

  // The front's picture and name.
  EMBLEMS[emblem](ctx, 50, row(49), brand);
  words(ctx, name, 50, row(31), 19, light, { max: 86, font: brand.font });
  words(ctx, sub, 50, row(25.5), 7.5, accent, { max: 80 });
  warning(ctx, 4, row(21), 92, row(2) - row(21), 'SMOKING', 'HARMS HEALTH');

  // The back: what is in it.
  words(ctx, name, 150, row(54), 14, light, { max: 80, font: brand.font });
  words(ctx, blend[0], 150, row(48), 7, accent, { max: 82 });
  words(ctx, blend[1], 150, row(43.5), 6, light, { max: 82, weight: 'normal' });
  words(ctx, blend[2], 150, row(39.5), 6, light, { max: 82, weight: 'normal' });
  barcode(ctx, 128, row(36), 44, 15);
  warning(ctx, 104, row(21), 92, row(2) - row(21), 'SMOKERS', 'DIE YOUNGER');

  // Sides: the name up one, with the contents.
  const [side, wide] = FACES.side;
  ctx.fillStyle = accent;
  ctx.fillRect(side, row(72), wide, 4);
  ctx.save();
  ctx.translate(side + wide / 2, row(36));
  ctx.rotate(-Math.PI / 2);
  words(ctx, name, 0, 2, 15, light, { max: 100, font: brand.font });
  words(ctx, strength, 0, 14, 6.5, accent, { max: 112 });
  words(ctx, '20 CIGARETTES', 0, -13, 6.5, accent, { max: 100 });
  ctx.restore();

  // The lid's top, with the duty stamp stuck over it.
  ctx.fillStyle = accent;
  ctx.fillRect(0, FACE_H + 4, 100, 2);
  ctx.fillRect(0, H - 6, 100, 2);
  words(ctx, name, 36, FACE_H + 25, 13, light, { max: 60, font: brand.font });
  ctx.fillStyle = '#b9c2ae';
  ctx.fillRect(68, FACE_H, 18, H - FACE_H);
  ctx.strokeStyle = '#55684f';
  ctx.lineWidth = 1;
  ctx.strokeRect(70, FACE_H + 3, 14, H - FACE_H - 6);
  disc(ctx, 77, FACE_H + 20, 5, '#55684f');
  words(ctx, 'DUTY PAID', 77, FACE_H + 11, 4, '#33422f', { max: 13 });
  // The bottom.
  words(ctx, '20 CIGARETTES', 150, FACE_H + 18, 8, light, { max: 80 });
  words(ctx, 'LOT 4471 C', 150, FACE_H + 29, 6, accent, { max: 80 });

  // Plain board, for the insides and cut edges.
  ctx.fillStyle = '#ddd7c6';
  ctx.fillRect(240, 0, W - 240, H);
}

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

const BRANDS = [
  {
    name: 'NIGHTJAR', sub: 'AMERICAN BLEND', emblem: 'bird', font: 'serif',
    base: '#2f4260', accent: '#bd9a55', light: '#e4dcc6',
    blend: ['SLOW CURED LEAF', 'Rolled at the Fen Works', 'since the old queen'],
    strength: 'TAR 10mg · NICOTINE 0.8mg',
  },
  {
    name: 'CORBEL', sub: 'ORIGINAL RED', emblem: 'crest', font: 'serif',
    base: '#933a2f', accent: '#c4a15c', light: '#e8e0ca',
    blend: ['FULL FLAVOUR', 'Virginia and burley', 'from selected growers'],
    strength: 'TAR 12mg · NICOTINE 1.0mg',
  },
  {
    name: 'SALTMARSH', sub: 'COOL MENTHOL', emblem: 'light', font: 'sans-serif',
    base: '#4c6e5c', accent: '#c7b469', light: '#dedfcc',
    blend: ['FRESH AS THE COAST', 'Menthol leaf blend', 'charcoal filter'],
    strength: 'TAR 8mg · NICOTINE 0.6mg',
  },
  {
    name: 'HALVARD', sub: 'GOLD  ·  SMOOTH', emblem: 'sun', font: 'serif',
    base: '#d8cfb6', accent: '#a5813a', light: '#4a3d33',
    blend: ['MELLOW AND LIGHT', 'Sun ripened tobacco', 'fine filter tip'],
    strength: 'TAR 6mg · NICOTINE 0.5mg',
  },
];

const PACK_MATS = BRANDS.map((brand) =>
  kind('card', { map: canvasTexture(W, H, (ctx) => drawPack(ctx, brand)), roughness: 0.55 }),
);

// The lining: silver, pressed all over with a fine diamond.
const FOIL_MAP = canvasTexture(64, 64, (ctx, w, h) => {
  ctx.fillStyle = '#b2b5b4';
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 8) {
    for (let x = 0; x < w; x += 8) {
      shapeFill(ctx, '#cbcdca', [[x + 4, y + 1], [x + 7, y + 4], [x + 4, y + 7], [x + 1, y + 4]]);
      disc(ctx, x, y, 1.2, '#8f9393');
    }
  }
});
FOIL_MAP.wrapS = FOIL_MAP.wrapT = THREE.RepeatWrapping;
const FOIL = kind('foil', { map: FOIL_MAP, roughness: 0.28, metalness: 0.8 });

export default function makeCigarettePacket() {
  const { geo, groundY } = pick(SHAPES);
  const obj = new THREE.Mesh(geo, [pick(PACK_MATS), FOIL]);
  return { obj, groundY, lie: meta.lie };
}
