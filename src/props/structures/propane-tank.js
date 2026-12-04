import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture } from '../../util.js';
import { bar, dent, fitUV, merge, roundedBox, tint, tube, warp } from '../junk/kit.js';

// A household propane tank: the white 250-gallon "pill" on two saddle feet, standing on
// two concrete blocks, with the valves under a hinged dome on top and a regulator at the
// house end (-x), its line running down the end of the tank and into the ground.
// Clean print, the shape a few years old (a dent near the +x end, a bent foot corner):
// the shared weathering layer does the rest.

export const meta = {
  name: 'propane tank',
  ready: true,
  size: [2.4, 1.22, 0.76],
  notes:
    'Utility. Long axis along x, front (the stickers) toward +z; the house is toward -x, where the regulator and its line into the ground are. ' +
    'parts.hood turns about x on its hinge at the back: rotation.x 0 is shut, negative opens it, -1.75 is laid right back. ' +
    'parts.needle turns about y: rotation.y = 2.356 (3π/4) is 0 %, 0 is 50 %, -2.356 is 100 % (angle = 2.356 - 4.712 * fill); built at 62 %. ' +
    'parts.wheel turns about y on its stem; positive (anticlockwise from above) opens. ' +
    'Points (own space): leak at the service valve outlet joint, vent at the relief valve mouth above the hood, lineEnd where the line goes into the ground. ' +
    'Paint, hood, feet and regulator are one paintedSteel material on one texture; valves, line and lugs one steel material (vertex colours); the blocks concrete.',
};

// ------------------------------------------------------------------ sizes (metres)

const R = 0.38; // shell radius
const AXIS_Y = 0.63; // underside 0.25 m up
const HALF = 0.72; // half the straight shell; the heads take it to ±1.10
const SEG = 32; // round the shell
const FOOT_X = 0.5;
const BLOCK_TOP = 0.1;
const HB = 1.04; // bottom of the hood's skirt
const HOOD_R = 0.207;
const HINGE = new THREE.Vector3(0, HB + 0.006, -(HOOD_R + 0.009));
const S = { x: -0.09, z: 0.06 }; // service valve
const F = { x: 0.1, z: 0.07 }; // fill valve
const G = { x: 0.03, z: -0.095 }; // float gauge
const REG = new THREE.Vector3(-1.16, 0.8, 0.06); // regulator
const DIAL_Y = 1.031;

// How high the shell's top is at a given z.
const shellTop = (z) => AXIS_Y + Math.sqrt(R * R - z * z);

// ------------------------------------------------------------------ the texture
// One 512 canvas (1,024 px drawn), laid out as:
//   the front of the shell, unrolled (x across, the arc from 56° above the
//   middle to 56° below it down the canvas), with every sticker;
//   a plain paint patch, a grey patch for the regulator, the gauge dial, concrete.

const TEX = 512;
const PANEL_PHI = (5 * Math.PI * 2) / SEG; // ±56.25°, on the lathe's own lines
const PANEL_H = Math.round(2 * PANEL_PHI * R * (TEX / (2 * HALF))); // 265: same scale both ways
const K = TEX / (2 * HALF); // canvas px per metre on the panel
const xpx = (x) => (x + HALF) * K;
const ypx = (deg) => ((PANEL_PHI * 180) / Math.PI - deg) * (PANEL_H / ((2 * PANEL_PHI * 180) / Math.PI));
const at = (px, py) => [px / TEX, 1 - py / TEX];
const RECT = {
  plain: [8, 288, 56, 336],
  grey: [72, 288, 120, 336],
  dial: [136, 284, 264, 412],
  concrete: [280, 284, 504, 504],
};
const centre = ([x0, y0, x1, y1]) => at((x0 + x1) / 2, (y0 + y1) / 2);
const fitRect = (geo, [x0, y0, x1, y1]) => fitUV(geo, x0 / TEX, 1 - y1 / TEX, x1 / TEX, 1 - y0 / TEX);

const PAINT_HEX = '#e8e6dd';
const GREY_HEX = '#8b9093';

// A small seeded generator for the concrete's grain: the piece never draws random numbers.
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, words, x, y, font, fill, maxWidth) {
  ctx.font = font;
  ctx.fillStyle = fill;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(words, x, y, maxWidth);
}

// The supplier's sticker: a sun going down over a flat horizon, the name, the number.
function supplier(ctx, cx, cy) {
  const w = 184;
  const h = 84;
  const x = cx - w / 2;
  const y = cy - h / 2;
  roundRect(ctx, x, y, w, h, 7);
  ctx.fillStyle = '#f2eadb';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#6a3324';
  ctx.stroke();
  // The logo.
  const lx = x + 40;
  const ly = y + 46;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 8, y + 8, 64, 38);
  ctx.clip();
  ctx.beginPath();
  ctx.arc(lx, ly, 26, 0, Math.PI * 2);
  ctx.fillStyle = '#d9822e';
  ctx.fill();
  ctx.fillStyle = '#f2eadb';
  for (let k = 0; k < 3; k++) ctx.fillRect(lx - 30, ly - 7 - k * 7, 60, 2 + k * 0.6);
  ctx.restore();
  ctx.fillStyle = '#6a3324';
  ctx.fillRect(x + 8, y + 46, 64, 4);
  ctx.fillStyle = '#b5552a';
  ctx.beginPath();
  ctx.moveTo(x + 8, y + 54);
  ctx.lineTo(x + 26, y + 51);
  ctx.lineTo(x + 46, y + 55);
  ctx.lineTo(x + 72, y + 52);
  ctx.lineTo(x + 72, y + 58);
  ctx.lineTo(x + 8, y + 58);
  ctx.fill();
  text(ctx, 'SINCE 1971', x + 40, y + 69, 'bold 8px sans-serif', '#6a3324', 60);
  // The words.
  const tx = x + 128;
  text(ctx, 'SUNDOWN', tx, y + 22, 'bold 24px sans-serif', '#7a2c1d', 100);
  text(ctx, 'P R O P A N E', tx, y + 41, 'bold 13px sans-serif', '#c0662a', 100);
  ctx.fillStyle = '#6a3324';
  ctx.fillRect(tx - 48, y + 51, 96, 1.5);
  text(ctx, '555-0142', tx, y + 63, 'bold 15px sans-serif', '#2e2622', 100);
  text(ctx, 'DELIVERY  ·  SERVICE  ·  24 HR', tx, y + 76, 'bold 6.5px sans-serif', '#6a3324', 100);
}

// The red diamond: flame, FLAMMABLE GAS, class 2.
function diamond(ctx, cx, cy) {
  const d = 52;
  const corner = (r) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
  };
  corner(d);
  ctx.fillStyle = '#b4372c';
  ctx.fill();
  corner(d - 5);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#f4f0e8';
  ctx.stroke();
  // The flame.
  const fx = cx;
  const fy = cy - 22;
  ctx.beginPath();
  ctx.moveTo(fx, fy - 16);
  ctx.bezierCurveTo(fx + 13, fy - 5, fx + 11, fy + 9, fx, fy + 10);
  ctx.bezierCurveTo(fx - 11, fy + 9, fx - 12, fy - 1, fx - 5, fy - 8);
  ctx.bezierCurveTo(fx - 4, fy - 2, fx - 1, fy, fx + 1, fy - 3);
  ctx.bezierCurveTo(fx + 3, fy - 8, fx + 1, fy - 12, fx, fy - 16);
  ctx.fillStyle = '#f4f0e8';
  ctx.fill();
  ctx.fillRect(fx - 11, fy + 12, 22, 2.4);
  text(ctx, 'FLAMMABLE', cx, cy + 4, 'bold 11px sans-serif', '#f4f0e8', 64);
  text(ctx, 'GAS', cx, cy + 16, 'bold 11px sans-serif', '#f4f0e8', 40);
  text(ctx, '2', cx, cy + 36, 'bold 14px sans-serif', '#f4f0e8');
}

// NO SMOKING: a crossed-out cigarette over the words.
function noSmoking(ctx, cx, cy) {
  const w = 54;
  const h = 70;
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, 4);
  ctx.fillStyle = '#f5f2ea';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#a8322a';
  ctx.stroke();
  const sy = cy - 11;
  ctx.fillStyle = '#4a4542';
  ctx.fillRect(cx - 13, sy - 2.5, 20, 5);
  ctx.fillStyle = '#c98a4a';
  ctx.fillRect(cx + 7, sy - 2.5, 5, 5);
  ctx.beginPath();
  ctx.arc(cx, sy, 17, 0, Math.PI * 2);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#b4372c';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 12, sy - 12);
  ctx.lineTo(cx + 12, sy + 12);
  ctx.stroke();
  text(ctx, 'NO', cx, cy + 15, 'bold 9px sans-serif', '#8f2a22', 46);
  text(ctx, 'SMOKING', cx, cy + 25, 'bold 9px sans-serif', '#8f2a22', 46);
}

// The maker's plate near the -x end.
function dataPlate(ctx, cx, cy) {
  const w = 62;
  const h = 40;
  const x = cx - w / 2;
  const y = cy - h / 2;
  ctx.fillStyle = '#c4c7c5';
  ctx.fillRect(x, y, w, h);
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#7f8483';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = '#6f7473';
  for (const [px, py] of [[x + 3.5, y + 3.5], [x + w - 3.5, y + 3.5], [x + 3.5, y + h - 3.5], [x + w - 3.5, y + h - 3.5]]) {
    ctx.beginPath();
    ctx.arc(px, py, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  text(ctx, 'MESA TANK WORKS', cx, y + 7, 'bold 6px sans-serif', '#262828', 52);
  ctx.fillStyle = '#262828';
  ctx.fillRect(x + 6, y + 11, w - 12, 0.8);
  const lines = ['LP-GAS  250 GAL W.C.', 'MAX PRESS 250 PSI', 'SERIAL 4471-B', 'MADE 06 / 1998'];
  lines.forEach((line, k) => text(ctx, line, cx, y + 16.5 + k * 6, 'bold 4.8px sans-serif', '#262828', 54));
}

// The float gauge: 0 to 100 over 270°, red at the low end.
function dial(ctx, [x0, y0, x1, y1]) {
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const r = (x1 - x0) / 2;
  ctx.fillStyle = '#3b3936';
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  ctx.beginPath();
  ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
  ctx.fillStyle = '#f1eee4';
  ctx.fill();
  // Clockwise from straight up (toward the tank's back, so it reads from the front).
  const dir = (p) => ((-135 + 270 * p) * Math.PI) / 180;
  const pt = (p, rr) => [cx + rr * Math.sin(dir(p)), cy - rr * Math.cos(dir(p))];
  ctx.beginPath();
  ctx.arc(cx, cy, r - 12, dir(0) - Math.PI / 2, dir(0.2) - Math.PI / 2);
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#b4372c';
  ctx.stroke();
  ctx.strokeStyle = '#26231f';
  for (let k = 0; k <= 20; k++) {
    const p = k / 20;
    const [ax, ay] = pt(p, r - 7);
    const [bx, by] = pt(p, k % 2 ? r - 14 : r - 19);
    ctx.lineWidth = k % 2 ? 1.2 : 2.2;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  for (let k = 0; k <= 10; k += 2) {
    const [tx, ty] = pt(k / 10, r - 30);
    text(ctx, String(k * 10), tx, ty, 'bold 11px sans-serif', '#26231f');
  }
  text(ctx, '%', cx, cy + 24, 'bold 12px sans-serif', '#26231f');
  text(ctx, 'LP-GAS', cx, cy - 20, 'bold 8px sans-serif', '#5a5650');
}

const MAP = canvasTexture(TEX, TEX, (ctx) => {
  ctx.fillStyle = PAINT_HEX;
  ctx.fillRect(0, 0, TEX, TEX);
  // The front of the shell.
  dataPlate(ctx, xpx(-0.56), ypx(24));
  supplier(ctx, xpx(-0.13), ypx(6));
  diamond(ctx, xpx(0.29), ypx(6));
  noSmoking(ctx, xpx(0.54), ypx(9));
  // The patches.
  ctx.fillStyle = GREY_HEX;
  ctx.fillRect(RECT.grey[0] - 6, RECT.grey[1] - 6, 60, 60);
  dial(ctx, RECT.dial);
  const [cx0, cy0, cx1, cy1] = RECT.concrete;
  ctx.fillStyle = '#a9a498';
  ctx.fillRect(cx0 - 6, cy0 - 6, cx1 - cx0 + 12, cy1 - cy0 + 12);
  // Its grain: sand and small stones, what it is made of.
  const rnd = seeded(41);
  for (let i = 0; i < 2600; i++) {
    const light = rnd() < 0.5;
    ctx.fillStyle = light ? 'rgba(214, 208, 194, 0.55)' : 'rgba(92, 87, 78, 0.45)';
    const s = 0.5 + rnd() * (rnd() < 0.1 ? 2.2 : 1);
    ctx.fillRect(cx0 + rnd() * (cx1 - cx0), cy0 + rnd() * (cy1 - cy0), s, s);
  }
});

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};
const PAINT = kind('paintedSteel', { map: MAP, roughness: 0.5, metalness: 0.1 });
const STEEL = kind('steel', { color: '#ffffff', roughness: 0.42, metalness: 0.55, vertexColors: true });
const CONCRETE = kind('concrete', { map: MAP, roughness: 0.95, metalness: 0 });

// ------------------------------------------------------------------ helpers

// Every corner of a part on one spot of the texture: a flat colour.
function solid(geo, [u, v]) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u, v);
  return geo;
}
// Creased normals worked out in millimetres: in metres toCreasedNormals would weld a
// 3 mm skin's two faces together.
// `geo` is in millimetres; the result is in metres.
function crease(geo, degrees = 40) {
  const out = toCreasedNormals(geo, (degrees * Math.PI) / 180);
  out.scale(0.001, 0.001, 0.001);
  return out;
}
// A lathe from [r, y] pairs in millimetres, creased, in metres.
const lathe = (profile, segments, degrees = 40) =>
  crease(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments), degrees);
// Upright round pieces.
const cyl = (r, y0, y1, x, z, sides = 12, r2 = r) => new THREE.CylinderGeometry(r2, r, y1 - y0, sides).translate(x, (y0 + y1) / 2, z);
const hex = (r, y0, y1, x, z) => cyl(r, y0, y1, x, z, 6); // a nut

const BRASS = '#b39552';
const COPPER = '#b27448';
const ZINC = '#9a9e9f';
const DARK = '#34322f';

// ------------------------------------------------------------------ the shell

function shell() {
  // The profile along the axis, as [radius, x]: the -x head, the straight shell
  // (rings closer together where the dent is), the +x head.
  const pts = [];
  const HEAD = 6;
  for (let k = 0; k <= HEAD; k++) {
    const t = ((k / HEAD) * Math.PI) / 2;
    pts.push([Math.max(1e-4, R * Math.sin(t)), -HALF - R * Math.cos(t)]);
  }
  for (const x of [-0.36, 0, 0.36, 0.45, 0.51, 0.57, 0.63]) pts.push([R, x]);
  for (let k = HEAD; k >= 0; k--) {
    const t = ((k / HEAD) * Math.PI) / 2;
    pts.push([Math.max(1e-4, R * Math.sin(t)), HALF + R * Math.cos(t)]);
  }
  // Turned about y, then laid along x with the lathe's seam underneath.
  const geo = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), SEG, Math.PI / 2);
  geo.rotateZ(-Math.PI / 2).translate(0, AXIS_Y, 0);
  // Backed into, low on the front near the +x end.
  const a = (-32 * Math.PI) / 180;
  warp(geo, dent([0.57, AXIS_Y + R * Math.sin(a), R * Math.cos(a)], 0.14, [0, -0.02 * Math.sin(a), -0.02 * Math.cos(a)]));

  // Each triangle on the front of the straight shell takes the panel's print;
  // the rest is plain paint.
  const flat = geo.toNonIndexed();
  const pos = flat.attributes.position;
  const uv = flat.attributes.uv;
  const plain = centre(RECT.plain);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    const c = new THREE.Vector3();
    for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(pos, i + k));
    c.divideScalar(3);
    const front = Math.abs(c.x) < HALF && Math.abs(Math.atan2(c.y - AXIS_Y, c.z)) < PANEL_PHI;
    for (let k = 0; k < 3; k++) {
      if (!front) {
        uv.setXY(i + k, ...plain);
        continue;
      }
      v.fromBufferAttribute(pos, i + k);
      const deg = (Math.atan2(v.y - AXIS_Y, v.z) * 180) / Math.PI;
      uv.setXY(i + k, ...at(xpx(v.x), ypx(deg)));
    }
  }
  return flat;
}

// A saddle foot: a stamped web with a slot in it, a strap curved to the shell, a
// flat base on the block.
function foot(x, bent) {
  const top = (z) => AXIS_Y - Math.sqrt(R * R - z * z) + 0.004;
  const web = new THREE.Shape();
  web.moveTo(-0.17, 0.108);
  web.lineTo(0.17, 0.108);
  for (let k = 0; k <= 8; k++) {
    const z = 0.15 - (k * 0.3) / 8;
    web.lineTo(z, top(z));
  }
  web.closePath();
  const slot = new THREE.Path();
  slot.moveTo(0.05, 0.142);
  slot.absarc(0.05, 0.17, 0.028, -Math.PI / 2, Math.PI / 2, false);
  slot.lineTo(-0.05, 0.198);
  slot.absarc(-0.05, 0.17, 0.028, Math.PI / 2, (3 * Math.PI) / 2, false);
  web.holes.push(slot);
  const webGeo = new THREE.ExtrudeGeometry(web, { depth: 0.008, bevelEnabled: false, curveSegments: 4 });
  webGeo.rotateY(Math.PI / 2).translate(x - 0.004, 0, 0);

  const strap = new THREE.Shape();
  const ring = (r, z) => [z, AXIS_Y - Math.sqrt(r * r - z * z)];
  strap.moveTo(...ring(R + 0.006, -0.16));
  for (let k = 1; k <= 8; k++) strap.lineTo(...ring(R + 0.006, -0.16 + (k * 0.32) / 8));
  for (let k = 8; k >= 0; k--) strap.lineTo(...ring(R - 0.004, -0.16 + (k * 0.32) / 8));
  strap.closePath();
  const strapGeo = new THREE.ExtrudeGeometry(strap, { depth: 0.1, bevelEnabled: false });
  strapGeo.rotateY(Math.PI / 2).translate(x - 0.05, 0, 0);

  const base = (bent ? new THREE.BoxGeometry(0.11, 0.008, 0.38, 2, 1, 6) : new THREE.BoxGeometry(0.11, 0.008, 0.38)).translate(x, BLOCK_TOP + 0.004, 0);
  // Caught by something: the front corner of one base bent up off the block.
  if (bent) warp(base, dent([x + 0.055, BLOCK_TOP + 0.004, 0.19], 0.1, [0, 0.016, 0.004]));
  return [webGeo, strapGeo, base];
}

// The valve guard: a short ring welded to the top, the hood sits over it.
function collar() {
  const ring = lathe([[187, 945], [191, 945], [191, 1066], [187, 1066], [187, 945]], 24);
  // The hinge bracket at the back, under the hood's knuckles.
  const bracket = new THREE.BoxGeometry(0.06, 0.004, 0.034).translate(0, HB - 0.006, -0.2);
  const knuckle = new THREE.CylinderGeometry(0.0075, 0.0075, 0.07, 12).rotateZ(Math.PI / 2).translate(HINGE.x, HINGE.y, HINGE.z);
  return [ring, bracket, knuckle];
}

// The regulator: grey, bell-shaped, the vent screen facing down.
function regulator() {
  const bell = lathe(
    [
      [0.1, -40], [27, -40], [28, -5], [64, -2], [66, 7], [60, 14], [50, 32], [32, 47], [13, 53], [13, 66], [0.1, 67],
    ],
    14,
    35,
  );
  return bell.translate(REG.x, REG.y, REG.z);
}

// ------------------------------------------------------------------ the parts

function hoodGeometry() {
  // A 3 mm shell: up the outside of the skirt, over the dome to the hole for the
  // relief valve, back down the inside, round the bottom lip. Millimetres.
  const shellGeo = lathe(
    [
      [203, 0], [207, 0], [207, 48], [203, 60], [190, 80], [165, 100], [128, 118], [84, 131], [40, 138],
      [40, 135], [105, 123], [165, 97], [196, 66], [203, 48], [203, 0],
    ],
    24,
    40,
  ).translate(0, HB, 0);
  // Two knuckles and their leaves at the back, a lifting tab at the front.
  const parts = [shellGeo];
  for (const x of [-0.07, 0.07]) {
    parts.push(new THREE.CylinderGeometry(0.0075, 0.0075, 0.06, 12).rotateZ(Math.PI / 2).translate(x, HINGE.y, HINGE.z));
    parts.push(new THREE.BoxGeometry(0.06, 0.03, 0.003).translate(x, HB + 0.018, -HOOD_R - 0.002));
  }
  parts.push(new THREE.BoxGeometry(0.04, 0.004, 0.022).translate(0, HB + 0.022, HOOD_R + 0.009));
  parts.push(new THREE.BoxGeometry(0.04, 0.02, 0.003).translate(0, HB + 0.013, HOOD_R + 0.0015));
  const geo = merge(parts.map((p) => solid(p, centre(RECT.plain))));
  return geo.translate(-HINGE.x, -HINGE.y, -HINGE.z);
}

function needleGeometry() {
  return merge(
    tint(new THREE.BoxGeometry(0.0026, 0.0012, 0.026).translate(0, 0, -0.011), '#1f1d1b'),
    tint(new THREE.CylinderGeometry(0.0045, 0.0045, 0.003, 12), BRASS),
  );
}

function wheelGeometry() {
  const parts = [tint(new THREE.TorusGeometry(0.032, 0.0045, 6, 16).rotateX(Math.PI / 2), '#8a3026')];
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI * 2) / 3;
    parts.push(tint(new THREE.BoxGeometry(0.03, 0.004, 0.005).translate(0.017, 0, 0).rotateY(a), '#8a3026'));
  }
  parts.push(tint(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 12), '#8a3026'));
  parts.push(tint(new THREE.CylinderGeometry(0.004, 0.004, 0.006, 8).translate(0, 0.008, 0), ZINC));
  return merge(parts);
}

// The steel: valves, fittings, the line, the lugs, the hinge pin.
function steelParts() {
  const out = [];
  const add = (geo, color) => out.push(tint(geo, color));
  // Relief valve, in the middle, its stem through the hood's top.
  add(hex(0.026, 0.995, 1.018, 0, 0), BRASS);
  add(cyl(0.021, 1.018, 1.07, 0, 0), BRASS);
  add(cyl(0.009, 1.07, 1.192, 0, 0), ZINC);
  add(cyl(0.015, 1.19, 1.2, 0, 0, 12, 0.012), DARK); // rain cap
  // Fill valve.
  const fy = shellTop(F.z) - 0.008;
  add(hex(0.022, fy, fy + 0.026, F.x, F.z), BRASS);
  add(cyl(0.017, fy + 0.026, fy + 0.062, F.x, F.z), BRASS);
  add(cyl(0.024, fy + 0.062, fy + 0.086, F.x, F.z, 12, 0.021), '#4e5a3c'); // its cap
  // Service valve: body, outlet to the -x side, bonnet and stem up to the wheel.
  const sy = shellTop(S.z) - 0.008;
  add(hex(0.024, sy, sy + 0.028, S.x, S.z), BRASS);
  add(cyl(0.02, sy + 0.028, sy + 0.068, S.x, S.z), BRASS);
  add(cyl(0.012, sy + 0.068, sy + 0.088, S.x, S.z), BRASS);
  add(cyl(0.005, sy + 0.088, 1.1, S.x, S.z, 8), ZINC);
  add(bar([S.x - 0.015, 1.045, S.z], [S.x - 0.045, 1.045, S.z], 0.011, 12), BRASS);
  add(bar([S.x - 0.045, 1.045, S.z], [S.x - 0.06, 1.045, S.z], 0.016, 6), BRASS); // the outlet nut
  // Float gauge: a hex base, a brass cup and its lip round the dial.
  const gy = shellTop(G.z) - 0.008;
  add(hex(0.03, gy, gy + 0.014, G.x, G.z), BRASS);
  add(new THREE.CylinderGeometry(0.035, 0.036, DIAL_Y + 0.004 - (gy + 0.014), 20, 1, true).translate(G.x, (DIAL_Y + 0.004 + gy + 0.014) / 2, G.z), BRASS);
  add(new THREE.RingGeometry(0.0295, 0.035, 20).rotateX(-Math.PI / 2).translate(G.x, DIAL_Y + 0.004, G.z), BRASS);
  // The line: from the service valve, out through the guard, along the top, over the
  // head to the regulator.
  const ly = shellTop(S.z) + 0.01;
  const over = [75, 58, 42].map((deg) => {
    const a = (deg * Math.PI) / 180;
    const rr = Math.sqrt(R * R - S.z * S.z) + 0.009;
    return [-HALF - rr * Math.cos(a), AXIS_Y + rr * Math.sin(a), S.z];
  });
  const run = [-0.24, ly, S.z];
  const head = [-HALF + 0.02, ly, S.z];
  add(tube([[S.x - 0.058, 1.045, S.z], [S.x - 0.085, 1.04, S.z], [-0.2, ly + 0.003, S.z], run], 0.0055, { sides: 8, steps: 6 }), COPPER);
  add(bar(run, head, 0.0055, 8), COPPER);
  add(tube([head, [-HALF, ly, S.z], ...over, [-1.065, 0.81, S.z], [REG.x + 0.052, REG.y - 0.02, S.z]], 0.0055, { sides: 8, steps: 14 }), COPPER);
  add(bar([-0.2, ly + 0.003, S.z], [-0.176, ly + 0.003, S.z], 0.01, 12), DARK); // grommet in the guard
  // Regulator fittings: inlet nut, vent, outlet.
  add(bar([REG.x + 0.026, REG.y - 0.02, REG.z], [REG.x + 0.054, REG.y - 0.02, REG.z], 0.011, 6), BRASS);
  add(bar([REG.x - 0.04, REG.y - 0.004, REG.z], [REG.x - 0.04, REG.y - 0.03, REG.z], 0.009, 12), ZINC); // vent
  add(cyl(0.012, REG.y - 0.034, REG.y - 0.028, REG.x - 0.04, REG.z, 12), DARK);
  add(cyl(0.013, REG.y - 0.058, REG.y - 0.038, REG.x, REG.z, 6), BRASS); // outlet nut
  // Down the end of the tank and into the ground.
  add(tube(LINE_DOWN, 0.0065, { sides: 8, steps: 11 }), COPPER);
  // Lifting lugs, on top either side of the guard.
  for (const x of [-0.37, 0.37]) {
    const lug = new THREE.Shape();
    lug.moveTo(-0.04, 0);
    lug.lineTo(0.04, 0);
    lug.lineTo(0.032, 0.035);
    lug.absarc(0, 0.035, 0.032, 0, Math.PI, false);
    lug.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, 0.038, 0.013, 0, Math.PI * 2, true);
    lug.holes.push(hole);
    add(new THREE.ExtrudeGeometry(lug, { depth: 0.012, bevelEnabled: false, curveSegments: 4 }).translate(x, shellTop(0) - 0.012, -0.006), ZINC);
  }
  // The hinge pin.
  add(new THREE.CylinderGeometry(0.003, 0.003, 0.21, 8).rotateZ(Math.PI / 2).translate(HINGE.x, HINGE.y, HINGE.z), ZINC);
  return merge(out);
}

const LINE_DOWN = [
  [REG.x, REG.y - 0.056, REG.z], [REG.x, REG.y - 0.2, REG.z], [REG.x, 0.16, REG.z], [REG.x - 0.012, 0.07, REG.z],
  [REG.x - 0.05, 0.016, REG.z], [REG.x - 0.1, -0.02, REG.z], [REG.x - 0.14, -0.035, REG.z],
];
// Where the line goes into the sand.
const LINE_END = (() => {
  const curve = new THREE.CatmullRomCurve3(LINE_DOWN.map((p) => new THREE.Vector3(...p)));
  for (let i = 0; i <= 400; i++) {
    const p = curve.getPointAt(i / 400);
    if (p.y <= 0) return p;
  }
  return curve.getPointAt(1);
})();

// The two blocks it stands on, a little out of square.
function blocks() {
  return [-1, 1].map((s, i) => {
    const geo = roundedBox(0.22, 0.12, 0.46, 0.01, 1);
    fitRect(geo, RECT.concrete);
    geo.rotateY(i ? -0.035 : 0.05).rotateX(i ? 0.012 : 0).translate(s * FOOT_X, BLOCK_TOP - 0.06, i ? 0.01 : -0.012);
    return geo;
  });
}

// ------------------------------------------------------------------ built once

const plainUV = centre(RECT.plain);
const dialGeo = fitRect(new THREE.CircleGeometry(0.0295, 24).rotateX(-Math.PI / 2), RECT.dial).translate(G.x, DIAL_Y, G.z);
const STATIC = (() => {
  const paint = merge(
    shell(),
    [...foot(-FOOT_X, false), ...foot(FOOT_X, true), ...collar()].map((g) => solid(g, plainUV)),
    solid(regulator(), centre(RECT.grey)),
    dialGeo,
  );
  const steel = steelParts();
  const concrete = merge(blocks());
  const parts = [tint(paint, '#ffffff'), steel, tint(concrete, '#ffffff')].map((g) => (g.index ? g.toNonIndexed() : g));
  return mergeGeometries(parts, true);
})();
const HOOD = hoodGeometry();
const NEEDLE = needleGeometry();
const WHEEL = wheelGeometry();

export const NEEDLE_EMPTY = (3 * Math.PI) / 4;
export const NEEDLE_FULL = -(3 * Math.PI) / 4;

export default function makePropaneTank() {
  const obj = new THREE.Group();
  obj.add(new THREE.Mesh(STATIC, [PAINT, STEEL, CONCRETE]));

  // hood: turns about x on its hinge pin at the back. rotation.x 0 is shut; negative
  // opens it (the front lifts, it swings back), -1.75 is laid right back.
  const hood = new THREE.Mesh(HOOD, PAINT);
  hood.position.copy(HINGE);
  obj.add(hood);

  // needle: turns about y, the dial's face axis (the dial faces up and reads from the
  // front). rotation.y = NEEDLE_EMPTY (3π/4) is 0 %, 0 is 50 %, NEEDLE_FULL (-3π/4)
  // is 100 %. Built at 62 %.
  const needle = new THREE.Mesh(NEEDLE, STEEL);
  needle.position.set(G.x, DIAL_Y + 0.0018, G.z);
  needle.rotation.y = NEEDLE_EMPTY + (NEEDLE_FULL - NEEDLE_EMPTY) * 0.62;
  obj.add(needle);

  // wheel: the service valve's hand wheel, turning about y on its stem. Positive
  // (anticlockwise seen from above) opens the valve, negative shuts it.
  const wheel = new THREE.Mesh(WHEEL, STEEL);
  wheel.position.set(S.x, 1.1, S.z);
  obj.add(wheel);

  obj.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });

  return {
    obj,
    groundY: 0,
    parts: {
      hood,
      needle,
      wheel,
      leak: new THREE.Vector3(S.x - 0.045, 1.045, S.z), // where the outlet nut meets the valve body
      vent: new THREE.Vector3(0, 1.188, 0), // under the relief valve's rain cap
      lineEnd: LINE_END.clone(),
    },
  };
}
