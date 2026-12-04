import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, smoothstep, TAU } from '../../util.js';

// One leather-palm work glove, thrown out and dried stiff. Clean print: the curled
// fingers, the squashed cuff and the fingertip worn through are all shape; nothing
// is worn on.

export const meta = {
  name: 'work glove',
  ready: true,
  size: [0.23, 0.06, 0.13],
  lie: 'flat',
  notes: 'One leather-palm work glove, left or right, dried stiff: lying on its back with the fingers curled up, or face down propped on its curled fingers. A fingertip (or the thumb) is always worn through, the lining showing. Built as 4 shapes x left/right, 9 colourways. One mesh, two draws (canvas, leather: both fabric).',
};

// ---------------------------------------------------------------- measurements
// Built in millimetres, as a right hand lying face down: x from the cuff (-124) to
// the fingertips, y up out of the back of the hand, z across with the thumb toward
// -z. A left hand is the same with z turned round. Shrunk to metres at the end.

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// The hand, wrist to knuckles: [x, half width, half thickness].
const PALM = [
  [-50, 43, 10.5],
  [-15, 49, 12.5],
  [15, 51, 12],
  [38, 50, 10.5],
  [52, 47, 9],
];
const PALM_TIP = 60;

// The cuff, wrist to mouth: [x, half width, half thickness].
const CUFF = [
  [-43, 42, 9.5],
  [-46, 46, 12.5],
  [-52, 52, 14.5],
  [-74, 55, 15.5],
  [-96, 58, 15],
  [-116, 60, 14],
];
const MOUTH = -116;

// The fingers, index to little: where each leaves the hand, how wide, how it
// splays, and its three bones.
const FINGERS = [
  { at: [52, -36], wide: 24, splay: -0.09, bones: [32, 20, 18] },
  { at: [56, -12], wide: 25, splay: -0.02, bones: [36, 22, 19] },
  { at: [53, 12], wide: 24, splay: 0.05, bones: [33, 21, 18] },
  { at: [46, 35], wide: 21, splay: 0.15, bones: [25, 16, 15] },
];
const THUMB = { from: [-14, -6, -26], dir: [0.74, -0.3, -0.6], toward: [0.1, -0.75, 0.65], wide: 30, bones: [22, 21, 19] };

// ---------------------------------------------------------------- where the print is

// Canvas sheet, 256 x 256: the back of the hand at a pixel to the millimetre in
// the top left (columns across z, rows down x, so it reads seen from above with
// the fingers away), the lining top right, the cuff all along the bottom half.
const CANVAS_UV = {
  back: (x, z) => [(z + 64) / 256, 1 - (64 - x) / 256],
  lining: (a, b) => [(132 + a * 120) / 256, 1 - (4 + b * 56) / 256],
  cuff: (around, x) => [around, 1 - (128 + ((-46 - x) / (-46 - MOUTH)) * 126) / 256],
};
// Leather sheet, 256 x 128: the palm the same way as the back on the left, the
// fingers on the right (around, then along).
const LEATHER_UV = {
  palm: (x, z) => [(z + 64) / 256, 1 - (64 - x) / 128],
  finger: (around, along) => [(130 + around * 124) / 256, 1 - (2 + Math.min(along, 124)) / 128],
};
const CANVAS = 0;
const LEATHER = 1;

// ---------------------------------------------------------------- shape

// Triangle soup in two runs: 0 canvas, 1 leather. Each triangle is turned to face
// `want`, so mirrored and flipped parts need no bookkeeping.
function soup() {
  const runs = [[], []];
  const a = V(0, 0, 0);
  const b = V(0, 0, 0);
  const tri = (mat, want, p, q, r) => {
    a.subVectors(q.p, p.p);
    b.subVectors(r.p, p.p);
    a.cross(b);
    if (a.lengthSq() < 1e-3) return;
    if (a.dot(want) < 0) runs[mat].push(p, r, q);
    else runs[mat].push(p, q, r);
  };
  return { runs, tri };
}

// A ring: `n` points round centre `c`, `ew` across and `et` through, as a rounded
// box when `square` is above 2. A pole is a ring of one point repeated.
// `even` spaces the points so each face turns as far from the last as any other:
// a flat oval keeps every fold under the worn-edge angle.
function ring(c, ew, et, hw, ht, n, square = 2, even = false) {
  const pts = Array.from({ length: n }, (_, j) => {
    const f = (j / n) * TAU;
    const a = even ? Math.atan2(ht * Math.sin(f), hw * Math.cos(f)) : f;
    const co = Math.cos(a);
    const si = Math.sin(a);
    const x = Math.sign(co) * Math.abs(co) ** (2 / square);
    const y = Math.sign(si) * Math.abs(si) ** (2 / square);
    return c.clone().addScaledVector(ew, x * hw).addScaledVector(et, y * ht);
  });
  return { c, pts };
}
const pole = (c, n) => {
  const p = c.clone();
  return { c: p, pts: Array.from({ length: n }, () => p) };
};

// Skin between rings. `bands[i]` says the material, the texture place
// `uv(ring, j)` and which way the faces look: 'out' from the axis, 'in' to it, or
// a direction.
function loft(s3, rings, bands) {
  const mid = V(0, 0, 0);
  for (let i = 0; i < rings.length - 1; i++) {
    const A = rings[i];
    const B = rings[i + 1];
    const n = A.pts.length;
    const { mat, uv, want = 'out' } = bands[i];
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      const c = (R, ri, jj, kk) => ({ p: R.pts[kk], uv: uv(ri, jj) });
      const a = c(A, i, j, j);
      const b = c(A, i, j + 1, k);
      const cc = c(B, i + 1, j + 1, k);
      const d = c(B, i + 1, j, j);
      let w = want;
      if (!(want instanceof THREE.Vector3)) {
        mid.copy(a.p).add(b.p).add(cc.p).add(d.p).multiplyScalar(0.25);
        w = mid.clone().sub(A.c.clone().add(B.c).multiplyScalar(0.5));
        if (want === 'in') w.negate();
      }
      // Pick the face from its own two halves where a quad is folded.
      s3.tri(mat, w, a, b, cc);
      s3.tri(mat, w, a, cc, d);
    }
  }
}

// A smooth number from a seed, the same every load: -1..1.
const wobble = (k) => Math.sin(k * 12.9898 + 4.1) * Math.cos(k * 7.233 + 1.7);

const ALONG = 12; // sides round a finger

// A finger or thumb: from `base` (buried in the hand) along `dir`, curling toward
// `toward` by `bends` at its three joints. `hole` wears the tip through.
function finger(s3, { base, dir, toward, wide, thick, bones, bends, hole, holeTilt = 0.5, enter = 12, root = 1.08 }) {
  const d = dir.clone().normalize();
  const b = toward.clone().addScaledVector(d, -toward.dot(d)).normalize();
  const ew = d.clone().cross(b).normalize(); // the hinge of every joint
  const rings = [];
  const alongs = [];
  let along = 0;
  const p = base.clone();
  const hw = wide / 2;
  const ht = (wide * thick) / 2;
  const put = (sw, st = sw) => {
    rings.push(ring(p.clone(), ew, b.clone(), hw * sw, ht * st, ALONG, 2, true));
    alongs.push(along);
  };
  const bend = (angle) => {
    d.applyAxisAngle(ew, angle);
    b.applyAxisAngle(ew, angle);
  };
  const go = (len) => {
    p.addScaledVector(d, len);
    along += len;
  };
  // A joint: half the bend either side of its ring, so the knuckle is mitred.
  const joint = (angle, sw, st) => {
    bend(angle / 2);
    put(sw, st);
    bend(angle / 2);
  };
  put(root, root > 1.1 ? 0.85 : root * 1.06); // buried in the hand
  go(enter);
  joint(bends[0], 1, 1);
  go(bones[0]);
  joint(bends[1], 0.96, 0.98);
  go(bones[1]);
  joint(bends[2], 0.92, 0.94);
  go(bones[2] - wide * (hole ? 0.4 : 0.3));
  put(0.88, 0.9);
  const leather = (from, to) =>
    Array.from({ length: to - from }, () => ({
      mat: LEATHER,
      uv: (ri, j) => LEATHER_UV.finger(j / ALONG, alongs[ri]),
    }));
  if (!hole) {
    go(wide * 0.3);
    rings.push(pole(p, ALONG));
    alongs.push(along);
    loft(s3, rings, leather(0, rings.length - 1));
    return;
  }
  // Worn through: a ragged mouth facing a little back, a lip, and the lining
  // inside.
  go(wide * 0.22);
  const n = d.clone().applyAxisAngle(ew, -holeTilt);
  const et = b.clone().applyAxisAngle(ew, -holeTilt);
  const mouth = ring(p.clone(), ew, et, hw * 0.8, ht * 0.8, ALONG, 2, true);
  mouth.pts.forEach((q, j) => q.addScaledVector(n, wobble(j + hole * 3) * 2.4));
  rings.push(mouth);
  alongs.push(along + 2);
  loft(s3, rings, leather(0, rings.length - 1));
  const lip = { c: mouth.c, pts: mouth.pts.map((q) => q.clone().lerp(mouth.c, 0.2)) };
  const pocket = ring(mouth.c.clone().addScaledVector(n, -7), ew, et, hw * 0.5, ht * 0.48, ALONG);
  const bottom = pole(mouth.c.clone().addScaledVector(n, -10), ALONG);
  const lining = (ri, j) => CANVAS_UV.lining(j / ALONG, ri / 3);
  loft(s3, [mouth, lip, pocket, bottom], [
    { mat: LEATHER, uv: (ri, j) => LEATHER_UV.finger(j / ALONG, along + 4), want: n },
    { mat: CANVAS, uv: lining, want: 'in' },
    { mat: CANVAS, uv: lining, want: n },
  ]);
}

// Dried in the shape it was dropped in: the hand cupped across, and folded
// toward the palm about a line across it at `foldAt`.
function dry(points, { cup = 0, fold = 0, foldAt = 10 }) {
  const axis = V(0, 0, 1);
  const pivot = V(foldAt, -12, 0);
  for (const p of points) {
    const w = smoothstep(-48, -20, p.x);
    p.y -= cup * w * Math.min(1.4, (p.z / 50) ** 2) * 12;
    const a = fold * smoothstep(foldAt - 12, foldAt + 12, p.x);
    if (a) p.sub(pivot).applyAxisAngle(axis, -a).add(pivot);
  }
}

// Half width and thickness of the hand at x.
function palmAt(x) {
  let i = 0;
  while (i < PALM.length - 2 && x > PALM[i + 1][0]) i++;
  const [x0, w0, t0] = PALM[i];
  const [x1, w1, t1] = PALM[i + 1];
  const t = Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
  return [w0 + (w1 - w0) * t, t0 + (t1 - t0) * t];
}

const PALM_SIDES = 10;

function hand(s3, side) {
  const ew = V(0, 0, side);
  const up = V(0, 1, 0);
  const n = PALM_SIDES;
  const rings = [pole(V(PALM[0][0] - 3, 0, 0), n)];
  for (const [x, hw, ht] of PALM) rings.push(ring(V(x, 0, 0), ew, up, hw, ht, n, 3));
  rings.push(pole(V(PALM_TIP, -1, 0), n));
  const last = rings.length - 2;
  // Back of the hand in canvas; the palm, the edges and the knuckle strap in
  // leather. Decided face by face, by where it looks.
  for (let i = 0; i <= last; i++) {
    const A = rings[i];
    const B = rings[i + 1];
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      const canvas = Math.sin(((j + 0.5) / n) * TAU) > 0.5 && i >= 1 && i < last - 1;
      const at = (p) => ({ p, uv: canvas ? CANVAS_UV.back(p.x, p.z) : LEATHER_UV.palm(p.x, p.z) });
      const c = [at(A.pts[j]), at(A.pts[k]), at(B.pts[k]), at(B.pts[j])];
      let w;
      if (i === 0) w = V(-1, 0, 0);
      else if (i === last) w = V(1, 0, 0);
      else w = c.reduce((acc, q) => acc.add(q.p), V(0, 0, 0)).multiplyScalar(0.25).sub(A.c.clone().add(B.c).multiplyScalar(0.5));
      const mat = canvas ? CANVAS : LEATHER;
      s3.tri(mat, w, c[0], c[1], c[2]);
      s3.tri(mat, w, c[0], c[2], c[3]);
    }
  }
}

const CUFF_SIDES = 10;

// The cuff, `droop` radians bent at the wrist and `twist` turned about its
// length by the mouth, which is squashed by `pinch`.
function cuff(s3, hand, { droop = 0, pinch = 0, twist = 0 }) {
  const pivot = V(-50, 0, 0);
  const axis = V(0, 0, 1);
  const ew = V(0, 0, hand);
  const rings = [];
  const xs = [];
  CUFF.forEach(([x, hw, ht], i) => {
    const t = Math.max(0, (-x - 50) / (-50 - MOUTH));
    const angle = droop * t;
    const c = V(x, 0, 0).sub(pivot).applyAxisAngle(axis, angle).add(pivot);
    const et = V(0, 1, 0).applyAxisAngle(axis, angle);
    const r = ring(c, ew, et, hw, ht * (1 - pinch * t * 0.5), CUFF_SIDES, 2.6);
    // Squashed: the top pressed down toward the mouth.
    r.pts.forEach((p, j) => {
      const s = Math.sin((j / CUFF_SIDES) * TAU);
      if (s > 0) p.addScaledVector(et, -pinch * t * ht * 0.55 * s * s);
      p.sub(c).applyAxisAngle(V(1, 0, 0), twist * t * hand).add(c);
    });
    rings.push(r);
    xs.push(x);
  });
  const around = (j) => j / CUFF_SIDES;
  const outer = rings.slice(0, -1).map(() => ({ mat: CANVAS, uv: (ri, j) => CANVAS_UV.cuff(around(j), xs[ri]) }));
  outer[0].want = 'out';
  loft(s3, rings, outer);
  // The mouth: the bound edge turned in, and the lining a little way inside.
  const mouth = rings[rings.length - 1];
  const out = mouth.c.clone().sub(rings[rings.length - 2].c).normalize();
  const lip = { c: mouth.c, pts: mouth.pts.map((p) => p.clone().lerp(mouth.c, 0.07).addScaledVector(out, -0.5)) };
  const inside = { c: mouth.c.clone().addScaledVector(out, -24), pts: lip.pts.map((p) => p.clone().addScaledVector(out, -24).lerp(mouth.c.clone().addScaledVector(out, -24), 0.12)) };
  const bottom = pole(mouth.c.clone().addScaledVector(out, -30), CUFF_SIDES);
  const lining = (ri, j) => CANVAS_UV.lining(around(j), ri / 3);
  loft(s3, [mouth, lip, inside, bottom], [
    { mat: CANVAS, uv: (ri, j) => CANVAS_UV.cuff(around(j), MOUTH + 1), want: out },
    { mat: CANVAS, uv: lining, want: 'in' },
    { mat: CANVAS, uv: lining, want: out },
  ]);
}

// Resting as it would: tip and roll it until its middle is as low as it goes.
function settle(points) {
  const centre = points.reduce((acc, p) => acc.add(p), V(0, 0, 0)).multiplyScalar(1 / points.length);
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = V(0, 0, 0);
  const height = (rx, rz) => {
    q.setFromEuler(e.set(rx, 0, rz));
    let low = Infinity;
    for (const p of points) low = Math.min(low, v.copy(p).sub(centre).applyQuaternion(q).y);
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

function gloveGeometry(spec, side) {
  const s3 = soup();
  hand(s3, side);
  FINGERS.forEach((f, i) => {
    const dir = V(Math.cos(f.splay), 0, Math.sin(f.splay) * side);
    finger(s3, {
      base: V(f.at[0], -1, f.at[1] * side).addScaledVector(dir, -12),
      dir,
      toward: V(0, -1, 0),
      wide: f.wide,
      thick: spec.flat?.[i] ?? 0.68,
      bones: f.bones,
      bends: spec.curl[i],
      hole: spec.hole === i ? i + 1 : 0,
      holeTilt: spec.holeTilt,
    });
  });
  dry(new Set(s3.runs.flat().map((c) => c.p)), spec);
  cuff(s3, side, spec.cuff ?? {});
  const t = THUMB;
  finger(s3, {
    base: V(t.from[0], t.from[1], t.from[2] * side),
    dir: V(t.dir[0], t.dir[1], t.dir[2] * side),
    toward: V(t.toward[0], t.toward[1], t.toward[2] * side),
    wide: t.wide,
    thick: 0.74,
    bones: t.bones,
    bends: spec.thumb,
    hole: spec.hole === 4 ? 5 : 0,
    holeTilt: spec.holeTilt,
    enter: 24,
    root: 1.3,
  });

  // Face up or face down, then let it settle.
  const corners = s3.runs.flat();
  const unique = [...new Set(corners.map((c) => c.p))];
  if (spec.up) for (const p of unique) p.set(p.x, -p.y, -p.z);
  const turn = settle(unique);
  for (const p of unique) p.applyQuaternion(turn);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap((c) => c.p.toArray()), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(corners.flatMap((c) => c.uv), 2));
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  const centre = box.getCenter(V(0, 0, 0));
  const halfHeight = (box.max.y - box.min.y) / 2;
  geo.translate(-centre.x, -centre.y, -centre.z);
  // Smoothed while still in millimetres: the helper welds points 0.01 apart.
  const smooth = toCreasedNormals(geo, THREE.MathUtils.degToRad(58)).scale(0.001, 0.001, 0.001);
  smooth.clearGroups();
  smooth.addGroup(0, s3.runs[0].length, 0);
  smooth.addGroup(s3.runs[0].length, s3.runs[1].length, 1);
  smooth.userData.groundY = halfHeight * 0.001;
  return smooth;
}

// Bends at the knuckle, middle and end joints of each finger, index to little,
// then the thumb. `hole`: which finger is worn through (4 the thumb).
const SHAPES = [
  // On its back, stiff in a grip.
  { up: true, curl: [[0.2, 0.6, 0.35], [0.3, 0.75, 0.4], [0.4, 0.85, 0.45], [0.5, 0.95, 0.5]], thumb: [0.15, 0.35, 0.3], hole: 1, holeTilt: 0.2, cup: 0.6, fold: 0.25, cuff: { droop: -0.05, pinch: 0.5, twist: 0.15 } },
  // On its back, the index still pointing.
  { up: true, curl: [[0.1, 0.25, 0.15], [0.4, 0.8, 0.4], [0.45, 0.85, 0.45], [0.55, 0.9, 0.5]], thumb: [0.05, 0.2, 0.2], hole: 0, holeTilt: 0.1, cup: 0.4, fold: 0.1, cuff: { droop: 0.04, pinch: 0.8, twist: -0.1 } },
  // Face down, propped on its curled fingers.
  { up: false, curl: [[0.3, 0.65, 0.4], [0.4, 0.8, 0.45], [0.35, 0.7, 0.4], [0.25, 0.55, 0.35]], thumb: [0.15, 0.3, 0.2], hole: 3, holeTilt: 1.1, cup: 0.5, fold: 0.2, cuff: { droop: 0.06, pinch: 0.6, twist: 0.1 } },
  // Face down, the fingers less curled, the little one tucked under.
  { up: false, curl: [[0.15, 0.4, 0.25], [0.2, 0.5, 0.3], [0.25, 0.55, 0.3], [0.5, 1.0, 0.6]], thumb: [0.1, 0.25, 0.2], hole: 4, holeTilt: 0.6, cup: 0.3, fold: 0, cuff: { droop: 0.02, pinch: 0.3, twist: -0.15 } },
];
const GEOS = SHAPES.flatMap((spec) => [1, -1].map((side) => gloveGeometry(spec, side)));

// ---------------------------------------------------------------- the print

const CLOTH = [
  { cloth: '#d9d5c8', stripe: ['#9b3a32', '#34507a'], binding: '#34507a', tag: '#34507a', ink: '#e6dfcc' },
  { cloth: '#d3c6a2', stripe: ['#3f6a4a', '#9b3a32'], binding: '#6b4a2e', tag: '#9b3a32', ink: '#eadfc4' },
  { cloth: '#5f7593', stripe: ['#d9cfb2', '#9b3a32'], binding: '#2e3a4e', tag: '#d9cfb2', ink: '#2e3a4e' },
];
const HIDE = ['#a57a4c', '#b88d48', '#86827a'];

// Dashes of thread along a path of [x, y] canvas points.
function stitches(ctx, points, colour, dash = [3, 2.2], width = 1) {
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.stroke();
  ctx.restore();
}

// A plain weave: faint threads both ways.
function weave(ctx, x, y, w, h) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let k = 0; k < w; k += 1.5) {
    ctx.fillStyle = k % 3 ? 'rgba(0, 0, 0, 0.05)' : 'rgba(255, 255, 255, 0.05)';
    ctx.fillRect(x + k, y, 0.7, h);
  }
  for (let k = 0; k < h; k += 1.5) {
    ctx.fillStyle = k % 3 ? 'rgba(0, 0, 0, 0.04)' : 'rgba(255, 255, 255, 0.05)';
    ctx.fillRect(x, y + k, w, 0.7);
  }
  ctx.restore();
}

function canvasSheet({ cloth, stripe, binding, tag, ink }) {
  return canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = cloth;
    ctx.fillRect(0, 0, 256, 256);
    weave(ctx, 0, 0, 256, 256);
    const thread = 'rgba(40, 34, 28, 0.45)';
    // The back of the hand: seams down both sides where the leather meets it.
    for (const s of [-1, 1]) {
      const pts = [];
      for (let x = -48; x <= 40; x += 4) {
        const [hw] = palmAt(x);
        pts.push([64 + s * (hw * 0.9 - 1.5), 64 - x]);
      }
      stitches(ctx, pts, thread);
    }
    stitches(ctx, [[10, 64 - 36], [118, 64 - 36]], thread);
    // The woven tag above the wrist, reading across the back.
    const [tx, ty, tw, th] = [44, 64 + 30, 40, 13];
    ctx.fillStyle = tag;
    ctx.fillRect(tx, ty, tw, th);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(tx + 1.5, ty + 1.5, tw - 3, th - 3);
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 7px sans-serif';
    ctx.fillText('RAKEMAN', tx + tw / 2, ty + th / 2 - 1.6, tw - 6);
    ctx.font = 'bold 3.4px sans-serif';
    ctx.fillText('WORKWEAR  ·  L', tx + tw / 2, ty + th / 2 + 3.6, tw - 6);
    // The lining: knit, ribbed.
    ctx.fillStyle = '#d8cfba';
    ctx.fillRect(128, 0, 128, 64);
    for (let x = 130; x < 256; x += 3) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
      ctx.fillRect(x, 0, 1.2, 64);
    }
    // The cuff: x -46 at row 128 down to the mouth at row 254.
    const row = (x) => 128 + ((-46 - x) / (-46 - MOUTH)) * 126;
    stitches(ctx, [[0, row(-53)], [256, row(-53)]], thread);
    const bands = [[-68, -72, stripe[0]], [-74.5, -78.5, stripe[1]], [-81, -85, stripe[0]]];
    for (const [a, b, colour] of bands) {
      ctx.fillStyle = colour;
      ctx.fillRect(0, row(a), 256, row(b) - row(a));
    }
    ctx.fillStyle = binding;
    ctx.fillRect(0, row(MOUTH + 8), 256, 256 - row(MOUTH + 8));
    stitches(ctx, [[0, row(MOUTH + 5)], [256, row(MOUTH + 5)]], 'rgba(230, 224, 210, 0.6)');
  });
}

function leatherSheet(hide) {
  return canvasTexture(256, 128, (ctx) => {
    ctx.fillStyle = hide;
    ctx.fillRect(0, 0, 256, 128);
    // Grain: the hide's own pores, not dirt.
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = r() < 0.5 ? 'rgba(60, 40, 20, 0.07)' : 'rgba(255, 240, 210, 0.07)';
      ctx.fillRect(r() * 256, r() * 128, 0.6 + r() * 1.6, 0.6 + r() * 1.2);
    }
    const thread = 'rgba(52, 38, 24, 0.5)';
    // The palm: the seam where the palm patch meets the heel, and the strap's edges.
    stitches(ctx, [[8, 64 + 18], [40, 64 + 14], [88, 64 + 14], [120, 64 + 18]], thread);
    stitches(ctx, [[0, 64 - 36], [128, 64 - 36]], thread);
    // The fingers: a seam down each side.
    for (const x of [131, 192, 253]) stitches(ctx, [[x, 0], [x, 128]], thread);
  });
}

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

const CANVASES = CLOTH.map((c) => kind('fabric', { map: canvasSheet(c), roughness: 0.97 }));
const LEATHERS = HIDE.map((h) => kind('fabric', { map: leatherSheet(h), roughness: 0.82 }));
const MATERIALS = CANVASES.flatMap((c) => LEATHERS.map((l) => [c, l]));

export default function makeWorkGlove() {
  const material = pick(MATERIALS);
  const geo = pick(GEOS);
  const obj = new THREE.Mesh(geo, material);
  return { obj, groundY: geo.userData.groundY, lie: meta.lie };
}
