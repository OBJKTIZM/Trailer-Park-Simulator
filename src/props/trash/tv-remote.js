import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, rand, TAU } from '../../util.js';

// CLEAN PRINT: the crack, the chipped corner and the lost battery cover are in the
// shape; nothing is faded, scuffed or dirty. Each material says what it is made of
// in `userData.weather`.

export const meta = {
  name: 'tv remote',
  ready: true,
  size: [0.2, 0.028, 0.05],
  lie: 'flat',
  notes:
    'A 1990s TV remote, cracked across and a corner chipped off; battery cover on, gone with two AAs showing, or gone and empty. Lies face up or face down. One mesh, two or three draws (case, buttons, batteries).',
};

// ---------------------------------------------------------------- shape
// Built in millimetres (the crease finder rounds to 0.01 of a unit) and scaled to
// metres at the end. +x is toward the head, +y out of the face, z across: seen from
// above with the head up, +z is to the right.

const HALF_W = 25;
const FACE = 11; // the face, flat all the way
const BACK = -11; // the back at the bottom end; it rises toward the head
const ROUND = 4; // the rounded edges of the face
const CHAMFER = 3; // the edges of the back
const BAY = { from: -88, to: -34, depth: 15.5 };
const IR_FROM = 85; // the dark window round the head

// Plan half-width: straight, narrowing a little, then a rounded head.
function halfWidth(x) {
  if (x <= 30) return HALF_W;
  if (x <= 72) return THREE.MathUtils.lerp(HALF_W, 21.5, (x - 30) / 42);
  const t = Math.min(1, (x - 72) / 28);
  return Math.max(4.6, 21.5 * Math.pow(1 - Math.pow(t, 2.4), 1 / 2.4));
}
// The back curves up so the head is thinner: 22 mm at the bottom, 14.5 at the tip.
const backAt = (x) => BACK + (x > 0 ? 7.5 * Math.pow(x / 100, 1.6) : 0);

function soup() {
  const positions = [];
  const uvs = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const tri = (p, q, r) => {
    a.fromArray(q.p).sub(b.fromArray(p.p));
    c.fromArray(r.p).sub(b);
    if (a.cross(c).lengthSq() < 1e-8) return; // nothing to draw
    for (const k of [p, q, r]) {
      positions.push(...k.p);
      uvs.push(...k.uv);
    }
  };
  const quad = (p, q, r, s) => {
    tri(p, q, r);
    tri(p, r, s);
  };
  return { positions, uvs, tri, quad };
}
const at = (p, uv) => ({ p, uv });

// ---- the case's atlas, 256 square, one pixel row per 0.78 mm along
const CASE_PX = 256;
const ALONG = 1.28; // px per mm along the remote
const FACE_PX = 1.92; // px per mm across the face and back
const uvC = (px, py) => [px / CASE_PX, 1 - py / CASE_PX];
const faceUv = ([x, , z]) => uvC((z + HALF_W) * FACE_PX, (100 - x) * ALONG);
// The back is printed as it reads with the remote turned over.
const backUv = ([x, , z]) => uvC(96 + (HALF_W - z) * FACE_PX, (100 - x) * ALONG);
const floorUv = ([x, , z]) => uvC(192 + (HALF_W - z) * ALONG, (100 - x) * ALONG);
const PLAIN = uvC(224, 30);
const IR = uvC(224, 85);

// One cross-section of the case, as [x, y, z], running round anticlockwise seen
// from the bottom end. `cut` takes a bite out of one side (the chipped corner),
// `d` lifts the middle of the back (the open battery bay), `skew` slants the
// section (the crack).
function section(st) {
  const w = halfWidth(st.x) - st.inset;
  const zMax = w - st.cutHi;
  const zMin = -w + st.cutLo;
  const yT = FACE - st.inset;
  const yB = backAt(st.x) + st.inset;
  const c = Math.min(ROUND, (zMax - zMin) / 2 - 0.4);
  const k = c * (1 - Math.SQRT1_2);
  const b = CHAMFER;
  const d = st.d;
  return [
    [zMax, yB + b], [zMax, yT - c], [zMax - k, yT - k], [zMax - c, yT],
    [zMin + c, yT], [zMin + k, yT - k], [zMin, yT - c], [zMin, yB + b],
    [zMin + b, yB], [zMin + b, yB + d], [zMax - b, yB + d], [zMax - b, yB],
  ].map(([z, y]) => [st.x + st.skew * z, y, z]);
}

// Which picture each strip of the case gets: 3 is the face, 9 the back.
function stripUv(k, s0, s1, p) {
  if (s1.wall) return PLAIN; // the step of the crack, the ends of the bay
  if (k === 3) return faceUv(p);
  if (k === 9) return s0.d > 0 && s1.d > 0 ? floorUv(p) : backUv(p);
  if (s0.x >= IR_FROM && [0, 1, 2, 4, 5, 6].includes(k)) return IR;
  return PLAIN;
}

function buildCase(s, { crack, chip, open }) {
  const list = [];
  const add = (x, more = {}) => list.push({ x, skew: 0, cutHi: 0, cutLo: 0, d: 0, inset: 0, ...more });
  // The chipped corner: a bite out of one side at the bottom end, deepest at the end.
  const cut = (f) => (chip ? { [chip.side > 0 ? 'cutHi' : 'cutLo']: chip.size * f } : {});
  add(-100, { inset: 1.5, ...cut(1) });
  add(-98.5, cut(1));
  add(-95.5, cut(0.72));
  add(-91.5, cut(0.8));
  add(BAY.from);
  // The bay: open, or the cover standing half a millimetre proud of the back.
  const d = open ? BAY.depth : -0.5;
  add(BAY.from, { d, wall: true });
  add(BAY.to, { d });
  add(BAY.to, { wall: true });
  if (crack) {
    add(crack.x, { skew: crack.skew });
    add(crack.x + 0.3, { skew: crack.skew, wall: true });
  }
  for (const x of [0, 30, 72, 88, 93, 97, 100]) add(x);
  list.sort((p, q) => p.x - q.x); // stable: pairs at one x keep their order

  const rings = list.map(section);
  for (let i = 0; i < rings.length - 1; i++) {
    const [r0, r1] = [rings[i], rings[i + 1]];
    for (let k = 0; k < 12; k++) {
      const n = (k + 1) % 12;
      const uv = (p) => stripUv(k, list[i], list[i + 1], p);
      s.quad(at(r0[k], uv(r0[k])), at(r1[k], uv(r1[k])), at(r1[n], uv(r1[n])), at(r0[n], uv(r0[n])));
    }
  }
  const first = rings[0];
  const last = rings[rings.length - 1];
  for (let k = 1; k < 11; k++) {
    s.tri(at(first[0], PLAIN), at(first[k], PLAIN), at(first[k + 1], PLAIN));
    s.tri(at(last[0], IR), at(last[k + 1], IR), at(last[k], IR));
  }
}

// ---- the rubber button mat: number keys, power, the ring of arrows, four colour keys

const KEYS = { rows: [62, 51, 40, 29], cols: [-12.5, 0, 12.5], hx: 3.5, hz: 4.5, h: 2.5, taper: 0.6 };
const POWER = { x: 78, z: 10.5, r: 4.2, h: 3 };
const RING = { x: -2, z: 0, out: 13.5, in: 6.6, h: 2 };
const MENU = { x: -2, z: 0, r: 5.2, h: 2.6 };
const COLOURS = { x: -43, zs: [-16.5, -5.5, 5.5, 16.5], hx: 2.3, hz: 4, h: 2 };
const LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '-/--', '0', 'AV'];

// The mat's atlas, 256 by 128, cut in 32 px cells.
const MAT = { w: 256, h: 128, k: 3.4, ringK: 2.3, ring: [160, 96] };
const cellOf = (i) => [(i % 8) * 32 + 16, Math.floor(i / 8) * 32 + 16];
const CELLS = { power: 12, menu: 13, colour: 16 };
const uvM = (px, py) => [px / MAT.w, 1 - py / MAT.h];
// A button top printed from its cell, the right way up with the head up.
const topOf = (cell, bx, bz, k = MAT.k) => ([x, , z]) => uvM(cell[0] + (z - bz) * k, cell[1] - (x - bx) * k);
const sideOf = (cell) => uvM(cell[0] - 13, cell[1] - 13);

// A rectangle of points anticlockwise seen from above (+y).
const rect = (x, z, hx, hz, y) => [[x + hx, y, z + hz], [x + hx, y, z - hz], [x - hx, y, z - hz], [x - hx, y, z + hz]];
const circle = (x, z, r, y, n) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU;
    return [x + Math.cos(a) * r, y, z - Math.sin(a) * r];
  });

// A key: its outline at the face, a smaller one on top, walls between.
function key(s, base, top, topUv, side) {
  for (let i = 1; i < top.length - 1; i++) s.tri(at(top[0], topUv(top[0])), at(top[i], topUv(top[i])), at(top[i + 1], topUv(top[i + 1])));
  for (let i = 0; i < base.length; i++) {
    const j = (i + 1) % base.length;
    s.quad(at(base[i], side), at(base[j], side), at(top[j], side), at(top[i], side));
  }
}

function buildButtons(s) {
  const t = KEYS.taper;
  KEYS.rows.forEach((x, row) =>
    KEYS.cols.forEach((z, col) => {
      const cell = cellOf(row * 3 + col);
      key(s, rect(x, z, KEYS.hx, KEYS.hz, FACE), rect(x, z, KEYS.hx - t, KEYS.hz - t, FACE + KEYS.h), topOf(cell, x, z), sideOf(cell));
    }),
  );
  const power = cellOf(CELLS.power);
  key(s, circle(POWER.x, POWER.z, POWER.r, FACE, 8), circle(POWER.x, POWER.z, POWER.r - 0.5, FACE + POWER.h, 8), topOf(power, POWER.x, POWER.z), sideOf(power));
  const menu = cellOf(CELLS.menu);
  key(s, circle(MENU.x, MENU.z, MENU.r, FACE, 8), circle(MENU.x, MENU.z, MENU.r - 0.5, FACE + MENU.h, 8), topOf(menu, MENU.x, MENU.z), sideOf(menu));
  COLOURS.zs.forEach((z, i) => {
    const cell = cellOf(CELLS.colour + i);
    key(s, rect(COLOURS.x, z, COLOURS.hx, COLOURS.hz, FACE), rect(COLOURS.x, z, COLOURS.hx - 0.5, COLOURS.hz - 0.5, FACE + COLOURS.h), topOf(cell, COLOURS.x, z), sideOf(cell));
  });

  // The ring of arrows round the menu key.
  const n = 12;
  const ringTop = topOf(MAT.ring, RING.x, RING.z, MAT.ringK);
  const ringSide = uvM(MAT.ring[0] - 30, MAT.ring[1] - 30);
  const outBase = circle(RING.x, RING.z, RING.out, FACE, n);
  const outTop = circle(RING.x, RING.z, RING.out - 0.5, FACE + RING.h, n);
  const inTop = circle(RING.x, RING.z, RING.in + 0.3, FACE + RING.h, n);
  const inBase = circle(RING.x, RING.z, RING.in, FACE, n);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    s.quad(at(outBase[i], ringSide), at(outBase[j], ringSide), at(outTop[j], ringSide), at(outTop[i], ringSide));
    s.quad(at(outTop[i], ringTop(outTop[i])), at(outTop[j], ringTop(outTop[j])), at(inTop[j], ringTop(inTop[j])), at(inTop[i], ringTop(inTop[i])));
    s.quad(at(inTop[i], ringSide), at(inTop[j], ringSide), at(inBase[j], ringSide), at(inBase[i], ringSide));
  }
}

// ---- two AA cells lying in the bay, plus end to minus end

const AA = { r: 7.25, len: 50.5, x: -61, z: 7.6 };
const CELL_PX = 128;
const uvB = (px, py) => [px / CELL_PX, 1 - py / CELL_PX];
const CELL_END = uvB(64, 3);

// `toward` is which way its plus end points; `lift` tips its far end out of the bay.
function buildCell(s, z, toward, lift) {
  const n = 8;
  const y = BAY.depth + BACK - AA.r;
  const m = new THREE.Matrix4()
    .makeTranslation(AA.x + (toward * AA.len) / 2, y, z)
    .multiply(new THREE.Matrix4().makeRotationZ(toward * lift))
    .multiply(new THREE.Matrix4().makeTranslation((-toward * AA.len) / 2, 0, 0));
  const v = new THREE.Vector3();
  const p = (x, a) => v.set(x, Math.cos(a) * AA.r, Math.sin(a) * AA.r).applyMatrix4(m).toArray();
  const along = (x) => 1 - (0.5 + (toward * x) / AA.len); // 0 at the plus end
  const half = AA.len / 2;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU;
    const a1 = ((i + 1) / n) * TAU;
    const uv = (x, i2) => uvB((i2 / n) * CELL_PX, along(x) * CELL_PX);
    s.quad(at(p(-half, a0), uv(-half, i)), at(p(-half, a1), uv(-half, i + 1)), at(p(half, a1), uv(half, i + 1)), at(p(half, a0), uv(half, i)));
    s.tri(at(new THREE.Vector3(-half, 0, 0).applyMatrix4(m).toArray(), CELL_END), at(p(-half, a1), CELL_END), at(p(-half, a0), CELL_END));
    s.tri(at(new THREE.Vector3(half, 0, 0).applyMatrix4(m).toArray(), CELL_END), at(p(half, a0), CELL_END), at(p(half, a1), CELL_END));
  }
}

// ---- putting it together

// Everything beyond the crack has dropped, slid and turned a little against the rest.
function crackMove(crack) {
  const pivot = new THREE.Vector3(crack.x, FACE, 0);
  return new THREE.Matrix4()
    .makeTranslation(pivot.x + crack.gap, pivot.y - crack.drop, crack.shift)
    .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(crack.roll, crack.yaw, -crack.bend)))
    .multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, 0));
}

function remoteGeometry({ crack, chip, open, cells }, faceDown) {
  const parts = [soup(), soup(), soup()];
  buildCase(parts[0], { crack, chip, open });
  buildButtons(parts[1]);
  if (cells) {
    buildCell(parts[2], AA.z, 1, 0);
    buildCell(parts[2], -AA.z, -1, cells.lift);
  }
  const move = crack && crackMove(crack);
  const v = new THREE.Vector3();
  const geos = parts
    .filter((part) => part.positions.length)
    .map((part) => {
      const pos = part.positions;
      if (move) {
        for (let j = 0; j < pos.length; j += 3) {
          if (pos[j] <= crack.x + crack.skew * pos[j + 2] + 0.01) continue;
          v.fromArray(pos, j).applyMatrix4(move).toArray(pos, j);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(part.uvs, 2));
      return toCreasedNormals(geo, THREE.MathUtils.degToRad(50));
    });
  const geo = mergeGeometries(geos, true);
  if (faceDown) geo.rotateX(Math.PI);
  geo.computeBoundingBox();
  const centre = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-centre.x, -centre.y, -centre.z).scale(0.001, 0.001, 0.001);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return { geo, groundY: geo.boundingBox.max.y };
}

// Between the number keys and the ring, or between the ring and the colour keys.
const CRACKS = [
  { x: 19, skew: 0.1, gap: 0.5, drop: 1.7, shift: 1.1, bend: 0.03, roll: 0.035, yaw: 0.012 },
  { x: -26, skew: -0.12, gap: 0.4, drop: -1.3, shift: -1.2, bend: -0.02, roll: -0.03, yaw: -0.015 },
  { x: 21, skew: -0.15, gap: 0.8, drop: -1.2, shift: -0.8, bend: -0.02, roll: 0.045, yaw: -0.02 },
  { x: -24, skew: 0.14, gap: 0.5, drop: 2, shift: 1.3, bend: 0.035, roll: -0.025, yaw: 0.018 },
];
const BUILDS = [
  { crack: CRACKS[0], chip: { side: 1, size: 13 }, open: false },
  { crack: CRACKS[1], chip: { side: -1, size: 15 }, open: false },
  { crack: CRACKS[2], chip: { side: -1, size: 14 }, open: true, cells: { lift: 0.13 } },
  { crack: CRACKS[3], chip: { side: 1, size: 16 }, open: true, cells: { lift: 0.09 } },
  { crack: CRACKS[1], chip: { side: 1, size: 14 }, open: true },
  { crack: CRACKS[2], chip: { side: -1, size: 16 }, open: true },
];
// Face up and face down. One with its bay open shows it more often than not.
const SHAPES = BUILDS.map((b) => ({ up: remoteGeometry(b, false), down: remoteGeometry(b, true), downOften: b.open ? 0.45 : 0.15 }));

// ---------------------------------------------------------------- print

const SANS = 'Helvetica, Arial, sans-serif';

function words(ctx, text, x, y, size, fill, { weight = 'bold', align = 'center', max, style = '' } = {}) {
  ctx.font = `${style} ${weight} ${size}px ${SANS}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fill;
  if (max) ctx.fillText(text, x, y, max);
  else ctx.fillText(text, x, y);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function arrow(ctx, x, y, size, angle, fill) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.9, size * 0.6);
  ctx.lineTo(-size * 0.9, size * 0.6);
  ctx.fill();
  ctx.restore();
}

// Draws in millimetres on a strip of the case atlas: s across (right +), t down
// from the head.
function inMm(ctx, left, across, fn) {
  ctx.save();
  ctx.transform(across, 0, 0, ALONG, left + HALF_W * across, 0);
  fn();
  ctx.restore();
}

function drawCase(ctx, skin) {
  const { body, ink, soft, accent, ir, seam, brand, model } = skin;
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, CASE_PX, CASE_PX);

  // The face.
  inMm(ctx, 0, FACE_PX, () => {
    ctx.fillStyle = ir;
    ctx.fillRect(-HALF_W, 0, 50, 100 - IR_FROM + 0.5);
    ctx.fillStyle = '#9b3b30';
    ctx.beginPath();
    ctx.arc(-10, 22, 1.1, 0, TAU); // the little lamp
    ctx.fill();
    words(ctx, 'TV', -10, 26.5, 2.4, soft);
    words(ctx, 'POWER', POWER.z, 29.5, 2.1, ink);
    // A printed panel round the number keys.
    ctx.strokeStyle = soft;
    ctx.lineWidth = 0.35;
    roundRect(ctx, -19.5, 33, 39, 43, 2.5);
    ctx.stroke();
    // Labels round the ring.
    words(ctx, 'CH', 0, 85.5, 2.4, ink);
    words(ctx, 'VOL', -20.5, 99, 2.1, ink);
    words(ctx, '−', -20.5, 104, 3.2, ink);
    words(ctx, 'VOL', 20.5, 99, 2.1, ink);
    words(ctx, '+', 20.5, 104, 3.2, ink);
    words(ctx, 'PR', 0, 119, 2.1, soft);
    // The colour keys' name.
    words(ctx, 'TELETEXT', 0, 149.5, 2.1, soft);
    // The maker.
    words(ctx, brand, 0, 165, 6.2, ink, { style: 'italic', max: 40 });
    ctx.fillStyle = accent;
    ctx.fillRect(-15, 169.6, 30, 0.9);
    ctx.fillStyle = soft;
    ctx.fillRect(-15, 171.2, 30, 0.4);
    words(ctx, model, 0, 175.5, 2.4, ink, { weight: 'normal' });
  });

  // The back, read with the remote turned over.
  inMm(ctx, 96, FACE_PX, () => {
    ctx.fillStyle = ir;
    ctx.fillRect(-HALF_W, 0, 50, 100 - IR_FROM + 0.5);
    ctx.strokeStyle = seam;
    ctx.lineWidth = 0.4;
    roundRect(ctx, -15, 58, 30, 22, 1.5);
    ctx.stroke();
    words(ctx, `MODEL ${model}`, 0, 63, 2.1, soft);
    words(ctx, 'REMOTE CONTROL UNIT', 0, 67.5, 1.7, soft, { weight: 'normal' });
    words(ctx, '2 × 1.5V  AA', 0, 72, 1.9, soft, { weight: 'normal' });
    words(ctx, brand, 0, 76.5, 2.1, soft, { style: 'italic' });
    // The battery cover: its seam, a ridged thumb grip, which way it slides.
    const top = 100 - BAY.to;
    const bottom = 100 - BAY.from;
    ctx.lineWidth = 0.5;
    roundRect(ctx, -21.6, top + 0.2, 43.2, bottom - top - 0.4, 1);
    ctx.stroke();
    ctx.fillStyle = seam;
    for (let i = 0; i < 6; i++) ctx.fillRect(-8, top + 4 + i * 1.6, 16, 0.5);
    arrow(ctx, 0, top + 16, 2, Math.PI, soft);
    words(ctx, 'OPEN', 0, top + 21, 2, soft);
  });

  // The floor of the bay: which way round the cells go.
  inMm(ctx, 192, ALONG, () => {
    const top = 100 - BAY.to;
    ctx.strokeStyle = soft;
    ctx.lineWidth = 0.45;
    for (const [s, plusFirst] of [[-AA.z, true], [AA.z, false]]) {
      roundRect(ctx, s - 6.5, top + 2.5, 13, 49, 2);
      ctx.stroke();
      words(ctx, '+', s, top + (plusFirst ? 6.5 : 47.5), 4, soft);
      words(ctx, '−', s, top + (plusFirst ? 47.5 : 6.5), 4, soft);
      ctx.save();
      ctx.translate(s, top + 27);
      ctx.rotate(Math.PI / 2);
      words(ctx, 'AA', 0, 0, 3.4, soft);
      ctx.restore();
    }
  });

  // The dark window, a patch for the walls round the head.
  ctx.fillStyle = ir;
  ctx.fillRect(194, 68, 60, 34);
}

function drawMat(ctx, skin) {
  const { rubber, key: legend } = skin;
  ctx.fillStyle = rubber;
  ctx.fillRect(0, 0, MAT.w, MAT.h);
  LABELS.forEach((label, i) => {
    const [x, y] = cellOf(i);
    const size = label.length > 2 ? 7.5 : label.length > 1 ? 9 : 12.5;
    words(ctx, label, x, y + 0.5, size, legend);
  });
  // Power: red, with its sign.
  const [px, py] = cellOf(CELLS.power);
  ctx.fillStyle = '#a63b30';
  ctx.fillRect(px - 16, py - 16, 32, 32);
  ctx.strokeStyle = '#eee5d6';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.arc(px, py + 0.5, 5.2, -Math.PI / 2 + 0.75, -Math.PI / 2 - 0.75 + TAU);
  ctx.stroke();
  ctx.fillStyle = '#eee5d6';
  ctx.fillRect(px - 0.85, py - 6.5, 1.7, 6.5);
  // Menu, in the middle of the ring.
  const [mx, my] = cellOf(CELLS.menu);
  words(ctx, 'MENU', mx, my + 0.5, 6, legend);
  // The four teletext keys.
  ['#a8473b', '#5c7d4b', '#c4a147', '#48638a'].forEach((colour, i) => {
    const [x, y] = cellOf(CELLS.colour + i);
    ctx.fillStyle = colour;
    ctx.fillRect(x - 16, y - 16, 32, 32);
  });
  // The ring: four arrows round it.
  const [rx, ry] = MAT.ring;
  const r = ((RING.out + RING.in) / 2) * MAT.ringK;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    arrow(ctx, rx + Math.sin(a) * r, ry - Math.cos(a) * r, 3.6, a, legend);
  }
}

// An AA cell: round it across, along it down, its plus end at the top.
function drawCell(ctx, w, h) {
  ctx.fillStyle = '#a7a8a3';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#34506a';
  ctx.fillRect(0, 8, w, h - 11);
  ctx.fillStyle = '#d9cfb4';
  ctx.fillRect(0, 44, w, 50);
  ctx.fillStyle = '#b5523c';
  ctx.fillRect(0, 94, w, 3);
  for (const x of [w * 0.25, w * 0.75]) {
    ctx.save();
    ctx.translate(x, 69);
    ctx.rotate(-Math.PI / 2);
    words(ctx, 'VOLTEX', 0, -3, 12, '#2c3e52', { max: 46 });
    words(ctx, 'AA  1.5V', 0, 9, 7, '#2c3e52', { max: 46 });
    ctx.restore();
    words(ctx, '+', x, 20, 13, '#d9cfb4');
  }
}

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

const SKINS = [
  { body: '#232325', ink: '#d2cfc5', soft: '#8e8c87', accent: '#b0553c', ir: '#1a1011', seam: '#111112', brand: 'VISTRON', model: 'RC-2400', rubber: '#98989a', key: '#1e1e20' },
  { body: '#3e4044', ink: '#d8d5cc', soft: '#9c9a95', accent: '#5a83a6', ir: '#1a1011', seam: '#26272a', brand: 'KOMAX', model: 'KR-17 TV', rubber: '#b3b2ad', key: '#232326' },
  { body: '#bab19b', ink: '#2c2a27', soft: '#6b665b', accent: '#9a4a36', ir: '#2a1415', seam: '#8a826d', brand: 'KOMAX', model: 'KR-17 TV', rubber: '#5f5b55', key: '#f2eee2' },
].map((skin) => ({
  case: kind('plastic', { map: canvasTexture(CASE_PX, CASE_PX, (ctx) => drawCase(ctx, skin)), roughness: 0.45 }),
  rubber: kind('rubber', { map: canvasTexture(MAT.w, MAT.h, (ctx) => drawMat(ctx, skin)), roughness: 0.8 }),
}));

const CELL = kind('paintedSteel', { map: canvasTexture(CELL_PX, CELL_PX, drawCell), roughness: 0.35, metalness: 0.3 });

export default function makeTvRemote() {
  const shape = pick(SHAPES);
  const { geo, groundY } = rand(0, 1) < shape.downOften ? shape.down : shape.up;
  const skin = pick(SKINS);
  const obj = new THREE.Mesh(geo, [skin.case, skin.rubber, CELL]);
  return { obj, groundY, lie: meta.lie };
}
