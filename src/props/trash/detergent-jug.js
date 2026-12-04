import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';
import { group } from '../common.js';

// A 3 litre laundry detergent jug, empty, fallen on its back with the label up.
// Clean print only: the dent, the crushed corner and the bent handle are in the
// shape, and the shared weathering layer does the rest.

export const meta = {
  name: 'detergent jug',
  ready: true,
  size: [0.295, 0.11, 0.18],
  lie: 'flat',
  notes: 'Empty 2.95 L laundry jug lying on its back: handle loop with a hole through it, big measuring cap on (or gone, leaving the bare spout), recessed label panel. Every copy has the label face dented and the handle bent, plus a narrow side kicked in, a bottom corner crushed or the middle stepped flat. One copy in four lies label down. Two draws: the body with its print, and the cap.',
};

// Everything is built standing up in millimetres (the crease finder welds
// points closer than 0.01 of a unit), then laid on its back and scaled to metres
// at the end. Standing: x across the label (the spout at +x, the handle at -x),
// y up, z out of the label.
const MM = 0.001;
const CREASE = THREE.MathUtils.degToRad(34);

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

const clamp = THREE.MathUtils.clamp;

// ---------------------------------------------------------------- the body

const W = 90; // half the width
const D = 55; // half the depth
const R = 22; // the round of the upright corners
const LIP = 68; // where the front turns into the corner
const RECESS = 3; // how far the label panel is pressed in
const PANEL = { x: 64, low: -124, high: 52 }; // the label panel on the front
const BACK = { x: LIP, low: -128, high: 76 }; // the printed part of the back
const SPOUT = 48; // x of the neck and cap

// Once round the body, anticlockwise seen from above, as [x, z, what]. The front
// has the recessed panel's edges and a middle line, so it can be dented.
const RING = (() => {
  const points = [];
  const arc = (cx, cz, from, to) => {
    for (const t of [1 / 3, 2 / 3]) {
      const a = THREE.MathUtils.degToRad(from + (to - from) * t);
      points.push([cx + R * Math.cos(a), cz + R * Math.sin(a), 'round']);
    }
  };
  points.push([-LIP, D, 'lip'], [-PANEL.x, D, 'panel'], [0, D, 'panel'], [PANEL.x, D, 'panel'], [LIP, D, 'lip']);
  arc(LIP, D - R, 90, 0);
  points.push([W, D - R, 'side'], [W, R - D, 'side']);
  arc(LIP, R - D, 0, -90);
  points.push([LIP, -D, 'back'], [-LIP, -D, 'back']);
  arc(-LIP, R - D, -90, -180);
  points.push([-W, R - D, 'side'], [-W, D - R, 'side']);
  arc(-LIP, D - R, 180, 90);
  return points;
})();

// Up the body: [height, how far drawn in on the handle side, on the spout side
// and front to back, whether the label panel is pressed in]. The handle side
// runs straight up into the handle; the spout side rounds over.
const RINGS = [
  [-150, 9, 9, 9, false], // the foot
  [-142, 2.5, 2.5, 2.5, false],
  [-128, 0, 0, 0, false],
  [PANEL.low, 0, 0, 0, true],
  [-66, 0, 0, 0, true],
  [-8, 0, 0, 0, true],
  [PANEL.high, 0, 0, 0, true],
  [56, 0, 0, 0, false],
  [74, 0, 1.5, 1, false],
  [87, 1, 11, 8, false], // the shoulder
];
const FOOT = -148; // the middle of the base, pushed up a little
const TOP = 93; // the middle of the shoulder

// Where each part's print is in the texture: the front label on the left half,
// the back on the right half, and a plain corner for everything unprinted.
const BARE = [246 / 256, 10 / 256];
const frontUV = ([x, y]) => [((x + PANEL.x) / (2 * PANEL.x)) * 0.5, (y - PANEL.low) / (PANEL.high - PANEL.low)];
const backUV = ([x, y]) => [0.5 + ((BACK.x - x) / (2 * BACK.x)) * 0.5, (y - BACK.low) / (BACK.high - BACK.low)];

// Triangle soup: each corner is [position, uv].
function soup() {
  const positions = [];
  const uvs = [];
  const tri = (...corners) => {
    for (const [p, uv] of corners) {
      positions.push([...p]);
      uvs.push(uv);
    }
  };
  const quad = (a, b, c, d) => {
    tri(a, b, c);
    tri(a, c, d);
  };
  return { positions, uvs, tri, quad };
}

const bare = (p) => [p, BARE];

// A surface turned about an upright axis at (cx, cz), from a profile of
// [radius, height]; a radius of 0 closes it with a fan.
function lathe(s, profile, n, cx, cz) {
  const ring = ([r, y]) =>
    Array.from({ length: n }, (_, k) => {
      const a = (k / n) * TAU;
      return [cx + r * Math.cos(a), y, cz - r * Math.sin(a)];
    });
  const rings = profile.map(ring);
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n;
      const [a, b, c, d] = [rings[i][k], rings[i][j], rings[i + 1][j], rings[i + 1][k]].map(bare);
      if (profile[i + 1][0] === 0) s.tri(a, b, c);
      else s.quad(a, b, c, d);
    }
  }
}

// The handle: a flattened tube along a path in the x-y plane, both ends buried
// in the shoulder. The space between it and the shoulder is the hole for the hand.
const GRIP = [
  [-76, 78], [-77, 106], [-71, 125], [-56, 136], [-34, 138], [-13, 133], [-1, 120], [3, 102], [4, 82],
];
const GRIP_THICK = 10.5; // half, in the plane of the loop
const GRIP_DEEP = 19; // half, across it
const GRIP_SIDES = 8;

function handle(s, { sideways, down, along = 0 }) {
  const last = GRIP.length - 1;
  const rings = GRIP.map(([x, y], i) => {
    const [px, py] = GRIP[Math.max(0, i - 1)];
    const [nx, ny] = GRIP[Math.min(last, i + 1)];
    const len = Math.hypot(nx - px, ny - py);
    const [tx, ty] = [(nx - px) / len, (ny - py) / len];
    // Bent at the middle of the grip, where a foot came down on it.
    const kink = Math.max(0, 1 - Math.abs((2 * i) / last - 1) * 1.15);
    const cx = x + along * kink;
    const cy = y - down * kink;
    const cz = sideways * kink;
    return Array.from({ length: GRIP_SIDES }, (_, k) => {
      const a = ((k + 0.5) / GRIP_SIDES) * TAU;
      const across = Math.cos(a) * GRIP_THICK;
      return [cx - ty * across, cy + tx * across, cz + Math.sin(a) * GRIP_DEEP];
    });
  });
  for (let i = 0; i < last; i++) {
    for (let k = 0; k < GRIP_SIDES; k++) {
      const j = (k + 1) % GRIP_SIDES;
      s.quad(bare(rings[i][k]), bare(rings[i][j]), bare(rings[i + 1][j]), bare(rings[i + 1][k]));
    }
  }
}

// What was done to it, applied to every point of the body.
function damage(p, { dents, corner, flat, side }) {
  let [x, y, z] = p;
  // The label face pushed in, the lip with it.
  for (const d of dents) {
    const w = Math.max(0, 1 - ((x - d.x) / d.rx) ** 2 - ((y - d.y) / d.ry) ** 2);
    z -= d.depth * w * clamp((z - 28) / 24, 0, 1);
  }
  // A narrow side kicked in, which shows in the outline from above.
  if (side) {
    const w = Math.max(0, 1 - ((y - side.y) / side.ry) ** 2) * clamp((x * side.side - 30) / 55, 0, 1);
    x -= side.side * side.depth * w;
  }
  // A bottom corner crushed in toward the middle, and flattened as it went.
  if (corner) {
    const cx = corner.side * W;
    const w = Math.max(0, 1 - Math.hypot(x - cx, y + 150) / corner.reach);
    x -= corner.side * corner.depth * w * 0.75;
    y += corner.depth * w * 0.6;
    z *= 1 - 0.3 * w;
  }
  // Stepped on: the middle pressed flatter and spread a little wider.
  if (flat) {
    const w = Math.max(0, 1 - ((y - flat.y) / flat.ry) ** 2);
    z *= 1 - flat.amount * w;
    x *= 1 + 0.07 * flat.amount * w;
  }
  return [x, y, z];
}

// Standing up in millimetres to lying on its back in metres: the jug's height
// along x (spout end at +x), the label facing up, its width along z.
const LAY = new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1).premultiply(
  new THREE.Matrix4().makeScale(MM, MM, MM),
);

function finish(s) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(s.positions.flat(), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(s.uvs.flat(), 2));
  return toCreasedNormals(geo, CREASE).applyMatrix4(LAY);
}

function bodyGeometry(shape) {
  const s = soup();
  const rings = RINGS.map(([y, handleSide, spoutSide, deep, recessed]) =>
    RING.map(([x, z, what]) => ({
      p: [(x * (W - (x < 0 ? handleSide : spoutSide))) / W, y, ((what === 'panel' && recessed ? z - RECESS : z) * (D - deep)) / D],
      what,
      recessed,
    })),
  );
  const n = RING.length;
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n;
      const quad = [rings[i][k], rings[i][j], rings[i + 1][j], rings[i + 1][k]];
      const front = quad.every((c) => c.what === 'panel' && c.recessed);
      const back = quad.every((c) => c.what === 'back' && c.p[1] >= BACK.low && c.p[1] <= BACK.high);
      const uv = front ? frontUV : back ? backUV : () => BARE;
      s.quad(...quad.map((c) => [c.p, uv(c.p)]));
    }
  }
  // The base and the shoulder.
  const foot = rings[0];
  const top = rings[rings.length - 1];
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n;
    s.tri(bare([0, FOOT, 0]), bare(foot[j].p), bare(foot[k].p));
    s.tri(bare([0, TOP, 0]), bare(top[k].p), bare(top[j].p));
  }
  // The neck, with its pouring lip and the dark of the opening inside it.
  lathe(s, [[25, 84], [25, 107], [19, 110], [18, 98], [0, 98]], 12, SPOUT, 0);
  handle(s, shape.grip);
  s.positions.forEach((p, i) => (s.positions[i] = damage(p, shape)));
  return finish(s);
}

// The measuring cap, screwed down over the neck.
function capGeometry() {
  const s = soup();
  lathe(s, [[28.5, 99], [31, 103], [31, 142], [28, 148.5], [0, 149.5]], 12, SPOUT, 0);
  return finish(s);
}

// ---------------------------------------------------------------- shared shapes

const dent = (x, y, rx, ry, depth) => ({ x, y, rx, ry, depth });
// The second is the one the library's first copy shows, so it carries the most.
const SHAPES = [
  {
    dents: [dent(0, -66, 64, 60, 16)], side: null, corner: { side: 1, reach: 72, depth: 36 }, flat: null,
    grip: { sideways: 0, down: 6, along: -6 },
  },
  {
    dents: [dent(0, -8, 66, 62, 24)], side: { side: 1, y: -8, ry: 75, depth: 22 }, corner: null, flat: null,
    grip: { sideways: 6, down: 15, along: 4 },
  },
  {
    dents: [dent(0, -8, 60, 54, 19)], side: null, corner: { side: -1, reach: 64, depth: 28 }, flat: null,
    grip: { sideways: -5, down: 10, along: 12 },
  },
  {
    dents: [dent(0, -66, 70, 64, 14)], side: { side: -1, y: -66, ry: 70, depth: 16 }, corner: null,
    flat: { y: -40, ry: 95, amount: 0.26 }, grip: { sideways: -16, down: 4 },
  },
];
const BODIES = SHAPES.map(bodyGeometry);
const CAP = capGeometry();

// ---------------------------------------------------------------- print

const LABEL_W = 2 * PANEL.x; // mm
const LABEL_H = PANEL.high - PANEL.low;
const BACK_W = 2 * BACK.x;
const BACK_H = BACK.high - BACK.low;
const INK = '#26282e';
const CREAM = '#ebe5d4';

function text(ctx, words, x, y, size, fill, max, face = 'bold', align = 'center') {
  ctx.font = `${face} ${size}px sans-serif`;
  ctx.fillStyle = fill;
  ctx.textAlign = align;
  ctx.fillText(words, x, y, max);
}

function circle(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function star(ctx, x, y, outer, inner, points, fill, squat = 1) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let k = 0; k < points * 2; k++) {
    const a = (k / (points * 2)) * TAU - Math.PI / 2;
    const r = k % 2 ? inner : outer;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * squat);
  }
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

// The wash tub care symbol, with the temperature in it.
function tub(ctx, x, y, size, ink, degrees) {
  ctx.strokeStyle = ink;
  ctx.lineWidth = size * 0.09;
  ctx.beginPath();
  ctx.moveTo(x - size * 0.55, y - size * 0.3);
  ctx.lineTo(x - size * 0.42, y + size * 0.4);
  ctx.lineTo(x + size * 0.42, y + size * 0.4);
  ctx.lineTo(x + size * 0.55, y - size * 0.3);
  ctx.moveTo(x - size * 0.5, y - size * 0.12);
  for (let k = 0; k < 4; k++) {
    const x0 = x - size * 0.5 + k * size * 0.25;
    ctx.quadraticCurveTo(x0 + size * 0.0625, y - size * (k % 2 ? 0.02 : 0.24), x0 + size * 0.125, y - size * 0.12);
    ctx.quadraticCurveTo(x0 + size * 0.1875, y - size * (k % 2 ? 0.24 : 0.02), x0 + size * 0.25, y - size * 0.12);
  }
  ctx.stroke();
  text(ctx, degrees, x, y + size * 0.3, size * 0.36, ink, size * 0.7);
}

// The big picture and the brand across it, about 128 x 76 mm around (0, 0).
const MOTIFS = {
  // A starburst behind a lozenge, a swoosh under it.
  burst(ctx, { brand, accent, light, deep, ink }) {
    star(ctx, 0, 0, 47, 35, 14, accent, 0.76);
    ctx.save();
    ctx.rotate(-0.07);
    ctx.fillStyle = deep;
    ctx.beginPath();
    ctx.moveTo(-55, 26);
    ctx.quadraticCurveTo(0, 15, 61, 20);
    ctx.quadraticCurveTo(4, 26, -55, 32);
    ctx.fill();
    roundRect(ctx, -54, -16, 108, 32, 9, deep);
    roundRect(ctx, -51.5, -13.5, 103, 27, 7, light);
    text(ctx, brand, 0, 8.5, 24, ink, 94, 'italic bold');
    ctx.restore();
  },
  // Rolling waves, the brand riding the big one, bubbles over them.
  wave(ctx, { brand, accent, light, deep, ink }) {
    const band = (y0, lift, thick, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(-64, y0);
      ctx.bezierCurveTo(-30, y0 - lift, 20, y0 + lift, 64, y0 - lift * 0.6);
      ctx.lineTo(64, y0 - lift * 0.6 + thick);
      ctx.bezierCurveTo(20, y0 + lift + thick, -30, y0 - lift + thick, -64, y0 + thick);
      ctx.fill();
    };
    band(-27, 14, 40, light);
    band(18, 10, 6, accent);
    band(27, 9, 4, deep);
    ctx.strokeStyle = light;
    ctx.lineWidth = 1.6;
    for (const [x, y, r] of [[-52, -37, 5], [-41, -45, 2.8], [47, -45, 5], [58, -40, 2.8], [36, -50, 2.4]]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.stroke();
      circle(ctx, x - r * 0.35, y - r * 0.35, r * 0.22, light);
    }
    ctx.save();
    ctx.rotate(-0.06);
    text(ctx, brand, 0, 6, 28, ink, 100, 'italic bold');
    ctx.restore();
  },
};

function front(ctx, skin) {
  const { scent, motif, ground, deep, accent, light } = skin;
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, LABEL_W, LABEL_H);
  // ULTRA on a tab at the head.
  roundRect(ctx, 30, 6, 68, 15, 7.5, light);
  text(ctx, 'ULTRA', 64, 18.5, 13, deep, 60);
  text(ctx, 'CONCENTRATED', 64, 28.5, 5.6, light, 60);
  ctx.save();
  ctx.translate(64, 67);
  MOTIFS[motif](ctx, skin);
  ctx.restore();
  text(ctx, 'LAUNDRY DETERGENT', 64, 113.5, 9, light, 112);
  text(ctx, scent, 64, 123, 7, accent, 100);
  // The foot band: loads, the wash symbol and the volume.
  ctx.fillStyle = deep;
  ctx.fillRect(0, 129, LABEL_W, LABEL_H - 129);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 129, LABEL_W, 2);
  circle(ctx, 27, 150, 16, accent);
  text(ctx, '64', 27, 152, 17, deep, 28);
  text(ctx, 'LOADS', 27, 160, 5.6, deep, 24);
  tub(ctx, 64, 150, 19, light, '30');
  text(ctx, '2.95 L', 102, 152, 13, light, 40);
  text(ctx, '99.7 FL OZ', 102, 160, 5, light, 40, '');
  text(ctx, 'cleans in cold  •  for all machines', 64, 171, 5, light, 116, '');
}

function back(ctx, { brand, deep, accent }) {
  // A cream sticker, held clear of the plain corner the bare parts use.
  roundRect(ctx, 14, 14, BACK_W - 28, 148, 5, CREAM);
  ctx.fillStyle = deep;
  ctx.fillRect(14, 14, BACK_W - 28, 15);
  text(ctx, `${brand} LAUNDRY DETERGENT`, BACK_W / 2, 25, 7.5, CREAM, BACK_W - 40);
  const bars = (y, widths, h = 2.4) => {
    ctx.fillStyle = '#8a877e';
    widths.forEach((w, k) => ctx.fillRect(21, y + k * 4.6, w, h));
  };
  text(ctx, 'DIRECTIONS', 21, 39, 6, INK, 70, 'bold', 'left');
  bars(43, [92, 88, 94, 61]);
  // The cap, filled to its lines.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.strokeRect(21, 64, 20, 24);
  ctx.fillStyle = accent;
  ctx.fillRect(21, 76, 20, 12);
  for (let k = 0; k < 3; k++) ctx.fillRect(41, 67 + k * 7, 4, 1);
  ['LINE 1  normal load', 'LINE 2  large load', 'LINE 3  heavy soil'].forEach((w, k) =>
    text(ctx, w, 50, 70 + k * 7, 4.6, INK, 64, '', 'left'),
  );
  text(ctx, 'CAUTION', 21, 99, 6, INK, 70, 'bold', 'left');
  bars(103, [94, 80, 89]);
  // Care symbols, a bar code and the recycling mark.
  tub(ctx, 30, 129, 14, INK, '30');
  tub(ctx, 50, 129, 14, INK, '40');
  ctx.fillStyle = '#f7f3e8';
  ctx.fillRect(66, 119, 42, 26);
  ctx.fillStyle = '#1f1d1b';
  for (let k = 0, x = 69; x < 104; k++) {
    const bar = [0.7, 1.6, 0.7, 1.1, 0.7][k % 5];
    ctx.fillRect(x, 121, bar, 17);
    x += bar + [1, 0.7, 1.4][k % 3];
  }
  text(ctx, '0 61542 30985 7', 87, 143, 3.8, '#1f1d1b', 38, '');
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(40, 143);
  ctx.lineTo(47, 155);
  ctx.lineTo(33, 155);
  ctx.closePath();
  ctx.stroke();
  text(ctx, '2', 40, 153.5, 6, INK, 8);
  text(ctx, 'HDPE', 54, 153, 4.6, INK, 20, 'bold', 'left');
  text(ctx, 'Kiln Road Home Products, Unit 4, Mill Lane', BACK_W / 2, 158.5, 3.4, '#5a574f', BACK_W - 34, '');
}

function jugTexture(skin) {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = skin.body;
    ctx.fillRect(0, 0, w, h);
    const panel = (x, side, mmW, mmH) => {
      ctx.save();
      ctx.translate(x, 0);
      ctx.beginPath();
      ctx.rect(0, 0, w / 2, h);
      ctx.clip();
      ctx.scale(w / 2 / mmW, h / mmH); // from here on, millimetres on the jug
      side(ctx, skin);
      ctx.restore();
    };
    panel(0, front, LABEL_W, LABEL_H);
    panel(w / 2, back, BACK_W, BACK_H);
  });
}

// `body` and `cap` are the colours of the plastic; the rest are inks.
const SKINS = [
  {
    body: '#c27538', cap: '#c9c3b3', brand: 'BRISKO', scent: 'ORIGINAL FRESH', motif: 'burst',
    ground: '#c27538', deep: '#28385c', accent: '#d7a545', light: '#efe7d2', ink: '#28385c',
  },
  {
    body: '#3d8582', cap: '#ddd8ca', brand: 'SUDSA', scent: 'OCEAN BREEZE', motif: 'wave',
    ground: '#2f5f7c', deep: '#223e55', accent: '#c96a45', light: '#e9e6da', ink: '#223e55',
  },
  {
    body: '#55578f', cap: '#8c79a8', brand: 'BRISKO', scent: 'LAVENDER CALM', motif: 'burst',
    ground: '#55578f', deep: '#2c2c55', accent: '#a7b86e', light: '#ece7dc', ink: '#2c2c55',
  },
  {
    body: '#dcd8cc', cap: '#3d8582', brand: 'SUDSA', scent: 'FREE & CLEAR', motif: 'wave',
    ground: '#3d8582', deep: '#22465a', accent: '#d39a4a', light: '#ece9df', ink: '#22465a',
  },
  {
    body: '#d9d4c8', cap: '#c27538', brand: 'BRISKO', scent: 'MOUNTAIN SPRING', motif: 'burst',
    ground: '#2f4d74', deep: '#22324f', accent: '#cf7a3c', light: '#efe9da', ink: '#22324f',
  },
].map((skin) => ({
  body: kind('plastic', { map: jugTexture(skin), roughness: 0.45 }),
  cap: kind('plastic', { color: skin.cap, roughness: 0.5 }),
}));

export default function makeDetergentJug() {
  const skin = pick(SKINS);
  const meshes = [new THREE.Mesh(pick(BODIES), skin.body)];
  if (Math.random() < 0.65) meshes.push(new THREE.Mesh(CAP, skin.cap));
  // Now and then it has come down on its face.
  if (Math.random() < 0.25) for (const mesh of meshes) mesh.rotation.x = Math.PI;
  return { obj: group(...meshes), groundY: 0.055, lie: meta.lie };
}
