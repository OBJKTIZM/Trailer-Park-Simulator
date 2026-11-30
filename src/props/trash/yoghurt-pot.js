import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';
import { group } from '../common.js';

// A yoghurt pot, built standing up: mouth at +y. Lying as the scene lays it, +x
// is up. Clean print only: the squash, the peeled lid and the dregs are what was
// done to it, and the shared weathering layer does the rest.

export const meta = {
  name: 'yoghurt pot',
  ready: true,
  size: [0.08, 0.072, 0.072],
  lie: 'side',
  notes: 'Empty pot, one side squashed, foil lid peeled half back and folded over, dregs inside. Three draws: plastic, foil, food.',
};

const SEGMENTS = 14;
const MID = 0.0045; // the folded lid stands above the rim: this centres the whole
const RIM = 0.04;
const BASE = -0.04;
const WALL_TOP = 0.033;

// Up the outside from the middle of the base, over the rim and down the inside,
// as [radius, height].
const PROFILE = [
  [0, -0.0388], [0.019, -0.0388], // base, barely hollow
  [0.0235, BASE], [0.025, -0.036], [0.0279, -0.012], [0.0302, 0.008], [0.033, WALL_TOP], // printed side
  [0.036, 0.0375], [0.036, RIM], [0.0316, RIM], // the flange the lid was stuck to
  [0.0285, 0.008], [0.0261, -0.012], [0.0235, -0.034], [0, -0.034], // inside
];
const PRINTED = [2, 6]; // bands from the first point up to the second
const INNER = [[0.0235, -0.034], [0.0261, -0.012], [0.0285, 0.008], [0.0316, RIM]];

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

// ---------------------------------------------------------------- shape

// How far the squashed side is pushed in at each height, as a part of the radius.
// The stiff rim only goes a little oval; the thin wall folds.
const DEPTH = [[BASE, 0.05], [-0.036, 0.1], [-0.012, 0.36], [0.008, 0.42], [WALL_TOP, 0.14], [RIM, 0.1]];

function depthAt(y) {
  let i = 0;
  while (i < DEPTH.length - 2 && y > DEPTH[i + 1][0]) i++;
  const [y0, d0] = DEPTH[i];
  const [y1, d1] = DEPTH[i + 1];
  return THREE.MathUtils.lerp(d0, d1, THREE.MathUtils.clamp((y - y0) / (y1 - y0), 0, 1));
}

// Press a point in toward the axis. Everything at the same height and bearing
// moves in the same proportion, so the inside never comes through the outside.
function squash(p, { at, hard }) {
  const r = Math.hypot(p.x, p.z);
  if (r === 0) return p;
  const off = Math.atan2(p.x, p.z) - at;
  const depth = depthAt(p.y) * hard;
  const along = Math.cos(off);
  const flat = 1 - depth + 0.2 * Math.abs(Math.sin(off));
  const s = along > flat ? flat / along : 1;
  p.x *= s;
  p.z *= s;
  // What is pushed in comes out a little at the sides.
  const spread = depth * 0.09 * Math.sin(off) ** 2;
  p.x *= 1 + spread;
  p.z *= 1 + spread;
  return p;
}

const around = (r, y, j) => {
  const a = (j / SEGMENTS) * TAU;
  return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
};

// Triangle soup with a uv at each corner. Corners are {p, uv}.
function soup() {
  const positions = [];
  const uvs = [];
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const tri = (a, b, c) => {
    if (ab.subVectors(b.p, a.p).cross(ac.subVectors(c.p, a.p)).lengthSq() < 1e-14) return;
    for (const { p, uv } of [a, b, c]) {
      positions.push(p.x, p.y - MID, p.z);
      uvs.push(...uv);
    }
  };
  const quad = (a, b, c, d) => {
    tri(a, b, c);
    tri(a, c, d);
  };
  const done = () => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return toCreasedNormals(geo, THREE.MathUtils.degToRad(34));
  };
  return { tri, quad, done };
}

// The texture's bottom strip is bare white plastic; the print is above it.
const SHEET = 256;
const PRINT_ROWS = 224;
const WHITE_V = 0.04;

function potGeometry(dent) {
  const s = soup();
  for (let i = 0; i < PROFILE.length - 1; i++) {
    const printed = i >= PRINTED[0] && i < PRINTED[1];
    for (let j = 0; j < SEGMENTS; j++) {
      const corner = (k, jj) => {
        const [r, y] = PROFILE[k];
        const v = printed ? 1 - (PRINT_ROWS / SHEET) * ((WALL_TOP - y) / (WALL_TOP - BASE)) : WHITE_V;
        return { p: squash(around(r, y, jj), dent), uv: [jj / SEGMENTS, v] };
      };
      s.quad(corner(i, j), corner(i, j + 1), corner(i + 1, j + 1), corner(i + 1, j));
    }
  }
  return s.done();
}

// ---------------------------------------------------------------- foil lid

const LID_R = 0.0356;
const LID_Y = RIM + 0.0003;
const CURL = 0.0018; // radius of the fold

// The lid is described flat: u runs toward the half that was peeled, w across.
// Past the fold line u = `from` it turns back over itself.
function lidPoint(u, w, shape) {
  const { open, from, lift, ear, dent, phase } = shape;
  let reach = u;
  let y = LID_Y;
  const s = u - from;
  if (s > 0) {
    const turn = Math.PI - lift;
    const bend = CURL * turn;
    const t = Math.min(s, bend) / CURL;
    const past = Math.max(0, s - bend);
    const far = s / (LID_R + 0.006 - from);
    reach = from + CURL * Math.sin(t) + past * Math.cos(turn);
    y += CURL * (1 - Math.cos(t)) + past * Math.sin(turn);
    y += far * far * 0.0014; // the tab end curls up
    y += Math.max(0, w / LID_R - 0.2) * far * ear; // one corner caught and bent
    y += Math.sin(w * 330 + phase) * far * 0.0007; // crinkled where it was pulled
  }
  const p = new THREE.Vector3(
    Math.sin(open) * reach + Math.cos(open) * w,
    y,
    Math.cos(open) * reach - Math.sin(open) * w,
  );
  return squash(p, dent);
}

function lidGeometry(shape) {
  const s = soup();
  const { from } = shape;
  const bend = CURL * (Math.PI - shape.lift);
  const half = (u) => Math.sqrt(Math.max(0, LID_R * LID_R - u * u));
  const rows = [
    ...[0, 0.5, 1.05].map((a) => -LID_R * Math.cos(a)),
    from,
    from + bend * 0.34,
    from + bend * 0.67,
    from + bend,
    0.019,
    0.029,
    0.0345,
  ].map((u) => [u, half(u)]);
  rows.push([LID_R + 0.006, 0.0052]); // the pull tab

  // Printed face on the top half of the lid's texture, bare silver below.
  const vertex = (u, w, silver) => {
    const x = Math.sin(shape.open) * u + Math.cos(shape.open) * w;
    const z = Math.cos(shape.open) * u - Math.sin(shape.open) * w;
    const U = 0.5 + (silver ? -x : x) / 0.086;
    const V = (silver ? 0.25 : 0.75) - z / 0.172;
    return { p: lidPoint(u, w, shape), uv: [U, V] };
  };
  const COLUMNS = [-1, -0.62, 0, 0.62, 1];
  for (let i = 0; i < rows.length - 1; i++) {
    const [u0, h0] = rows[i];
    const [u1, h1] = rows[i + 1];
    for (let j = 0; j < COLUMNS.length - 1; j++) {
      for (const silver of [false, true]) {
        const a = vertex(u0, h0 * COLUMNS[j], silver);
        const b = vertex(u1, h1 * COLUMNS[j], silver);
        const c = vertex(u1, h1 * COLUMNS[j + 1], silver);
        const d = vertex(u0, h0 * COLUMNS[j + 1], silver);
        if (silver) s.quad(d, c, b, a);
        else s.quad(a, b, c, d);
      }
    }
  }
  return s.done();
}

// ---------------------------------------------------------------- dregs

const plain = (p) => ({ p, uv: [0, 0] });

function dregsGeometry(shape) {
  const { dent, open, phase } = shape;
  const s = soup();
  const toSegment = (a) => Math.round((a / TAU) * SEGMENTS);

  // What is left in the bottom, lumpy.
  const ring = (r, y, lump) =>
    Array.from({ length: SEGMENTS }, (_, j) => {
      const wobble = Math.sin(j * 2.3 + phase) * lump;
      return plain(squash(around(r + wobble * 0.4, y + Math.max(0, wobble), j), dent));
    });
  const edge = ring(0.0233, -0.0332, 0);
  const swell = ring(0.015, -0.029, 0.0035);
  const middle = plain(new THREE.Vector3(0.003, -0.0305, -0.002));
  for (let j = 0; j < SEGMENTS; j++) {
    const k = (j + 1) % SEGMENTS;
    s.quad(edge[j], edge[k], swell[k], swell[j]);
    s.tri(middle, swell[j], swell[k]);
  }

  // Scrapings left up the wall. Each lies along the pot's own facets, three
  // corners wide: `wide` is how far it spreads at each height, `reach` how far
  // up the top stretch of wall it gets.
  const smear = (bearing, reach, wide) => {
    const j = toSegment(bearing);
    const level = (i, bulge) => {
      const [r, y] = INNER[i];
      const at = (jj, k) => squash(around(r * k, y, jj), dent);
      const side = (step, w) => at(j, 0.968).lerp(at(j + step, 0.968), w);
      return [side(-1, wide[i][0]), at(j, bulge), side(1, wide[i][1])];
    };
    const rows = [level(0, 0.935), level(1, 0.935), level(2, 0.94), level(3, 0.965)];
    rows[3].forEach((p, c) => p.lerpVectors(rows[2][c].clone().multiplyScalar(c === 1 ? 1.027 : 1), p, reach));
    for (let i = 0; i < rows.length - 1; i++) {
      for (let c = 0; c < 2; c++) {
        s.quad(plain(rows[i][c]), plain(rows[i + 1][c]), plain(rows[i + 1][c + 1]), plain(rows[i][c + 1]));
      }
    }
  };
  smear(open + Math.PI, 0.8, [[1, 1], [1, 0.85], [0.45, 0.8], [0.15, 0.05]]);
  smear(open + Math.PI * 0.58, 0.3, [[0.9, 0.9], [0.95, 0.4], [0.2, 0.55], [0, 0]]);
  smear(open - Math.PI * 0.55, 0.15, [[0.8, 0.5], [0.2, 0.7], [0.45, 0.1], [0, 0]]);

  // A dollop caught on the rim where the lid came away.
  const bearing = open + 0.45;
  const out = new THREE.Vector3(Math.sin(bearing), 0, Math.cos(bearing));
  const along = new THREE.Vector3(out.z, 0, -out.x);
  const onRim = (a, b, y) =>
    plain(squash(out.clone().multiplyScalar(0.0336 + b).addScaledVector(along, a).setY(y), dent));
  const outline = [
    [0.0085, 0], [0.004, 0.0022], [-0.003, 0.0016], [-0.008, 0], [-0.004, -0.003], [0.003, -0.0042],
  ].map(([a, b]) => onRim(a, b, RIM + 0.0002));
  const crown = onRim(0.001, -0.0006, RIM + 0.0028);
  for (let i = 0; i < outline.length; i++) s.tri(crown, outline[(i + 1) % outline.length], outline[i]);

  // And a lick of it on the underside of the lid, now turned up.
  const onFlap = (u, w, rise) => plain(lidPoint(u, w, shape).add(new THREE.Vector3(0, rise, 0)));
  const lick = [
    [0.028, 0], [0.026, 0.006], [0.02, 0.008], [0.014, 0.012], [0.009, 0.008], [0.011, 0.002],
    [0.007, -0.006], [0.012, -0.011], [0.019, -0.008], [0.025, -0.007],
  ].map(([u, w]) => onFlap(u, w, 0.0004));
  const heart = onFlap(0.017, 0.001, 0.0018);
  for (let i = 0; i < lick.length; i++) s.tri(heart, lick[(i + 1) % lick.length], lick[i]);

  return s.done();
}

// ---------------------------------------------------------------- shared shapes

const deg = THREE.MathUtils.degToRad;
const SHAPES = [
  { squashAt: 62, hard: 1, open: 192, from: -0.0048, lift: 0.11, ear: 0.0012, phase: 0.6 },
  { squashAt: 28, hard: 0.85, open: 228, from: -0.004, lift: 0.13, ear: -0.001, phase: 2.2 },
  { squashAt: 112, hard: 0.95, open: 340, from: -0.0052, lift: 0.08, ear: 0.0015, phase: 3.9 },
  { squashAt: -8, hard: 0.9, open: 18, from: -0.0044, lift: 0.12, ear: 0.001, phase: 5.1 },
].map(({ squashAt, hard, open, ...rest }) => {
  const shape = { ...rest, open: deg(open), dent: { at: deg(squashAt), hard } };
  return { pot: potGeometry(shape.dent), lid: lidGeometry(shape), dregs: dregsGeometry(shape) };
});

// ---------------------------------------------------------------- print

const ROUND = 192; // mm about the middle of the pot
const TALL = 73; // mm of printed wall
const CREAM = '#e9e3d1';
const WHITE = '#e6e3da';
const INK = '#33405c';
const GREEN = '#5d7a45'; // leaves and stalks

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
  ctx.fillStyle = GREEN;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(long * 0.5, -long * 0.45, long, 0);
  ctx.quadraticCurveTo(long * 0.5, long * 0.45, 0, 0);
  ctx.fill();
  ctx.strokeStyle = '#98ab70';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(1, 0);
  ctx.lineTo(long * 0.8, 0);
  ctx.stroke();
  ctx.restore();
}

// The fruit pictures, each about 30 mm across, drawn about (0, 0).
const FRUIT = {
  strawberry(ctx) {
    const berry = (x, y, size, turn) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn);
      ctx.scale(size, size);
      ctx.fillStyle = '#b53b3b';
      ctx.beginPath();
      ctx.moveTo(0, 11);
      ctx.bezierCurveTo(-7, 8, -12, -1, -9, -6);
      ctx.bezierCurveTo(-6, -10, -2, -8, 0, -7);
      ctx.bezierCurveTo(2, -8, 6, -10, 9, -6);
      ctx.bezierCurveTo(12, -1, 7, 8, 0, 11);
      ctx.fill();
      oval(ctx, -4.5, -2.5, 1.8, 2.8, '#cf6560', 0.6);
      for (const [sx, sy] of [[-5, 1], [0, -2], [5, -1], [-2, 3], [3, 3], [0, 7], [-6, -4], [6, -4]]) {
        oval(ctx, sx, sy, 0.55, 0.9, '#ecd58f');
      }
      for (const a of [-2.8, -2.2, -1.55, -0.9, -0.3]) leaf(ctx, 0, -7, 6, a);
      ctx.restore();
    };
    berry(7, -2, 0.85, 0.35);
    berry(-5, 1, 1.15, -0.2);
  },
  peach(ctx) {
    leaf(ctx, 1, -9, 14, -0.5);
    oval(ctx, -5, 0, 10, 10.5, '#d9793f');
    oval(ctx, -7, -2, 6.5, 7.5, '#e49a4c', 0.2);
    // A half, with its stone.
    oval(ctx, 8, 3, 8.5, 9, '#c8643a', 0.15);
    oval(ctx, 8, 3, 7.2, 7.8, '#efbe62', 0.15);
    oval(ctx, 8, 3.5, 3.4, 4.2, '#b25a34', 0.15);
    oval(ctx, 8, 3.5, 2.2, 3, '#86492c', 0.15);
  },
  blueberry(ctx) {
    leaf(ctx, 0, -5, 14, -0.8);
    leaf(ctx, 0, -5, 11, -2.5);
    for (const [x, y, r] of [[-8, 0, 6.2], [4, -2, 6.8], [-1, 7, 5.8], [10, 6, 4.8]]) {
      oval(ctx, x, y, r, r, '#3d4678');
      oval(ctx, x - r * 0.25, y - r * 0.25, r * 0.55, r * 0.55, '#6672a3');
      ctx.fillStyle = '#272d52';
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * TAU;
        const d = k % 2 ? r * 0.14 : r * 0.34;
        ctx.lineTo(x + r * 0.15 + Math.cos(a) * d, y + r * 0.1 + Math.sin(a) * d);
      }
      ctx.fill();
    }
  },
  cherry(ctx) {
    ctx.strokeStyle = GREEN;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-7, 1);
    ctx.quadraticCurveTo(-4, -9, 3, -12);
    ctx.quadraticCurveTo(7, -6, 7, 3);
    ctx.stroke();
    leaf(ctx, 3, -12, 12, 0.25);
    for (const [x, y] of [[-7, 5], [7, 7]]) {
      oval(ctx, x, y, 7, 6.6, '#842c42');
      oval(ctx, x - 2.4, y - 2.2, 2, 1.4, '#c4747f', -0.6);
    }
  },
};

const FLAVOURS = [
  { fruit: 'strawberry', name: 'STRAWBERRY', main: '#bd5256', deep: '#8c3440', dregs: '#d4808c' },
  { fruit: 'peach', name: 'PEACH MELBA', main: '#d28a45', deep: '#a05a2e', dregs: '#e09c52' },
  { fruit: 'blueberry', name: 'BLUEBERRY', main: '#6a6c9e', deep: '#424672', dregs: '#8f739f' },
  { fruit: 'cherry', name: 'BLACK CHERRY', main: '#93475c', deep: '#682c42', dregs: '#ad5a72' },
];

function sideTexture({ fruit, name, main, deep }) {
  const map = canvasTexture(SHEET, SHEET, (ctx, w, h) => {
    ctx.fillStyle = main;
    ctx.fillRect(0, 0, w, h);
    ctx.scale(w / ROUND, PRINT_ROWS / TALL); // from here on, millimetres on the pot
    ctx.textAlign = 'center';
    const text = (words, x, y, font, fill, max) => {
      ctx.font = font;
      ctx.fillStyle = fill;
      ctx.fillText(words, x, y, max);
    };
    // A band under the rim, a pour of cream, and a darker foot.
    ctx.fillStyle = deep;
    ctx.fillRect(0, 0, ROUND, 5);
    ctx.fillStyle = '#c3a45a';
    ctx.fillRect(0, 5, ROUND, 1.2);
    const wave = (base, swing, to, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(0, to);
      for (let x = 0; x <= ROUND; x += 2) ctx.lineTo(x, base + Math.sin((x / ROUND) * TAU * 4 + 0.7) * swing);
      ctx.lineTo(ROUND, to);
      ctx.fill();
    };
    wave(29, 3, TALL, CREAM);
    wave(49, 5, TALL, '#c3a45a');
    wave(51, 5, TALL, main);
    wave(60, 2.5, TALL, deep);
    // Below the print: the bare white of the base, rim and inside.
    ctx.fillStyle = WHITE;
    ctx.fillRect(0, TALL, ROUND, (SHEET - PRINT_ROWS) * (TALL / PRINT_ROWS));
    // The same front twice, so that one shows however it lies.
    for (const x of [24, 120]) {
      oval(ctx, x, 18, 29, 11.5, CREAM, -0.05);
      oval(ctx, x, 18, 27, 9.8, INK, -0.05);
      text('MOOLEY', x, 22.2, 'bold 12px sans-serif', CREAM, 46);
      text('thick & creamy', x, 36, 'italic bold 6px serif', INK, 50);
      oval(ctx, x, 50, 20.5, 13.5, '#c3a45a');
      oval(ctx, x, 50, 19.2, 12.4, CREAM);
      ctx.save();
      ctx.translate(x, 49.5);
      FRUIT[fruit](ctx);
      ctx.restore();
      text(name, x, 69.5, 'bold 7.5px sans-serif', CREAM, 56);
    }
    // Between the fronts: what is in it, and the bar code.
    for (const x of [72, 168]) {
      text('LOW FAT', x, 13, 'bold 5.5px sans-serif', CREAM, 28);
      text('YOGHURT', x, 19.5, 'bold 5.5px sans-serif', CREAM, 28);
      ctx.fillStyle = INK;
      for (let k = 0; k < 4; k++) ctx.fillRect(x - 12, 34 + k * 2.8, k % 2 ? 20 : 24, 0.9);
    }
    ctx.fillStyle = '#f2eee2';
    ctx.fillRect(61, 46, 22, 17);
    ctx.fillStyle = '#26231f';
    for (let k = 0, x = 63; x < 80; k++) {
      const bar = [0.5, 1.2, 0.5, 0.8][k % 4];
      ctx.fillRect(x, 48, bar, 11);
      x += bar + [0.7, 0.5, 1][k % 3];
    }
    text('0 412948', 72, 62.2, '3.2px sans-serif', '#26231f', 20);
    text('125 g e', 168, 57, 'bold 7px sans-serif', CREAM, 28);
    text('KEEP CHILLED', 168, 66, 'bold 4.2px sans-serif', CREAM, 30);
  });
  map.wrapS = THREE.RepeatWrapping;
  return map;
}

// Top half: the printed face of the lid. Bottom half: its silver underside.
function lidTexture({ fruit, name, main, deep }) {
  return canvasTexture(128, 256, (ctx, w) => {
    ctx.fillStyle = '#c2c3bd';
    ctx.fillRect(0, 0, w, 256);
    ctx.textAlign = 'center';
    const text = (words, y, size, fill, max) => {
      ctx.font = `bold ${size}px sans-serif`;
      ctx.fillStyle = fill;
      ctx.fillText(words, w / 2, y, max);
    };
    // 86 mm of lid to the 128 across.
    oval(ctx, 64, 64, 51, 51, main);
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(64, 64, 45, 0, TAU);
    ctx.stroke();
    oval(ctx, 64, 40, 34, 13, INK);
    text('MOOLEY', 45, 15, CREAM, 56);
    oval(ctx, 64, 69, 22, 17, CREAM);
    ctx.save();
    ctx.translate(64, 69);
    FRUIT[fruit](ctx);
    ctx.restore();
    text(name, 98, 10, CREAM, 70);
    text('125 g', 108, 7, CREAM, 40);
    oval(ctx, 17, 64, 4, 18, deep);
    oval(ctx, 111, 64, 4, 18, deep);
    // The seal pressed into the foil where it met the rim.
    ctx.strokeStyle = '#a9aba6';
    ctx.lineWidth = 1;
    for (const r of [46, 49.5]) {
      ctx.beginPath();
      ctx.arc(64, 192, r, 0, TAU);
      ctx.stroke();
    }
    ctx.fillStyle = '#d3d4ce';
    for (let y = 150; y < 236; y += 7) {
      for (let x = 24 + (y % 2) * 3.5; x < 106; x += 7) ctx.fillRect(x, y, 2, 2);
    }
  });
}

const SKINS = FLAVOURS.map((flavour) => ({
  pot: kind('plastic', { map: sideTexture(flavour), roughness: 0.42 }),
  lid: kind('foil', { map: lidTexture(flavour), roughness: 0.36, metalness: 0.55 }),
  dregs: kind('food', { color: flavour.dregs, roughness: 0.3 }),
}));

export default function makeYoghurtPot() {
  const shape = pick(SHAPES);
  const skin = pick(SKINS);
  const obj = group(
    new THREE.Mesh(shape.pot, skin.pot),
    new THREE.Mesh(shape.lid, skin.lid),
    new THREE.Mesh(shape.dregs, skin.dregs),
  );
  return { obj, groundY: 0.0352, lie: meta.lie };
}
