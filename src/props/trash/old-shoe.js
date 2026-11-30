import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, smoothstep, TAU } from '../../util.js';

// A canvas trainer, thrown out. Clean print: the gaping sole, the caved sides,
// the flopped tongue and the trailing lace are all shape; nothing is worn on.

export const meta = {
  name: 'old shoe',
  ready: true,
  size: [0.28, 0.11, 0.1],
  lie: 'flat',
  notes: 'One low canvas trainer on its sole, toe toward +x. One mesh, two draws (canvas, rubber).',
};

// ---------------------------------------------------------------- measurements
// Everything is built in millimetres: x from heel (-140) to toe (140), y up from
// the ground, z across. It is shrunk to metres at the end.

// A line through [x, value] points.
const line = (points) => (x) => {
  let i = 0;
  while (i < points.length - 2 && x > points[i + 1][0]) i++;
  const [x0, a] = points[i];
  const [x1, b] = points[i + 1];
  return a + (b - a) * Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
};

// Half the width of the upper where it meets the sole.
const WIDE = line([[-140, 0], [-135, 22], [-122, 32], [-95, 37], [-55, 36], [-15, 35], [25, 41], [60, 45], [84, 44], [99, 41], [116, 36], [130, 27], [137, 17], [140, 0]]);
// Half the gap of the opening along the top: nothing over the toes.
const OPEN = line([[-140, 0], [-135, 13], [-122, 24], [-95, 28], [-55, 28], [-30, 23], [-8, 15], [14, 9], [48, 7], [70, 0]]);
// Height of the top of the upper above the ground, before it gave way.
const TOP = line([[-140, 82], [-135, 87], [-122, 84], [-95, 69], [-65, 65], [-35, 70], [-8, 72], [14, 68], [36, 59], [58, 50], [70, 47], [84, 43], [99, 43], [116, 42], [130, 38], [140, 29]]);
// Top of the rubber sole.
const SOLE = line([[-140, 26], [-80, 24], [0, 20], [90, 19], [142, 20]]);

const STATIONS = [-140, -135, -122, -95, -75, -55, -30, -8, 14, 36, 55, 70, 84, 97, 99.5, 116, 130, 137, 140];
const CAP_FROM = 97; // the rubber toe cap starts here
const OPEN_TO = 70; // and the opening ends here

// How a cross-section goes round, bottom to top: height as a share of the whole.
const RISE = [0, 0.34, 0.67, 0.9, 1];
const across = (w, g) => [w, w * 1.025, Math.max(w * 0.9, g + (w - g) * 0.5), g + (w - g) * 0.5, g];

// Distance round the outside from the sole to each of those five points. The
// print is laid out by it, so it does not stretch where the shoe is caved in.
function arcs(x) {
  const z = across(WIDE(x), OPEN(x));
  const h = TOP(x) - SOLE(x);
  const out = [0];
  for (let k = 1; k < 5; k++) out.push(out[k - 1] + Math.hypot(z[k] - z[k - 1], (RISE[k] - RISE[k - 1]) * h));
  return out;
}

// ---------------------------------------------------------------- where the print is

const SHEET = 256;
const PPM = SHEET / 280; // canvas units to a millimetre
const SIDE_ROWS = 80; // each flank of the shoe has a strip this high
const uvAt = (col, row) => [col / SHEET, 1 - row / SHEET];
// The +z flank reads heel to toe, the other toe to heel, so print is never mirrored.
const flankUv = (s, x, v) => uvAt((s > 0 ? x + 140 : 140 - x) * PPM, (s > 0 ? 1 : 2) * SIDE_ROWS - Math.min(v, 86) * PPM);
// Swatches below the two flanks: [column, row, width, height].
const SWATCH = { lining: [0, 160, 64, 64], under: [0, 224, 64, 32], tongue: [64, 160, 64, 96], label: [128, 160, 64, 96], lace: [192, 160, 64, 96] };
const swatch = (name, a, b) => {
  const [x, y, w, h] = SWATCH[name];
  return uvAt(x + 2 + a * (w - 4), y + 2 + b * (h - 4));
};

// The rubber sheet is 256 by 128: the sole wall, the toe cap, the bare sole.
const gum = (a, b) => [0.02 + a * 0.96, 1 - (104 + b * 22) / 128];
const wall = (around, height) => [around, 1 - (52 - (height / 28) * 50) / 128];
const capUv = (x, z) => [(z + 50) / 100, 1 - (58 + ((140 - x) / 46) * 42) / 128];

// ---------------------------------------------------------------- shape

// Triangle soup in two runs: 0 canvas, 1 rubber.
function soup() {
  const runs = [[], []];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const tri = (mat, p, q, r) => {
    a.subVectors(q.p, p.p);
    b.subVectors(r.p, p.p);
    if (a.cross(b).lengthSq() > 0.5) runs[mat].push(p, q, r);
  };
  const quad = (mat, p, q, r, s) => {
    tri(mat, p, q, r);
    tri(mat, p, r, s);
  };
  return { runs, tri, quad };
}
const corner = (p, uv) => ({ p, uv });
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const bell = (x, at, wide) => Math.max(0, 1 - ((x - at) / wide) ** 2) ** 2;

// One prepared shape's way of having given way.
function giving({ gape, cave, lean, twist }) {
  const lift = (x) => gape * Math.max(0, (x - 22) / 118) ** 1.7;
  // `s` is the flank (+1 or -1), `k` how far up the section (0 sole, 4 top edge).
  const shift = (p, x, s, k) => {
    const c = cave[s > 0 ? 0 : 1];
    // The side folds down and in behind the instep...
    const slump = c * bell(x, -62, 52);
    p.y -= slump * [0, 0.06, 0.42, 0.85, 1][k];
    p.z -= s * slump * [0, 0.12, 0.3, 0.55, 0.65][k];
    // ...bellies out below the fold, and is pinched in again further forward.
    p.z += s * c * 0.34 * bell(x, -52, 44) * [0, 1, 0.3, 0, 0][k];
    p.z -= s * c * 0.55 * bell(x, -8, 28) * [0, 0.2, 1, 0.55, 0.2][k];
    // The heel counter has been trodden over to one side.
    p.z += lean * smoothstep(-60, -125, x) * Math.max(0, (p.y - 26) / 60);
    // A deep crease across the vamp, where the toes bent it.
    p.y -= 8 * bell(x, 62 + s * 7, 17) * [0, 0, 0.25, 0.75, 1][k];
    // The loose front is wrung a little to one side.
    p.z += twist * smoothstep(30, 140, x);
    return p;
  };
  return { lift, shift };
}

// The canvas upper: one skin from the sole, over the top edge, down inside and
// across the floor, so the opening shows an inside.
function upper(s3, shape) {
  const { lift, shift } = shape;
  const section = (x, s) => {
    const base = SOLE(x) + lift(x);
    const h = TOP(x) - SOLE(x);
    const w = WIDE(x);
    const g = OPEN(x);
    const proud = x > CAP_FROM + 1 && x < 138 ? 1.8 : 0; // the cap stands off the canvas
    const z = across(w, g);
    const arc = arcs(x);
    const outer = z.map((half, k) => {
      const p = V(x, base + RISE[k] * h + proud * (k / 4), s * (half + (half > 0 ? proud : 0)));
      return { p: shift(p, x, s, k), v: arc[k] };
    });
    if (x > OPEN_TO) return outer;
    // Inside: a lip, the lining going down, and the floor.
    const top = outer[4].p;
    const shut = g === 0 && x > 0; // the front end of the opening comes to a point
    const inX = x + (x < -130 ? 6 : 0);
    const lip = shut ? top.clone() : V(inX, top.y - 2, top.z - s * Math.min(4.5, g));
    const mid = shut ? top.clone() : V(inX, (top.y + base) / 2, s * Math.max(0, Math.abs(outer[2].p.z) - 5));
    const foot = shut ? top.clone() : V(inX, base + 5, s * Math.max(0, w - 8));
    const centre = shut ? top.clone() : V(inX, base + 5, 0);
    if (!shut) mid.z = s * Math.min(Math.abs(mid.z), Math.max(0, s * outer[2].p.z - 3));
    return [...outer, { p: lip }, { p: mid }, { p: foot }, { p: centre }];
  };

  for (const s of [1, -1]) {
    const rows = STATIONS.map((x) => section(x, s));
    for (let i = 0; i < STATIONS.length - 1; i++) {
      const x0 = STATIONS[i];
      const x1 = STATIONS[i + 1];
      const cap = x0 >= CAP_FROM;
      const count = Math.min(rows[i].length, rows[i + 1].length) - 1;
      for (let k = 0; k < count; k++) {
        const outside = k < 4;
        const uv = (r, x, j) => {
          const p = rows[r][j].p;
          if (!outside) return swatch('lining', Math.min(1, Math.abs(p.x + 140) / 215), Math.min(1, p.y / 90));
          if (cap) return capUv(x, p.z);
          return flankUv(s, x, rows[r][j].v);
        };
        const c = (r, x, j) => corner(rows[r][j].p, uv(r, x, j));
        const q = [c(i, x0, k), c(i + 1, x1, k), c(i + 1, x1, k + 1), c(i, x0, k + 1)];
        if (s < 0) q.reverse();
        s3.quad(outside && cap ? 1 : 0, ...q);
      }
    }
  }

  // The underside of the front, bared where the sole has come away.
  const front = STATIONS.filter((x) => x >= 14);
  const edge = (x, s) => {
    const p = section(x, s)[0].p;
    return corner(p, swatch('under', (x - 14) / 126, 0.5 + s * 0.4));
  };
  for (let i = 0; i < front.length - 1; i++) {
    s3.quad(0, edge(front[i], 1), edge(front[i], -1), edge(front[i + 1], -1), edge(front[i + 1], 1));
  }
}

// The rubber sole: stays flat on the ground while the upper lifts off it.
function sole(s3, { twist }) {
  const xs = [-142, -137, -124, -95, -55, -15, 25, 60, 90, 116, 131, 139, 143];
  const half = (x) => (x <= -142 || x >= 143 ? 0 : x >= 139 ? 20 : x <= -137 ? 26 : WIDE(x) + 3);
  // Round the outline: the +z side heel to toe, then back along the other.
  const outline = [...xs.map((x) => [x, 1]), ...xs.slice(1, -1).reverse().map((x) => [x, -1])];
  const ring = (inset, y) =>
    outline.map(([x, s]) => {
      const w = Math.max(0, half(x) - inset);
      const end = x <= -142 ? inset : x >= 143 ? -inset : 0;
      const spring = 3 * smoothstep(95, 143, x); // toe turned up off the ground
      return V(x + end, y(x) + spring, s * w + twist * 0.35 * smoothstep(40, 143, x));
    });
  const rings = [
    ring(4, () => 0),
    ring(0, () => 4.5),
    ring(-1.2, (x) => SOLE(x) - 5),
    ring(0.6, (x) => SOLE(x) + 1),
  ];
  const heights = [0, 4.5, 17, 24];
  const around = [0];
  for (let i = 1; i <= outline.length; i++) {
    around.push(around[i - 1] + rings[1][i % outline.length].distanceTo(rings[1][i - 1]));
  }
  const total = around[outline.length];
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < outline.length; i++) {
      const j = (i + 1) % outline.length;
      const c = (ringNo, n, u) => corner(rings[ringNo][n], wall(u / total, heights[ringNo]));
      s3.quad(1, c(r, i, around[i]), c(r, j, around[i + 1]), c(r + 1, j, around[i + 1]), c(r + 1, i, around[i]));
    }
  }
  // Top and bottom, across from one side to the other.
  const n = outline.length;
  for (const [r, up] of [[3, true], [0, false]]) {
    for (let i = 0; i < xs.length - 1; i++) {
      const c = (k) => corner(rings[r][k % n], gum((xs[Math.min(k, n - k)] + 142) / 285, k < xs.length ? 0.1 : 0.9));
      const q = [c(i), c(i + 1), c(n - i - 1), c(n - i)];
      if (!up) q.reverse();
      s3.quad(1, ...q);
    }
  }
}

// The tongue: a padded flap up out of the opening and flopped over.
function tongue(s3, { flop }) {
  const path = [
    [60, 42, 0], [36, 52, 0], [12, 66, 1], [-6, 83, 2 * flop], [-9, 98, 6 * flop],
    [5, 104, 13 * flop], [23, 97, 22 * flop], [36, 83, 30 * flop], [41, 76, 33 * flop],
  ].map((p) => V(...p));
  const wide = [18, 22, 31, 37, 40, 41, 39, 32, 17];
  const rings = path.map((p, i) => {
    const along = path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]).normalize();
    const side = V(0, 0, 1).addScaledVector(along, -along.z).normalize();
    side.applyAxisAngle(along, flop * 0.07 * Math.max(0, i - 3)); // rolls as it flops
    const face = new THREE.Vector3().crossVectors(side, along).normalize(); // the laced side
    const w = wide[i] / 2;
    const t = i < 2 ? 1.2 : 2.8;
    const at = (a, b) => p.clone().addScaledVector(side, a * w).addScaledVector(face, b * t);
    return [at(1, 1), at(-1, 1), at(-1, -1), at(1, -1)];
  });
  const n = path.length - 1;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4;
      // Face 2 is the side against the foot, which the flop turns up: it has the label.
      const name = k === 2 ? 'label' : 'tongue';
      const c = (r, m) => corner(rings[r][m], swatch(name, m === 0 || m === 3 ? 0 : 1, k === 2 ? r / n : 1 - r / n));
      s3.quad(0, c(i, k), c(i, j), c(i + 1, j), c(i + 1, k));
    }
  }
  const end = rings[n].map((p, k) => corner(p, swatch('tongue', k % 2, 0.05 * (k > 1))));
  s3.quad(0, ...end);
}

// A flat lace along `points`, lying against whatever `up` says is beneath it.
function lace(s3, points, steps, up = () => V(0, 1, 0), aglet = false) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const rings = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = curve.getPoint(t);
    const along = curve.getTangent(t);
    const side = new THREE.Vector3().crossVectors(up(p), along).normalize();
    const face = new THREE.Vector3().crossVectors(along, side).normalize();
    const tip = aglet && i === steps ? 0.55 : 1;
    rings.push([
      p.clone().addScaledVector(side, 3.4 * tip),
      p.clone().addScaledVector(face, 1.6),
      p.clone().addScaledVector(side, -3.4 * tip),
      p.clone().addScaledVector(face, -1.6),
    ]);
  }
  const c = (i, k) => corner(rings[i][k], swatch('lace', k / 4, (i % 4) / 4));
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4;
      s3.quad(0, c(i, k), c(i, j), c(i + 1, j), c(i + 1, k));
    }
  }
  s3.quad(0, c(steps, 0), c(steps, 1), c(steps, 2), c(steps, 3));
  s3.quad(0, c(0, 3), c(0, 2), c(0, 1), c(0, 0));
}

// Still threaded through the lower eyelets; both ends pulled out and trailing.
function laces(s3, shape, { trail, hang }) {
  // An eyelet: just outside the opening, on the top of the upper.
  const eyelet = (x, s, lift = 1.5) => {
    const z = across(WIDE(x), OPEN(x));
    const h = TOP(x) - SOLE(x);
    const p = V(x, SOLE(x) + shape.lift(x) + h * 0.96 + lift, s * (z[4] + (z[3] - z[4]) * 0.4));
    return shape.shift(p, x, s, 4);
  };
  for (const [a, sa, b, sb] of [[55, 1, 40, -1], [55, -1, 40, 1], [38, -1, 20, 1]]) {
    const from = eyelet(a, sa);
    const to = eyelet(b, sb);
    const mid = from.clone().lerp(to, 0.5);
    mid.y += 4;
    lace(s3, [from, mid, to], 4);
  }
  // One end drops over the +z side and wanders off along the ground...
  const flank = (p) => (p.y > 8 ? V(0, 0.25, Math.sign(p.z)).normalize() : V(0, 1, 0));
  const start = eyelet(22, 1);
  const out = (x, y, z) => V(x, y, z + (y > 8 ? shape.shift(V(x, y, 0), x, 1, 1).z : 0));
  lace(s3, [start, out(20, 65, 31), out(15, 52, 45), out(10, 30, 47), ...trail.map((p) => V(...p))], 18, flank, true);
  // ...the other hangs down the far side.
  const other = eyelet(38, -1);
  lace(s3, [other, ...hang.map(([x, y, z]) => V(x, y, z + shape.shift(V(x, y, 0), x, -1, 1).z))], 10, flank, true);
}

function shoeGeometry(spec) {
  const shape = giving(spec);
  const s3 = soup();
  sole(s3, spec);
  upper(s3, shape);
  tongue(s3, spec);
  laces(s3, shape, spec);

  const corners = s3.runs.flat();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap((c) => c.p.toArray()), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(corners.flatMap((c) => c.uv), 2));
  geo.computeBoundingBox();
  const centre = geo.boundingBox.getCenter(new THREE.Vector3());
  const halfHeight = (geo.boundingBox.max.y - geo.boundingBox.min.y) / 2;
  geo.translate(-centre.x, -centre.y, -centre.z);
  // Smoothed while still in millimetres: the helper rounds corners to 0.01 units.
  const smooth = toCreasedNormals(geo, THREE.MathUtils.degToRad(44)).scale(0.001, 0.001, 0.001);
  smooth.clearGroups();
  smooth.addGroup(0, s3.runs[0].length, 0);
  smooth.addGroup(s3.runs[0].length, s3.runs[1].length, 1);
  smooth.userData.groundY = halfHeight * 0.001;
  return smooth;
}

const GEOS = [
  { gape: 31, cave: [24, 10], lean: -7, twist: 3, flop: 1, trail: [[14, 6, 50], [30, 2, 54], [55, 2, 50], [80, 2, 53], [104, 2, 50]], hang: [[40, 60, -30], [45, 45, -45], [47, 28, -48], [56, 18, -49]] },
  { gape: 25, cave: [10, 25], lean: 8, twist: -3, flop: -1, trail: [[4, 7, 50], [-18, 2, 53], [-38, 2, 49], [-62, 2, 52], [-88, 2, 50]], hang: [[34, 60, -30], [28, 44, -45], [32, 28, -48], [26, 16, -50]] },
  { gape: 34, cave: [18, 18], lean: 5, twist: 4, flop: 1, trail: [[6, 7, 50], [18, 2, 52], [40, 2, 52], [42, 2, 48], [66, 2, 52]], hang: [[44, 58, -30], [54, 42, -46], [60, 30, -49], [70, 24, -50]] },
  { gape: 28, cave: [26, 13], lean: 6, twist: -2, flop: -1, trail: [[18, 7, 50], [32, 2, 51], [26, 2, 53], [4, 2, 52], [-22, 2, 52]], hang: [[38, 60, -30], [42, 40, -46], [38, 24, -49], [44, 13, -50]] },
].map(shoeGeometry);

// ---------------------------------------------------------------- the canvas

// A running hare, drawn about (0, 0), some 20 across.
function hare(ctx) {
  const blob = (x, y, rx, ry, turn) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
    ctx.fill();
  };
  blob(-1, 1, 7, 3.8, -0.15); // body
  blob(6, -2.5, 3.4, 2.8, 0.2); // head
  blob(3.5, -7, 1.3, 4.2, -0.75); // ears
  blob(6, -7.5, 1.2, 4, -0.35);
  blob(-6.5, 4.5, 4.8, 1.5, -0.55); // hind leg
  blob(6, 4.5, 4.4, 1.3, 0.55); // fore leg
  blob(-8.5, -0.5, 1.8, 1.8, 0); // tail
}

// The maker's badge, a round patch about 34 mm across.
function badge(ctx, x, y, { patch, ink, accent }) {
  ctx.save();
  ctx.translate(x, y);
  const disc = (r, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
  };
  disc(18, ink);
  disc(16.6, patch);
  disc(10.6, accent);
  ctx.fillStyle = patch;
  ctx.save();
  ctx.scale(0.88, 0.88);
  hare(ctx);
  ctx.restore();
  // Lettering round the ring, a letter at a time.
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 5.4px sans-serif';
  const round = (words, from, step, flip) => {
    [...words].forEach((letter, i) => {
      const a = from + (i - (words.length - 1) / 2) * step;
      ctx.save();
      ctx.rotate(a);
      ctx.translate(0, flip ? 13.7 : -13.7);
      ctx.fillText(letter, 0, 0);
      ctx.restore();
    });
  };
  round('HOPWELL', 0, 0.35, false);
  round('FLEET', 0, -0.36, true);
  for (const a of [-1.62, 1.62]) {
    ctx.beginPath();
    ctx.arc(Math.sin(a) * 13.6, -Math.cos(a) * 13.6, 1.1, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function weave(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(20, 20, 24, 0.09)';
  for (let r = y; r < y + h; r += 2) ctx.fillRect(x, r, w, 0.7);
  ctx.fillStyle = 'rgba(244, 240, 228, 0.07)';
  for (let c = x; c < x + w; c += 2) ctx.fillRect(c, y, 0.7, h);
}

// One flank, drawn in millimetres: x along the shoe, v up round it from the sole.
// `s` -1 runs toe to heel.
function flank(ctx, s, skin) {
  const { canvas, accent, stitch, patch } = skin;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, s > 0 ? 0 : SIDE_ROWS, SHEET, SIDE_ROWS);
  ctx.clip();
  ctx.translate(140 * PPM, (s > 0 ? 1 : 2) * SIDE_ROWS);
  ctx.scale(PPM, PPM);
  // `at` puts a point of the shoe on this flank.
  const at = (x, v) => [s * x, -v];
  const path = (points) => {
    ctx.beginPath();
    for (const [x, v] of points) ctx.lineTo(...at(x, v));
  };
  const fill = (points, colour) => {
    path(points);
    ctx.fillStyle = colour;
    ctx.fill();
  };
  const sew = (points, colour = stitch) => {
    path(points);
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1;
    ctx.setLineDash([2.6, 1.6]);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const top = (x) => arcs(x)[4];
  const along = (from, to, f) => {
    const xs = [from, ...STATIONS.filter((x) => x > from && x < to), to];
    return xs.map((x) => [x, f(x)]);
  };

  // The stripe: two slanting bars from the sole up to the lacing.
  for (const [from, wide] of [[-38, 15], [-17, 7]]) {
    fill([[from, -2], [from + wide, -2], [from + wide + 30, 90], [from + 30, 90]], accent);
    sew([[from + 2.2, -2], [from + 32.2, 90]]);
    sew([[from + wide - 2.2, -2], [from + wide + 27.8, 90]]);
  }
  // Heel patch.
  const heel = [[-141, -2], [-103, -2], [-108, 22], [-118, 36], [-141, 42]];
  fill(heel, accent);
  sew([[-106, 0], [-111, 21], [-120, 33], [-140, 38]]);
  // The binding round the ankle.
  const ankle = along(-140, -8, top);
  fill([...ankle.map(([x, v]) => [x, v + 8]), ...ankle.map(([x, v]) => [x, v - 7]).reverse()], accent);
  sew(along(-140, -10, (x) => top(x) - 9.5));
  // The eyelet stay.
  const stay = along(-8, 70, top);
  fill([...stay.map(([x, v]) => [x, v + 8]), [70, top(70) - 4], [58, top(58) - 15], [14, top(14) - 15], [-8, top(-8) - 9]], patch);
  sew([[-8, top(-8) - 7], [14, top(14) - 13], [36, top(36) - 13], [56, top(56) - 13], [69, top(70) - 4]], accent);
  for (const x of [6, 22, 38, 55]) {
    const [cx, cy] = at(x, top(x) - 6);
    for (const [r, colour] of [[4, '#b9b6aa'], [2, '#26242a']]) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fill();
    }
  }
  // Stitching along the sole, and where the vamp meets the quarter.
  sew(along(-100, 97, () => 3));
  sew(along(-100, 97, () => 6.5));
  sew([[70, top(70) - 5], [52, 30], [40, 14], [36, 2]]);
  sew([[73, top(70) - 5], [55, 30], [43, 14], [39, 2]]);
  sew([[93, 0], [93, top(93) + 6]]);
  // Two brass-rimmed air holes.
  for (const x of [8, 19]) {
    const [cx, cy] = at(x, 15);
    for (const [r, colour] of [[3.2, '#b9b6aa'], [1.6, canvas]]) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fill();
    }
  }
  // The badge goes on last, on its own light patch whatever the shoe's colour.
  badge(ctx, ...at(-70, 22), { patch: '#ddd6c0', ink: skin.ink, accent: skin.line });
  ctx.restore();
}

const SKINS = [
  { canvas: '#46546c', accent: '#cfc6ac', patch: '#3b475c', stitch: '#aaa793', lace: '#d5cfbc', ink: '#2c3446', rubber: '#d6d0bd', line: '#9c4a3e' },
  { canvas: '#8d4c43', accent: '#d3c8aa', patch: '#783f39', stitch: '#c3b294', lace: '#d6cdb4', ink: '#47282a', rubber: '#d8d1bb', line: '#3d4a5e' },
  { canvas: '#68704f', accent: '#bd9250', patch: '#575e43', stitch: '#c4bd97', lace: '#d3ccb0', ink: '#333a28', rubber: '#d2ccb6', line: '#7c4a36' },
  { canvas: '#aa8746', accent: '#46535e', patch: '#8f7140', stitch: '#ded0a8', lace: '#47505a', ink: '#33383f', rubber: '#dbd4c0', line: '#46535e' },
  { canvas: '#8b8c86', accent: '#4d7370', patch: '#76786f', stitch: '#d5d2c2', lace: '#b5614c', ink: '#2f4a4a', rubber: '#d5d1c2', line: '#4d7370' },
];

function canvasSheet(skin) {
  const { canvas, accent, lace: cord, ink } = skin;
  return canvasTexture(SHEET, SHEET, (ctx) => {
    ctx.fillStyle = canvas;
    ctx.fillRect(0, 0, SHEET, 160);
    for (const s of [1, -1]) flank(ctx, s, skin);
    weave(ctx, 0, 0, SHEET, 160);

    const block = (name, colour) => {
      ctx.fillStyle = colour;
      ctx.fillRect(...SWATCH[name]);
    };
    // Lining: plain pale drill.
    block('lining', '#a89d85');
    weave(ctx, ...SWATCH.lining);
    // Under the front, where the glue let go: brown lasting cloth and its stitching.
    block('under', '#5f5042');
    weave(ctx, ...SWATCH.under);
    ctx.fillStyle = '#8d7c62';
    for (let x = 3; x < 62; x += 6) {
      ctx.fillRect(x, 229, 3, 1.5);
      ctx.fillRect(x, 249, 3, 1.5);
    }
    // Outside of the tongue: canvas with its edge sewn.
    block('tongue', canvas);
    weave(ctx, ...SWATCH.tongue);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(67, 163, 58, 90);
    // Its inside, with the label near the tip.
    block('label', '#b9ae94');
    weave(ctx, ...SWATCH.label);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(131, 163, 58, 90);
    // The label sits past the fold. The flap stretches this strip to twice its
    // height, so it is drawn squat: rows here are about half a column.
    ctx.fillStyle = '#e2dcc8';
    ctx.fillRect(136, 216, 48, 37);
    ctx.fillStyle = ink;
    ctx.fillRect(138, 218, 44, 9);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = (words, y, size, fill) => {
      ctx.save();
      ctx.translate(160, y);
      ctx.scale(1, 0.6);
      ctx.font = `bold ${size}px sans-serif`;
      ctx.fillStyle = fill;
      ctx.fillText(words, 0, 0, 43);
      ctx.restore();
    };
    text('HOPWELL', 223, 11, '#e2dcc8');
    ctx.save();
    ctx.translate(160, 235);
    ctx.scale(1.1, 0.65);
    ctx.fillStyle = skin.line;
    hare(ctx);
    ctx.restore();
    text('SIZE 9 · EU 43', 244, 7.5, ink);
    text('CANVAS UPPER', 249.5, 6.5, ink);
    // The lace: flat braid.
    block('lace', cord);
    ctx.strokeStyle = 'rgba(30, 28, 30, 0.22)';
    ctx.lineWidth = 2;
    for (let y = 150; y < 260; y += 9) {
      ctx.beginPath();
      ctx.moveTo(192, y);
      ctx.lineTo(256, y + 22);
      ctx.stroke();
    }
  });
}

// ---------------------------------------------------------------- the rubber

function rubberSheet({ rubber, line: stripe, ink }) {
  return canvasTexture(256, 128, (ctx, w) => {
    ctx.fillStyle = rubber;
    ctx.fillRect(0, 0, w, 128);
    // Sole wall: rows 2 (its top) to 52 (the ground), once round from the heel.
    const row = (height) => 52 - (height / 28) * 50;
    const band = (height, thick, colour) => {
      ctx.fillStyle = colour;
      ctx.fillRect(0, row(height), w, thick);
    };
    band(17.5, 5, stripe);
    band(13, 1.6, ink);
    band(24, 2, '#b4ad99');
    // Moulded ribs round the bottom.
    ctx.fillStyle = '#b1aa96';
    for (let x = 1; x < w; x += 4) ctx.fillRect(x, row(8), 1.4, row(2) - row(8));
    band(9.4, 1.2, '#b1aa96');
    // A maker's tab at the heel, which is both ends of the strip, and one each side.
    for (const x of [0, w, w * 0.28, w * 0.72]) {
      ctx.fillStyle = ink;
      ctx.fillRect(x - 17, row(19), 34, row(7) - row(19));
      ctx.fillStyle = rubber;
      ctx.font = 'bold 8.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('HOPWELL', x, row(12.8), 31);
    }
    // Toe cap: rows 58 (tip) to 100, with its moulded rules and a band at the back.
    ctx.strokeStyle = '#b4ad99';
    ctx.lineWidth = 1.2;
    for (let k = -8; k < 16; k++) {
      ctx.beginPath();
      ctx.moveTo(k * 24, 58);
      ctx.lineTo(k * 24 + 60, 86);
      ctx.moveTo(k * 24 + 60, 58);
      ctx.lineTo(k * 24, 86);
      ctx.stroke();
    }
    ctx.fillStyle = rubber;
    ctx.fillRect(0, 86, w, 14);
    ctx.fillStyle = stripe;
    ctx.fillRect(0, 91, w, 4);
    // The bare top and bottom of the sole: gum rubber, with the line of old stitching.
    ctx.fillStyle = '#80684a';
    ctx.fillRect(0, 100, w, 28);
    ctx.strokeStyle = '#b49a74';
    ctx.lineWidth = 1;
    for (let x = 2; x < w; x += 7) {
      ctx.beginPath();
      ctx.moveTo(x, 105);
      ctx.lineTo(x + 4, 108);
      ctx.moveTo(x, 123);
      ctx.lineTo(x + 4, 120);
      ctx.stroke();
    }
  });
}

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

const MATERIALS = SKINS.map((skin) => [
  kind('fabric', { map: canvasSheet(skin), roughness: 0.95 }),
  kind('rubber', { map: rubberSheet(skin), roughness: 0.7 }),
]);

export default function makeOldShoe() {
  const geo = pick(GEOS);
  const obj = new THREE.Mesh(geo, pick(MATERIALS));
  return { obj, groundY: geo.userData.groundY, lie: meta.lie };
}
