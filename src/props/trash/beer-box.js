import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';

export const meta = {
  name: 'beer box',
  ready: true,
  size: [0.44, 0.15, 0.14],
  lie: 'flat',
  notes: 'Empty 12-can fridge pack: dispenser end torn open (flap up, flopped back over the top, or torn off), top caved in, one far corner crushed. Three brands. One mesh, one draw (card, printed outside, plain inside). Which end the flap is at needs no copy of its own: the scene turns it.',
};

// ---------------------------------------------------------------- print atlas
// Where each panel sits in the 256 x 256 atlas: [left, top, width, height].

const ATLAS = 256;
const PANEL = {
  side: [0, 0, 256, 83],
  top: [0, 84, 256, 86],
  end: [0, 171, 88, 85],
  base: [90, 171, 80, 85],
  board: [172, 171, 84, 85], // unprinted board: the inside and the flap's back
};

// A point on a panel, u across it and v down it, both 0..1.
function uvOn(panel, u, v) {
  const [x, y, w, h] = PANEL[panel];
  return [(x + 0.5 + u * (w - 1)) / ATLAS, 1 - (y + 0.5 + v * (h - 1)) / ATLAS];
}

// ---------------------------------------------------------------- shape
// Built in millimetres (the crease finder rounds to 0.01 of a unit) and scaled
// to metres at the end. The box lies on its bottom: x along it, the dispenser
// end at x = LONG; y up; z across it.

const LONG = 400;
const TALL = 130;
const WIDE = 135;
const HALF = WIDE / 2;
const SKIN = 2; // how thick the board is
// The dispenser: torn out of the end (|z| < HOLE.z, y > HOLE.y) and the top
// (x > LONG - HOLE.back, |z| < HOLE.z). The flap hinges on the top, at x = LONG - HOLE.back.
const HOLE = { z: 50, y: 22, back: 45 };

const XS = [0, 40, 110, 180, 250, 320, LONG - HOLE.back, LONG];
const YS = [0, HOLE.y, 80, TALL];
const ZS = [-HALF, -HOLE.z, 0, HOLE.z, HALF];
const CENTRE = [LONG / 2, TALL / 2, 0];

// Plain board inside: a slanting projection, so no face is a stripe.
const board = ([x, y, z]) => uvOn('board', (x + z * 0.6 + 40) / 500, (y + z * 0.5 + 40) / 220);

// Each panel's print, from where a point is on the undamaged box.
const PRINT = {
  front: ([x, y]) => uvOn('side', x / LONG, 1 - y / TALL), // z = +HALF
  back: ([x, y]) => uvOn('side', 1 - x / LONG, 1 - y / TALL), // z = -HALF
  top: ([x, , z]) => uvOn('top', x / LONG, (z + HALF) / WIDE),
  dispenser: ([, y, z]) => uvOn('end', (HALF - z) / WIDE, 1 - y / TALL), // x = LONG
  foot: ([, y, z]) => uvOn('end', (z + HALF) / WIDE, 1 - y / TALL), // x = 0
  base: ([x, , z]) => uvOn('base', x / LONG, (z + HALF) / WIDE),
};

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Quads are kept as their corners where they were on the undamaged box (`rest`),
// turned so they face `toward` (a direction) there; they are moved and cut in two later.
function quads() {
  const list = [];
  const add = (corners, toward) => {
    const [a, b, c] = corners.map((k) => k.rest);
    const n = cross(sub(b, a), sub(c, a));
    list.push({ corners: dot(n, toward) >= 0 ? corners : [...corners].reverse() });
  };
  return { list, add };
}

// A corner of the box: where it was and where its print is. Flap corners also
// carry `part: 'flap'` and how far they are from the hinge, `s`.
const at = (rest, uv) => ({ rest, uv, part: 'box' });

// Pull a point on the outer skin in to the inner one.
const inset = ([x, y, z]) => [
  x === 0 ? SKIN : x === LONG ? LONG - SKIN : x,
  y === 0 ? SKIN : y === TALL ? TALL - SKIN : y,
  z === -HALF ? -HALF + SKIN : z === HALF ? HALF - SKIN : z,
];

function boxSkin(q) {
  // One panel: points from `point(a, b)` over two lists, print from `print`, holes from `skip`.
  const panel = (as, bs, point, print, skip = () => false) => {
    for (let i = 0; i < as.length - 1; i++) {
      for (let j = 0; j < bs.length - 1; j++) {
        if (skip(as[i], as[i + 1], bs[j], bs[j + 1])) continue;
        const outer = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => point(as[a], bs[b]));
        const mid = outer.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4, s[2] + p[2] / 4], [0, 0, 0]);
        const out = sub(mid, CENTRE);
        q.add(outer.map((p) => at(p, print(p))), out);
        q.add(outer.map((p) => { const r = inset(p); return at(r, board(r)); }), out.map((v) => -v));
      }
    }
  };
  const inHole = (z0, z1) => Math.min(z0, z1) >= -HOLE.z && Math.max(z0, z1) <= HOLE.z;
  panel(XS, ZS, (x, z) => [x, TALL, z], PRINT.top, (x0, x1, z0, z1) => x0 >= LONG - HOLE.back && inHole(z0, z1));
  panel(XS, YS, (x, y) => [x, y, HALF], PRINT.front);
  panel(XS, YS, (x, y) => [x, y, -HALF], PRINT.back);
  panel(ZS, YS, (z, y) => [0, y, z], PRINT.foot);
  panel(ZS, YS, (z, y) => [LONG, y, z], PRINT.dispenser, (z0, z1, y0) => y0 >= HOLE.y && inHole(z0, z1));
  panel([0, LONG], [-HALF, HALF], (x, z) => [x, 0, z], PRINT.base);

  // The torn edge round the hole: outer skin to inner, facing into the hole.
  const rim = (a, b, centre) => {
    const corners = [a, b, inset(b), inset(a)];
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    q.add(corners.map((p) => at(p, board(p))), sub(centre, mid));
  };
  const endMiddle = [LONG, (HOLE.y + TALL) / 2, 0];
  const topMiddle = [LONG - HOLE.back / 2, TALL, 0];
  for (const [z0, z1] of [[-HOLE.z, 0], [0, HOLE.z]]) {
    rim([LONG, HOLE.y, z0], [LONG, HOLE.y, z1], endMiddle); // bottom of the hole
    rim([LONG - HOLE.back, TALL, z0], [LONG - HOLE.back, TALL, z1], topMiddle); // the hinge
  }
  for (const z of [-HOLE.z, HOLE.z]) {
    rim([LONG, HOLE.y, z], [LONG, 80, z], endMiddle);
    rim([LONG, 80, z], [LONG, TALL, z], endMiddle);
    rim([LONG - HOLE.back, TALL, z], [LONG, TALL, z], topMiddle);
  }

  // Shreds of card left standing where the perforations tore, in the end's
  // plane: [y, z] of the two ends of the base, then how far they reach and which way.
  const shreds = [
    [[HOLE.y, -44], [HOLE.y, -31], 6, [0, 1]],
    [[HOLE.y, -12], [HOLE.y, -2], 4, [0.3, 1]],
    [[HOLE.y, 18], [HOLE.y, 33], 7, [-0.2, 1]],
    [[38, -HOLE.z], [52, -HOLE.z], 6, [1, 0.25]],
    [[96, -HOLE.z], [104, -HOLE.z], 4, [1, 0]],
    [[60, HOLE.z], [76, HOLE.z], 7, [-1, 0.2]],
    [[110, HOLE.z], [118, HOLE.z], 4, [-1, -0.2]],
  ];
  for (const [[ya, za], [yb, zb], reach, [toZ, toY]] of shreds) {
    const tip = (y, z, t) => [y + toY * reach + (yb - ya) * t, z + toZ * reach + (zb - za) * t];
    const corners = [[ya, za], [yb, zb], tip(ya, za, 0.6), tip(ya, za, 0.4)].map(([y, z]) => [LONG - SKIN / 2, y, z]);
    q.add(corners.map((p) => at(p, PRINT.dispenser(p))), [1, 0, 0]);
    q.add(corners.map((p) => at(p, board(p))), [-1, 0, 0]);
  }
}

// The flap: what was torn out of the hole, in strips across it. `s` is how far
// from the hinge, round the fold onto the end: 0..45 on the top, 45..153 down the end.
const FOLD = HOLE.back;
const REACH = FOLD + TALL - HOLE.y;
const FZ = [-HOLE.z, -25, 0, 25, HOLE.z];
const restOfFlap = (s, z) => (s <= FOLD ? [LONG - HOLE.back + s, TALL, z] : [LONG, TALL - (s - FOLD), z]);

function flapSkin(q, stations) {
  for (let k = 0; k < FZ.length - 1; k++) {
    const along = stations(k);
    for (let r = 0; r < along.length - 1; r++) {
      // Corners at this z and the next; the strip may be ragged, so each side has its own s.
      const [s0a, s0b] = along[r];
      const [s1a, s1b] = along[r + 1];
      const rest = [restOfFlap(s0a, FZ[k]), restOfFlap(s0b, FZ[k + 1]), restOfFlap(s1b, FZ[k + 1]), restOfFlap(s1a, FZ[k])];
      const s = [s0a, s0b, s1b, s1a];
      const onTop = Math.max(...s) <= FOLD + 0.01;
      const print = onTop ? PRINT.top : PRINT.dispenser;
      const out = onTop ? [0, 1, 0] : [1, 0, 0];
      const flap = (p, i, uv) => ({ rest: p, uv, part: 'flap', s: s[i], z: p[2] });
      q.add(rest.map((p, i) => flap(p, i, print(p))), out);
      q.add(rest.map((p, i) => flap(p, i, board(p))), out.map((v) => -v));
    }
  }
}

// Steady "random" numbers, -1..1, so a shape is the same every time it is built.
const jitter = (n) => {
  const s = Math.sin(n * 127.1 + 31.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};

// Where a point of the box ends up: the top caved in, the walls bowed out under
// it, and one corner of the far end trodden down.
function deform([x, y, z], shape) {
  const h = y / TALL;
  const across = Math.cos((Math.PI * z) / WIDE);
  const sag = shape.sag * Math.exp(-(((x - shape.sagAt) / shape.sagLong) ** 2)) * (0.35 + 0.65 * across);
  let dy = -sag * h * h;
  const wall = (Math.abs(z) / HALF) ** 6;
  let dz = Math.sign(z) * wall * sag * 0.35 * Math.sin(Math.PI * h);
  let dx = 0;

  const cz = shape.corner * HALF;
  const near = Math.exp(-((x / shape.crushR) ** 2 + ((z - cz) / shape.crushR) ** 2));
  const crush = shape.crush * near;
  dy -= crush * h;
  // The top edge folds in, the wall below it buckles out.
  const buckle = Math.sin(Math.PI * h) * 0.32 - h * 0.3;
  dx -= crush * buckle * Math.max(0, 1 - x / 60);
  dz += Math.sign(cz) * crush * buckle * wall;
  return [x + dx, y + dy, z + dz];
}

// Where a point of the flap ends up: swung open `open` degrees about the hinge,
// its fold opened out to `fold` degrees, the end curling `curl` more as it goes.
function swing({ s, z }, shape) {
  const rad = THREE.MathUtils.degToRad;
  const hinge = [LONG - HOLE.back, TALL, z];
  const moved = deform(hinge, shape);
  const lift = jitter(z * 0.13 + shape.seed) * 2;
  let x;
  let y;
  if (s <= FOLD) {
    const a = rad(shape.open);
    x = Math.cos(a) * s;
    y = Math.sin(a) * s;
  } else {
    const a = rad(shape.open);
    const t = (s - FOLD) / (REACH - FOLD);
    const b = rad(shape.open - shape.fold - shape.curl * t);
    const half = rad(shape.open - shape.fold - shape.curl * t * 0.5);
    const d = s - FOLD;
    x = Math.cos(a) * FOLD + Math.cos(half) * d * 0.5 + Math.cos(b) * d * 0.5;
    y = Math.sin(a) * FOLD + Math.sin(half) * d * 0.5 + Math.sin(b) * d * 0.5 + lift * t;
  }
  return [moved[0] + x, moved[1] + y, moved[2]];
}

function boxGeometry(shape) {
  const q = quads();
  boxSkin(q);
  // Strips of the flap: [s at this z, s at the next], hinge to free edge.
  const edge = (k) => REACH + jitter(k + shape.seed * 7) * 3;
  if (shape.stub) {
    flapSkin(q, (k) => [[0, 0], [shape.stub[k], shape.stub[k + 1]]]);
  } else {
    flapSkin(q, (k) => [[0, 0], [FOLD, FOLD], [95, 95], [edge(k), edge(k + 1)]]);
  }

  const positions = [];
  const uvs = [];
  for (const { corners } of q.list) {
    const p = corners.map((c) => (c.part === 'flap' ? swing(c, shape) : deform(c.rest, shape)));
    // Card folds along whichever diagonal lies lower.
    const order = p[0][1] + p[2][1] <= p[1][1] + p[3][1] ? [0, 1, 2, 0, 2, 3] : [1, 2, 3, 1, 3, 0];
    for (const i of order) {
      positions.push(...p[i]);
      uvs.push(...corners[i].uv);
    }
  }

  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo = toCreasedNormals(geo, THREE.MathUtils.degToRad(30));
  geo.computeBoundingBox();
  const centre = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-centre.x, -centre.y, -centre.z).scale(0.001, 0.001, 0.001);
  geo.computeBoundingBox();
  return { geo, groundY: geo.boundingBox.max.y };
}

// ---------------------------------------------------------------- shared shapes
//   open, fold, curl  the flap (degrees); stub  a flap torn off, how much is left at each FZ
//   sag, sagAt, sagLong  the top caved in; corner, crush, crushR  the trodden corner (mm)
const SHAPES = [
  { open: 64, fold: 82, curl: 10, sag: 40, sagAt: 170, sagLong: 110, corner: 1, crush: 62, crushR: 72, seed: 1 },
  { open: 30, fold: 105, curl: -12, sag: 32, sagAt: 215, sagLong: 120, corner: -1, crush: 70, crushR: 78, seed: 2 },
  { open: 180, fold: -4, curl: 14, sag: 46, sagAt: 190, sagLong: 100, corner: 1, crush: 50, crushR: 68, seed: 3 },
  { stub: [9, 17, 5, 14, 7], open: 22, fold: 90, curl: 0, sag: 38, sagAt: 150, sagLong: 115, corner: -1, crush: 66, crushR: 72, seed: 4 },
].map(boxGeometry);

// ---------------------------------------------------------------- the print

const CREAM = '#ece4cf';

function words(ctx, text, x, y, size, fill, { max = 200, align = 'center', weight = 'bold', font = 'sans-serif' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y, max);
}

// Fat lettering with a dark edge.
function logo(ctx, text, x, y, size, fill, edge, max = 200) {
  ctx.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = edge;
  ctx.lineWidth = Math.max(2, size * 0.16);
  ctx.strokeText(text, x, y, max);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y, max);
}

function poly(ctx, fill, points) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.closePath();
  ctx.fill();
}

function disc(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

// A can as drawn on the pack: flat inks, `w` wide, its foot at (x, y).
function canPicture(ctx, b, x, y, w) {
  const h = w * 1.85;
  const left = x - w / 2;
  ctx.fillStyle = b.edge;
  ctx.fillRect(left - 1, y - h - 1, w + 2, h + 2);
  ctx.fillStyle = '#b9b6ab'; // the lid
  ctx.fillRect(left, y - h, w, h * 0.08);
  ctx.fillStyle = b.can;
  ctx.fillRect(left, y - h * 0.92, w, h * 0.92);
  ctx.fillStyle = b.band;
  ctx.fillRect(left, y - h * 0.62, w, h * 0.3);
  ctx.fillStyle = '#b9b6ab';
  ctx.fillRect(left, y - h * 0.05, w, h * 0.05);
  ctx.save();
  ctx.translate(x, y - h * 0.47);
  ctx.rotate(-Math.PI / 2);
  words(ctx, b.short, 0, w * 0.17, w * 0.42, b.canInk, { max: h * 0.55, weight: '900' });
  ctx.restore();
}

// Mesas and buttes along a line, as one flat shape.
function mesas(ctx, fill, left, right, foot, tall) {
  const w = right - left;
  poly(ctx, fill, [
    [left, foot], [left, foot - tall * 0.35], [left + w * 0.08, foot - tall * 0.4], [left + w * 0.12, foot - tall * 0.95],
    [left + w * 0.3, foot - tall], [left + w * 0.34, foot - tall * 0.45], [left + w * 0.52, foot - tall * 0.5],
    [left + w * 0.56, foot - tall * 0.78], [left + w * 0.66, foot - tall * 0.8], [left + w * 0.7, foot - tall * 0.3],
    [left + w * 0.86, foot - tall * 0.34], [left + w * 0.9, foot - tall * 0.62], [left + w * 0.96, foot - tall * 0.6],
    [right, foot - tall * 0.2], [right, foot],
  ]);
}

function hills(ctx, fill, left, right, foot, tall) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(left, foot);
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const rise = 0.55 + 0.3 * Math.sin(t * 9.5) + 0.15 * Math.sin(t * 23);
    ctx.lineTo(left + (right - left) * t, foot - tall * rise);
  }
  ctx.lineTo(right, foot);
  ctx.closePath();
  ctx.fill();
}

function scenery(ctx, b, left, right, foot, tall) {
  if (b.scene === 'hills') {
    hills(ctx, b.far, left, right, foot, tall);
    hills(ctx, b.near, left - 30, right + 10, foot, tall * 0.55);
  } else {
    if (b.sun) disc(ctx, left + (right - left) * 0.62, foot - tall * 0.95, tall * 0.42, b.sun);
    mesas(ctx, b.far, left, right, foot, tall);
  }
}

function barcode(ctx, x, y, w, h, ink) {
  ctx.fillStyle = CREAM;
  ctx.fillRect(x - 2, y - 2, w + 4, h + 7);
  ctx.fillStyle = ink;
  for (let i = 0, bx = x; bx < x + w - 1; i++) {
    const bar = [0.7, 1.4, 0.7, 0.7, 2, 0.7, 1.2][i % 7];
    ctx.fillRect(bx, y, bar, h);
    bx += bar + [0.8, 0.8, 1.5, 0.8][i % 4];
  }
  words(ctx, '0 41207 12234 6', x + w / 2, y + h + 4.2, 3.6, ink, { max: w, weight: 'normal' });
}

function drawSide(ctx, b) {
  const [x0, y0, w, h] = PANEL.side;
  ctx.fillStyle = b.bg;
  ctx.fillRect(x0, y0, w, h);
  scenery(ctx, b, x0 + 150, x0 + 256, y0 + 64, 34);
  // The band along the foot, with what is in it.
  ctx.fillStyle = b.band;
  ctx.fillRect(x0, y0 + 64, w, 19);
  ctx.fillStyle = b.line;
  ctx.fillRect(x0, y0 + 62, w, 1.6);
  words(ctx, '12 CANS  ·  12 FL OZ (355 mL) EACH', x0 + 100, y0 + 77, 8, b.bandInk, { max: 180 });
  // The brand.
  logo(ctx, b.name, x0 + 106, y0 + 32, b.nameSize, b.ink, b.edge, 138);
  words(ctx, b.sub, x0 + 106, y0 + 46, 10, b.subInk, { max: 130, weight: '900' });
  words(ctx, b.tag, x0 + 106, y0 + 56, 5, b.tagInk ?? b.ink, { max: 130 });
  // The 12 PACK seal.
  disc(ctx, x0 + 17, y0 + 19, 13, b.band);
  disc(ctx, x0 + 17, y0 + 19, 11, b.bg);
  words(ctx, '12', x0 + 17, y0 + 21, 12, b.ink, { weight: '900' });
  words(ctx, 'PACK', x0 + 17, y0 + 27.5, 5, b.ink);
  // Two cans.
  canPicture(ctx, b, x0 + 212, y0 + 61, 20);
  canPicture(ctx, b, x0 + 236, y0 + 61, 20);
  words(ctx, '4.6% ALC/VOL', x0 + 252, y0 + 81, 4.5, b.bandInk, { align: 'right', weight: 'normal' });
}

function drawTop(ctx, b) {
  const [x0, y0, w, h] = PANEL.top;
  ctx.fillStyle = b.bg;
  ctx.fillRect(x0, y0, w, h);
  ctx.fillStyle = b.band;
  ctx.fillRect(x0, y0, w, 10);
  ctx.fillRect(x0, y0 + h - 10, w, 10);
  words(ctx, 'FRIDGE PACK  ·  KEEP COLD  ·  FRIDGE PACK  ·  KEEP COLD', x0 + 112, y0 + 7.5, 5.5, b.bandInk, { max: 210 });
  words(ctx, '12 CANS  ·  12 FL OZ EACH  ·  12 CANS  ·  12 FL OZ EACH', x0 + 112, y0 + h - 2.5, 5.5, b.bandInk, { max: 210 });
  logo(ctx, b.name, x0 + 126, y0 + 48, b.nameSize * 1.05, b.ink, b.edge, 150);
  words(ctx, b.sub, x0 + 126, y0 + 64, 11, b.subInk, { max: 140, weight: '900' });
  canPicture(ctx, b, x0 + 24, y0 + 64, 17);
  canPicture(ctx, b, x0 + 42, y0 + 64, 17);
  // The dispenser, printed round where it tears out.
  const left = x0 + w * (1 - HOLE.back / LONG);
  const top = y0 + h * ((HALF - HOLE.z) / WIDE);
  const bottom = y0 + h * ((HALF + HOLE.z) / WIDE);
  ctx.fillStyle = b.band;
  ctx.fillRect(left, top, w - left, bottom - top);
  ctx.fillStyle = b.bandInk;
  for (let y = top + 2; y < bottom - 2; y += 4) ctx.fillRect(left + 1, y, 1, 2);
  ctx.save();
  ctx.translate(left + 15, (top + bottom) / 2);
  ctx.rotate(Math.PI / 2);
  words(ctx, 'PUSH IN · PULL UP', 0, -2, 6, b.bandInk, { max: 60, weight: '900' });
  words(ctx, 'TO OPEN ▸', 0, 7, 5.5, b.bandInk, { max: 60 });
  ctx.restore();
}

function drawEnd(ctx, b, panel, flapped) {
  const [x0, y0, w, h] = PANEL[panel];
  ctx.fillStyle = b.bg;
  ctx.fillRect(x0, y0, w, h);
  ctx.fillStyle = b.band;
  ctx.fillRect(x0, y0 + h - 14, w, 14);
  words(ctx, '12 FL OZ CANS', x0 + w / 2, y0 + h - 4.5, 7, b.bandInk, { max: w - 8 });
  if (flapped) {
    logo(ctx, b.short, x0 + w / 2, y0 + 30, 17, b.ink, b.edge, w - 12);
    words(ctx, b.sub, x0 + w / 2, y0 + 42, 7, b.subInk, { max: w - 12, weight: '900' });
    words(ctx, '12', x0 + w / 2, y0 + 63, 20, b.ink, { weight: '900' });
    words(ctx, 'PACK', x0 + w / 2, y0 + 70, 6, b.ink);
  }
}

function drawBase(ctx, b) {
  const [x0, y0, w, h] = PANEL.base;
  ctx.fillStyle = b.bg;
  ctx.fillRect(x0, y0, w, h);
  barcode(ctx, x0 + 10, y0 + 30, 30, 16, '#2a2622');
  words(ctx, 'PLEASE RECYCLE', x0 + w / 2, y0 + 70, 5, b.ink);
}

// Uncoated board, flecked with what it was pulped from.
function drawBoard(ctx) {
  const [x0, y0, w, h] = PANEL.board;
  ctx.fillStyle = '#b5a88c';
  ctx.fillRect(x0, y0, w, h);
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 3 ? 'rgba(92, 78, 58, 0.22)' : 'rgba(224, 216, 196, 0.32)';
    ctx.fillRect(x0 + Math.abs(jitter(i)) * (w - 2), y0 + Math.abs(jitter(i + 700)) * (h - 1), 1.8, 0.8);
  }
}

const BRANDS = [
  {
    name: 'HOLLER', short: 'HOLLER', sub: 'LAGER', tag: 'COLD-BREWED IN THE HOLLER SINCE 1961', nameSize: 30,
    bg: '#7a2b27', band: '#c09a4c', line: CREAM, bandInk: '#2a201c', ink: CREAM, subInk: '#d2ad5c', edge: '#2a1d1b',
    can: CREAM, canInk: '#7a2b27', scene: 'hills', far: '#8d3730', near: '#6a2622',
  },
  {
    name: 'DRY GULCH', short: 'DRY GULCH', sub: 'PREMIUM DRY BEER', tag: 'BREWED HIGH  ·  SERVED COLD  ·  EST. 1974', nameSize: 24,
    bg: '#2d3b57', band: '#a7443a', line: '#c69e4e', bandInk: CREAM, ink: CREAM, subInk: '#c69e4e', edge: '#1b2232',
    can: '#c69e4e', canInk: '#2d3b57', scene: 'mesas', far: '#3b4a68',
  },
  {
    name: 'RED MESA', short: 'RED MESA', sub: 'LIGHT', tag: 'CRISP  ·  LIGHT  ·  110 CALORIES', tagInk: '#2d3b57', nameSize: 27,
    bg: '#e2d9c3', band: '#2d3b57', line: '#a7443a', bandInk: CREAM, ink: '#a7443a', subInk: '#2d3b57', edge: '#2d3b57',
    can: '#e8e2d2', canInk: '#a7443a', scene: 'mesas', far: '#b4584a', sun: '#d7ae5c',
  },
];

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

const BOX_MATS = BRANDS.map((b) =>
  kind('card', {
    map: canvasTexture(ATLAS, ATLAS, (ctx) => {
      drawSide(ctx, b);
      drawTop(ctx, b);
      drawEnd(ctx, b, 'end', true);
      drawBase(ctx, b);
      drawBoard(ctx);
    }),
    roughness: 0.6,
  }),
);

export default function makeBeerBox() {
  const { geo, groundY } = pick(SHAPES);
  const obj = new THREE.Mesh(geo, pick(BOX_MATS));
  return { obj, groundY, lie: meta.lie };
}
