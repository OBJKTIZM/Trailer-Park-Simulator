import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, smoothstep, TAU } from '../../util.js';

// A 40 lb multi-wall paper sack of dog food, emptied, torn open across the top and
// thrown out flat: crumpled across the middle, folded over once, or rolled down at
// the top. It is a flattened tube with its two side gussets tucked in (an M at
// each side), the back flat on the ground and the front lofted a little. Clean
// print only: the creases, the rip and the folds are the shape.

export const meta = {
  name: 'dog food bag',
  ready: true,
  size: [0.42, 0.07, 0.46],
  lie: 'flat',
  notes:
    'Empty 40 lb paper sack, side gussets tucked in, top torn open ragged (white torn paper edge, kraft inside, mouth open on the crumpled ones). Five prepared shapes: crumpled across the middle (two), folded over once (two), rolled down at the top. The back carries the dog picture the other way up, so a flap folded or rolled onto the front shows the dog upright. Two brands (BIG BARN, RANCH HAND). One mesh, one draw, one texture (two skins, cloned). Seed 1 is the crumpled shape in BIG BARN.',
};

// ---------------------------------------------------------------- sizes, mm
// Built in millimetres (the crease finder welds points within 0.01 of a unit) and
// scaled to metres at the end. In the bag's own terms: `a` across the face
// (-200..200), `u` along it from the sealed bottom (0) to the top (600), `n` up
// off the ground. The back lies on the ground (n = 0), the front over it.

const HALF = 200; // half the face
const GUS = 60; // half the gusset: how far it tucks in when flat
const LEN = 600;
const STRIP = 8; // the white of the torn paper along the rip

// Round the tube: the front left to right, the right gusset's fold, the back
// right to left, the left gusset's fold.
const FRONT_A = [-200, -150, -100, -50, 0, 50, 100, 150, 200];
const BACK_A = [200, 100, 0, -100, -200];
const RING = [
  ...FRONT_A.map((a, i) => ({ kind: 'front', a, i })),
  { kind: 'fold', side: 1 },
  ...BACK_A.map((a) => ({ kind: 'back', a, i: FRONT_A.indexOf(a) })),
  { kind: 'fold', side: -1 },
];
const N = RING.length; // 16
// What each stretch of the ring (k to k + 1) is.
const PANEL = RING.map((p, k) => {
  const q = RING[(k + 1) % N];
  if (p.kind === 'front' && q.kind === 'front') return 'front';
  if (p.kind === 'back' && q.kind === 'back') return 'back';
  return p.kind === 'front' || q.kind === 'front' ? 'gussetFront' : 'gussetBack';
});

// ---------------------------------------------------------------- the print's layout
// One canvas, two skins side by side; each skin's cell is 128 x 256 (x2 detail).
// In a cell: the face print at the top (128 x 192: the whole 400 x 600 face, the
// same on front and back), the gusset strip under it, then plain patches.

const CELL_W = 128;
const CELL_H = 256;
const FACE_H = 192;
const GUSSET = [2, 196, 124, 22]; // x, y, w, h: along the bag, then front half / back half
const KRAFT = [10, 232]; // middle of the plain kraft patch (the inside)
const PAPER = [52, 232]; // the torn paper's white
const DARK = [96, 232]; // deep inside

const uvAt = (x, y) => [x / CELL_W, 1 - y / CELL_H];
const faceUv = (a, u) => uvAt(1 + ((a + HALF) / (2 * HALF)) * (CELL_W - 2), 1 + ((LEN - u) / LEN) * (FACE_H - 2));
// The back carries the same picture the other way up and further along, so a top
// folded or rolled over onto the front shows the dog's face the right way up.
const BACK_SHIFT = 0.3;
const backUv = (a, u) => faceUv(a, THREE.MathUtils.clamp((1 + BACK_SHIFT) * LEN - u, 3, LEN - 3));
const gussetUv = (u, w) => uvAt(GUSSET[0] + (u / LEN) * GUSSET[2], GUSSET[1] + 1 + w * (GUSSET[3] - 2));

// ---------------------------------------------------------------- steady random numbers

function seeded(seed) {
  let s = seed;
  const next = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  next();
  next();
  return (a, b) => a + next() * (b - a);
}

const bump = (from, to, u) => smoothstep(from, (from + to) / 2, u) * (1 - smoothstep((from + to) / 2, to, u));

// ---------------------------------------------------------------- one prepared shape

// The rip across the top: how far down from the top (mm) it reaches, along the face.
// Rises and falls over a few points rather than alternating, with one deeper rip
// near a corner.
function tearLine(rnd, { base, rough, rip }) {
  const xs = [];
  let d = 0;
  for (let a = -HALF; a <= HALF + 0.1; a += 25) {
    d = THREE.MathUtils.clamp(d + rnd(-rough * 0.5, rough), -rough, rough * 1.6);
    let depth = base + d;
    if (rip) depth += rip.depth * Math.max(0, 1 - Math.abs(a - rip.at) / rip.width) ** 1.3;
    xs.push(depth);
  }
  return (a) => {
    const t = (a + HALF) / 25;
    const i = Math.min(xs.length - 2, Math.floor(t));
    return THREE.MathUtils.lerp(xs[i], xs[i + 1], t - i);
  };
}

function bagGeometry(spec) {
  const rnd = seeded(spec.seed);
  const front = tearLine(rnd, spec.tear.front);
  const back = tearLine(rnd, spec.tear.back);
  const rows = spec.rows;
  const ug = rows[rows.length - 1];

  // How far apart front and back are: lofted, flat at the sealed bottom, open at the mouth.
  const loft = (u) => spec.h0 * smoothstep(0, 45, u) + (spec.mouth.h - spec.h0) * smoothstep(spec.mouth.from, spec.mouth.to, u);
  // Rolled or folded paper is pressed flat where it lies doubled.
  const pressed = spec.roll ? spec.roll.at - 60 : spec.fold ? spec.fold.press : LEN;
  const flatten = (u) => 1 - smoothstep(pressed, pressed + 50, u);
  // A folded-over mouth lies upside down: it opens by its back lifting, not its front sinking.
  const sink = (u) => (spec.fold ? loft(u) - spec.h0 : 0);
  // The front domes a little, more where the mouth has opened.
  const bulge = (a, u) => (spec.bulge + 0.22 * (loft(u) - spec.h0)) * (1 - (a / HALF) ** 2) * smoothstep(0, 60, u) * flatten(u);

  // Crumples: heights and nudges at each front column of the rows inside the zone.
  const cr = spec.crumple;
  // The band runs on a slant; along its middle the paper stands up in one ridge,
  // and either side of it it has gone into irregular facets.
  const zone = (a, u) => {
    if (!cr) return [0, 0];
    const shift = (cr.slant * a) / HALF;
    const centre = (cr.from + cr.to) / 2 + shift;
    return [bump(cr.from + shift, cr.to + shift, u), Math.exp(-(((u - centre) / 28) ** 2))];
  };
  const lift = rows.map((u) =>
    FRONT_A.map((a) => {
      const [w, ridge] = zone(a, u);
      return w > 0.05 ? cr.amp * (w * (0.1 + 0.45 * rnd(0, 1) ** 1.6) + 0.5 * ridge * rnd(0.8, 1)) : 0;
    }),
  );
  const nudge = rows.map((u) =>
    FRONT_A.map((a) => {
      const [w] = zone(a, u);
      return [w * rnd(-16, 16), w * rnd(-20, 20)];
    }),
  );
  // The back lies under the front: never higher than the front around it.
  const backLift = (r, i) => Math.min(...[i - 1, i, i + 1].filter((j) => j >= 0 && j < FRONT_A.length).map((j) => lift[r][j]));

  // How deep the rip is at each point of the ring and halfway to the next.
  const tearAt = (p) => {
    if (p.kind === 'front') return front(p.a);
    if (p.kind === 'back') return back(p.a);
    const s = p.side * HALF;
    return (front(s) + back(s)) / 2 + rnd(-6, 10);
  };
  const edge = RING.map(tearAt);
  const middle = RING.map((p, k) => {
    const q = RING[(k + 1) % N];
    if (PANEL[k] === 'front') return front((p.a + q.a) / 2) + rnd(-5, 5);
    if (PANEL[k] === 'back') return back((p.a + q.a) / 2) + rnd(-5, 5);
    return (edge[k] + edge[(k + 1) % N]) / 2 + rnd(-4, 8);
  });
  const top = edge.map((t) => LEN - t);
  const mid = middle.map((t) => LEN - t);
  const below = RING.map((_, k) => Math.min(top[k], mid[k], mid[(k + N - 1) % N]) - STRIP);

  // ---- where a point of the paper ends up

  // The crease or roll along the bag: the path of the back (the bend's inside is the front).
  let table = null;
  if (spec.roll) {
    const { at, r0, pitch } = spec.roll;
    table = [[0, 0, 0]];
    let x = 0;
    let y = 0;
    let phi = 0;
    for (let s = 1; s <= LEN; s++) {
      const r = Math.max(8, r0 - (pitch * Math.max(0, phi)) / TAU);
      const k = smoothstep(at - 6, at + 14, s - 0.5) / r;
      phi += k;
      x += Math.cos(phi - k / 2);
      y += Math.sin(phi - k / 2);
      table.push([x, y, phi]);
    }
  }
  const path = (a, u) => {
    if (spec.fold) {
      const { at, R, angle, slant } = spec.fold;
      const f = at + (slant * a) / HALF;
      const theta = THREE.MathUtils.degToRad(angle);
      const b = R * theta;
      if (u <= f) return [u, 0, 0];
      if (u <= f + b) {
        const phi = (u - f) / R;
        return [f + R * Math.sin(phi), R * (1 - Math.cos(phi)), phi];
      }
      const s = u - f - b;
      return [f + R * Math.sin(theta) + s * Math.cos(theta), R * (1 - Math.cos(theta)) + s * Math.sin(theta), theta];
    }
    if (table) {
      const i = Math.max(0, Math.min(LEN - 1, Math.floor(u)));
      const t = u - i;
      const [x0, y0, p0] = table[i];
      const [x1, y1, p1] = table[i + 1];
      return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, p0 + (p1 - p0) * t];
    }
    return [u, 0, 0];
  };

  const place = (a, u, n) => {
    // Crumpling gathers the paper in: the middle pinched, the length taken up.
    if (cr) {
      a *= 1 - cr.pinch * bump(cr.from - 30, cr.to + 30, u);
      u -= cr.gather * smoothstep(cr.from, cr.to, u);
    }
    const [x, y, phi] = path(a, u);
    let along = x - n * Math.sin(phi);
    let up = y + n * Math.cos(phi);
    // A folded flap springs up at one corner.
    if (spec.fold) {
      const { at, R, angle, slant, lift: corner } = spec.fold;
      const beyond = u - (at + (slant * a) / HALF) - R * THREE.MathUtils.degToRad(angle);
      if (beyond > 0) up += corner * ((a * Math.sign(corner)) / HALF + 1) * 0.5 * Math.min(1, beyond / 160) * Math.sign(corner);
    }
    let across = a;
    if (spec.kink) {
      const { angle, from, to } = spec.kink;
      const turn = THREE.MathUtils.degToRad(angle) * smoothstep(from, to, u);
      const pivot = (from + to) / 2;
      const dx = across;
      const dz = along - pivot;
      across = dx * Math.cos(turn) - dz * Math.sin(turn);
      along = pivot + dx * Math.sin(turn) + dz * Math.cos(turn);
    }
    return [across, up, -along];
  };

  // A point of the ring at row r (or at u along column k), outside or inside.
  const local = (k, u, r, inside) => {
    const p = RING[k];
    const h = loft(u);
    const d = 1.1; // the paper's thickness
    let a;
    let n;
    let lifted = 0;
    let nudged = [0, 0];
    const under = sink(u);
    if (p.kind === 'front') {
      a = p.a;
      n = h + bulge(a, u) - under;
      if (r >= 0) {
        lifted = lift[r][p.i];
        nudged = nudge[r][p.i];
      }
      if (inside) {
        n -= d;
        if (Math.abs(a) === HALF) a -= Math.sign(a) * 2 * d;
      }
    } else if (p.kind === 'back') {
      a = p.a;
      n = -under;
      if (r >= 0) {
        lifted = backLift(r, p.i);
        nudged = nudge[r][p.i];
      }
      if (inside) {
        n += d;
        if (Math.abs(a) === HALF) a -= Math.sign(a) * 2 * d;
      }
    } else {
      const tuck = Math.sqrt(Math.max(0, GUS * GUS - (h / 2) ** 2));
      a = p.side * (HALF - tuck - (inside ? d : 0));
      n = h / 2 - under;
      const i = p.side > 0 ? FRONT_A.length - 1 : 0;
      if (r >= 0) {
        lifted = (lift[r][i] + backLift(r, i)) / 2;
        nudged = nudge[r][i];
      }
    }
    return place(a + nudged[0], u + nudged[1], n + lifted);
  };

  // ---- the triangles

  const positions = [];
  const uvs = [];
  const tri = (ps, ts) => {
    const [p, q, s] = ps;
    const e1 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const e2 = [s[0] - p[0], s[1] - p[1], s[2] - p[2]];
    const c = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (Math.hypot(...c) < 0.5) return; // a sliver
    for (let i = 0; i < 3; i++) {
      positions.push(...ps[i]);
      uvs.push(...ts[i]);
    }
  };
  // A quad p0 p1 p2 p3 (going round, then up the bag), folded on its lower diagonal.
  const quad = (ps, ts, flip) => {
    const order = ps[0][1] + ps[2][1] <= ps[1][1] + ps[3][1] ? [[0, 1, 2], [0, 2, 3]] : [[1, 2, 3], [1, 3, 0]];
    for (const o of order) {
      const idx = flip ? [...o].reverse() : o;
      tri(idx.map((i) => ps[i]), idx.map((i) => ts[i]));
    }
  };

  // The print under a point of the ring for one stretch of it.
  const printUv = (k, side, u) => {
    const p = RING[(k + side) % N];
    switch (PANEL[k]) {
      case 'front':
        return faceUv(p.a, u);
      case 'back':
        return backUv(p.a, u);
      case 'gussetFront':
        return gussetUv(u, p.kind === 'fold' ? 0.5 : 0);
      default:
        return gussetUv(u, p.kind === 'fold' ? 0.5 : 1);
    }
  };
  const kraft = uvAt(...KRAFT);
  const paper = uvAt(...PAPER);
  const dark = uvAt(...DARK);

  // Each column's rows: the body's, then two more up to the white strip.
  const columnRows = RING.map((_, k) => [...rows, (ug + below[k]) / 2, below[k]]);
  const at = (k, j, inside = false) => local(k, columnRows[k][j], j < rows.length ? j : -1, inside);
  const ROWS = columnRows[0].length;

  for (let j = 0; j < ROWS - 1; j++) {
    for (let k = 0; k < N; k++) {
      const n = (k + 1) % N;
      const ps = [at(k, j), at(n, j), at(n, j + 1), at(k, j + 1)];
      const ts = [printUv(k, 0, columnRows[k][j]), printUv(k, 1, columnRows[n][j]), printUv(k, 1, columnRows[n][j + 1]), printUv(k, 0, columnRows[k][j + 1])];
      quad(ps, ts, false);
      if (spec.inside && j >= rows.length - 1) {
        quad([at(k, j, true), at(n, j, true), at(n, j + 1, true), at(k, j + 1, true)], [kraft, kraft, kraft, kraft], true);
      }
    }
  }
  // The torn edge: the white of the paper, ragged with a point halfway along each stretch.
  for (let k = 0; k < N; k++) {
    const n = (k + 1) % N;
    for (const inside of spec.inside ? [false, true] : [false]) {
      const lo = [at(k, ROWS - 1, inside), at(n, ROWS - 1, inside)];
      const tk = local(k, top[k], -1, inside);
      const tn = local(n, top[n], -1, inside);
      // The midpoint sits between the two columns: average them where the tear is.
      const ma = local(k, mid[k], -1, inside);
      const mb = local(n, mid[k], -1, inside);
      const m = ma.map((v, i) => (v + mb[i]) / 2);
      const uv = inside ? kraft : paper;
      const flip = inside;
      const t3 = (a, b, c) => (flip ? tri([c, b, a], [uv, uv, uv]) : tri([a, b, c], [uv, uv, uv]));
      t3(lo[0], lo[1], m);
      t3(lo[0], m, tk);
      t3(lo[1], tn, m);
    }
  }
  // Deep inside: the tube closed off where it goes flat, facing the mouth.
  if (spec.inside) {
    const j = rows.length - 1;
    const ring = RING.map((_, k) => at(k, j, true));
    const centre = [0, 1, 2].map((i) => ring.reduce((s, p) => s + p[i], 0) / N);
    for (let k = 0; k < N; k++) tri([centre, ring[(k + 1) % N], ring[k]], [dark, dark, dark]);
  }

  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo = toCreasedNormals(geo, THREE.MathUtils.degToRad(40));
  geo.computeBoundingBox();
  const centre = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-centre.x, -centre.y, -centre.z).scale(0.001, 0.001, 0.001);
  geo.computeBoundingBox();
  return { geo, groundY: geo.boundingBox.max.y };
}

// ---------------------------------------------------------------- the prepared shapes
//   rows      where the body's rows of points are along the bag (mm from the bottom)
//   h0        how far the front stands off the back; mouth: how far open at the top
//   tear      the rip, front and back: base depth, roughness, a deeper rip
//   crumple   zone along the bag, how high, pinched in, how much length it takes up
//   kink      the top half turned on the ground (degrees) over the crumple
//   fold      crease at `at`, radius R, turned `angle` degrees; roll: rolled down from `at`
const SHAPES = [
  // 0: folded over, the crease on a slant.
  {
    seed: 5,
    rows: [0, 90, 190, 265, 295, 310, 325, 340, 355, 370, 385, 400, 415, 450, 520],
    h0: 10, mouth: { from: 450, to: 550, h: 30 }, bulge: 6, inside: true,
    tear: { front: { base: 34, rough: 7, rip: { at: -170, depth: 26, width: 60 } }, back: { base: 22, rough: 5 } },
    fold: { at: 340, R: 12, angle: 180.6, slant: 40, lift: -34, press: 150 },
  },
  // 1: crumpled, kinked the other way, mouth half open.
  {
    seed: 11,
    rows: [0, 50, 100, 130, 160, 190, 220, 250, 280, 310, 345, 380, 410],
    h0: 12, mouth: { from: 400, to: 545, h: 62 }, bulge: 9, inside: true,
    tear: { front: { base: 40, rough: 12, rip: { at: -185, depth: 42, width: 70 } }, back: { base: 20, rough: 9 } },
    crumple: { from: 120, to: 320, amp: 34, pinch: 0.14, gather: 45, slant: -35 },
    kink: { angle: -13, from: 200, to: 360 },
  },
  // 2: the main copy: crumpled across the middle, top half kinked, mouth open.
  {
    seed: 3,
    rows: [0, 45, 80, 110, 140, 170, 200, 230, 260, 290, 325, 365, 405],
    h0: 12, mouth: { from: 395, to: 545, h: 88 }, bulge: 9, inside: true,
    tear: { front: { base: 42, rough: 12, rip: { at: 175, depth: 36, width: 60 } }, back: { base: 18, rough: 9 } },
    crumple: { from: 100, to: 300, amp: 36, pinch: 0.17, gather: 50, slant: 30 },
    kink: { angle: 14, from: 180, to: 340 },
  },
  // 3: rolled down at the top, a little crumpled under the roll.
  {
    seed: 7,
    rows: [0, 60, 140, 220, 290, 340, 380, 395, 410, 425, 440, 455, 470, 485, 500, 515, 530],
    h0: 8, mouth: { from: 500, to: 560, h: 8 }, bulge: 5, inside: false,
    tear: { front: { base: 30, rough: 6 }, back: { base: 24, rough: 5 } },
    roll: { at: 395, r0: 27, pitch: 13 },
    crumple: { from: 210, to: 350, amp: 18, pinch: 0.06, gather: 15, slant: 20 },
  },
  // 4: folded over once across the middle, the torn mouth lying on the front.
  {
    seed: 13,
    rows: [0, 80, 170, 260, 330, 352, 365, 376, 387, 398, 409, 420, 460, 525],
    h0: 9, mouth: { from: 470, to: 560, h: 20 }, bulge: 5, inside: true,
    tear: { front: { base: 36, rough: 7, rip: { at: 180, depth: 24, width: 50 } }, back: { base: 20, rough: 5 } },
    fold: { at: 365, R: 12, angle: 180.6, slant: -12, lift: 26, press: 190 },
  },
].map(bagGeometry);

// ---------------------------------------------------------------- the print

const CREAM = '#ece2c8';

function words(ctx, text, x, y, size, fill, { max = 120, align = 'center', weight = 'bold', font = 'sans-serif' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y, max);
}

// Fat lettering with a dark edge.
function logo(ctx, text, x, y, size, fill, edge, max) {
  ctx.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = edge;
  ctx.lineWidth = Math.max(1.5, size * 0.18);
  ctx.strokeText(text, x, y, max);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y, max);
}

function oval(ctx, x, y, rx, ry, fill, turn = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
  ctx.fill();
}

function shape(ctx, fill, draw) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  draw();
  ctx.closePath();
  ctx.fill();
}

function star(ctx, x, y, outer, inner, points, fill) {
  shape(ctx, fill, () => {
    for (let i = 0; i < points * 2; i++) {
      const a = (i / (points * 2)) * TAU;
      const r = i % 2 ? inner : outer;
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
  });
}

// ---- the dogs: painted heads, about 70 across, the middle of the face at (x, y)

function retriever(ctx, x, y) {
  const fur = '#c99440';
  const shade = '#a8742e';
  const light = '#dfb164';
  const ear = '#93602a';
  // Neck and chest, filling down to the band.
  shape(ctx, shade, () => {
    ctx.moveTo(x - 40, y + 46);
    ctx.bezierCurveTo(x - 34, y + 18, x - 22, y + 10, x, y + 10);
    ctx.bezierCurveTo(x + 22, y + 10, x + 36, y + 18, x + 42, y + 46);
  });
  shape(ctx, fur, () => {
    ctx.moveTo(x - 34, y + 46);
    ctx.bezierCurveTo(x - 28, y + 22, x - 16, y + 14, x + 2, y + 14);
    ctx.bezierCurveTo(x + 16, y + 14, x + 24, y + 24, x + 26, y + 46);
  });
  // Head.
  oval(ctx, x, y - 6, 26, 25, fur);
  oval(ctx, x + 6, y - 2, 18, 20, shade); // the far cheek in shadow
  oval(ctx, x - 3, y - 6, 21, 23, fur);
  oval(ctx, x - 2, y - 17, 15, 9, light); // the brow catching the light
  // Ears, hanging either side.
  for (const side of [-1, 1]) {
    shape(ctx, ear, () => {
      ctx.moveTo(x + side * 14, y - 26);
      ctx.bezierCurveTo(x + side * 30, y - 28, x + side * 37, y - 6, x + side * 34, y + 12);
      ctx.bezierCurveTo(x + side * 32, y + 22, x + side * 22, y + 20, x + side * 21, y + 8);
      ctx.bezierCurveTo(x + side * 20, y - 4, x + side * 20, y - 16, x + side * 14, y - 26);
    });
  }
  // Muzzle, open mouth and tongue.
  shape(ctx, '#3b1f1a', () => {
    ctx.moveTo(x - 11, y + 13);
    ctx.quadraticCurveTo(x, y + 27, x + 11, y + 13);
  });
  shape(ctx, '#cf7772', () => {
    ctx.moveTo(x - 6, y + 15);
    ctx.bezierCurveTo(x - 8, y + 30, x + 8, y + 30, x + 6, y + 15);
  });
  ctx.strokeStyle = '#a95550';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(x, y + 17);
  ctx.lineTo(x, y + 24);
  ctx.stroke();
  oval(ctx, x - 7, y + 8, 10, 8, '#ead09a');
  oval(ctx, x + 7, y + 8, 10, 8, '#e2c58c');
  oval(ctx, x, y + 2, 9, 7, '#ead09a');
  // Nose.
  shape(ctx, '#2a1c18', () => {
    ctx.moveTo(x - 7, y - 1);
    ctx.quadraticCurveTo(x, y - 4, x + 7, y - 1);
    ctx.quadraticCurveTo(x + 6, y + 5, x, y + 6);
    ctx.quadraticCurveTo(x - 6, y + 5, x - 7, y - 1);
  });
  oval(ctx, x - 2, y, 2.4, 1.2, '#6d5d57');
  ctx.strokeStyle = '#4a2c22';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + 6);
  ctx.lineTo(x, y + 10);
  ctx.stroke();
  // Eyes and brows.
  for (const side of [-1, 1]) {
    oval(ctx, x + side * 10, y - 9, 4.4, 4, '#2e1d14');
    oval(ctx, x + side * 10 - 1, y - 10, 1.3, 1.3, '#f3ead6');
    ctx.strokeStyle = shade;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x + side * 10, y - 9, 6.5, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
}

function shepherd(ctx, x, y) {
  const tan = '#bd8040';
  const black = '#2a2320';
  const pale = '#e2c99c';
  // Chest: tan with a pale bib, a black saddle at the shoulders.
  shape(ctx, black, () => {
    ctx.moveTo(x - 42, y + 46);
    ctx.bezierCurveTo(x - 38, y + 18, x - 24, y + 8, x, y + 8);
    ctx.bezierCurveTo(x + 24, y + 8, x + 38, y + 18, x + 42, y + 46);
  });
  shape(ctx, tan, () => {
    ctx.moveTo(x - 28, y + 46);
    ctx.bezierCurveTo(x - 24, y + 24, x - 14, y + 14, x, y + 14);
    ctx.bezierCurveTo(x + 14, y + 14, x + 24, y + 24, x + 28, y + 46);
  });
  shape(ctx, pale, () => {
    ctx.moveTo(x - 12, y + 46);
    ctx.quadraticCurveTo(x - 10, y + 22, x, y + 20);
    ctx.quadraticCurveTo(x + 10, y + 22, x + 12, y + 46);
  });
  // Ears standing up.
  for (const side of [-1, 1]) {
    shape(ctx, black, () => {
      ctx.moveTo(x + side * 6, y - 22);
      ctx.lineTo(x + side * 25, y - 50);
      ctx.quadraticCurveTo(x + side * 31, y - 34, x + side * 26, y - 12);
    });
    shape(ctx, '#d9a76a', () => {
      ctx.moveTo(x + side * 11, y - 22);
      ctx.lineTo(x + side * 24, y - 43);
      ctx.quadraticCurveTo(x + side * 27, y - 31, x + side * 23, y - 16);
    });
  }
  // Head: tan, a black cap and a black mask down the muzzle.
  oval(ctx, x, y - 6, 24, 23, tan);
  shape(ctx, black, () => {
    ctx.moveTo(x - 20, y - 16);
    ctx.quadraticCurveTo(x, y - 36, x + 20, y - 16);
    ctx.quadraticCurveTo(x + 9, y - 13, x + 7, y - 2);
    ctx.lineTo(x + 8, y + 8);
    ctx.lineTo(x - 8, y + 8);
    ctx.lineTo(x - 7, y - 2);
    ctx.quadraticCurveTo(x - 9, y - 13, x - 20, y - 16);
  });
  // Cheeks and the long muzzle.
  oval(ctx, x - 13, y + 2, 8, 9, '#c98c4a');
  oval(ctx, x + 13, y + 2, 8, 9, '#b07436');
  shape(ctx, '#3b1f1a', () => {
    ctx.moveTo(x - 10, y + 14);
    ctx.quadraticCurveTo(x, y + 26, x + 10, y + 14);
  });
  shape(ctx, '#cf7772', () => {
    ctx.moveTo(x - 5, y + 16);
    ctx.bezierCurveTo(x - 7, y + 29, x + 7, y + 29, x + 5, y + 16);
  });
  oval(ctx, x, y + 9, 10, 7, black);
  shape(ctx, '#1d1614', () => {
    ctx.moveTo(x - 6, y + 3);
    ctx.quadraticCurveTo(x, y, x + 6, y + 3);
    ctx.quadraticCurveTo(x + 5, y + 8, x, y + 9);
    ctx.quadraticCurveTo(x - 5, y + 8, x - 6, y + 3);
  });
  oval(ctx, x - 2, y + 3.5, 2, 1, '#6d5d57');
  // Amber eyes with tan brows over them.
  for (const side of [-1, 1]) {
    oval(ctx, x + side * 10, y - 12, 3.4, 2.4, '#d9a76a', side * 0.2);
    oval(ctx, x + side * 10, y - 7, 4, 3.5, '#7a4a1c');
    oval(ctx, x + side * 10, y - 7, 2.2, 2.2, '#1b1311');
    oval(ctx, x + side * 10 - 1, y - 8, 1, 1, '#f3ead6');
  }
}

// ---- the brands

const BRANDS = [
  {
    name: 'BIG BARN', base: '#365739', deep: '#2a4530', banner: '#a33b2c', ink: CREAM, edge: '#3a1712',
    band: '#7b2c24', bandInk: CREAM, burst: '#d4a64a', burstInk: '#3a1712', dog: retriever,
    tag: 'FARM-STYLE DOG FOOD', sub: 'with real beef & garden veg',
    scene(ctx) {
      ctx.fillStyle = '#a9c0c1';
      ctx.fillRect(0, 46, 128, 81);
      ctx.fillStyle = '#c4d2cc';
      ctx.fillRect(0, 46, 128, 14);
      // Rolling fields.
      shape(ctx, '#7b944d', () => {
        ctx.moveTo(0, 127);
        ctx.lineTo(0, 98);
        ctx.bezierCurveTo(30, 86, 70, 96, 128, 90);
        ctx.lineTo(128, 127);
      });
      shape(ctx, '#617c3c', () => {
        ctx.moveTo(0, 127);
        ctx.lineTo(0, 110);
        ctx.bezierCurveTo(40, 102, 90, 112, 128, 104);
        ctx.lineTo(128, 127);
      });
      // The barn, off to the right.
      const bx = 100;
      ctx.fillStyle = '#9b3729';
      ctx.fillRect(bx, 78, 24, 18);
      shape(ctx, '#58261f', () => {
        ctx.moveTo(bx - 3, 79);
        ctx.lineTo(bx + 4, 69);
        ctx.lineTo(bx + 20, 69);
        ctx.lineTo(bx + 27, 79);
      });
      ctx.strokeStyle = '#efe5cf';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(bx + 8, 85, 8, 11);
      ctx.beginPath();
      ctx.moveTo(bx + 8, 85);
      ctx.lineTo(bx + 16, 96);
      ctx.moveTo(bx + 16, 85);
      ctx.lineTo(bx + 8, 96);
      ctx.stroke();
    },
  },
  {
    name: 'RANCH HAND', base: '#2c3b55', deep: '#222e44', banner: '#cfa461', ink: '#2c3b55', edge: '#efe3c6',
    band: '#c8953a', bandInk: '#6e2219', burst: '#a8402e', burstInk: CREAM, dog: shepherd,
    tag: 'WORKING DOG FORMULA', sub: 'slow-cooked beef in every bite',
    scene(ctx) {
      ctx.fillStyle = '#e3c493';
      ctx.fillRect(0, 46, 128, 81);
      oval(ctx, 64, 92, 46, 46, '#d6904e');
      // Mesas and a fence along the foot.
      shape(ctx, '#8f5a3a', () => {
        ctx.moveTo(0, 127);
        ctx.lineTo(0, 104);
        ctx.lineTo(10, 104);
        ctx.lineTo(13, 96);
        ctx.lineTo(30, 96);
        ctx.lineTo(33, 105);
        ctx.lineTo(96, 105);
        ctx.lineTo(99, 92);
        ctx.lineTo(116, 92);
        ctx.lineTo(119, 102);
        ctx.lineTo(128, 102);
        ctx.lineTo(128, 127);
      });
      ctx.fillStyle = '#6b4128';
      ctx.fillRect(0, 112, 128, 15);
      ctx.fillStyle = '#4a2e1e';
      for (let x = 4; x < 128; x += 14) ctx.fillRect(x, 106, 2, 14);
      ctx.fillRect(0, 109, 128, 1.5);
      ctx.fillRect(0, 115, 128, 1.5);
    },
  },
];

function drawFace(ctx, b) {
  // The top strip, torn away on most bags.
  ctx.fillStyle = b.base;
  ctx.fillRect(0, 0, CELL_W, 192);
  ctx.fillStyle = b.ink === CREAM ? CREAM : b.banner;
  for (let x = 3; x < CELL_W; x += 6) ctx.fillRect(x, 9, 3.2, 0.9);
  words(ctx, 'OPEN THIS END ▸ TEAR ALONG LINE', 64, 16, 4.6, b.banner === '#cfa461' ? b.banner : CREAM, { max: 110 });

  // The brand.
  ctx.fillStyle = b.banner;
  ctx.fillRect(0, 19, CELL_W, 27);
  ctx.fillStyle = b.edge;
  ctx.fillRect(0, 20.5, CELL_W, 0.8);
  ctx.fillRect(0, 43.7, CELL_W, 0.8);
  logo(ctx, b.name, 64, 37, b.name.length > 8 ? 16.5 : 20, b.ink, b.edge, 118);
  words(ctx, b.tag, 64, 42.6, 4.6, b.ink === CREAM ? CREAM : b.ink, { max: 100 });

  // The dog.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 46, CELL_W, 81);
  ctx.clip();
  b.scene(ctx);
  if (b.dog === shepherd) {
    ctx.translate(62, 95);
    ctx.scale(0.9, 0.9);
    b.dog(ctx, 0, 0);
  } else b.dog(ctx, 62, 88);
  ctx.restore();

  // The flavour band.
  ctx.fillStyle = b.band;
  ctx.fillRect(0, 127, CELL_W, 27);
  ctx.fillStyle = b.bandInk;
  ctx.fillRect(0, 129, CELL_W, 0.8);
  ctx.fillRect(0, 151.2, CELL_W, 0.8);
  logo(ctx, 'CHUNKY BEEF', 64, 145, 15, b.bandInk, b.band, 120);
  words(ctx, b.sub, 64, 150.2, 4.4, b.bandInk, { max: 100, weight: 'normal' });

  // The foot: weight in a burst, what it is.
  ctx.fillStyle = b.base;
  ctx.fillRect(0, 154, CELL_W, 38);
  star(ctx, 22, 172, 17, 14, 16, b.burst);
  words(ctx, '40', 22, 175, 15, b.burstInk, { weight: '900', max: 26 });
  words(ctx, 'LB', 22, 182, 6, b.burstInk, { weight: '900' });
  words(ctx, 'ADULT', 82, 166, 10, CREAM, { weight: '900', max: 80 });
  words(ctx, 'DOG FOOD', 82, 177, 10, CREAM, { weight: '900', max: 80 });
  words(ctx, 'COMPLETE & BALANCED · NET WT 40 LB (18.1 kg)', 82, 185, 3.6, CREAM, { max: 82, weight: 'normal' });
  // Kibble, a handful along the foot.
  for (const [kx, ky, r] of [[110, 160, 2.2], [116, 163, 2], [104, 163, 1.8], [121, 158, 1.7]]) {
    oval(ctx, kx, ky, r, r * 0.8, '#8a5a2e');
    oval(ctx, kx - 0.5, ky - 0.4, r * 0.5, r * 0.35, '#a87444');
  }
}

function drawCell(ctx, b) {
  drawFace(ctx, b);
  // The gussets: the bag's colour, a stripe, the name small.
  const [gx, gy, gw, gh] = GUSSET;
  ctx.fillStyle = b.base;
  ctx.fillRect(0, 192, CELL_W, 28);
  ctx.fillStyle = b.banner;
  ctx.fillRect(gx, gy + gh / 2 - 1.5, gw, 3);
  ctx.save();
  for (let x = gx + 10; x < gx + gw; x += 40) words(ctx, b.name, x, gy + 7, 4.2, CREAM, { max: 30 });
  ctx.restore();
  // Plain patches: kraft inside, the torn paper's white, deep inside.
  ctx.fillStyle = '#a5845a';
  ctx.fillRect(0, 220, 34, 36);
  ctx.fillStyle = '#ece5d3';
  ctx.fillRect(34, 220, 36, 36);
  ctx.fillStyle = '#5b452e';
  ctx.fillRect(70, 220, 58, 36);
}

const PRINT = canvasTexture(CELL_W * BRANDS.length, CELL_H, (ctx) => {
  BRANDS.forEach((b, i) => {
    ctx.save();
    ctx.translate(i * CELL_W, 0);
    ctx.beginPath();
    ctx.rect(0, 0, CELL_W, CELL_H);
    ctx.clip();
    drawCell(ctx, b);
    ctx.restore();
  });
});

const SKINS = BRANDS.map((_, i) => {
  const map = PRINT.clone();
  map.offset.set(i / BRANDS.length, 0);
  map.repeat.set(1 / BRANDS.length, 1);
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.82 });
  material.userData.weather = 'paper';
  return material;
});

export default function makeDogFoodBag() {
  const { geo, groundY } = pick(SHAPES);
  const obj = new THREE.Mesh(geo, pick(SKINS));
  return { obj, groundY, lie: meta.lie };
}
