import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, rand, TAU } from '../../util.js';
import { group } from '../common.js';

// A jam jar, built standing up: mouth at +y. Lying as the scene lays it, +x is
// up. Bearings go from +z (0) toward +x. Clean print only: the peeled label, the
// crooked lid and the jam left inside are what was done to it, and the shared
// weathering layer does the rest. The glass is opaque, so the jam that would be
// seen through it is part of the glass's own picture.

export const meta = {
  name: 'jam jar',
  ready: true,
  size: [0.115, 0.075, 0.075],
  lie: 'side',
  notes: 'Glass jam jar, threaded neck, paper label half peeled, jam left inside. Gingham lid on crooked, or gone (about one in three). Up to three draws: glass, paper, painted steel.',
};

const MM = 0.001;
const R = 37.5; // outside of the wall, mm like everything in the shapes below
const BASE = -57.5;
const LIP = 52; // top of the mouth
const SEGMENTS = 20;

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

const around = (r, y, a) => new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);

// Triangle soup with a uv at each corner. Corners are {p, uv}, p in millimetres.
function soup() {
  const positions = [];
  const uvs = [];
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const tri = (a, b, c) => {
    if (ab.subVectors(b.p, a.p).cross(ac.subVectors(c.p, a.p)).lengthSq() < 1e-4) return;
    for (const { p, uv } of [a, b, c]) {
      positions.push(p.x, p.y, p.z);
      uvs.push(...uv);
    }
  };
  const quad = (a, b, c, d) => {
    tri(a, b, c);
    tri(a, c, d);
  };
  // Creased while still in millimetres: toCreasedNormals joins corners that are
  // within a hundredth of a unit of each other.
  const done = (crease = 38) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return toCreasedNormals(geo, THREE.MathUtils.degToRad(crease)).scale(MM, MM, MM);
  };
  return { tri, quad, done };
}

// ---------------------------------------------------------------- the glass

// The glass's picture: the outside wall unrolled across the top, one row to the
// millimetre, and three patches under it for the base, the inside and the lip.
const GLASS_W = 256;
const GLASS_H = 160;
const WALL_ROWS = LIP - BASE;
const wallUv = (a, y) => [a / TAU, 1 - (LIP - y) / GLASS_H];
const patchUv = (x, y) => [x / GLASS_W, 1 - y / GLASS_H];
const BASE_PATCH = [24, 135]; // middle of a round patch 40 across
const DARK_UV = patchUv(72, 135);
const LIP_UV = patchUv(120, 135);

function glassGeometry() {
  const s = soup();
  const ring = (profile, uvOf) => {
    for (let i = 0; i < profile.length - 1; i++) {
      for (let j = 0; j < SEGMENTS; j++) {
        const corner = (k, jj) => {
          const [r, y] = profile[k];
          const a = (jj / SEGMENTS) * TAU;
          return { p: around(r, y, a), uv: uvOf(r, y, a) };
        };
        s.quad(corner(i, j), corner(i, j + 1), corner(i + 1, j + 1), corner(i + 1, j));
      }
    }
  };
  // The base, a little hollow.
  ring([[0, -55], [28, -55.5], [33, BASE]], (r, y, a) =>
    patchUv(BASE_PATCH[0] + Math.sin(a) * r * 0.55, BASE_PATCH[1] + Math.cos(a) * r * 0.55));
  // Up the outside: foot, wall, shoulder, the collar and the neck.
  ring([[33, BASE], [36.4, -55], [R, -50], [R, 26], [36, 32], [31.5, 37], [31, LIP - 3], [32.4, LIP - 2], [32.4, LIP]],
    (r, y, a) => wallUv(a, y));
  ring([[32.4, LIP], [28, LIP]], () => LIP_UV);
  // Down the inside, to be looked into when the lid is gone.
  ring([[28, LIP], [28, 37], [33.5, 26], [33.5, -50], [0, -51]], () => DARK_UV);

  // The thread: a ridge winding one and two thirds times round the neck.
  const STEPS = 32;
  const TURNS = 1.65;
  const thread = (i) => {
    const t = i / STEPS;
    const a = t * TURNS * TAU;
    const y = 39 + t * 7.5;
    const out = 30.9 + 2.5 * Math.min(1, Math.min(t, 1 - t) * 8); // fades in and out
    return [[30.8, y - 1.5], [out, y - 0.3], [out, y + 0.5], [30.8, y + 1.7]].map(([r, h]) => ({
      p: around(r, h, a),
      uv: wallUv(a % TAU, h),
    }));
  };
  for (let i = 0; i < STEPS; i++) {
    const a = thread(i);
    const b = thread(i + 1);
    // The step where the uv would wrap is drawn from the far edge of the picture.
    b.forEach((c, k) => {
      if (c.uv[0] < a[k].uv[0] - 0.5) c.uv = [c.uv[0] + 1, c.uv[1]];
    });
    for (let k = 0; k < 3; k++) s.quad(a[k], b[k], b[k + 1], a[k + 1]);
  }
  return s.done();
}

const GLASS_GEO = glassGeometry();

// ---------------------------------------------------------------- the label

// The label is described flat: `u` mm along it from its stuck end, `v` 0..1 up
// it. Up to where it has come away it lies on the jar; past that it stands off,
// and its end curls over.
const LABEL_R = 38.15;
const LABEL_LOW = -32;
const LABEL_HIGH = 21;
const LABEL_LONG = 178;
const PEEL_AT = 1.46; // bearing where the foot of the label leaves the glass
const STUCK = 128; // and how far along it that is
const LABEL_FROM = PEEL_AT - STUCK / LABEL_R;

function labelPoint(u, v, shape) {
  const { lean, follow, curl } = shape;
  const from = STUCK - lean * v; // the top has come away further than the foot
  const y = THREE.MathUtils.lerp(LABEL_LOW, LABEL_HIGH, v);
  if (u <= from) return around(LABEL_R, y, LABEL_FROM + u / LABEL_R);
  // Walk out along the freed part, turning as it goes.
  let a = LABEL_FROM + from / LABEL_R;
  const p = around(LABEL_R, y, a);
  let heading = a;
  const free = LABEL_LONG - from;
  const STEP = 1;
  for (let t = 0; t < u - from; t += STEP) {
    const d = Math.min(STEP, u - from - t);
    const tip = THREE.MathUtils.smoothstep(t, free - 18, free - 8);
    heading += d * THREE.MathUtils.lerp(follow / LABEL_R, -curl, tip);
    p.x += Math.cos(heading) * d;
    p.z -= Math.sin(heading) * d;
  }
  // It sags toward the foot of the jar as it comes loose.
  p.y -= ((u - from) / free) ** 2 * 3;
  return p;
}

const LABEL_W = 256;
const LABEL_H = 112;
const FACE_ROWS = 96; // the printed face; under it, the gummed back
const BACK_ROWS = LABEL_H - FACE_ROWS;

function labelGeometry(shape) {
  const s = soup();
  const columns = [];
  // On the jar's own corners while it is stuck down, closer where it is free.
  const step = (TAU / SEGMENTS) * LABEL_R;
  const first = Math.ceil(LABEL_FROM / (TAU / SEGMENTS)) * step - LABEL_FROM * LABEL_R;
  const loose = STUCK - shape.lean;
  columns.push(0);
  for (let u = first; u < loose - 3; u += step) columns.push(u);
  const n = 9;
  for (let i = 0; i <= n; i++) columns.push(loose + ((LABEL_LONG - loose) * i) / n);

  const ROWS = [0, 0.34, 0.68, 1];
  // How much of the height is left at each of the last columns: a corner torn off.
  const torn = (i, v) => {
    const fromEnd = columns.length - 1 - i;
    const keep = shape.tear[fromEnd] ?? 1;
    return v * keep;
  };
  const vertex = (i, row, back) => {
    const u = columns[i];
    const v = torn(i, ROWS[row]);
    const p = labelPoint(u, v, shape);
    if (back) {
      // A hair inside the face, so the two never fight.
      const r = Math.hypot(p.x, p.z);
      p.x *= 1 - 0.15 / r;
      p.z *= 1 - 0.15 / r;
    }
    const U = u / LABEL_LONG;
    const V = back ? ((v * 0.9 + 0.05) * BACK_ROWS) / LABEL_H : 1 - ((1 - v) * FACE_ROWS) / LABEL_H;
    return { p, uv: [U, V] };
  };
  for (let i = 0; i < columns.length - 1; i++) {
    for (let j = 0; j < ROWS.length - 1; j++) {
      for (const back of [false, true]) {
        const a = vertex(i, j, back);
        const b = vertex(i + 1, j, back);
        const c = vertex(i + 1, j + 1, back);
        const d = vertex(i, j + 1, back);
        if (back) s.quad(d, c, b, a);
        else s.quad(a, b, c, d);
      }
    }
  }
  return s.done(50);
}

const LABEL_GEOS = [
  { lean: 16, follow: 0.6, curl: 0.12, tear: [0.72, 0.8, 0.94] },
  { lean: 8, follow: 0.58, curl: 0.1, tear: [1, 1, 1] },
  { lean: 22, follow: 0.68, curl: 0.14, tear: [0.86, 0.68, 0.74, 0.92] },
].map(labelGeometry);

// ---------------------------------------------------------------- the lid

const LID_TALL = 13;
const LID_SEGMENTS = 24;
// The lid's picture: the top seen from above, the side unrolled under it, and a
// patch of the bare gold inside.
const LID_W = 256;
const LID_H = 160;
const TOP_ROWS = 128;
const SIDE_ROWS = LID_H - TOP_ROWS;
const GOLD_UV = [192 / LID_W, 1 - 64 / LID_H];

// Built with its open edge at y = 0.
function lidGeometry() {
  const s = soup();
  const topUv = (r, y, a) => [(64 + Math.sin(a) * r * 1.75) / LID_W, 1 - (64 + Math.cos(a) * r * 1.75) / LID_H];
  const sideUv = (r, y, a) => [a / TAU, (SIDE_ROWS * (y / LID_TALL)) / LID_H];
  const ring = (profile, uvOf) => {
    for (let i = 0; i < profile.length - 1; i++) {
      for (let j = 0; j < LID_SEGMENTS; j++) {
        const corner = (k, jj) => {
          const [r, y] = profile[k];
          const a = (jj / LID_SEGMENTS) * TAU;
          return { p: around(r, y, a), uv: uvOf(r, y, a) };
        };
        s.quad(corner(i, j), corner(i, j + 1), corner(i + 1, j + 1), corner(i + 1, j));
      }
    }
  };
  // The rolled edge, the side and the shoulder.
  ring([[34.1, 0], [35.9, 0.3], [35.9, 2.4], [34.9, 3.2], [34.9, LID_TALL - 2], [33.2, LID_TALL]], sideUv);
  // The top, with its button.
  ring([[33.2, LID_TALL], [27, LID_TALL], [25.5, LID_TALL - 1], [0, LID_TALL - 0.6]], topUv);
  // Inside.
  ring([[0, LID_TALL - 2], [34.1, LID_TALL - 2], [34.1, 0]], () => GOLD_UV);
  return s.done();
}

const LID_GEO = lidGeometry();

// ---------------------------------------------------------------- print

const CREAM = '#e8dfc6';
const INK = '#34302b';
const LEAF = '#5d7443';

function oval(ctx, x, y, rx, ry, fill, turn = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
  ctx.fill();
}

function leaf(ctx, x, y, long, turn) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.fillStyle = LEAF;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(long * 0.5, -long * 0.5, long, 0);
  ctx.quadraticCurveTo(long * 0.5, long * 0.5, 0, 0);
  ctx.fill();
  ctx.strokeStyle = '#9aab72';
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.moveTo(1, 0);
  ctx.lineTo(long * 0.8, 0);
  ctx.stroke();
  ctx.restore();
}

// The fruit pictures, each about 26 mm across, drawn about (0, 0).
const FRUIT = {
  strawberry(ctx) {
    for (const [x, y, size, turn] of [[5, -1, 0.8, 0.35], [-4, 1, 1, -0.2]]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn);
      ctx.scale(size, size);
      ctx.fillStyle = '#b03a38';
      ctx.beginPath();
      ctx.moveTo(0, 11);
      ctx.bezierCurveTo(-7, 8, -12, -1, -9, -6);
      ctx.bezierCurveTo(-6, -10, -2, -8, 0, -7);
      ctx.bezierCurveTo(2, -8, 6, -10, 9, -6);
      ctx.bezierCurveTo(12, -1, 7, 8, 0, 11);
      ctx.fill();
      for (const [sx, sy] of [[-5, 0], [0, -2], [5, -1], [-2, 3], [3, 3], [0, 7]]) oval(ctx, sx, sy, 0.6, 0.9, '#ead28c');
      for (const a of [-2.8, -2.1, -1.55, -1, -0.3]) leaf(ctx, 0, -7, 6, a);
      ctx.restore();
    }
  },
  apricot(ctx) {
    leaf(ctx, 0, -8, 13, -0.4);
    oval(ctx, -4, 0, 8.5, 9, '#d58a35');
    oval(ctx, -6, -2, 5, 6, '#e0a24a', 0.3);
    oval(ctx, 6, 3, 7, 7.6, '#bd6c2c', 0.15);
    oval(ctx, 6, 3, 5.8, 6.4, '#e7b45a', 0.15);
    oval(ctx, 6, 3.5, 2.4, 3.2, '#8c4f2a', 0.15);
  },
  blackcurrant(ctx) {
    leaf(ctx, -1, -7, 13, -0.5);
    leaf(ctx, -1, -7, 11, -2.6);
    for (const [x, y, r] of [[-6, 0, 4.8], [3, -2, 5], [-1, 6, 4.6], [7, 5, 4.2]]) {
      oval(ctx, x, y, r, r, '#3a2744');
      oval(ctx, x - r * 0.3, y - r * 0.3, r * 0.3, r * 0.25, '#75608a');
      oval(ctx, x + r * 0.25, y + r * 0.3, r * 0.18, r * 0.18, '#1f1526');
    }
  },
  raspberry(ctx) {
    leaf(ctx, 0, -8, 13, -0.6);
    leaf(ctx, 0, -8, 12, -2.5);
    for (const [x, y] of [[-5, 0], [5, 3]]) {
      for (const [dx, dy] of [[-3, -3], [1, -4], [-4, 1], [0, 0], [4, -1], [-2, 4], [2, 3], [0, 7]]) {
        oval(ctx, x + dx, y + dy, 2.6, 2.6, '#a82f4c');
        oval(ctx, x + dx - 0.8, y + dy - 0.8, 0.8, 0.8, '#cf6a80');
      }
    }
  },
};

const FLAVOURS = [
  { fruit: 'strawberry', name: 'STRAWBERRY', main: '#a6423d', jam: '#8c2a30', thick: '#68181f' },
  { fruit: 'apricot', name: 'APRICOT', main: '#bd7a30', jam: '#bf7523', thick: '#985311' },
  { fruit: 'blackcurrant', name: 'BLACKCURRANT', main: '#5a4268', jam: '#4b2142', thick: '#32112e' },
  { fruit: 'raspberry', name: 'RASPBERRY', main: '#8f3a55', jam: '#98274a', thick: '#6e1432' },
];

const GLASS = '#a8bdb2';

function glassTexture({ jam, thick }) {
  const map = canvasTexture(GLASS_W, GLASS_H, (ctx, w) => {
    ctx.fillStyle = GLASS;
    ctx.fillRect(0, 0, w, GLASS_H);
    const row = (y) => LIP - y;
    // Fills from a wavy line down to `foot`, joining up round the back.
    const wave = (y, swing, foot, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(0, row(foot));
      for (let x = 0; x <= w; x += 2) {
        const a = (x / w) * TAU;
        ctx.lineTo(x, row(y + swing * (Math.sin(a * 3 + 1) * 0.6 + Math.sin(a * 7 + 2) * 0.4)));
      }
      ctx.lineTo(w, row(foot));
      ctx.fill();
    };
    // What is left in the bottom, thicker at the very foot.
    wave(-39, 5, BASE, jam);
    wave(-51, 2, BASE, thick);
    // Smears left up the side by the spoon, where the label has come away.
    const smear = (bearing, wide, top) => {
      const x = (bearing / TAU) * w;
      ctx.fillStyle = jam;
      ctx.beginPath();
      ctx.moveTo(x - wide, row(-40));
      ctx.bezierCurveTo(x - wide * 0.3, row(-30), x - wide * 0.7, row(top - 6), x - wide * 0.1, row(top));
      ctx.bezierCurveTo(x + wide * 0.7, row(top + 2), x + wide * 0.1, row(-26), x + wide, row(-40));
      ctx.fill();
    };
    smear(2.35, 15, 14);
    smear(3.1, 9, -10);
    // A line of it left round the shoulder.
    ctx.fillStyle = jam;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 4) ctx.lineTo(x, row(28.5 + Math.sin((x / w) * TAU * 5) * 1.2));
    for (let x = w; x >= 0; x -= 4) {
      const a = (x / w) * TAU;
      ctx.lineTo(x, row(24.5 + Math.sin(a * 3 + 2) * 2.4));
    }
    ctx.fill();
    // The base: a crescent of it pooled to one side.
    oval(ctx, BASE_PATCH[0], BASE_PATCH[1], 23, 23, jam);
    oval(ctx, BASE_PATCH[0] + 5, BASE_PATCH[1] - 4, 15, 14, GLASS, -0.6);
    oval(ctx, BASE_PATCH[0] - 9, BASE_PATCH[1] + 8, 8, 6, thick, 0.7);
    // Dark inside, and the pale lip.
    ctx.fillStyle = '#222b27';
    ctx.fillRect(52, WALL_ROWS + 1, 40, GLASS_H - WALL_ROWS - 1);
    ctx.fillStyle = '#c3d3ca';
    ctx.fillRect(100, WALL_ROWS + 1, 40, GLASS_H - WALL_ROWS - 1);
  });
  map.wrapS = THREE.RepeatWrapping;
  return map;
}

function labelTexture({ fruit, name, main }) {
  return canvasTexture(LABEL_W, LABEL_H, (ctx, w, h) => {
    // The back: plain paper with the lines of gum it was stuck with.
    ctx.fillStyle = '#d9ceb0';
    ctx.fillRect(0, FACE_ROWS, w, h - FACE_ROWS);
    ctx.fillStyle = '#c7b186';
    for (let x = 3; x < w; x += 7) ctx.fillRect(x, FACE_ROWS + 2, 2.5, BACK_ROWS - 4);

    ctx.fillStyle = CREAM;
    ctx.fillRect(0, 0, w, FACE_ROWS);
    ctx.save();
    ctx.scale(w / LABEL_LONG, FACE_ROWS / (LABEL_HIGH - LABEL_LOW)); // millimetres on the label from here
    const tall = LABEL_HIGH - LABEL_LOW;
    ctx.textAlign = 'center';
    const text = (words, x, y, font, fill, max) => {
      ctx.font = font;
      ctx.fillStyle = fill;
      ctx.fillText(words, x, y, max);
    };
    ctx.fillStyle = main;
    ctx.fillRect(0, 0, LABEL_LONG, 4);
    ctx.fillRect(0, tall - 12, LABEL_LONG, 12);
    ctx.fillStyle = '#b59a56';
    ctx.fillRect(0, 5, LABEL_LONG, 0.8);
    ctx.fillRect(0, tall - 14, LABEL_LONG, 0.8);

    // The front: brand on a plate, the fruit, and which jam it is.
    const front = 86;
    oval(ctx, front, 23, 30, 22, main);
    oval(ctx, front, 23, 28, 20.2, CREAM);
    ctx.save();
    ctx.translate(front, 27);
    ctx.scale(0.85, 0.85);
    FRUIT[fruit](ctx);
    ctx.restore();
    ctx.fillStyle = INK;
    ctx.fillRect(front - 28, 6.5, 56, 10.5);
    text("BRAMBLE'S", front, 14.8, 'bold 9px serif', CREAM, 52);
    text(name, front, tall - 3.2, 'bold 8.5px sans-serif', CREAM, 58);
    // Either side of it.
    for (const x of [front - 42, front + 42]) {
      text('home', x, 17, 'italic bold 7px serif', INK, 22);
      text('made', x, 24, 'italic bold 7px serif', INK, 22);
      text('JAM', x, 35, 'bold 11px serif', main, 22);
      leaf(ctx, x - 8, 9.5, 8, -0.2);
      leaf(ctx, x + 8, 9.5, 8, Math.PI + 0.2);
    }
    // The back of the jar: what is in it, and the bar code.
    text('INGREDIENTS', 19, 12, 'bold 4px sans-serif', INK, 30);
    ctx.fillStyle = INK;
    for (let k = 0; k < 6; k++) ctx.fillRect(5, 15 + k * 3.2, k % 3 === 2 ? 20 : 28, 0.8);
    ctx.fillStyle = '#f3eee0';
    ctx.fillRect(8, 33.5, 22, 11);
    ctx.fillStyle = INK;
    for (let k = 0, x = 10; x < 28; k++) {
      const bar = [0.5, 1.2, 0.5, 0.8][k % 4];
      ctx.fillRect(x, 35, bar, 8);
      x += bar + [0.7, 0.5, 1][k % 3];
    }
    text('340 g e', 19, tall - 3.8, 'bold 6px sans-serif', CREAM, 30);
    // The end that has come away.
    text('SET BY HAND', 157, 20, 'bold 5px sans-serif', INK, 34);
    text('in small batches', 157, 28, 'italic 4.6px serif', INK, 34);
    oval(ctx, 157, tall - 6, 4, 4, CREAM);
    ctx.restore();
  });
}

function lidTexture(colour) {
  return canvasTexture(LID_W, LID_H, (ctx, w, h) => {
    const WHITE = '#e6e0d2';
    ctx.fillStyle = WHITE;
    ctx.fillRect(0, 0, w, h);
    // Gingham: bands both ways, solid where they cross.
    const check = (x0, y0, wide, tall, cell) => {
      ctx.fillStyle = colour;
      ctx.globalAlpha = 0.55;
      for (let x = x0; x < x0 + wide; x += cell * 2) ctx.fillRect(x, y0, cell, tall);
      for (let y = y0; y < y0 + tall; y += cell * 2) ctx.fillRect(x0, y, wide, Math.min(cell, y0 + tall - y));
      ctx.globalAlpha = 1;
      for (let x = x0; x < x0 + wide; x += cell * 2) {
        for (let y = y0; y < y0 + tall; y += cell * 2) ctx.fillRect(x, y, cell, Math.min(cell, y0 + tall - y));
      }
    };
    check(0, 0, TOP_ROWS, TOP_ROWS, 128 / 9);
    check(0, TOP_ROWS, w, SIDE_ROWS, w / 24);
    // The grip ridges pressed into the side.
    ctx.fillStyle = 'rgba(40, 30, 22, 0.22)';
    for (let x = 2; x < w; x += 5) ctx.fillRect(x, TOP_ROWS + 4, 1.2, SIDE_ROWS - 10);
    // Bare gold lacquer inside.
    ctx.fillStyle = '#b79c5c';
    ctx.fillRect(160, 32, 64, 64);
  });
}

const SKINS = FLAVOURS.map((flavour) => ({
  glass: kind('glass', { map: glassTexture(flavour), roughness: 0.1, metalness: 0.1 }),
  label: kind('paper', { map: labelTexture(flavour), roughness: 0.82 }),
}));

const LIDS = ['#a83a36', '#41648c', '#587a48'].map((colour) => {
  const map = lidTexture(colour);
  map.wrapS = THREE.RepeatWrapping;
  return kind('paintedSteel', { map, roughness: 0.38, metalness: 0.25 });
});

export default function makeJamJar() {
  const skin = pick(SKINS);
  const jar = group(new THREE.Mesh(GLASS_GEO, skin.glass), new THREE.Mesh(pick(LABEL_GEOS), skin.label));
  if (Math.random() < 0.68) {
    // Cross-threaded: down on one side, standing off the neck on the other.
    const lid = new THREE.Mesh(LID_GEO, pick(LIDS));
    const tilt = rand(0.15, 0.18);
    lid.rotation.order = 'ZYX';
    lid.rotation.set(rand(-0.04, 0.04), rand(0, TAU), tilt);
    // High enough that the lip does not come through the top on the low side.
    lid.position.y = (LIP + 33 * Math.tan(tilt) + 0.8 - (LID_TALL - 2) / Math.cos(tilt)) * MM;
    jar.add(lid);
  }
  jar.rotation.y = rand(-0.12, 0.12); // rolled a little either way
  return { obj: group(jar), groundY: R * MM, lie: meta.lie };
}
