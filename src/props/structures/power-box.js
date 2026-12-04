import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, shadows, TAU } from '../../util.js';
import { roundedBox } from '../junk/kit.js';

// CLEAN PRINT: the planks weathered apart and the door left ajar are in the shape;
// nothing is faded, rusted or dirty. Each material says what it is made of in
// `userData.weather`, and all of them share one painted sheet.

export const meta = {
  name: 'power box',
  ready: true,
  size: [0.69, 1.83, 0.28],
  notes:
    'The lot\'s power supply: a meter and a disconnect on a two-post stand, set beside the utility pole. Front (+z) is where you read the meter. ' +
    'parts.door turns about y on its left-hand hinge: 0 shut, built at -0.07 (not quite shut), more negative is open, -1.9 wide open. ' +
    'parts.handle is the lever on the right of the disconnect, turning about x: rotation.x 0.5 is ON (up and forward, as built), 2.6 is OFF (down and forward). ' +
    'parts.disc is the meter disc behind the slot in the face, turning about y; positive turns its front edge to the right, the way it runs when power flows. ' +
    'parts.lid is the outlet\'s flip lid, turning about x on its top edge: 0 shut, built at -0.04, -2.7 flipped up. ' +
    'parts.spark is the foot of the meter where it plugs into its base; parts.feed is where the service conduit goes into the ground.',
};

// Angles the parts move between (radians, about the axis named in the notes).
export const DOOR = { shut: 0, rest: -0.07, open: -1.9 };
export const HANDLE = { on: 0.5, off: 2.6 };
export const LID = { shut: 0, rest: -0.04, open: -2.7 };

// ---------------------------------------------------------------- layout
// Metres. Origin on the ground under the middle, front toward +z. The posts stand
// behind the backboard, whose front face is at z = BF; everything else hangs on it.

const POST = { x: 0.3, z: -0.045, s: 0.09, top: 1.8, foot: -0.03 };
const BF = 0.022; // front of the backboard
const BOARD = { x0: -0.31, x1: 0.31 };
// The four planks, bottom to top: [bottom, top, tilt]. They have dried and opened
// at the joins, one a little askew.
const PLANKS = [
  [0.5, 0.744, -0.004],
  [0.751, 0.996, 0],
  [1.0, 1.244, 0.006],
  [1.253, 1.5, -0.002],
];
const M = { x: -0.03, y: 1.3, w: 0.27, h: 0.36, front: 0.087 }; // meter base
const GLASS_R = 0.079;
const GLASS_BACK = 0.105;
const FRONT = 0.185; // the flat front of the meter cover
const EDGE = 0.018; // radius of the rounding from its side to its front
const SLOT = { y: M.y - 0.024, hw: 0.02, hh: 0.0035, depth: 0.01 };
const DISC_R = 0.035;
const D = { x: 0.015, y: 0.85, w: 0.23, h: 0.3, front: BF + 0.095 }; // disconnect
const DOOR_W = D.w + 0.006;
const DOOR_H = D.h + 0.006;
const DOOR_T = 0.012;
const O = { x: 0.225, y: 0.8, w: 0.07, h: 0.115, front: BF + 0.045 }; // outlet box
const CONDUIT_R = 0.021;
const CONDUIT_Z = BF + CONDUIT_R + 0.003;
const SERVICE_X = -0.135; // the conduit up into the meter base
const LOAD_X = 0.06; // the one down from the disconnect

// ---------------------------------------------------------------- the sheet
// One 512 canvas (1,024 px drawn), laid out as:
//   meter face 0,0 256²  ·  door 256,0 128×164  ·  inside of the disconnect 384,0
//   lot plate 256,164 96×48  ·  outlet 352,164 32×48  ·  plain patches 384,164 (4×2 of 32)
//   meter disc 258,212 44²  ·  wood grain 0,256 512×256

const SHEET = 512;
const at = (px, py) => [px / SHEET, 1 - py / SHEET];
const REG = {
  face: [0, 0, 256, 256],
  door: [256, 0, 128, 164],
  inside: [384, 0, 128, 164],
  plate: [256, 164, 96, 48],
  outlet: [352, 164, 32, 48],
  wood: [0, 256, 512, 256],
};
const patch = (c, r) => [384 + 16 + 32 * c, 164 + 16 + 32 * r];
const P = { paint: patch(0, 0), steel: patch(1, 0), glass: patch(2, 0), plastic: patch(3, 0), dark: patch(0, 1), red: patch(1, 1), endGrain: patch(2, 1) };
const DISC_AT = [280, 234, 20]; // centre and radius of the disc's print

const C = {
  paint: '#8f969a',
  steel: '#adb1b3',
  glass: '#a3b6c2',
  plastic: '#868c8f',
  dark: '#232527',
  red: '#a3312a',
  wood: '#93826c',
  endGrain: '#8a7660',
  plate: '#ebe7da',
  ink: '#1d1e1f',
};

// A small seeded generator, so the grain is the same every time.
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FACE_SCALE = 124 / GLASS_R; // sheet px per metre on the meter face

function disc(ctx, x, y, r, fill, stroke, width = 1) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function text(ctx, s, x, y, font, color = C.ink, align = 'center') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function drawFace(ctx) {
  const cx = 128;
  const cy = 128;
  const S = FACE_SCALE;
  ctx.fillStyle = C.glass;
  ctx.fillRect(0, 0, 256, 256);
  // Through the glass: the meter's dark frame, and the nameplate inside it.
  disc(ctx, cx, cy, (GLASS_R - EDGE) * S - 1, '#3a3e42');
  disc(ctx, cx, cy, 0.055 * S, '#e2e6e5', '#9aa0a2', 1);

  text(ctx, 'MESA ELECTRIC CO-OP', cx, cy - 64, 'bold 8px Arial, sans-serif');
  ctx.fillStyle = C.ink;
  ctx.fillRect(cx - 40, cy - 57, 80, 0.8);

  // Five clock dials, read left to right; alternate ones run backwards.
  const reading = [3, 8, 1, 5, 6];
  for (let i = 0; i < 5; i++) {
    const x = cx + (i - 2) * 29;
    const y = cy - 34;
    const dir = i % 2 === 0 ? -1 : 1; // the right-hand dial turns clockwise
    disc(ctx, x, y, 12, '#f4f5f3', C.ink, 0.8);
    for (let d = 0; d < 10; d++) {
      const a = -Math.PI / 2 + (dir * d * TAU) / 10;
      text(ctx, String(d), x + Math.cos(a) * 8.6, y + Math.sin(a) * 8.6 + 0.2, 'bold 4.6px Arial, sans-serif');
    }
    const a = -Math.PI / 2 + (dir * (reading[i] + 0.35) * TAU) / 10;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * 6.6, y + Math.sin(a) * 6.6);
    ctx.stroke();
    disc(ctx, x, y, 1.4, C.ink);
    text(ctx, ['10000', '1000', '100', '10', '1'][i], x, y + 16, '4px Arial, sans-serif');
  }

  text(ctx, 'kWh', cx, cy + 3, 'bold 13px Arial, sans-serif');
  text(ctx, 'CL200   240V   3W', cx, cy + 15, 'bold 5.5px Arial, sans-serif');
  text(ctx, 'TYPE D5   60 Hz   Kh 7.2', cx, cy + 23, '5px Arial, sans-serif');

  // The frame round the slot the disc shows through (the slot itself is a hole).
  const sy = cy + (M.y - SLOT.y) * S;
  const hw = SLOT.hw * S;
  const hh = SLOT.hh * S;
  ctx.fillStyle = C.ink;
  ctx.fillRect(cx - hw - 2, sy - hh - 2, hw * 2 + 4, hh * 2 + 4);
  // The marks either side that the disc's black spot is read against.
  ctx.beginPath();
  ctx.moveTo(cx - 3, sy - hh - 7);
  ctx.lineTo(cx + 3, sy - hh - 7);
  ctx.lineTo(cx, sy - hh - 3);
  ctx.closePath();
  ctx.fill();
  text(ctx, '→', cx + hw + 9, sy, 'bold 8px Arial, sans-serif');

  text(ctx, 'No. 41 207 553', cx, cy + 58, 'bold 7px Arial, sans-serif');
  // A bar code under the number.
  const bars = seeded(553);
  for (let x = cx - 26; x < cx + 26; ) {
    const w = 0.6 + Math.floor(bars() * 3) * 0.6;
    ctx.fillRect(x, cy + 64, w, 7);
    x += w + 0.6 + Math.floor(bars() * 2) * 0.6;
  }
}

function drawDoor(ctx, [x0, y0, w, h]) {
  ctx.fillStyle = C.paint;
  ctx.fillRect(x0, y0, w, h);
  // A raised edge printed as a fine line just inside the fold.
  ctx.strokeStyle = 'rgba(40, 44, 46, 0.35)';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(x0 + 3, y0 + 3, w - 6, h - 6);
  // The rating label.
  ctx.fillStyle = '#f1efe8';
  ctx.fillRect(x0 + 14, y0 + 16, 80, 46);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x0 + 16, y0 + 18, 76, 42);
  text(ctx, 'MAIN', x0 + 54, y0 + 30, 'bold 15px Arial, sans-serif');
  text(ctx, '100 A', x0 + 54, y0 + 49, 'bold 15px Arial, sans-serif');
  // ON and OFF by where the lever stands, on the right.
  text(ctx, 'ON', x0 + w - 8, y0 + 24, 'bold 7px Arial, sans-serif', C.ink, 'right');
  text(ctx, 'OFF', x0 + w - 8, y0 + 120, 'bold 7px Arial, sans-serif', C.ink, 'right');
  // A small DANGER label.
  const lx = x0 + 22;
  const ly = y0 + 76;
  ctx.fillStyle = '#f4f2ec';
  ctx.fillRect(lx, ly, 64, 36);
  ctx.fillStyle = C.ink;
  ctx.fillRect(lx, ly, 64, 13);
  ctx.fillStyle = '#c8281f';
  ctx.beginPath();
  ctx.ellipse(lx + 32, ly + 6.5, 25, 5.2, 0, 0, TAU);
  ctx.fill();
  text(ctx, 'DANGER', lx + 32, ly + 6.8, 'bold 7px Arial, sans-serif', '#ffffff');
  text(ctx, 'HAZARDOUS VOLTAGE', lx + 32, ly + 19, 'bold 5px Arial, sans-serif');
  text(ctx, 'KEEP DOOR CLOSED', lx + 32, ly + 26, '4.6px Arial, sans-serif');
  text(ctx, 'DE-ENERGIZE BEFORE SERVICING', lx + 32, ly + 32, '3.4px Arial, sans-serif');
  // The switch's own small print, low down.
  text(ctx, 'GENERAL DUTY SAFETY SWITCH', x0 + w / 2, y0 + h - 22, 'bold 4.4px Arial, sans-serif');
  text(ctx, '240 VAC   2 POLE   FUSIBLE   RAINPROOF', x0 + w / 2, y0 + h - 15, '3.6px Arial, sans-serif');
}

function drawInside(ctx, [x0, y0, w, h]) {
  ctx.fillStyle = '#6f7579';
  ctx.fillRect(x0, y0, w, h);
  ctx.fillStyle = '#b9bcbb';
  ctx.fillRect(x0 + 10, y0 + 12, w - 20, h - 24); // the dead-front panel
  ctx.strokeStyle = 'rgba(30, 32, 34, 0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 + 10, y0 + 12, w - 20, h - 24);
  text(ctx, 'LINE', x0 + w / 2, y0 + 24, 'bold 8px Arial, sans-serif');
  text(ctx, 'LOAD', x0 + w / 2, y0 + h - 24, 'bold 8px Arial, sans-serif');
  // Two cartridge fuses in their clips.
  for (const fx of [x0 + w * 0.33, x0 + w * 0.67]) {
    ctx.fillStyle = '#4a4e52';
    ctx.fillRect(fx - 12, y0 + 34, 24, 10);
    ctx.fillRect(fx - 12, y0 + h - 44, 24, 10);
    ctx.fillStyle = '#c7b086';
    ctx.fillRect(fx - 9, y0 + 42, 18, h - 84);
    ctx.fillStyle = '#b48f4c';
    ctx.fillRect(fx - 10, y0 + 40, 20, 9);
    ctx.fillRect(fx - 10, y0 + h - 49, 20, 9);
    text(ctx, '100A', fx, y0 + h / 2 - 4, 'bold 5px Arial, sans-serif');
    text(ctx, '250V', fx, y0 + h / 2 + 4, '4.4px Arial, sans-serif');
  }
}

function drawPlate(ctx, [x0, y0, w, h]) {
  ctx.fillStyle = C.plate;
  ctx.fillRect(x0, y0, w, h);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(x0 + 4, y0 + 4, w - 8, h - 8);
  text(ctx, 'LOT 14', x0 + w / 2, y0 + h / 2 + 1, 'bold 21px Arial, sans-serif');
  disc(ctx, x0 + 8.5, y0 + h / 2, 1.8, '#7c7f80');
  disc(ctx, x0 + w - 8.5, y0 + h / 2, 1.8, '#7c7f80');
}

function drawOutlet(ctx, [x0, y0, w, h]) {
  ctx.fillStyle = C.paint;
  ctx.fillRect(x0, y0, w, h);
  ctx.fillStyle = '#e8e2d2';
  ctx.fillRect(x0 + 6, y0 + 5, w - 12, h - 10);
  ctx.fillStyle = C.ink;
  for (const cy of [y0 + 13, y0 + h - 13]) {
    ctx.fillRect(x0 + 11, cy - 3, 1.4, 5);
    ctx.fillRect(x0 + w - 12.4, cy - 3, 1.4, 6);
    ctx.beginPath();
    ctx.arc(x0 + w / 2, cy + 4, 1.3, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#4a4d50';
  ctx.fillRect(x0 + 11, y0 + h / 2 - 3, 4, 6);
  ctx.fillStyle = '#b5372d';
  ctx.fillRect(x0 + w - 15, y0 + h / 2 - 3, 4, 6);
}

function drawWood(ctx, [x0, y0, w, h]) {
  const rnd = seeded(14);
  ctx.fillStyle = C.wood;
  ctx.fillRect(x0, y0, w, h);
  for (let i = 0; i < 230; i++) {
    const y = y0 + rnd() * h;
    const dark = rnd() < 0.7;
    ctx.strokeStyle = dark ? `rgba(52, 38, 26, ${0.05 + rnd() * 0.22})` : `rgba(226, 212, 190, ${0.05 + rnd() * 0.18})`;
    ctx.lineWidth = 0.5 + rnd() * 1.8;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    const wob = (rnd() - 0.5) * 6;
    ctx.bezierCurveTo(x0 + w * 0.33, y + wob, x0 + w * 0.66, y - wob, x0 + w, y + (rnd() - 0.5) * 4);
    ctx.stroke();
  }
  // A few small knots: a dark core and a faint ring or two round it.
  for (let k = 0; k < 3; k++) {
    const x = x0 + 40 + rnd() * (w - 80);
    const y = y0 + 20 + rnd() * (h - 40);
    ctx.fillStyle = 'rgba(74, 52, 34, 0.55)';
    ctx.beginPath();
    ctx.ellipse(x, y, 4.5, 2.2, 0, 0, TAU);
    ctx.fill();
    for (const r of [6.5, 9.5]) {
      ctx.strokeStyle = `rgba(66, 46, 30, ${r < 8 ? 0.22 : 0.12})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.6, r * 0.55, 0, 0, TAU);
      ctx.stroke();
    }
  }
}

function drawSheet(ctx) {
  ctx.fillStyle = C.paint;
  ctx.fillRect(0, 0, SHEET, SHEET);
  for (const [key, [px, py]] of Object.entries(P)) {
    ctx.fillStyle = C[key];
    ctx.fillRect(px - 16, py - 16, 32, 32);
  }
  drawFace(ctx);
  drawDoor(ctx, REG.door);
  drawInside(ctx, REG.inside);
  drawPlate(ctx, REG.plate);
  drawOutlet(ctx, REG.outlet);
  drawWood(ctx, REG.wood);
  // The meter disc: bright aluminium with a black spot on its rim.
  const [dx, dy, dr] = DISC_AT;
  ctx.fillStyle = C.steel;
  ctx.fillRect(dx - 22, dy - 22, 44, 44);
  disc(ctx, dx, dy, dr, '#cfd2d3');
  ctx.fillStyle = C.ink;
  ctx.beginPath();
  ctx.moveTo(dx, dy);
  ctx.arc(dx, dy, dr + 3, 0.2, 0.6);
  ctx.closePath();
  ctx.fill();
  disc(ctx, dx, dy, dr * 0.5, '#cfd2d3');
}

const SHEET_TEX = canvasTexture(SHEET, SHEET, drawSheet);

const material = (kind, opts) => {
  const m = new THREE.MeshStandardMaterial({ map: SHEET_TEX, ...opts });
  m.name = `power box ${kind}`;
  m.userData.weather = kind;
  return m;
};
const WOOD = material('wood', { roughness: 0.92 });
const PAINT = material('paintedSteel', { roughness: 0.5, metalness: 0.25 });
const STEEL = material('steel', { roughness: 0.42, metalness: 0.65 });
const GLASS = material('glass', { roughness: 0.1 });
const PLASTIC = material('plastic', { roughness: 0.6 });

// ---------------------------------------------------------------- UV helpers

// Set every UV from `fn(position, normal)`, which returns sheet px [x, y].
function mapUV(geo, fn) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const data = new Float32Array(pos.count * 2);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    const [u, v] = at(...fn(p, n));
    data[i * 2] = u;
    data[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(data, 2));
  return geo;
}
const solid = (geo, spot) => mapUV(geo, () => spot);
// The face looking toward +z gets the rectangle `reg` of the sheet, stretched over
// x0..x1 and y0..y1; every other face gets the plain `spot`.
const front = (geo, reg, [x0, x1, y0, y1], spot) =>
  mapUV(geo, (p, n) => (n.z > 0.7 ? [reg[0] + ((p.x - x0) / (x1 - x0)) * reg[2], reg[1] + ((y1 - p.y) / (y1 - y0)) * reg[3]] : spot));

const box = (w, h, d, x, y, z) => {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  g.clearGroups();
  return g;
};
const cylinder = (r, len, sides, open = false) => {
  const g = new THREE.CylinderGeometry(r, r, len, sides, 1, open);
  g.clearGroups();
  return g;
};

// Everything that shares a material, as one plain non-indexed geometry.
function bake(list) {
  const plain = list.map((g) => {
    const flat = g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(flat.attributes)) if (!['position', 'normal', 'uv'].includes(name)) flat.deleteAttribute(name);
    flat.morphAttributes = {};
    return flat;
  });
  return mergeGeometries(plain);
}

// A ring of `profile` points ([r, z] or [r, z, nr, nz]) turned round an axis along
// z through (cx, cy). Normals given or worked out from the profile, which should
// run so that its outside is on the right of the direction of travel in (r, z).
function lathe(profile, sides, cx, cy) {
  const pts = profile.map(([r, z, nr, nz], j) => {
    if (nr !== undefined) return { r, z, nr, nz };
    let ar = 0;
    let az = 0;
    for (const k of [j - 1, j]) {
      const a = profile[k];
      const b = profile[k + 1];
      if (!a || !b) continue;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      ar += (b[1] - a[1]) / l;
      az += -(b[0] - a[0]) / l;
    }
    const l = Math.hypot(ar, az);
    return { r, z, nr: ar / l, nz: az / l };
  });
  const pos = [];
  const nor = [];
  const idx = [];
  for (const { r, z, nr, nz } of pts) {
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * TAU;
      pos.push(cx + r * Math.cos(a), cy + r * Math.sin(a), z);
      nor.push(nr * Math.cos(a), nr * Math.sin(a), nz);
    }
  }
  const row = sides + 1;
  for (let j = 0; j < pts.length - 1; j++) {
    for (let i = 0; i < sides; i++) {
      const a = j * row + i;
      idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  return facing(geo);
}

// Turn the triangles so they face the way their normals say.
function facing(geo) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const index = geo.index.array;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let t = 0; t < index.length; t += 3) {
    a.fromBufferAttribute(pos, index[t]);
    b.fromBufferAttribute(pos, index[t + 1]);
    c.fromBufferAttribute(pos, index[t + 2]);
    b.sub(a);
    c.sub(a);
    b.cross(c);
    if (b.lengthSq() < 1e-14) continue;
    n.fromBufferAttribute(nor, index[t]).add(c.fromBufferAttribute(nor, index[t + 1])).add(a.fromBufferAttribute(nor, index[t + 2]));
    if (b.dot(n) < 0) [index[t + 1], index[t + 2]] = [index[t + 2], index[t + 1]];
  }
  return geo;
}

// Flat quads, each [[a, b, c, d], normal].
function quads(list) {
  const pos = [];
  const nor = [];
  for (const [corners, n] of list) {
    for (const k of [0, 1, 2, 0, 2, 3]) pos.push(...corners[k]);
    for (let k = 0; k < 6; k++) nor.push(...n);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex([...Array(pos.length / 3).keys()]);
  return facing(geo);
}

// ---------------------------------------------------------------- the stand

function posts() {
  const H = POST.top - POST.foot;
  return [-1, 1].map((side) => {
    const g = new THREE.BoxGeometry(POST.s, H, POST.s);
    g.clearGroups();
    // The tops are cut sloping to the back, to shed rain.
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    const slope = new THREE.Vector3(0, POST.s, 0.02).normalize();
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < 0) continue;
      if (pos.getZ(i) < 0) pos.setY(i, pos.getY(i) - 0.02);
      if (nor.getY(i) > 0.5) nor.setXYZ(i, slope.x, slope.y, -slope.z);
    }
    g.translate(side * POST.x, POST.foot + H / 2, POST.z);
    // Grain runs up the post.
    return mapUV(g, (p, n) => {
      if (Math.abs(n.y) > 0.5) return P.endGrain;
      const across = Math.abs(n.x) > 0.5 ? p.z - POST.z : p.x - side * POST.x;
      return [REG.wood[0] + ((p.y - POST.foot) / H) * REG.wood[2], REG.wood[1] + 200 + side * 20 + (across / POST.s) * 28];
    });
  });
}

function planks() {
  const len = BOARD.x1 - BOARD.x0;
  return PLANKS.map(([y0, y1, tilt], k) => {
    const h = y1 - y0;
    const g = box(len, h, BF, 0, 0, 0);
    mapUV(g, (p, n) => {
      if (Math.abs(n.x) > 0.5) return P.endGrain;
      const across = Math.abs(n.y) > 0.5 ? (p.z / BF) * 0.1 * h : p.y + h / 2;
      return [REG.wood[0] + ((p.x + len / 2) / len) * REG.wood[2], REG.wood[1] + 6 + k * 46 + (across / 0.25) * 150];
    });
    g.rotateZ(tilt);
    return g.translate((BOARD.x0 + BOARD.x1) / 2, (y0 + y1) / 2, BF / 2);
  });
}

// ---------------------------------------------------------------- the meter

function meterBase() {
  const depth = M.front - BF;
  const base = solid(roundedBox(M.w, M.h, depth, 0.012, 2).translate(M.x, M.y, BF + depth / 2), P.paint);
  const rim = solid(cylinder(0.1, 0.006, 32).rotateX(Math.PI / 2).translate(M.x, M.y, M.front + 0.003), P.paint);
  return [base, rim];
}

function meterRing() {
  const ring = lathe(
    [
      [0.0975, 0.091],
      [0.0975, 0.104],
      [0.0955, 0.1085],
      [0.0915, 0.1112],
      [0.0855, 0.1118],
      [0.0797, 0.1112],
      [0.0797, 0.106],
    ],
    32,
    M.x,
    M.y,
  );
  // The sealing tab at the bottom of the ring.
  const tab = box(0.012, 0.012, 0.014, M.x, M.y - 0.101, 0.1);
  return [solid(ring, P.steel), solid(tab, P.steel)];
}

const faceUV = (p) => [128 + (p.x - M.x) * FACE_SCALE, 128 - (p.y - M.y) * FACE_SCALE];

function meterGlass() {
  const SIDES = 32;
  const profile = [
    [GLASS_R, GLASS_BACK, 1, 0],
    [GLASS_R, FRONT - EDGE, 1, 0],
  ];
  for (let k = 1; k <= 6; k++) {
    const a = (k / 6) * (Math.PI / 2);
    profile.push([GLASS_R - EDGE + EDGE * Math.cos(a), FRONT - EDGE + EDGE * Math.sin(a), Math.cos(a), Math.sin(a)]);
  }
  const side = mapUV(lathe(profile, SIDES, M.x, M.y), faceUV);

  // The flat front, its rim matching the turned edge, with the slot cut through.
  const r = GLASS_R - EDGE;
  const shape = new THREE.Shape();
  for (let i = 0; i < SIDES; i++) {
    const a = (i / SIDES) * TAU;
    if (i === 0) shape.moveTo(r * Math.cos(a), r * Math.sin(a));
    else shape.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  const sy = SLOT.y - M.y;
  const hole = new THREE.Path();
  hole.moveTo(-SLOT.hw, sy - SLOT.hh);
  hole.lineTo(-SLOT.hw, sy + SLOT.hh);
  hole.lineTo(SLOT.hw, sy + SLOT.hh);
  hole.lineTo(SLOT.hw, sy - SLOT.hh);
  shape.holes.push(hole);
  const face = mapUV(new THREE.ShapeGeometry(shape, 1).translate(M.x, M.y, FRONT), faceUV);

  // The dark pocket behind the slot.
  const x0 = M.x - SLOT.hw;
  const x1 = M.x + SLOT.hw;
  const y0 = SLOT.y - SLOT.hh;
  const y1 = SLOT.y + SLOT.hh;
  const zf = FRONT;
  const zb = FRONT - SLOT.depth;
  const pocket = solid(
    quads([
      [[[x0, y0, zb], [x1, y0, zb], [x1, y1, zb], [x0, y1, zb]], [0, 0, 1]],
      [[[x0, y0, zb], [x1, y0, zb], [x1, y0, zf], [x0, y0, zf]], [0, 1, 0]],
      [[[x0, y1, zb], [x1, y1, zb], [x1, y1, zf], [x0, y1, zf]], [0, -1, 0]],
      [[[x0, y0, zb], [x0, y1, zb], [x0, y1, zf], [x0, y0, zf]], [1, 0, 0]],
      [[[x1, y0, zb], [x1, y1, zb], [x1, y1, zf], [x1, y0, zf]], [-1, 0, 0]],
    ]),
    P.dark,
  );
  return [side, face, pocket];
}

// The disc, flat, turning about y on its spindle. Its front edge sits in the slot.
const DISC_GEO = (() => {
  const g = cylinder(DISC_R, 0.0015, 32);
  return mapUV(g, (p) => [DISC_AT[0] + (p.x / DISC_R) * DISC_AT[2], DISC_AT[1] + (p.z / DISC_R) * DISC_AT[2]]);
})();
const DISC_AT_POS = new THREE.Vector3(M.x, SLOT.y, FRONT - 0.004 - DISC_R);

// ---------------------------------------------------------------- the disconnect

function disconnectBody() {
  const depth = D.front - BF;
  const left = D.x - D.w / 2;
  const right = D.x + D.w / 2;
  const body = front(roundedBox(D.w, D.h, depth, 0.006, 1).translate(D.x, D.y, BF + depth / 2), REG.inside, [left, right, D.y - D.h / 2, D.y + D.h / 2], P.paint);
  // A rain lip over the top, clear of the door as it swings.
  const hood = solid(box(D.w + 0.02, 0.012, depth + 0.018, D.x, D.y + DOOR_H / 2 + 0.008, BF + (depth + 0.018) / 2), P.paint);
  // The boss the lever turns in, on the right-hand side.
  const boss = solid(box(0.01, 0.11, 0.05, right + 0.005, D.y + 0.02, 0.075), P.paint);
  return [body, hood, boss];
}

const HINGE = new THREE.Vector3(D.x - DOOR_W / 2, D.y, D.front);

function hingeKnuckles() {
  return [-0.1, 0.1].map((dy) => solid(cylinder(0.0055, 0.04, 12).translate(HINGE.x, HINGE.y + dy, HINGE.z), P.steel));
}

// The door, built about its hinge: x from the hinge to the free edge, z out from
// the body's front.
const DOOR_GEO = front(box(DOOR_W, DOOR_H, DOOR_T, DOOR_W / 2, 0, DOOR_T / 2), REG.door, [0, DOOR_W, -DOOR_H / 2, DOOR_H / 2], P.paint);

// The lever, built standing straight up from its pivot, which turns about x.
const PIVOT = new THREE.Vector3(D.x + D.w / 2 + 0.01, D.y + 0.02, 0.075);
const HANDLE_GEO = bake([
  solid(cylinder(0.014, 0.012, 12).rotateZ(Math.PI / 2).translate(0.006, 0, 0), P.red),
  solid(box(0.008, 0.1, 0.016, 0.008, 0.05, 0), P.red),
  solid(box(0.026, 0.03, 0.02, 0.017, 0.096, 0), P.red),
]);

// ---------------------------------------------------------------- outlet

function outletBox() {
  const depth = O.front - BF;
  const g = front(box(O.w, O.h, depth, O.x, O.y, BF + depth / 2), REG.outlet, [O.x - O.w / 2, O.x + O.w / 2, O.y - O.h / 2, O.y + O.h / 2], P.paint);
  return [g];
}
const LID_W = O.w + 0.006;
const LID_H = O.h + 0.006;
const LID_AT = new THREE.Vector3(O.x, O.y + LID_H / 2, O.front);
const LID_GEO = solid(box(LID_W, LID_H, 0.008, 0, -LID_H / 2, 0.004), P.plastic);

// ---------------------------------------------------------------- conduit

function conduit() {
  const run = (x, top, bottom, r = CONDUIT_R) => solid(cylinder(r, top - bottom, 12, true).translate(x, (top + bottom) / 2, CONDUIT_Z), P.steel);
  const hub = (x, y) => solid(cylinder(CONDUIT_R + 0.006, 0.026, 12).translate(x, y, CONDUIT_Z), P.steel);
  const meterBottom = M.y - M.h / 2;
  const discTop = D.y + DOOR_H / 2 + 0.014;
  const discBottom = D.y - D.h / 2;
  const strap = (x, y) => {
    const half = solid(new THREE.CylinderGeometry(CONDUIT_R + 0.002, CONDUIT_R + 0.002, 0.016, 12, 1, true, -Math.PI / 2, Math.PI).translate(x, y, CONDUIT_Z), P.steel);
    half.clearGroups();
    const legs = [-1, 1].map((s) => solid(box(0.0016, 0.016, CONDUIT_Z - BF, x + s * (CONDUIT_R + 0.0028), y, (CONDUIT_Z + BF) / 2), P.steel));
    const tab = solid(box(0.022, 0.016, 0.0016, x + CONDUIT_R + 0.014, y, BF + 0.0008), P.steel);
    return [half, ...legs, tab];
  };
  return [
    // The service, up out of the ground into the meter base.
    run(SERVICE_X, meterBottom + 0.01, POST.foot),
    hub(SERVICE_X, meterBottom - 0.012),
    ...strap(SERVICE_X, 0.9),
    ...strap(SERVICE_X, 0.62),
    // Meter base to disconnect.
    run(0, meterBottom + 0.01, discTop - 0.01),
    hub(0, meterBottom - 0.012),
    hub(0, discTop + 0.012),
    // Disconnect down into the ground, toward the house.
    run(LOAD_X, discBottom + 0.01, POST.foot),
    hub(LOAD_X, discBottom - 0.012),
    ...strap(LOAD_X, 0.6),
    // A short nipple across to the outlet box.
    solid(cylinder(0.011, O.x - O.w / 2 - (D.x + D.w / 2) + 0.01, 12, true).rotateZ(Math.PI / 2).translate((O.x - O.w / 2 + D.x + D.w / 2) / 2, O.y - O.h / 2 + 0.018, BF + 0.02), P.steel),
  ];
}

function plate() {
  const w = 0.11;
  const h = 0.055;
  const x = 0.205;
  const y = 1.375;
  return front(box(w, h, 0.0025, x, y, BF + 0.00125), REG.plate, [x - w / 2, x + w / 2, y - h / 2, y + h / 2], P.paint);
}

// ---------------------------------------------------------------- built once

const STATIC = (() => {
  const lists = [
    [...posts(), ...planks()],
    [...meterBase(), ...disconnectBody(), ...outletBox(), plate()],
    [...meterRing(), ...hingeKnuckles(), ...conduit()],
    meterGlass(),
  ];
  const baked = lists.map(bake);
  return mergeGeometries(baked, true);
})();

const SPARK = new THREE.Vector3(M.x, M.y - 0.098, 0.1);
const FEED = new THREE.Vector3(SERVICE_X, 0, CONDUIT_Z);

export default function makePowerBox() {
  const obj = new THREE.Group();
  obj.add(new THREE.Mesh(STATIC, [WOOD, PAINT, STEEL, GLASS]));

  // door: turns about y on its hinge (left edge). 0 is shut; negative opens it.
  const door = new THREE.Mesh(DOOR_GEO, PAINT);
  door.position.copy(HINGE);
  door.rotation.y = DOOR.rest;
  obj.add(door);

  // handle: turns about x on its pivot. HANDLE.on (0.5) up and forward; HANDLE.off (2.6) down.
  const handle = new THREE.Mesh(HANDLE_GEO, PAINT);
  handle.position.copy(PIVOT);
  handle.rotation.x = HANDLE.on;
  obj.add(handle);

  // disc: turns about y; positive runs its front edge to the right (power flowing).
  const disc = new THREE.Mesh(DISC_GEO, STEEL);
  disc.position.copy(DISC_AT_POS);
  obj.add(disc);

  // lid: the outlet's flip lid, turning about x on its top edge; negative lifts it.
  const lid = new THREE.Mesh(LID_GEO, PLASTIC);
  lid.position.copy(LID_AT);
  lid.rotation.x = LID.rest;
  obj.add(lid);

  shadows(obj);
  return {
    obj,
    groundY: 0,
    parts: { door, handle, disc, lid, spark: SPARK.clone(), feed: FEED.clone() },
  };
}
