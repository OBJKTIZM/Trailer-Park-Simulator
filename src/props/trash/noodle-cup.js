import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';
import { group } from '../common.js';

// An instant noodle cup, eaten: polystyrene cup, paper-foil lid peeled back, a
// few curls of dried noodle stuck inside. Built standing up, mouth at +y; lying
// as the scene lays it, +x is up. Clean print only: the peeled lid, the bite out
// of the rim and the squeeze are what was done to it, the shared weathering layer
// does the rest.
//
// Everything is drawn in millimetres and scaled to metres at the end, so that
// toCreasedNormals (which groups points to 0.01 of a unit) sees the small rim.

export const meta = {
  name: 'noodle cup',
  ready: true,
  size: [0.144, 0.095, 0.108],
  lie: 'side',
  notes: 'Polystyrene cup, lid peeled and stood up, laid back or folded over the side; one copy squeezed oval, some with a bite broken out of the rim. Dried noodles inside. Three draws: plastic, foil, food.',
};

const SEGMENTS = 16;
const MM = 0.001;

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

// ---------------------------------------------------------------- the cup

const RIM_TOP = 52.5;
const BASE = -52.5;
const FLOOR = -44; // inside

// Up the outside from the middle of the base, over the rolled rim and down the
// inside, as [radius, height] in mm.
const PROFILE = [
  [0, -51.6], [32.6, BASE], // the base, barely hollow
  [33.6, -47], [38.3, -5], [44, 45.5], // printed side
  [47, 47], [48.2, 50], [47, RIM_TOP], [44, 52], // the rolled rim
  [42, 44], [31.8, FLOOR], [0, FLOOR], // inside
];
const PRINT_FROM = 2; // profile points 2..4 carry the print
const PRINT_TO = 4;
const PRINT_LOW = PROFILE[PRINT_FROM][1];
const PRINT_HIGH = PROFILE[PRINT_TO][1];

// Outside and inside wall radius at a height near the top.
const outerAt = (y) => 38.3 + ((y + 5) / 50.5) * (44 - 38.3);
const innerAt = (y) => 31.8 + ((y - FLOOR) / (44 - FLOOR)) * (42 - 31.8);
// Where each top point goes when the rim is broken off below it: from the
// outside wall (0) across the break to the inside wall (1).
const ACROSS = { 4: 0, 5: 0.1, 6: 0.32, 7: 0.6, 8: 0.86, 9: 1 };

// The texture: print above, bare white polystyrene in the bottom strip.
const SHEET = 256;
const PRINT_ROWS = 232;
const WHITE_V = 0.04;
const printV = (y) => (SHEET - PRINT_ROWS) / SHEET + ((y - PRINT_LOW) / (PRINT_HIGH - PRINT_LOW)) * (PRINT_ROWS / SHEET);

// Squeezed oval: the rim gives most, the base hardly at all. Points above the
// rim (the lid) move as the rim does.
function squeeze(p, k) {
  if (!k) return p;
  const f = THREE.MathUtils.clamp((Math.min(p.y, RIM_TOP) - BASE) / (RIM_TOP - BASE), 0, 1) ** 1.3;
  p.x *= 1 - k * f;
  p.z *= 1 + 0.62 * k * f;
  return p;
}

// Triangle soup with a uv at each corner, corners {p, uv}, in mm.
function soup() {
  const positions = [];
  const uvs = [];
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const tri = (a, b, c) => {
    if (ab.subVectors(b.p, a.p).cross(ac.subVectors(c.p, a.p)).lengthSq() < 1e-4) return;
    for (const { p, uv } of [a, b, c]) {
      positions.push(p.x, p.y, p.z);
      uvs.push(...(uv ?? [0, 0]));
    }
  };
  const quad = (a, b, c, d) => {
    tri(a, b, c);
    tri(a, c, d);
  };
  const done = (crease = 34) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return toCreasedNormals(geo, THREE.MathUtils.degToRad(crease)).scale(MM, MM, MM);
  };
  return { tri, quad, done };
}

const bearing = (j) => (j / SEGMENTS) * TAU;

function cupGeometry({ k, bite }) {
  // How far down the rim is broken at each corner round.
  const broken = new Array(SEGMENTS + 1).fill(0);
  if (bite) {
    const j0 = Math.round((bite.at / TAU) * SEGMENTS);
    bite.depths.forEach((d, i) => {
      const j = (((j0 + i) % SEGMENTS) + SEGMENTS) % SEGMENTS;
      broken[j] = d;
      if (j === 0) broken[SEGMENTS] = d;
    });
  }
  const s = soup();
  const corner = (i, j) => {
    let [r, y] = PROFILE[i];
    const cut = RIM_TOP - broken[j];
    if (broken[j] && i in ACROSS && y > cut) {
      r = THREE.MathUtils.lerp(outerAt(cut), innerAt(cut), ACROSS[i]);
      y = cut;
    }
    const a = bearing(j);
    const p = squeeze(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r), k);
    return { p, y };
  };
  for (let i = 0; i < PROFILE.length - 1; i++) {
    const printed = i >= PRINT_FROM && i < PRINT_TO;
    for (let j = 0; j < SEGMENTS; j++) {
      const c = [corner(i, j), corner(i, j + 1), corner(i + 1, j + 1), corner(i + 1, j)];
      const us = [j, j + 1, j + 1, j].map((jj) => jj / SEGMENTS);
      const [a, b, cc, d] = c.map(({ p, y }, n) => ({ p, uv: [us[n], printed ? printV(y) : WHITE_V] }));
      s.quad(a, b, cc, d);
    }
  }
  return s.done();
}

// ---------------------------------------------------------------- the lid

// The lid is described flat: u runs toward the tab (the peeled side), w across.
// Past the fold line u = `from` it follows a path in the (u, up) plane: a list
// of arcs ({ r, turn }, turning anticlockwise seen with u to the right) and
// straights ({ len }, or { toRim } to run until it is over the rim, for a flap
// laid right back and bent down over the far side).
const LID_R = 48.6;
const LID_Y = RIM_TOP + 0.4;
const TAB = 57;
const LS = 58; // half the printed square of the lid's texture, mm
const COLUMNS = [-47, -32, -16, -6, 6, 16, 32, 47];
const RIM_OUT = 48.4;

const halfLength = (w) => (Math.abs(w) <= 6 ? TAB : Math.sqrt(Math.max(0, LID_R * LID_R - w * w)));

// Lengths of each step of the path at this w.
function steps(path, from, w) {
  let u = from;
  let heading = 0;
  return path.map((step) => {
    if (step.r) {
      const len = step.r * Math.abs(step.turn);
      const sign = Math.sign(step.turn);
      const cu = u - sign * step.r * Math.sin(heading);
      heading += step.turn;
      u = cu + sign * step.r * Math.sin(heading);
      return len;
    }
    let len = step.len ?? Infinity;
    if (step.toRim) {
      const rim = Math.sqrt(Math.max(0, RIM_OUT * RIM_OUT - w * w));
      len = Math.max(0, (u + rim) / Math.max(0.2, -Math.cos(heading)));
    }
    if (Number.isFinite(len)) u += Math.cos(heading) * len;
    return len;
  });
}

function lidPoint(u, w, shape) {
  const { from, path, open, k, ripple, ear, phase } = shape;
  let pu = u;
  let py = LID_Y;
  let s = u - from;
  if (s > 0) {
    const lens = steps(path, from, w);
    pu = from;
    let heading = 0;
    const walked = s;
    for (let n = 0; n < path.length && s > 0; n++) {
      const step = path[n];
      const go = Math.min(s, lens[n]);
      if (step.r) {
        const sign = Math.sign(step.turn);
        const cu = pu - sign * step.r * Math.sin(heading);
        const cy = py + sign * step.r * Math.cos(heading);
        heading += sign * (go / step.r);
        pu = cu + sign * step.r * Math.sin(heading);
        py = cy - sign * step.r * Math.cos(heading);
      } else {
        pu += Math.cos(heading) * go;
        py += Math.sin(heading) * go;
      }
      s -= go;
    }
    // Crinkled where it was pulled, and a corner caught and bent.
    const far = walked / 50;
    const lift = Math.sin(w * 0.33 + phase) * ripple * far + Math.max(0, Math.abs(w) / LID_R - 0.35) * ear * far * far;
    pu += -Math.sin(heading) * lift;
    py += Math.cos(heading) * lift;
  }
  const p = new THREE.Vector3(
    Math.sin(open) * pu + Math.cos(open) * w,
    py,
    Math.cos(open) * pu - Math.sin(open) * w,
  );
  return squeeze(p, k);
}


function lidGeometry(shape) {
  const s = soup();
  const { from, path } = shape;
  // Stations down each column: sealed part, then the ends of each step of the path.
  const stationsAt = (w) => {
    const half = halfLength(w);
    const lens = steps(path, from, w);
    const list = [-half];
    let at = from;
    list.push(at);
    path.forEach((step, n) => {
      if (!Number.isFinite(lens[n])) return;
      if (step.r) list.push(at + lens[n] / 2);
      at += lens[n];
      list.push(at);
    });
    list.push(half);
    return list;
  };
  const rows = Math.max(...COLUMNS.map((w) => stationsAt(w).length));
  const column = (w) => {
    const half = halfLength(w);
    const list = stationsAt(w);
    while (list.length < rows) list.splice(list.length - 1, 0, half);
    return list.map((u) => THREE.MathUtils.clamp(u, -half, half));
  };
  const grid = COLUMNS.map((w) => column(w).map((u) => ({ u, w, p: lidPoint(u, w, shape) })));
  // Printed face on the left half of the texture, bare foil on the right.
  const v = (u) => 0.5 + u / (2 * LS);
  const printed = ({ u, w, p }) => ({ p, uv: [0.25 - w / (4 * LS), v(u)] });
  const silver = ({ u, w, p }) => ({ p, uv: [0.75 + w / (4 * LS), v(u)] });
  for (let c = 0; c < COLUMNS.length - 1; c++) {
    for (let r = 0; r < rows - 1; r++) {
      const a = grid[c][r];
      const b = grid[c][r + 1];
      const cc = grid[c + 1][r + 1];
      const d = grid[c + 1][r];
      s.quad(printed(a), printed(b), printed(cc), printed(d));
      s.quad(silver(a), silver(d), silver(cc), silver(b));
    }
  }
  return s.done(40);
}

// ---------------------------------------------------------------- dried noodles

// A crimped noodle: a flat ribbon zigzagging along a path that lies on a
// surface. `points` are on the path, `normals` the surface's normal there.
const NOODLE_WIDE = 3;
const CRIMP = 1.5;

function ribbon(s, points, normals) {
  const edges = points.map((p, i) => {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const t = next.clone().sub(prev).normalize();
    const side = new THREE.Vector3().crossVectors(normals[i], t).normalize();
    const mid = p.clone().addScaledVector(side, i % 2 ? CRIMP : -CRIMP).addScaledVector(normals[i], i % 2 ? 0.5 : 0);
    return [mid.clone().addScaledVector(side, -NOODLE_WIDE / 2), mid.clone().addScaledVector(side, NOODLE_WIDE / 2)];
  });
  for (let i = 0; i < edges.length - 1; i++) {
    const [a, b] = edges[i];
    const [c, d] = edges[i + 1];
    s.quad({ p: a }, { p: c }, { p: d }, { p: b });
  }
}

const STEP = 3.4; // mm between the turns of the crimp

function noodleGeometry(shape) {
  const { open, k, curls } = shape;
  const s = soup();
  // Local (u, w) about the cup's axis, u toward the open side, to world.
  const place = (u, y, w) =>
    squeeze(new THREE.Vector3(Math.sin(open) * u + Math.cos(open) * w, y, Math.cos(open) * u - Math.sin(open) * w), k);
  for (const curl of curls) {
    const points = [];
    const normals = [];
    if (curl.floor) {
      // Lying on the floor of the cup: an arc about (cu, cw).
      const [cu, cw, rr, a0, a1] = curl.floor;
      const n = Math.max(3, Math.round((Math.abs(a1 - a0) * rr) / STEP));
      for (let i = 0; i <= n; i++) {
        const a = a0 + ((a1 - a0) * i) / n;
        // Coiled: it rises and falls over the others, leaning out as it goes.
        const t = i / n;
        const rise = (curl.rise ?? 0) * Math.abs(Math.sin(t * Math.PI * (curl.humps ?? 1)));
        const lean = (curl.lean ?? 0.5) * Math.sin(t * Math.PI * 2 + cu);
        points.push(place(cu + Math.cos(a) * rr, FLOOR + 1.2 + rise, cw + Math.sin(a) * rr));
        const out = place(Math.cos(a), 0, Math.sin(a)).setY(0).normalize();
        normals.push(new THREE.Vector3(0, Math.cos(lean), 0).addScaledVector(out, Math.sin(lean)));
      }
    } else {
      // Stuck to the inside wall, from (bearing, height) to (bearing, height),
      // bowing to one side.
      const [b0, y0, b1, y1, bow] = curl.wall;
      const len = Math.hypot((b1 - b0) * 38, y1 - y0);
      const n = Math.max(3, Math.round(len / STEP));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const b = open + b0 + (b1 - b0) * t + Math.sin(t * Math.PI) * bow;
        const y = y0 + (y1 - y0) * t;
        const r = innerAt(y) - 1;
        points.push(squeeze(new THREE.Vector3(Math.sin(b) * r, y, Math.cos(b) * r), k));
        normals.push(new THREE.Vector3(-Math.sin(b), 0.1, -Math.cos(b)).normalize());
      }
    }
    ribbon(s, points, normals);
  }
  return s.done(80);
}

// ---------------------------------------------------------------- prepared shapes

const deg = THREE.MathUtils.degToRad;
const FLOOR_CURLS = [
  { floor: [6, -5, 15, deg(-30), deg(210)], rise: 3, humps: 2, lean: 0.7 },
  { floor: [-7, 7, 12, deg(130), deg(400)], rise: 5, humps: 2, lean: -0.8 },
  { floor: [-4, -10, 8, deg(40), deg(290)], rise: 8, humps: 1, lean: -0.6 },
  { floor: [2, 3, 17, deg(150), deg(300)], rise: 9, humps: 1, lean: 1 },
];
const SHAPES = [
  {
    // Lid stood up.
    open: deg(10), from: 3, k: 0.08, bite: { at: deg(40), depths: [9, 14] }, ripple: 0.6, ear: 4, phase: 0.4,
    path: [{ r: 1.8, turn: deg(96) }, { len: 14 }, { r: 40, turn: deg(-22) }, { len: Infinity }],
    curls: [...FLOOR_CURLS, { wall: [deg(30), -30, deg(80), 30, 0.25] }],
  },
  {
    // Lid laid back, its end sprung up; a bite out of the rim, uppermost.
    open: deg(90), from: -7, k: 0, bite: { at: deg(56), depths: [12, 21, 15] }, ripple: 0.8, ear: -4, phase: 2.1,
    path: [{ r: 1.8, turn: deg(150) }, { len: 16 }, { r: 22, turn: deg(-40) }, { len: Infinity }],
    curls: [...FLOOR_CURLS, { wall: [deg(-120), -36, deg(-150), 38, -0.3] }],
  },
  {
    // Lid folded right back and bent down over the far side, which is
    // uppermost; a split down the side.
    open: deg(-90), from: -22, k: 0, bite: { at: deg(22), depths: [26] }, ripple: 0.5, ear: 3, phase: 3.7,
    path: [{ r: 1.8, turn: deg(171) }, { toRim: true }, { r: 5, turn: deg(72) }, { len: Infinity }],
    curls: [...FLOOR_CURLS, { wall: [deg(-20), -32, deg(25), 36, 0.2] }],
  },
  {
    // Squeezed oval and lying flatter for it, lid half up, rim bitten.
    open: deg(0), from: 0, k: 0.26, bite: { at: deg(30), depths: [10, 18, 12] }, ripple: 0.7, ear: 5, phase: 5.2,
    path: [{ r: 1.8, turn: deg(118) }, { len: 20 }, { r: 35, turn: deg(-15) }, { len: Infinity }],
    curls: [...FLOOR_CURLS, { wall: [deg(-35), -34, deg(-10), 34, 0.3] }],
  },
].map((shape) => {
  const cup = cupGeometry(shape);
  const lid = lidGeometry(shape);
  const noodles = noodleGeometry(shape);
  // It rests on its lowest side (-x once the scene lays it down).
  const low = Math.min(...[cup, lid, noodles].map((g) => (g.computeBoundingBox(), g.boundingBox.min.x)));
  return { cup, lid, noodles, groundY: -low };
});

// ---------------------------------------------------------------- print

const ROUND = 244; // mm about the middle of the printed wall
const TALL = PRINT_HIGH - PRINT_LOW; // mm of printed wall
const WHITE = '#ebe7dc';
const IVORY = '#ece5d2';
const BRAND = '#b3392f';
const INK = '#2f2d2b';
const NAVY = '#33496f';
const NOODLE = '#e0bf6a';

const FLAVOURS = [
  { name: 'CHICKEN', main: '#cf8d36', deep: '#8f5a24', broth: '#d9a85a', bits: '#c99a63' },
  { name: 'BEEF', main: '#a3412f', deep: '#6e2a20', broth: '#9a5a36', bits: '#6d3b28' },
  { name: 'SHRIMP', main: '#cf6d55', deep: '#8e3e33', broth: '#d48a5c', bits: '#e08a72' },
];

function oval(ctx, x, y, rx, ry, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

// A steaming bowl of noodles, about 44 mm across, rim at (0, 0).
function bowl(ctx, flavour) {
  ctx.lineCap = 'round';
  // Steam.
  ctx.strokeStyle = '#aaa59a';
  ctx.lineWidth = 1.3;
  for (const x of [-9, 0, 9]) {
    ctx.beginPath();
    for (let t = 0; t <= 1.001; t += 0.1) ctx.lineTo(x + Math.sin(t * 7 + x) * 2, -3 - t * 12);
    ctx.stroke();
  }
  // Broth and noodles.
  oval(ctx, 0, 0, 22, 4.6, flavour.broth);
  ctx.strokeStyle = NOODLE;
  ctx.lineWidth = 0.9;
  for (const [y, from, to] of [[-1.8, -14, 10], [0, -18, 17], [1.8, -12, 14]]) {
    ctx.beginPath();
    for (let x = from; x <= to; x += 1) ctx.lineTo(x, y + Math.sin(x * 1.6) * 0.8);
    ctx.stroke();
  }
  // What is on top.
  if (flavour.name === 'SHRIMP') {
    ctx.strokeStyle = flavour.bits;
    ctx.lineWidth = 2.2;
    for (const [x, y] of [[-8, -0.5], [7, 0.5]]) {
      ctx.beginPath();
      ctx.arc(x, y, 3.4, Math.PI * 0.9, Math.PI * 2.3);
      ctx.stroke();
    }
  } else {
    for (const [x, y] of [[-10, -0.6], [-4, 1], [8, -0.8], [12, 1.2]]) {
      ctx.fillStyle = flavour.bits;
      ctx.beginPath();
      ctx.ellipse(x, y, flavour.name === 'BEEF' ? 4 : 2.6, 1.6, 0.3, 0, TAU);
      ctx.fill();
    }
  }
  oval(ctx, 1, -1.2, 4, 2.2, '#f1ece0'); // half an egg
  oval(ctx, 1.4, -1.2, 2, 1.3, '#e2a83c');
  for (const [x, y] of [[-14, 0.6], [-1, 2.3], [15, -0.8], [5, 2.6]]) {
    oval(ctx, x, y, 1.3, 0.8, '#6f8f45');
  }
  // The bowl itself.
  ctx.fillStyle = NAVY;
  ctx.beginPath();
  ctx.moveTo(-22, 0.5);
  ctx.bezierCurveTo(-21, 12, 21, 12, 22, 0.5);
  ctx.ellipse(0, 0.5, 22, 4.6, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#c9b682';
  ctx.beginPath();
  ctx.moveTo(-20.5, 4.5);
  ctx.bezierCurveTo(-10, 8.5, 10, 8.5, 20.5, 4.5);
  ctx.lineTo(19.5, 6.2);
  ctx.bezierCurveTo(10, 10, -10, 10, -19.5, 6.2);
  ctx.fill();
  ctx.fillStyle = NAVY;
  ctx.fillRect(-7, 10.5, 14, 2.2);
}

function sideTexture(flavour) {
  const map = canvasTexture(SHEET, SHEET, (ctx, w) => {
    ctx.fillStyle = WHITE;
    ctx.fillRect(0, 0, w, SHEET);
    ctx.save();
    ctx.scale(w / ROUND, PRINT_ROWS / TALL); // from here on, millimetres on the cup
    ctx.textAlign = 'center';
    const text = (words, x, y, font, fill, max) => {
      ctx.font = font;
      ctx.fillStyle = fill;
      ctx.fillText(words, x, y, max);
    };
    // A band under the rim, and the lower half in the flavour's colour, its top
    // edge a wave of broth.
    ctx.fillStyle = flavour.main;
    ctx.fillRect(0, 0, ROUND, 13);
    ctx.beginPath();
    ctx.moveTo(0, TALL);
    for (let x = 0; x <= ROUND; x += 2) ctx.lineTo(x, 55 + Math.sin((x / ROUND) * TAU * 6) * 1.6);
    ctx.lineTo(ROUND, TALL);
    ctx.fill();
    ctx.fillStyle = flavour.deep;
    ctx.fillRect(0, 13, ROUND, 1.3);
    ctx.fillRect(0, TALL - 7, ROUND, 7);
    for (let x = 30.5; x < ROUND; x += 61) text('INSTANT NOODLES', x, 9, 'bold 5px sans-serif', IVORY, 52);
    // The same front twice, so that one shows however it lies.
    for (const x of [61, 183]) {
      text('OODLE', x, 36, 'bold 20px sans-serif', BRAND, 76);
      text('NOODLE SOUP', x, 43.5, 'bold 4.6px sans-serif', INK, 50);
      ctx.save();
      ctx.translate(x, 59);
      bowl(ctx, flavour);
      ctx.restore();
      text(flavour.name, x, 81, 'bold 9px sans-serif', IVORY, 50);
      text('READY IN 3 MIN', x, TALL - 2, 'bold 4px sans-serif', IVORY, 44);
    }
    // Between the fronts: how to make it and a bar code, and the facts.
    const back = 122;
    roundRect(ctx, back - 19, 18, 38, 31, 2, IVORY);
    text('HOW TO PREPARE', back, 24, 'bold 3.8px sans-serif', flavour.deep, 34);
    ['1  PEEL LID HALFWAY', '2  ADD BOILING WATER', '    TO INSIDE LINE', '3  CLOSE, WAIT 3 MIN', '4  STIR AND ENJOY'].forEach((line, i) => {
      ctx.textAlign = 'left';
      text(line, back - 16, 30 + i * 4, 'bold 2.8px sans-serif', INK, 32);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2eee3';
    ctx.fillRect(back - 12, 60, 24, 17);
    ctx.fillStyle = INK;
    for (let k = 0, bx = back - 10; bx < back + 9.5; k++) {
      const bar = [0.5, 1.1, 0.5, 0.8][k % 4];
      ctx.fillRect(bx, 62, bar, 11);
      bx += bar + [0.6, 0.5, 0.9][k % 3];
    }
    text('0 77215 30418', back, 76, '2.6px sans-serif', INK, 22);
    // The facts panel sits across the seam, half at each end.
    for (const x of [0, ROUND]) {
      ctx.fillStyle = IVORY;
      ctx.fillRect(x - 16, 18, 32, 50);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.5;
      ctx.strokeRect(x - 15, 19, 30, 48);
      ctx.textAlign = 'left';
      text('Nutrition Facts', x - 13.5, 24.5, 'bold 3.6px sans-serif', INK, 27);
      ctx.fillStyle = INK;
      ctx.fillRect(x - 13.5, 26, 27, 1.2);
      for (let i = 0; i < 8; i++) {
        text(['Calories 290', 'Total Fat 12g', 'Sodium 1190mg', 'Total Carb 37g', 'Protein 6g', 'Iron 10%', 'Calcium 2%', 'Vitamin A 0%'][i], x - 13.5, 31 + i * 4.4, 'bold 2.6px sans-serif', INK, 26);
        ctx.fillRect(x - 13.5, 32.2 + i * 4.4, 27, 0.25);
      }
      ctx.textAlign = 'center';
      text('NET WT 2.25 OZ (64 g)', x, 79, 'bold 4px sans-serif', IVORY, 40);
      text('MADE IN USA', x, TALL - 2, 'bold 3.2px sans-serif', IVORY, 30);
    }
    ctx.restore();
  });
  map.wrapS = THREE.RepeatWrapping;
  return map;
}

// The lid's printed face on the left half, the tab toward the top; its bare
// foil underside on the right, with the ring where it was sealed to the rim.
function lidTexture(flavour) {
  return canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#c3c5c0';
    ctx.fillRect(128, 0, 128, 256);
    ctx.save();
    ctx.translate(192, 128);
    ctx.scale(64 / LS, 128 / LS);
    oval(ctx, 0, 0, RIM_OUT, RIM_OUT, '#b4b6b1');
    oval(ctx, 0, 0, RIM_OUT - 4.5, RIM_OUT - 4.5, '#c3c5c0');
    ctx.strokeStyle = '#d2d4cf';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(0, 0, RIM_OUT - 2.2, 0, TAU);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = IVORY;
    ctx.fillRect(0, 0, 128, 256);
    ctx.save();
    ctx.translate(64, 128);
    ctx.scale(64 / LS, 128 / LS); // millimetres; up the canvas is toward the tab
    ctx.textAlign = 'center';
    const text = (words, x, y, size, fill, max) => {
      ctx.font = `bold ${size}px sans-serif`;
      ctx.fillStyle = fill;
      ctx.fillText(words, x, y, max);
    };
    // The tab and a ring round the edge.
    ctx.fillStyle = flavour.main;
    ctx.fillRect(-10, -LS, 20, 14);
    oval(ctx, 0, 0, LID_R + 1, LID_R + 1, flavour.main);
    oval(ctx, 0, 0, LID_R - 6, LID_R - 6, IVORY);
    text('OPEN', 0, -49, 4, IVORY, 14);
    // Where to peel to.
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.8;
    ctx.setLineDash([2.4, 1.6]);
    ctx.beginPath();
    ctx.moveTo(-38, 0);
    ctx.lineTo(38, 0);
    ctx.stroke();
    ctx.setLineDash([]);
    text('PEEL TO HERE', 0, -3, 5, INK, 54);
    ctx.fillStyle = BRAND;
    ctx.beginPath();
    ctx.moveTo(-2, -34);
    ctx.lineTo(2, -34);
    ctx.lineTo(2, -16);
    ctx.lineTo(5.5, -16);
    ctx.lineTo(0, -9.5);
    ctx.lineTo(-5.5, -16);
    ctx.lineTo(-2, -16);
    ctx.fill();
    text('PEEL', -15, -22, 4.5, BRAND, 20);
    text('BACK', 15, -22, 4.5, BRAND, 20);
    // The sealed half: what it is.
    text('OODLE', 0, 18, 15, BRAND, 66);
    text(`${flavour.name} FLAVOR`, 0, 27, 5, flavour.deep, 60);
    text('CAUTION: CONTENTS HOT', 0, 35, 3.2, INK, 50);
    ctx.restore();
  });
}

const FOOD = kind('food', { color: '#d9b867', roughness: 0.62, side: THREE.DoubleSide });

const SKINS = FLAVOURS.map((flavour) => ({
  cup: kind('plastic', { map: sideTexture(flavour), roughness: 0.62 }),
  lid: kind('foil', { map: lidTexture(flavour), roughness: 0.42, metalness: 0.35 }),
}));

export default function makeNoodleCup() {
  const shape = pick(SHAPES);
  const skin = pick(SKINS);
  const obj = group(
    new THREE.Mesh(shape.cup, skin.cup),
    new THREE.Mesh(shape.lid, skin.lid),
    new THREE.Mesh(shape.noodles, FOOD),
  );
  return { obj, groundY: shape.groundY, lie: meta.lie };
}
