import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, smoothstep, TAU } from '../../util.js';
import { group } from '../common.js';

// A one-gallon milk jug that has been stepped on. Clean print only: the
// flattening, the folded walls and the trodden-in top are in the shape, and
// the shared weathering layer does the rest. Each material says what it is
// made of in `userData.weather`.

export const meta = {
  name: 'milk jug',
  ready: true,
  size: [0.175, 0.063, 0.222],
  lie: 'flat',
  notes:
    'Gallon jug trodden flat on its side, label face up, the corner handle on the top edge. Light: could blow about. Cap on three times in four, its colour matching the label. Three draws: plastic body, paper label, plastic cap.',
};

// Built standing up, in millimetres (the crease finder rounds to 0.01 of a
// unit), then crushed, laid down and scaled to metres.
const MM = 0.001;
const CREASE = THREE.MathUtils.degToRad(50);
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

// ---------------------------------------------------------------- the jug standing

const A = 75; // half the width of the squared body
const R = 20; // radius of its corners
const F = A - R; // half the flat of each face
const INSET = 2.5; // how deep the moulded panels are
const NECK = [-12, 12]; // the neck sits off the middle, away from the handle (x, z)
const DIAG = [Math.SQRT1_2, -Math.SQRT1_2]; // toward the handle corner (+x, -z)
const HANDLE_CORNER = [F + R * Math.SQRT1_2, -F - R * Math.SQRT1_2];
const LABEL_FACE = 1; // the -z face: it ends up on top
const LABEL_Y = [34, 116];

// Once round the body, anticlockwise seen from above: each face's normal and the
// way along it, five points on the flat and one halfway round the next corner.
const RING = [];
for (let k = 0; k < 4; k++) {
  const a = (k * Math.PI) / 2;
  const n = [Math.cos(a), -Math.sin(a)];
  const tau = [-Math.sin(a), -Math.cos(a)];
  for (const t of [-1, -0.75, 0, 0.75, 1]) RING.push({ k, t, n, tau });
  RING.push({ k, corner: true, n, tau });
}

// Up the body: [height, how]. `in` is a moulded panel, `bevel` the rounded foot,
// a number is the shoulder narrowing toward the neck.
const SECTIONS = [
  [0, 'bevel'],
  [30, 'full'],
  [34, 'in'],
  [75, 'in'],
  [116, 'in'],
  [120, 'full'],
  [156, 'full'],
  [180, 0.8],
  [198, 0.55],
  [209, 0.3],
];

function ringPoint(m, y, how) {
  let x;
  let z;
  if (m.corner) {
    const c = Math.SQRT1_2;
    x = (m.n[0] + m.tau[0]) * F + R * c * (m.n[0] + m.tau[0]);
    z = (m.n[1] + m.tau[1]) * F + R * c * (m.n[1] + m.tau[1]);
  } else {
    const inset = how === 'in' && Math.abs(m.t) < 0.8 ? INSET : 0;
    x = m.n[0] * (A - inset) + m.tau[0] * m.t * F;
    z = m.n[1] * (A - inset) + m.tau[1] * m.t * F;
  }
  if (how === 'bevel') {
    x *= 0.9;
    z *= 0.9;
  }
  // The corner behind the handle is moulded in, leaving the hole for the fingers.
  const near = 1 - smoothstep(10, 60, Math.hypot(x - HANDLE_CORNER[0], z - HANDLE_CORNER[1]));
  const pull = 44 * near * smoothstep(120, 150, y);
  x -= DIAG[0] * pull;
  z -= DIAG[1] * pull;
  if (typeof how === 'number') {
    x = NECK[0] + (x - NECK[0]) * how;
    z = NECK[1] + (z - NECK[1]) * how;
  }
  return [x, y, z];
}

// Triangle soup in two lots: 0 the plastic, 1 the paper label.
function soup() {
  const lots = [[], []];
  const tri = (lot, ...corners) => lots[lot].push(...corners);
  const quad = (lot, a, b, c, d) => {
    tri(lot, a, b, c);
    tri(lot, a, c, d);
  };
  // Rings run anticlockwise seen from above, so band(lower, upper) faces out.
  const band = (lot, a, b) => {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      quad(lot, a[i], a[j], b[j], b[i]);
    }
  };
  return { lots, tri, quad, band };
}

const bare = (p) => ({ p, uv: [0, 0] });
const circle = (cx, cz, r, y, n) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU;
    return bare([cx + Math.cos(a) * r, y, cz - Math.sin(a) * r]);
  });

function buildBody(s) {
  const rings = SECTIONS.map(([y, how]) => RING.map((m) => ringPoint(m, y, how)));
  for (let b = 0; b < rings.length - 1; b++) {
    const [y0] = SECTIONS[b];
    const [y1] = SECTIONS[b + 1];
    for (let i = 0; i < RING.length; i++) {
      const j = (i + 1) % RING.length;
      const m = RING[i];
      const label = m.k === LABEL_FACE && (m.t === -0.75 || m.t === 0) && y0 >= LABEL_Y[0] && y1 <= LABEL_Y[1];
      if (label) {
        // Looking at the face, `t` runs left to right.
        const uv = (mm, y) => [(mm.t + 0.75) / 1.5, (y - LABEL_Y[0]) / (LABEL_Y[1] - LABEL_Y[0])];
        const n = RING[j];
        s.quad(
          1,
          { p: rings[b][i], uv: uv(m, y0) },
          { p: rings[b][j], uv: uv(n, y0) },
          { p: rings[b + 1][j], uv: uv(n, y1) },
          { p: rings[b + 1][i], uv: uv(m, y1) },
        );
      } else {
        s.quad(0, bare(rings[b][i]), bare(rings[b][j]), bare(rings[b + 1][j]), bare(rings[b + 1][i]));
      }
    }
  }
  // The foot, pushed up a little in the middle, and the top of the shoulder.
  const foot = bare([0, 5, 0]);
  const bottom = rings[0];
  for (let i = 0; i < bottom.length; i++) s.tri(0, foot, bare(bottom[(i + 1) % bottom.length]), bare(bottom[i]));
  const crown = bare([NECK[0], 211, NECK[1]]);
  const top = rings[rings.length - 1];
  for (let i = 0; i < top.length; i++) s.tri(0, crown, bare(top[i]), bare(top[(i + 1) % top.length]));
}

// The neck: a collar for the tamper ring, the thread, and the mouth going in.
const NECK_PROFILE = [
  [16.5, 204], [16.5, 222], [18, 223], [18, 226], [16, 226.5], [16, 236], [13, 236],
];

function buildNeck(s) {
  const rings = NECK_PROFILE.map(([r, y]) => circle(NECK[0], NECK[1], r, y, 8));
  for (let i = 0; i < rings.length - 1; i++) s.band(0, rings[i], rings[i + 1]);
}

// The handle: a hollow tube up the moulded-in corner and over to the neck, in
// the upright plane through the corner. [distance along the diagonal, height].
const HANDLE_PATH = [
  [76, 114], [86, 134], [87, 162], [83, 188], [68, 206], [44, 217], [16, 221], [-4, 219],
];

function buildHandle(s) {
  const at = ([d, y]) => new THREE.Vector3(d * DIAG[0], y, d * DIAG[1]);
  const path = HANDLE_PATH.map(at);
  const B = new THREE.Vector3(DIAG[0], 0, DIAG[1]).cross(new THREE.Vector3(0, 1, 0)).normalize();
  const rings = path.map((c, i) => {
    const T = path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]).normalize();
    const N = B.clone().cross(T).normalize();
    return Array.from({ length: 6 }, (_, k) => {
      const a = (k / 6) * TAU + TAU / 12;
      const p = c.clone().addScaledVector(N, Math.cos(a) * 10).addScaledVector(B, Math.sin(a) * 12);
      return bare([p.x, p.y, p.z]);
    });
  });
  for (let i = 0; i < rings.length - 1; i++) s.band(0, rings[i], rings[i + 1]);
}

// The cap, 38 mm across and 20 tall, on the neck over the tamper ring.
function buildCap(s) {
  const low = circle(NECK[0], NECK[1], 19, 219.5, 10);
  const high = circle(NECK[0], NECK[1], 19, 238, 10);
  const lip = circle(NECK[0], NECK[1], 17.5, 239.5, 10);
  s.band(0, low, high);
  s.band(0, high, lip);
  const top = bare([NECK[0], 239.5, NECK[1]]);
  for (let i = 0; i < 10; i++) s.tri(0, top, lip[i], lip[(i + 1) % 10]);
}

// ---------------------------------------------------------------- the crush

// Standing jug -> trodden flat on its +z face, so the label (-z) is on top and
// the handle corner along the top edge. Laid down: x across, y up, z along the
// jug from its foot to its neck.
function crush([x, y, z], c) {
  // The neck and cap keep their shape.
  const rigid = smoothstep(196, 206, y) * (1 - smoothstep(26, 36, Math.hypot(x - NECK[0], z - NECK[1])));
  const free = 1 - rigid;

  // The shoulder is pushed down into the body and over to one side.
  const soft = clamp(y - 150, 0, 55);
  let X = x + soft * c.lean;
  let Z = y < 150 ? y : 150 + soft * c.top + Math.max(0, y - 205);

  // The walls left standing at the sides fold as it goes flat: out on one side,
  // in on the other.
  const body = lerp(0.6, 1, smoothstep(0, 40, y)) * (1 - smoothstep(150, 195, y));
  const wall = smoothstep(42, 70, Math.abs(x));
  const fold = x > 0 ? c.foldR : c.foldL;
  const waist = Math.sin(Math.PI * clamp((y - 10) / 150, 0, 1));
  X += Math.sign(x) * fold * (Math.max(0, 1 - Math.abs(z) / 62) + 0.4 * waist) * wall * body;

  // Flattened down on to the ground: the foot is stiffer than the walls.
  const before = -z;
  const s = lerp(c.foot, c.s, smoothstep(0, 50, y));
  const neckY = -A + (-NECK[1] + A) * c.s;
  let Y = lerp(-A + (before + A) * s, before + NECK[1] + neckY, rigid);

  // The top face trodden in where the heel came down, and creased across.
  const up = smoothstep(-10, 60, before) * free;
  Y -= c.dent * Math.exp(-((X - c.dx) ** 2 + (Z - c.dz) ** 2) / c.dr ** 2) * up;
  Y -= c.crease * Math.max(0, 1 - Math.abs(y - c.cz) / 36) * up;
  Y -= c.valley * Math.max(0, 1 - Math.abs(x) / 40) * up * smoothstep(0, 40, y);

  // The shoulder gives at its root, and the neck swings round with it.
  const swing = smoothstep(140, 205, y);
  const yaw = c.yaw * swing;
  const tilt = c.tilt * swing;
  const pivot = -A + A * c.s;
  let dz = Z - 150;
  [X, dz] = [X * Math.cos(yaw) + dz * Math.sin(yaw), dz * Math.cos(yaw) - X * Math.sin(yaw)];
  const dy = Y - pivot;
  Y = pivot + dy * Math.cos(tilt) + dz * Math.sin(tilt);
  Z = 150 + dz * Math.cos(tilt) - dy * Math.sin(tilt);

  // Not lying quite straight.
  Y += c.bend * ((Z - 110) / 110) ** 2;
  const turn = (c.twist * (Z - 110)) / 110;
  const mid = -A + A * c.s;
  const ry = Y - mid;
  return [X * Math.cos(turn) - ry * Math.sin(turn), mid + X * Math.sin(turn) + ry * Math.cos(turn), Z];
}

function toGeometry(lots, c, shift) {
  const positions = [];
  const uvs = [];
  for (const lot of lots) {
    for (const { p, uv } of lot) {
      positions.push(...crush(p, c));
      uvs.push(...uv);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (lots.length > 1) {
    geo.addGroup(0, lots[0].length, 0);
    geo.addGroup(lots[0].length, lots[1].length, 1);
  }
  const out = toCreasedNormals(geo, CREASE);
  out.translate(-shift.x, -shift.y, -shift.z);
  return out.scale(MM, MM, MM);
}

const CRUSHES = [
  { s: 0.36, foot: 0.42, top: 0.65, lean: 0.1, yaw: -0.22, tilt: 0, foldR: 15, foldL: -26, dent: 18, dx: -30, dz: 92, dr: 44, crease: 11, cz: 75, valley: 6, bend: 4, twist: 0.07 },
  { s: 0.4, foot: 0.46, top: 0.75, lean: -0.1, yaw: 0.3, tilt: 0.04, foldR: -24, foldL: 17, dent: 20, dx: 26, dz: 60, dr: 40, crease: 12, cz: 116, valley: 4, bend: -3, twist: -0.09 },
  { s: 0.34, foot: 0.4, top: 0.56, lean: 0.06, yaw: 0, tilt: 0.12, foldR: 18, foldL: 20, dent: 14, dx: -8, dz: 132, dr: 50, crease: 12, cz: 34, valley: 9, bend: 5, twist: 0.05 },
];

const JUG = soup();
buildBody(JUG);
buildNeck(JUG);
buildHandle(JUG);
const CAP = soup();
buildCap(CAP);

const SHAPES = CRUSHES.map((c) => {
  // Centre on what it covers with the cap on.
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (const lot of [...JUG.lots, ...CAP.lots]) for (const { p } of lot) box.expandByPoint(v.fromArray(crush(p, c)));
  const shift = box.getCenter(new THREE.Vector3());
  return {
    body: toGeometry(JUG.lots, c, shift),
    cap: toGeometry(CAP.lots.slice(0, 1), c, shift),
    groundY: ((box.max.y - box.min.y) / 2) * MM,
  };
});

// ---------------------------------------------------------------- print

const PAPER = '#f2eee2';

function words(ctx, text, x, y, font, fill, max = 236) {
  ctx.font = font;
  ctx.fillStyle = fill;
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y, max);
}

function hill(ctx, green) {
  ctx.fillStyle = green;
  ctx.beginPath();
  ctx.moveTo(0, 142);
  ctx.quadraticCurveTo(70, 120, 140, 128);
  ctx.quadraticCurveTo(210, 134, 256, 124);
  ctx.lineTo(256, 144);
  ctx.lineTo(0, 144);
  ctx.fill();
}

// Two inks each, on the bare paper.
const PICTURES = {
  barn(ctx) {
    const red = '#a4473b';
    hill(ctx, '#6f8f52');
    ctx.fillStyle = red;
    // Gambrel roof over the walls.
    ctx.beginPath();
    ctx.moveTo(92, 132);
    ctx.lineTo(92, 100);
    ctx.lineTo(102, 84);
    ctx.lineTo(128, 74);
    ctx.lineTo(154, 84);
    ctx.lineTo(164, 100);
    ctx.lineTo(164, 132);
    ctx.fill();
    // Silo.
    ctx.fillRect(170, 88, 20, 44);
    ctx.beginPath();
    ctx.arc(180, 88, 10, Math.PI, 0);
    ctx.fill();
    // Doors, loft and trim in the paper.
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(112, 108, 32, 24);
    ctx.beginPath();
    ctx.moveTo(112, 108);
    ctx.lineTo(144, 132);
    ctx.moveTo(144, 108);
    ctx.lineTo(112, 132);
    ctx.moveTo(128, 108);
    ctx.lineTo(128, 132);
    ctx.moveTo(92, 100);
    ctx.lineTo(164, 100);
    ctx.moveTo(170, 100);
    ctx.lineTo(190, 100);
    ctx.moveTo(170, 114);
    ctx.lineTo(190, 114);
    ctx.stroke();
    ctx.fillStyle = PAPER;
    ctx.fillRect(122, 87, 12, 9);
  },
  cow(ctx) {
    const ink = '#2b2926';
    hill(ctx, '#6f8f52');
    ctx.fillStyle = ink;
    for (const x of [96, 106, 142, 152]) ctx.fillRect(x, 110, 7, 22);
    ctx.fillStyle = PAPER;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(88, 84, 76, 32, 12);
    ctx.fill();
    ctx.stroke();
    // Patches.
    const blob = (x, y, rx, ry, turn, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
      ctx.fill();
    };
    blob(108, 95, 12, 8, 0.3, ink);
    blob(138, 104, 10, 8, -0.2, ink);
    blob(150, 91, 6, 5, 0, ink);
    // Head, ears, muzzle and tail.
    blob(176, 90, 11, 14, 0.45, ink);
    blob(164, 78, 7, 3.5, -0.5, ink);
    blob(189, 80, 7, 3.5, 0.5, ink);
    blob(180, 100, 8, 5.5, 0.3, PAPER);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.stroke();
    blob(177, 100, 1.4, 1.4, 0, ink);
    blob(183, 101, 1.4, 1.4, 0, ink);
    blob(173, 86, 1.8, 1.8, 0, PAPER);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(89, 90);
    ctx.quadraticCurveTo(78, 100, 82, 116);
    ctx.stroke();
  },
};

const BRANDS = [
  { brand: 'MAPLE HOLLOW', place: 'FAMILY DAIRY  ·  EST. 1952', ink: '#2c3e5a', picture: 'barn' },
  { brand: 'BRINDLE CREEK', place: 'FARMS  ·  LOCAL & FRESH', ink: '#30573e', picture: 'cow' },
];

// The cap colour is the dairy's code for what is in it.
const MILKS = [
  { cap: '#ad3f37', big: 'WHOLE MILK', small: 'VITAMIN D  ·  3.25% MILKFAT' },
  { cap: '#3d639b', big: '2%', small: 'REDUCED FAT MILK  ·  VITAMIN A & D' },
  { cap: '#4c8552', big: 'SKIM', small: 'FAT FREE MILK  ·  VITAMIN A & D' },
];

function drawLabel(ctx, w, h, { brand, place, ink, picture }, { cap, big, small }) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, w, 62);
  ctx.fillStyle = cap;
  ctx.fillRect(0, 62, w, 5);
  words(ctx, brand, 128, 36, 'bold 31px serif', PAPER);
  words(ctx, place, 128, 54, 'bold 11px sans-serif', PAPER);
  PICTURES[picture](ctx);
  words(ctx, big, 128, 182, 'bold 40px sans-serif', cap);
  words(ctx, small, 128, 201, 'bold 12px sans-serif', ink);
  words(ctx, 'GRADE A  ·  PASTEURIZED  ·  HOMOGENIZED', 128, 215, '9px sans-serif', ink);
  ctx.fillStyle = cap;
  ctx.fillRect(0, 222, w, 34);
  words(ctx, '1 GAL (3.78 L)', 128, 247, 'bold 22px sans-serif', PAPER);
}

const PLASTIC = kind('plastic', { color: '#e6e3d9', roughness: 0.42 });

const SKINS = MILKS.map((milk) => ({
  cap: kind('plastic', { color: milk.cap, roughness: 0.5 }),
  labels: BRANDS.map((brand) =>
    kind('paper', { map: canvasTexture(256, 256, (ctx, w, h) => drawLabel(ctx, w, h, brand, milk)), roughness: 0.6 }),
  ),
}));

export default function makeMilkJug() {
  const shape = pick(SHAPES);
  const skin = pick(SKINS);
  const body = new THREE.Mesh(shape.body, [PLASTIC, pick(skin.labels)]);
  const obj = Math.random() < 0.75 ? group(body, new THREE.Mesh(shape.cap, skin.cap)) : group(body);
  return { obj, groundY: shape.groundY, lie: meta.lie };
}
