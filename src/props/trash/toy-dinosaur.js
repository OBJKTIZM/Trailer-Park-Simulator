import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';

// A cheap hollow vinyl toy dinosaur, thrown out lying on its side: a big
// two-legged meat-eater with its jaws open, or a long-necked four-legged one.
// Every one has been chewed: the tail bitten off, or a leg, the ragged end open
// on the hollow inside. The plastic's colour and its sprayed-on stripes, spots,
// eyes and teeth are the print; the shared weathering layer does the rest.

export const meta = {
  name: 'toy dinosaur',
  ready: true,
  size: [0.205, 0.053, 0.126],
  lie: 'flat',
  notes:
    'Hollow vinyl toy, lying on its side: a two-legged meat-eater (jaws open, little arms) or a long-necked four-legged one, in green, brown or orange with darker sprayed stripes or spots. The tail or one leg is chewed off, the ragged end open. 4 shapes x 2 sides x 3 colours. One mesh, one draw, one texture.',
};

// Built standing in millimetres (the crease finder welds points within 0.01 of a
// unit): x from tail to snout, y up from the soles, z across. Laid on its side
// and shrunk to metres at the end.

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const lerp = THREE.MathUtils.lerp;

// ---------------------------------------------------------------- the two animals

// Spines: [x, y, half height, half width] at each point of the curve.
const REX = {
  body: [
    [-106, 82, 2.8, 2.8],
    [-68, 78, 9.5, 9.5],
    [-46, 76, 14, 13.5],
    [-24, 74.5, 18.5, 17],
    [-2, 73, 23, 20],
    [20, 70, 24, 21],
    [38, 71, 20.5, 18],
    [52, 81, 15, 13.5],
    [60, 92, 12.5, 11.5],
    [66, 101, 13, 11.5],
  ],
  // A big deep box of a head, the eye under a brow bump.
  skull: [
    [60, 104, 15, 12],
    [76, 110, 17.5, 15.5],
    [96, 107.5, 13, 13],
    [118, 102, 7, 9],
  ],
  // The lower jaw, dropped open from its hinge: [along, half height, half width].
  jaw: { hinge: [70, 95], drop: -0.42, rings: [[0, 8, 12.5], [22, 6.5, 11], [46, 4.2, 7.4]] },
  // Legs in a stride, the near one forward: hip, knee, ankle, ball of the foot, toes.
  legs: [
    { z: 15, pts: [[2, 72], [21, 45], [12, 15], [25, 5], [42, 3.2]], r: [[15.5, 12.5], [11, 9.5], [6.4, 6], [4.2, 8], [2.6, 5.6]] },
    { z: -15, pts: [[-2, 72], [8, 44], [-15, 17], [-8, 5], [9, 3.2]], r: [[15.5, 12.5], [11, 9.5], [6.4, 6], [4.2, 8], [2.6, 5.6]] },
  ],
  arms: [
    { z: 12, pts: [[45, 58], [53, 48], [62, 46]], r: [[4.8, 4.8], [3.8, 3.8], [3.1, 3.1]] },
    { z: -12, pts: [[45, 58], [52, 47], [60, 43]], r: [[4.8, 4.8], [3.8, 3.8], [3.1, 3.1]] },
  ],
};

const SAUR = {
  // Tail, barrel of a body, the neck sweeping up and a small head.
  body: [
    [-116, 28, 2.4, 2.4],
    [-74, 50, 10, 9.5],
    [-52, 62, 17, 16],
    [-28, 68, 23, 21],
    [0, 70, 26, 23.5],
    [24, 69, 23, 21],
    [42, 72, 15, 14],
    [53, 84, 9.5, 9],
    [61, 98, 7.5, 7.5],
    [70, 110, 6.6, 6.6],
    [81, 116, 7.8, 7.8],
    [92, 116.5, 7.4, 8],
    [101, 114.5, 4.4, 5],
  ],
  // Pillars, in a walk: [x of the top, lean forward at the foot].
  legs: [
    { z: 15, x: 27, lean: 8 },
    { z: -15, x: 27, lean: -3 },
    { z: 15, x: -27, lean: -8 },
    { z: -15, x: -27, lean: 3 },
  ],
};

// ---------------------------------------------------------------- building

// Triangle soup: each triangle is turned to face `want`, so no bookkeeping of
// winding. A `plain` triangle shows bare plastic (a bitten edge, the inside).
function soup() {
  const tris = [];
  const a = V(0, 0, 0);
  const b = V(0, 0, 0);
  const tri = (want, p, q, r, plain = false) => {
    a.subVectors(q, p);
    b.subVectors(r, p);
    a.cross(b);
    if (a.lengthSq() < 1e-3) return; // no slivers
    if (a.dot(want) < 0) tris.push([p, r, q, plain]);
    else tris.push([p, q, r, plain]);
  };
  return { tris, tri };
}

// A ring of `n` points round `c`, across tangent `T`: `h` along the curve's own
// "up" (in the plane of the side view), `w` across the body (z). The points are
// spaced so each face turns as far as the last, keeping flat ovals smooth.
function ring(c, T, h, w, n, square = 2) {
  const e1 = V(-T.y, T.x, 0);
  if (e1.lengthSq() < 1e-8) e1.set(1, 0, 0);
  e1.normalize();
  const e2 = V(0, 0, 1);
  const pts = Array.from({ length: n }, (_, j) => {
    const f = (j / n) * TAU;
    const a = Math.atan2(w * Math.sin(f), h * Math.cos(f));
    const co = Math.cos(a);
    const si = Math.sin(a);
    const x = Math.sign(co) * Math.abs(co) ** (2 / square);
    const y = Math.sign(si) * Math.abs(si) ** (2 / square);
    return c.clone().addScaledVector(e1, x * h).addScaledVector(e2, y * w);
  });
  return { c: c.clone(), h, w, pts };
}

const pole = (c, n) => {
  const p = c.clone();
  return { c: p, pts: Array.from({ length: n }, () => p) };
};

// Skin between two rings, facing 'out' from the axis, 'in' to it, or a direction.
function band(s3, A, B, want = 'out', plain = false) {
  const n = A.pts.length;
  const mid = V(0, 0, 0);
  for (let j = 0; j < n; j++) {
    const k = (j + 1) % n;
    const [a, b, c, d] = [A.pts[j], A.pts[k], B.pts[k], B.pts[j]];
    let w = want;
    if (!(want instanceof THREE.Vector3)) {
      mid.copy(a).add(b).add(c).add(d).multiplyScalar(0.25);
      w = mid.clone().sub(A.c.clone().add(B.c).multiplyScalar(0.5));
      if (want === 'in') w.negate();
    }
    s3.tri(w, a, b, c, plain);
    s3.tri(w, a, c, d, plain);
  }
}

// A rounded end beyond ring R, going `out`.
function roundEnd(s3, R, out) {
  const r = Math.min(R.h, R.w) * 0.6 + Math.max(R.h, R.w) * 0.25;
  if (r < 4.5) {
    band(s3, R, pole(R.c.clone().addScaledVector(out, 0.75 * r), R.pts.length));
    return;
  }
  const mid = { c: R.c.clone().addScaledVector(out, 0.5 * r), pts: R.pts.map((p) => p.clone().sub(R.c).multiplyScalar(0.74).add(R.c).addScaledVector(out, 0.5 * r)) };
  band(s3, R, mid);
  band(s3, mid, pole(R.c.clone().addScaledVector(out, 0.85 * r), R.pts.length));
}

// A flat sole under ring R (going `out`, downward), its edge rounded over.
function soleEnd(s3, R, out, drop) {
  const step = (scale, down) => ({ c: R.c.clone().addScaledVector(out, down), pts: R.pts.map((p) => p.clone().sub(R.c).multiplyScalar(scale).add(R.c).addScaledVector(out, down)) });
  const round = step(0.94, drop * 0.6);
  const bevel = step(0.74, drop);
  band(s3, R, round);
  band(s3, round, bevel);
  band(s3, bevel, pole(bevel.c, R.pts.length), out);
}

// Bitten off beyond ring R: a ragged lip of the thin wall, open on the hollow.
// The bite rises and falls over a few corners and crushes one side in.
function chewEnd(s3, R, out, seed) {
  const n = R.pts.length;
  const r = (R.h + R.w) / 2;
  const scale = Math.min(1, r / 9);
  const wall = Math.min(1.7, r * 0.2);
  const onAxis = (q) => R.c.clone().addScaledVector(out, q.clone().sub(R.c).dot(out));
  const rim = R.pts.map((p, j) => {
    const th = (j / n) * TAU;
    const g = (2 + 3.4 * Math.sin(2 * th + seed) + 2.2 * Math.sin(3 * th + 2.3 * seed) + 0.8 * Math.sin(4 * th + seed * 5)) * scale;
    const q = p.clone().addScaledVector(out, Math.max(-1.5, g));
    const crush = Math.max(0, Math.sin(th + seed * 1.7)) ** 3 * 0.3;
    return q.lerp(onAxis(q), crush);
  });
  const lip = { c: R.c.clone().addScaledVector(out, 1.6 * scale), pts: rim };
  band(s3, R, lip);
  const inside = rim.map((q) => {
    const c = onAxis(q);
    const d = q.clone().sub(c);
    return c.addScaledVector(d, Math.max(0.2, 1 - wall / d.length())).addScaledVector(out, -0.5);
  });
  const inner = { c: lip.c.clone().addScaledVector(out, -0.5), pts: inside };
  band(s3, lip, inner, out, true);
  const depth = r * 1.3;
  const deep = { c: R.c.clone().addScaledVector(out, -depth), pts: inside.map((q) => q.clone().addScaledVector(out, -depth - 1).lerp(R.c.clone().addScaledVector(out, -depth), 0.15)) };
  band(s3, inner, deep, 'in', true);
  band(s3, deep, pole(R.c.clone().addScaledVector(out, -depth - r * 0.3), n), out, true);
}

// A tube along a curve through `pts` ([x, y]) at depth `z`, with [h, w] at each.
// Rings at every point and at `extra` params; it runs from `from` to `to` of the
// curve, and each end is 'open' (buried in another part), 'round', 'sole' or
// 'chew'.
function tube(s3, pts, secs, { z = 0, n = 12, square = 2, from = 0, to = 1, start = 'open', end = 'round', extra = [], seed = 1 } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => V(x, y, z)), false, 'centripetal');
  const N = pts.length - 1;
  const sec = (t) => {
    const f = t * N;
    const i = Math.min(N - 1, Math.floor(f));
    const k = f - i;
    return [lerp(secs[i][0], secs[i + 1][0], k), lerp(secs[i][1], secs[i + 1][1], k)];
  };
  const ts = [from, to];
  for (let i = 0; i <= N; i++) ts.push(i / N);
  ts.push(...extra);
  const params = [...new Set(ts)].filter((t) => t >= from && t <= to).sort((a, b) => a - b).filter((t, i, all) => i === 0 || t - all[i - 1] > 0.01 / N);
  const rings = params.map((t) => {
    const [h, w] = sec(t);
    return ring(curve.getPoint(t), curve.getTangent(t), h, w, n, square);
  });
  for (let i = 0; i < rings.length - 1; i++) band(s3, rings[i], rings[i + 1]);
  const tangent = (t) => curve.getTangent(t);
  const finish = (kind, R, out) => {
    if (kind === 'round') roundEnd(s3, R, out);
    if (kind === 'chew') chewEnd(s3, R, out, seed);
    if (kind === 'sole') soleEnd(s3, R, out, 2);
  };
  finish(start, rings[0], tangent(params[0]).negate());
  finish(end, rings[rings.length - 1], tangent(params[params.length - 1]));
  return { curve, sec };
}

// The param of a curve where it crosses x (or y) = value, searched along it.
function paramAt(pts, axis, value) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => V(x, y, 0)), false, 'centripetal');
  let best = 0;
  let gap = Infinity;
  for (let i = 0; i <= 400; i++) {
    const p = curve.getPoint(i / 400);
    const d = Math.abs((axis === 'x' ? p.x : p.y) - value);
    if (d < gap) {
      gap = d;
      best = i / 400;
    }
  }
  return best;
}

const split = (rows) => [rows.map(([x, y]) => [x, y]), rows.map(([, , h, w]) => [h, w])];

function rex(s3, chew) {
  const [spine, secs] = split(REX.body);
  const tailCut = chew === 'tail' ? paramAt(spine, 'x', -60) : 0;
  tube(s3, spine, secs, { from: tailCut, start: chew === 'tail' ? 'chew' : 'round', end: 'open', seed: 2.1 });
  const [skull, skullSecs] = split(REX.skull);
  tube(s3, skull, skullSecs, { square: 2.5, start: 'round', end: 'round' });
  const { hinge, drop, rings } = REX.jaw;
  const d = V(Math.cos(drop), Math.sin(drop));
  const up = V(-d.y, d.x);
  const jawPts = rings.map(([s, h]) => [hinge[0] + d.x * s - up.x * h, hinge[1] + d.y * s - up.y * h]);
  tube(s3, jawPts, rings.map(([, h, w]) => [h, w]), { n: 10, square: 2.3, start: 'round', end: 'round' });
  REX.legs.forEach((leg, i) => {
    const bitten = chew === 'leg' && i === 0;
    tube(s3, leg.pts, leg.r, { z: leg.z, to: bitten ? 0.42 : 1, end: bitten ? 'chew' : 'round', extra: [0.125], seed: 4.4 });
  });
  for (const arm of REX.arms) tube(s3, arm.pts, arm.r, { z: arm.z, n: 6, end: 'round' });
}

function saurLeg({ x, lean }) {
  return [[x, 60], [x + lean, 10], [x + lean, 2.5]];
}
const SAUR_LEG_R = [[11.5, 11], [8, 8], [9, 9]];

function saur(s3, chew) {
  const [spine, secs] = split(SAUR.body);
  const tailCut = chew === 'tail' ? paramAt(spine, 'x', -76) : 0;
  tube(s3, spine, secs, { from: tailCut, start: chew === 'tail' ? 'chew' : 'round', end: 'round', seed: 5.3 });
  SAUR.legs.forEach((leg, i) => {
    const pts = saurLeg(leg);
    const bitten = chew === 'leg' && i === 0;
    tube(s3, pts, SAUR_LEG_R, { z: leg.z, to: bitten ? paramAt(pts, 'y', 28) : 1, end: bitten ? 'chew' : 'sole', seed: 1.3 });
  });
}

// ---------------------------------------------------------------- the print's layout

// One canvas, 256 x 256: a row per colour, and in each row a side view of each
// animal (meat-eater left, long-neck right) at about a pixel to 2 mm. Every
// surface takes its paint straight from the side, so both flanks match.
const XMIN = -135;
const YMAX = 150;
const K = 128 / 260;
const ROW = 256 / 3;
const uvOf = (species, x, y) => [(species * 128 + (x - XMIN) * K) / 256, 1 - ((YMAX - y) * K) / ROW];
// Bare plastic: a spot of each side view that nothing is painted near.
const PLAIN = [uvOf(0, -122, 28), uvOf(1, -112, 112)];

// ---------------------------------------------------------------- laying it down

// Resting as it would: tip and roll it until its middle (by area: it is a thin
// shell) is as low as it goes.
function settle(tris, points) {
  const centre = V(0, 0, 0);
  let total = 0;
  const e = V(0, 0, 0);
  const f = V(0, 0, 0);
  for (const [p, q, r] of tris) {
    const area = e.subVectors(q, p).cross(f.subVectors(r, p)).length();
    centre.addScaledVector(p.clone().add(q).add(r), area / 3);
    total += area;
  }
  centre.multiplyScalar(1 / total);
  const turn = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const v = V(0, 0, 0);
  const height = (rx, rz) => {
    turn.setFromEuler(euler.set(rx, 0, rz));
    let low = Infinity;
    for (const p of points) low = Math.min(low, v.copy(p).sub(centre).applyQuaternion(turn).y);
    return -low;
  };
  let rx = 0;
  let rz = 0;
  let best = height(rx, rz);
  for (let step = 0.08; step > 0.002; step /= 2) {
    for (let moved = true, k = 0; moved && k < 40; k++) {
      moved = false;
      for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const h = height(rx + dx, rz + dz);
        if (h < best - 1e-6) {
          best = h;
          rx += dx;
          rz += dz;
          moved = true;
        }
      }
    }
  }
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz));
}

function dinoGeometry(species, chew, mirror) {
  const s3 = soup();
  (species === 0 ? rex : saur)(s3, chew);
  const corners = [];
  const uvs = [];
  for (const [p, q, r, plain] of s3.tris) {
    for (const c of [p, q, r]) {
      corners.push(c);
      uvs.push(...(plain ? PLAIN[species] : uvOf(species, c.x, c.y)));
    }
  }
  const unique = [...new Set(corners)];
  // On its side: the +z flank up, the legs toward +z.
  for (const p of unique) p.set(p.x, p.z, -p.y);
  const turn = settle(s3.tris, unique);
  for (const p of unique) p.applyQuaternion(turn);

  const positions = corners.flatMap((c) => [c.x, c.y, mirror ? -c.z : c.z]);
  if (mirror) {
    // Lying on its other flank: mirrored, so swap two corners of every triangle.
    for (let i = 0; i < positions.length; i += 9) {
      for (let k = 0; k < 3; k++) [positions[i + 3 + k], positions[i + 6 + k]] = [positions[i + 6 + k], positions[i + 3 + k]];
    }
    for (let i = 0; i < uvs.length; i += 6) {
      for (let k = 0; k < 2; k++) [uvs[i + 2 + k], uvs[i + 4 + k]] = [uvs[i + 4 + k], uvs[i + 2 + k]];
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  const centre = box.getCenter(V(0, 0, 0));
  const half = (box.max.y - box.min.y) / 2;
  geo.translate(-centre.x, -centre.y, -centre.z);
  const smooth = toCreasedNormals(geo, THREE.MathUtils.degToRad(50)).scale(0.001, 0.001, 0.001);
  smooth.userData.groundY = half * 0.001;
  return smooth;
}

// Which animal, what was bitten off, and which flank it lies on. The order puts
// the green meat-eater with its leg bitten off on the library's first copy.
const SHAPES = [
  [1, 'tail', false],
  [0, 'tail', true],
  [1, 'leg', true],
  [0, 'leg', false],
  [1, 'leg', false],
  [0, 'leg', true],
  [0, 'tail', false],
  [1, 'tail', true],
].map(([species, chew, mirror]) => dinoGeometry(species, chew, mirror));

// ---------------------------------------------------------------- the print

// Moulded in a colour, sprayed darker along the back; painted eyes, teeth, claws.
const COLOURS = [
  { base: '#c4682c', dark: '#7d3a1c' },
  { base: '#5d7d38', dark: '#34501f' },
  { base: '#7a5838', dark: '#432f1d' },
];
const IRIS = '#d6b13a';
const PUPIL = '#1b1916';
const TOOTH = '#ebe5d2';
const MOUTH = '#8e3a34';
const CLAW = '#e2d8bd';

// A point and its "up" across the curve, half height there, at param t.
function along(rows, t) {
  const [pts, secs] = split(rows);
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => V(x, y)), false, 'centripetal');
  const N = pts.length - 1;
  const f = Math.min(N - 1e-6, t * N);
  const i = Math.floor(f);
  const T = curve.getTangent(t);
  return { c: curve.getPoint(t), T, up: V(-T.y, T.x).normalize(), h: lerp(secs[i][0], secs[i + 1][0], f - i) };
}

function poly(ctx, points, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fill();
}

function oval(ctx, x, y, rx, ry, colour, turn = 0) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
  ctx.fill();
}

const at = (s, c, T, up, a, b) => c.clone().addScaledVector(T, a).addScaledVector(up, b);

function paintRex(ctx, { dark }) {
  // Tiger stripes down from the ridge of the back.
  for (let t = 0.1; t < 0.9; t += 0.071) {
    const { c, T, up, h } = along(REX.body, t);
    const top = h + 5;
    const wide = 0.28 * h + 1.4;
    poly(ctx, [at(0, c, T, up, -wide, top), at(0, c, T, up, wide, top), at(0, c, T, up, wide * 0.4, h * 0.55), at(0, c, T, up, -wide * 0.25 - h * 0.22, h * 0.02)], dark);
  }
  // The head: a dark brow and crown, the eye, a nostril.
  for (const t of [0.12, 0.3]) {
    const { c, T, up, h } = along(REX.skull, t);
    poly(ctx, [at(0, c, T, up, -3, h + 4), at(0, c, T, up, 3, h + 4), at(0, c, T, up, 1, h * 0.62), at(0, c, T, up, -2.5, h * 0.55)], dark);
  }
  const eye = along(REX.skull, 0.44);
  const e = at(0, eye.c, eye.T, eye.up, 0, eye.h * 0.36);
  oval(ctx, e.x - 0.5, e.y + 3.6, 5.2, 2, dark, -0.15);
  oval(ctx, e.x, e.y, 3.6, 3.1, IRIS);
  oval(ctx, e.x + 0.3, e.y, 1.3, 2.7, PUPIL);
  const nose = along(REX.skull, 0.9);
  const ns = at(0, nose.c, nose.T, nose.up, 1, nose.h * 0.35);
  oval(ctx, ns.x, ns.y, 1.6, 1, PUPIL, -0.2);

  // The mouth: red between the jaws, a row of teeth on each lip.
  const lipTop = [];
  for (let t = 0.22; t <= 1.001; t += 0.065) {
    const { c, up, h } = along(REX.skull, Math.min(1, t));
    lipTop.push(c.clone().addScaledVector(up, -h));
  }
  const { hinge, drop, rings } = REX.jaw;
  const d = V(Math.cos(drop), Math.sin(drop));
  const jawUp = V(-d.y, d.x);
  const lipLow = [];
  for (let s = 0; s <= rings[rings.length - 1][0] + 3; s += 3) lipLow.push(V(hinge[0] + d.x * s, hinge[1] + d.y * s));
  poly(ctx, [...lipTop.map((p) => p.clone().add(V(0, 1.2))), ...lipLow.slice().reverse().map((p) => p.clone().addScaledVector(jawUp, -1.2))], MOUTH);
  const skull = new THREE.CatmullRomCurve3(lipTop);
  for (let k = 0; k < 8; k++) {
    const p = skull.getPoint(0.12 + k * 0.11);
    poly(ctx, [p.clone().add(V(-1.5, 3.4)), p.clone().add(V(1.5, 3.4)), p.clone().add(V(0.2, 0.2))], TOOTH);
  }
  for (let k = 0; k < 7; k++) {
    const p = V(hinge[0], hinge[1]).addScaledVector(d, 9 + k * 4.6);
    poly(ctx, [p.clone().addScaledVector(d, -1.4).addScaledVector(jawUp, -3), p.clone().addScaledVector(d, 1.4).addScaledVector(jawUp, -3), p.clone().addScaledVector(jawUp, -0.2)], TOOTH);
  }
  // Claws on the toes and the little hands.
  for (const leg of REX.legs) {
    const [x, y] = leg.pts[leg.pts.length - 1];
    oval(ctx, x + 1.5, y, 4.5, 3.2, CLAW);
  }
  for (const arm of REX.arms) {
    const [x, y] = arm.pts[arm.pts.length - 1];
    oval(ctx, x + 2.4, y - 0.5, 2.4, 2.2, CLAW);
  }
}

function paintSaur(ctx, { dark }) {
  // Two rows of spots along the back, the neck and the tail.
  let k = 0;
  for (let t = 0.06; t < 0.8; t += 0.032, k++) {
    const { c, T, up, h } = along(SAUR.body, t);
    const r = 0.2 * h + 1;
    const p = at(1, c, T, up, 0, h * (k % 2 ? 0.75 : 0.38));
    oval(ctx, p.x, p.y, r * 1.35, r, dark, Math.atan2(T.y, T.x));
  }
  const head = along(SAUR.body, 0.875);
  const e = at(1, head.c, head.T, head.up, 0.5, head.h * 0.3);
  oval(ctx, e.x, e.y, 2.5, 2.2, IRIS);
  oval(ctx, e.x + 0.3, e.y, 1, 1.9, PUPIL);
  const snout = along(SAUR.body, 0.96);
  const m0 = at(1, snout.c, snout.T, snout.up, -6, -snout.h * 0.3);
  const m1 = at(1, snout.c, snout.T, snout.up, 4, -snout.h * 0.15);
  ctx.strokeStyle = PUPIL;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(m0.x, m0.y);
  ctx.quadraticCurveTo((m0.x + m1.x) / 2, m0.y - 1, m1.x, m1.y);
  ctx.stroke();
  const ns = at(1, snout.c, snout.T, snout.up, 3, snout.h * 0.45);
  oval(ctx, ns.x, ns.y, 1, 0.7, PUPIL);
}

const PRINT = canvasTexture(256, 256, (ctx) => {
  COLOURS.forEach((colour, row) => {
    for (const species of [0, 1]) {
      ctx.save();
      ctx.fillStyle = colour.base;
      ctx.fillRect(species * 128, row * ROW, 128, ROW);
      ctx.beginPath();
      ctx.rect(species * 128, row * ROW, 128, ROW);
      ctx.clip();
      ctx.translate(species * 128 - XMIN * K, row * ROW + YMAX * K);
      ctx.scale(K, -K);
      (species === 0 ? paintRex : paintSaur)(ctx, colour);
      ctx.restore();
    }
  });
});

const PLASTICS = COLOURS.map((_, row) => {
  const map = PRINT.clone();
  map.repeat.set(1, 1 / 3);
  map.offset.set(0, 1 - (row + 1) / 3);
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.5 });
  material.userData.weather = 'plastic';
  return material;
});

// ---------------------------------------------------------------- a copy

export default function makeToyDinosaur() {
  const plastic = pick(PLASTICS);
  const geo = pick(SHAPES);
  const obj = new THREE.Mesh(geo, plastic);
  return { obj, groundY: geo.userData.groundY, lie: meta.lie };
}
