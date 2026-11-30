import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';

// A thrown-out teddy bear on its back: head lolled, belly slack, one arm torn
// off with the stuffing coming out, one button eye gone. Clean plush and print:
// the shared weathering layer does the rest.

export const meta = {
  name: 'teddy bear',
  ready: true,
  size: [0.24, 0.09, 0.17],
  lie: 'flat',
  notes: 'Lies on its back, head toward -x. T-shirt or printed ribbon. One mesh, two draws (cloth and the glass button eye).',
};

const HALF = 0.045; // groundY: half the height as it rests
const FLOOR = -HALF;

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// The same shapes and fibres every load, so what was checked is what is thrown.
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

// ---------------------------------------------------------------- the texture's parts

// Where each stuff sits on the 256 x 256 sheet: x, y, width, height.
const PLUSH = [0, 0, 128, 128];
const FELT = [128, 0, 64, 64];
const THREAD = [192, 0, 64, 32];
const STUFF = [192, 32, 64, 32];
const RIBBON = [128, 64, 128, 24]; // a tail's length across, its width down
const SATIN = [128, 88, 64, 40]; // the same ribbon, unprinted
const TAG = [192, 88, 64, 40];
const TORSO = [0, 128, 256, 128]; // once round the body, neck at the top
const SLEEVE = [0, 206, 40, 26]; // an unprinted bit of the shirt's back
const CUFF = [0, 244, 40, 10]; // and a bit of its hem

// ---------------------------------------------------------------- building

// A skin over rings of points, each ring running anticlockwise about the way the
// rings advance. A ring of one repeated point closes an end. `rect` is where on
// the sheet it lands, `uv(i, j)` the place within that, 0..1, t upwards.
function loft(rings, rect, uv, flat = false) {
  const rows = rings.length;
  const n = rings[0].length;
  const pole = rings.map((r) => r.every((p) => p.distanceToSquared(r[0]) < 1e-12));
  const normals = rings.map((r, i) => {
    const shared = v3(0, 0, 0);
    return r.map(() => (pole[i] ? shared : v3(0, 0, 0)));
  });
  const faces = [];
  const [rx, ry, rw, rh] = rect;
  const at = (i, j) => {
    const [s, t] = uv ? uv(i, j) : [j / n, i / (rows - 1)];
    return { p: rings[i][j % n], n: normals[i][j % n], u: (rx + 1 + s * (rw - 2)) / 256, v: 1 - (ry + 1 + (1 - t) * (rh - 2)) / 256 };
  };
  const tri = (a, b, c) => {
    const face = b.p.clone().sub(a.p).cross(c.p.clone().sub(a.p));
    if (face.lengthSq() < 1e-18) return;
    for (const corner of [a, b, c]) corner.n.add(face);
    faces.push({ corners: [a, b, c], face: face.normalize() });
  };
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < n; j++) {
      const a = at(i, j);
      const b = at(i, j + 1);
      const c = at(i + 1, j + 1);
      const d = at(i + 1, j);
      tri(a, b, c);
      tri(a, c, d);
    }
  }
  const position = [];
  const normal = [];
  const uvs = [];
  for (const { corners, face } of faces) {
    for (const c of corners) {
      const m = flat ? face : c.n.clone().normalize();
      position.push(c.p.x, c.p.y, c.p.z);
      normal.push(m.x, m.y, m.z);
      uvs.push(c.u, c.v);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

// Two directions across `axis`, so that e1 x e2 = axis.
function frame(axis) {
  const t = axis.clone().normalize();
  const e1 = Math.abs(t.y) > 0.95 ? v3(1, 0, 0) : v3(0, 1, 0);
  e1.addScaledVector(t, -e1.dot(t)).normalize();
  return [e1, t.clone().cross(e1), t];
}

// A soft padded part: `profile` is [radius, height along `axis`] from the back
// to the front. `shape(angle)` makes it other than round.
function turned(centre, axis, profile, n, rect, { shape = () => 1, stretch = 1, uv } = {}) {
  const [e1, e2, t] = frame(axis);
  const rings = profile.map(([r, h]) =>
    Array.from({ length: n }, (_, j) => {
      const a = (j / n) * TAU;
      return centre
        .clone()
        .addScaledVector(e1, Math.cos(a) * r * shape(a))
        .addScaledVector(e2, Math.sin(a) * r * shape(a) * stretch)
        .addScaledVector(t, h);
    }),
  );
  return loft(rings, rect, uv);
}

// A limb along `points`: `radii` at even steps from the shoulder to the end,
// closed over at both ends.
function limb(points, radii, n, rect) {
  const curve = new THREE.CatmullRomCurve3(points);
  const rings = radii.map((r, i) => {
    const t = i / (radii.length - 1);
    const c = curve.getPoint(t);
    const [e1, e2] = frame(curve.getTangent(t));
    return Array.from({ length: n }, (_, j) => {
      const a = (j / n) * TAU;
      return c.clone().addScaledVector(e1, Math.cos(a) * r * 0.92).addScaledVector(e2, Math.sin(a) * r);
    });
  });
  const cap = (t, out) => {
    const p = curve.getPoint(t).addScaledVector(curve.getTangent(t), out);
    return Array.from({ length: n }, () => p);
  };
  return loft([cap(0, -radii[0] * 0.5), ...rings, cap(1, radii[radii.length - 1] * 0.5)], rect);
}

// A flat strip facing `up`, `width` across at each point.
function strip(points, up, width, rect, uv) {
  const side = points.map((p, i) => {
    const along = points[Math.min(i + 1, points.length - 1)].clone().sub(points[Math.max(i - 1, 0)]);
    return up.clone().cross(along).normalize().multiplyScalar((typeof width === 'function' ? width(i) : width) / 2);
  });
  // Two corners a row, the "ring" going from one edge to the other.
  const rings = points.map((p, i) => [p.clone().sub(side[i]), p.clone().add(side[i])]);
  const geo = loft(rings, rect, uv ?? ((i, j) => [i / (points.length - 1), j % 2]), true);
  // The loft runs round and back again; keep the face that looks `up`.
  return oneSide(geo, up);
}

function oneSide(geo, up) {
  const nor = geo.attributes.normal;
  const keep = [];
  for (let i = 0; i < nor.count; i += 3) {
    if (nor.getX(i) * up.x + nor.getY(i) * up.y + nor.getZ(i) * up.z > 0) keep.push(i, i + 1, i + 2);
  }
  const out = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geo.attributes)) {
    const size = attribute.itemSize;
    const data = keep.flatMap((i) => Array.from(attribute.array.slice(i * size, i * size + size)));
    out.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  }
  return out;
}

// ---------------------------------------------------------------- the head

const HEAD = { x: 0.04, y: 0.035, z: 0.045 }; // half sizes
const MUZZLE = { at: v3(0.011, 0.029, 0), x: 0.0195, y: 0.017, z: 0.023 };

// A point on the face of an ellipsoid, seen from above, and its way out.
function onTop(centre, half, dx, dz) {
  const k = Math.sqrt(Math.max(0.02, 1 - (dx / half.x) ** 2 - (dz / half.z) ** 2));
  const p = v3(centre.x + dx, centre.y + half.y * k, centre.z + dz);
  const n = v3(dx / half.x ** 2, (half.y * k) / half.y ** 2, dz / half.z ** 2).normalize();
  return { p, n };
}

function ellipsoid(centre, half, rows, n, rect) {
  // The poles lie crown (-x) and chin (+x).
  const rings = Array.from({ length: rows + 1 }, (_, i) => {
    const lat = (i / rows) * Math.PI;
    return Array.from({ length: n }, (_, j) => {
      const a = (j / n) * TAU;
      const s = Math.sin(lat);
      return v3(centre.x - Math.cos(lat) * half.x, centre.y + s * Math.cos(a) * half.y, centre.z + s * Math.sin(a) * half.z);
    });
  });
  return loft(rings, rect);
}

// Built about the middle of the head; the missing eye is on side `gone`.
function head(gone) {
  const cloth = [];
  const eyes = [];
  const origin = v3(0, 0, 0);
  cloth.push(ellipsoid(origin, HEAD, 8, 12, PLUSH));
  cloth.push(ellipsoid(MUZZLE.at, MUZZLE, 5, 10, FELT));

  for (const side of [-1, 1]) {
    const at = v3(-0.032, -0.003, side * 0.0365);
    const face = v3(-0.12, 1, side * 0.22).normalize();
    cloth.push(turned(at, face, [[0, -0.006], [0.017, -0.006], [0.022, 0], [0.019, 0.0065], [0.0125, 0.0055]], 10, PLUSH));
    cloth.push(turned(at, face, [[0.0125, 0.0055], [0, 0.002]], 10, FELT));
  }

  // The nose: a rounded triangle, wide end to the brow, and the mouth below it.
  const nose = onTop(MUZZLE.at, MUZZLE, -0.007, 0);
  cloth.push(
    turned(nose.p, nose.n, [[0, -0.006], [0.0108, -0.0035], [0.0085, 0.0034], [0, 0.0045]], 9, THREAD, {
      // Angle 0 of a part facing up lies toward +x: the point of the triangle.
      shape: (a) => 0.84 + 0.16 * Math.cos(3 * a),
      stretch: 1.15,
    }),
  );
  const lip = (dx, dz) => {
    const s = onTop(MUZZLE.at, MUZZLE, dx, dz);
    return s.p.addScaledVector(s.n, 0.0016);
  };
  const up = v3(0.5, 1, 0).normalize();
  cloth.push(strip([lip(0, 0), lip(0.0065, 0), lip(0.0105, 0)], up, 0.0022, THREAD));
  cloth.push(strip([lip(0.0085, -0.01), lip(0.0112, -0.0055), lip(0.0102, 0), lip(0.0112, 0.0055), lip(0.0085, 0.01)], up, 0.0022, THREAD));

  for (const side of [-1, 1]) {
    const eye = onTop(origin, HEAD, -0.014, side * 0.019);
    const [e1, e2] = frame(eye.n);
    const on = (a, b, h) => eye.p.clone().addScaledVector(e1, a).addScaledVector(e2, b).addScaledVector(eye.n, h);
    if (side !== gone) {
      const base = eye.p.clone().addScaledVector(eye.n, -0.0008);
      eyes.push(turned(base, eye.n, [[0.0088, -0.002], [0.008, 0.0032], [0.006, 0.0042], [0.0046, 0.0028], [0, 0.0028]], 8, THREAD));
      // The thread that holds it, crossed through its holes.
      for (const turn of [-1, 1]) cloth.push(strip([on(-0.0028, -0.0028 * turn, 0.0027), on(0.0028, 0.0028 * turn, 0.0027)], eye.n, 0.0013, FELT));
    } else {
      // What is left: a cross of stitches and a loose end.
      for (const turn of [-1, 1]) cloth.push(strip([on(-0.006, -0.006 * turn, 0.0016), on(0.006, 0.006 * turn, 0.0016)], eye.n, 0.0022, THREAD));
      const loose = [on(0, 0, 0.0016), on(0.006, side * 0.003, 0.008), on(0.015, side * 0.006, 0.0065), on(0.019, side * 0.013, 0.002)];
      cloth.push(strip(loose, eye.n, 0.0017, THREAD));
    }
  }
  return { cloth, eyes };
}

// ---------------------------------------------------------------- the body

// Slack and flattened: [x, half width, height of the front]. It sags in a crease
// across the middle and spreads over the hips.
const SPINE = [
  [-0.036, 0.016, -0.012],
  [-0.026, 0.03, 0.002],
  [-0.009, 0.035, 0.008],
  [0.008, 0.037, -0.001],
  [0.027, 0.044, 0.006],
  [0.048, 0.044, -0.001],
  [0.063, 0.033, -0.013],
  [0.071, 0.014, -0.025],
];

// The body's cross-section at station `s`, `a` round from the front.
function section([x, w, top], a, grow = 0) {
  const mid = FLOOR + (top - FLOOR) * 0.42;
  const c = Math.cos(a);
  const tall = c > 0 ? top - mid : mid - FLOOR + 0.005;
  return v3(x, mid + c * (tall + grow), Math.sin(a) * (w + grow));
}

function station(x) {
  let i = 0;
  while (i < SPINE.length - 2 && x > SPINE[i + 1][0]) i++;
  const t = THREE.MathUtils.clamp((x - SPINE[i][0]) / (SPINE[i + 1][0] - SPINE[i][0]), 0, 1);
  return SPINE[i].map((value, k) => value + (SPINE[i + 1][k] - value) * t);
}

// Height of the front of the body at (x, z).
function front(x, z, grow = 0) {
  const s = station(x);
  return section(s, Math.asin(THREE.MathUtils.clamp(z / s[1], -0.9, 0.9)), grow).y;
}

const AROUND = 14;
// A station of two numbers, [x, height], is the point the body closes at.
function trunk(stations, rect, uv, grow = 0) {
  const rings = stations.map((s) =>
    s.length === 2 ? Array(AROUND).fill(v3(s[0], s[1], 0)) : Array.from({ length: AROUND }, (_, j) => section(s, (j / AROUND) * TAU - Math.PI, grow)),
  );
  return loft(rings, rect, uv);
}

const NECK = [-0.041, FLOOR + (SPINE[0][2] - FLOOR) * 0.42];
const RUMP = [0.0745, -0.036];

// The sheet's torso part runs the length of the body, neck at the top, and `u`
// rises toward -z so that print reads with the head uppermost.
const wrap = (stations, from, to) => (i, j) => [1 - j / AROUND, THREE.MathUtils.clamp(1 - (stations[i][0] - from) / (to - from), 0, 1)];

const SHIRT_FROM = -0.036;
const SHIRT_TO = 0.036;
const SHIRT_THICK = 0.0022;

function body(outfit) {
  const parts = [];
  if (outfit === 'shirt') {
    const hem = station(SHIRT_TO);
    const shirt = [NECK, ...SPINE.filter((s) => s[0] < SHIRT_TO), hem];
    parts.push(trunk(shirt, TORSO, wrap(shirt, SHIRT_FROM, SHIRT_TO), SHIRT_THICK));
    // The turn of the hem: a step down from the cloth to the fur.
    const step = [SHIRT_THICK, 0].map((g) => Array.from({ length: AROUND }, (_, j) => section(hem, (j / AROUND) * TAU - Math.PI, g)));
    parts.push(loft(step, TORSO, (i, j) => [j / AROUND, 0.02], true));
    parts.push(trunk([hem, ...SPINE.filter((s) => s[0] > SHIRT_TO), RUMP], PLUSH));
  } else {
    const all = [NECK, ...SPINE, RUMP];
    parts.push(trunk(all, TORSO, wrap(all, NECK[0], RUMP[0])));
  }
  return parts;
}

// A bow under the chin, its printed tails lying down the belly.
function ribbon() {
  const parts = [];
  const up = v3(0, 1, 0);
  const lie = (x, z, lift) => v3(x, front(x, z) + lift, z);
  // Round the neck.
  const band = Array.from({ length: 9 }, (_, i) => section(station(-0.027), ((i - 4) / 4) * 1.9, 0.0022));
  const rings = band.map((p) => [p.clone().add(v3(-0.005, 0, 0)), p.clone().add(v3(0.006, 0, 0))]);
  parts.push(oneSide(loft(rings, SATIN, null, true), up));
  const knot = lie(-0.019, 0, 0.004);
  for (const side of [-1, 1]) {
    // A loop: pinched at the knot, fanned and puffed at its end.
    const points = [knot.clone(), lie(-0.018, side * 0.012, 0.009), lie(-0.017, side * 0.024, 0.006), lie(-0.016, side * 0.029, 0.002)];
    parts.push(strip(points, up, (i) => [0.007, 0.017, 0.02, 0.011][i], SATIN));
    const tail = [lie(-0.017, side * 0.003, 0.0035 + side * 0.0004), lie(-0.001, side * 0.01, 0.0035), lie(0.014, side * 0.017, 0.003), lie(0.029, side * 0.023, 0.003)];
    // Print reading from the knot down each tail.
    parts.push(strip(tail, up, (i) => [0.009, 0.013, 0.0145, 0.016][i], RIBBON, (i, j) => [i / 3, j % 2]));
  }
  parts.push(turned(knot, up, [[0.0075, -0.007], [0.0065, 0.004], [0, 0.0058]], 6, SATIN));
  return parts;
}

// ---------------------------------------------------------------- the limbs

// The rounded end of a limb, its cap toward `facing` the pale pad.
function paw(at, facing, r, stretch) {
  const edge = [r * 0.62, r * 0.78];
  return [
    turned(at, facing, [[0, -r * 0.95], [r * 0.78, -r * 0.68], [r, 0], [r * 0.87, r * 0.52], edge], 8, PLUSH, { stretch }),
    turned(at, facing, [edge, [0, r * 0.87]], 8, FELT, { stretch }),
  ];
}

function arm(side, pose, shirt) {
  const z = (v) => side * v;
  const [reach, along] = pose.arm; // how far out the paw lies, and how far down
  const elbow = v3(-0.018 + along * 0.5, -0.031, z(0.063 + reach * 0.5));
  const tip = v3(-0.018 + along, -0.031, z(0.075 + reach));
  const hand = tip.clone().addScaledVector(tip.clone().sub(elbow).normalize(), -0.0135);
  const path = [v3(-0.023, -0.022, z(0.022)), v3(-0.018, -0.024, z(0.045)), hand];
  const parts = [limb(path, [0.012, 0.0155, 0.0138, 0.0134, 0.014], 8, PLUSH)];
  parts.push(...paw(hand, v3(0.05, 1, z(0.1)).normalize(), 0.0165, 1.05));
  if (shirt) {
    // A short sleeve, closing in on the arm at the cuff. One set of rings
    // throughout, so that its pieces meet.
    const curve = new THREE.CatmullRomCurve3(path);
    const ring = (t, r) => {
      const [e1, e2] = frame(curve.getTangent(t));
      return Array.from({ length: 8 }, (_, j) => curve.getPoint(t).addScaledVector(e1, Math.cos((j / 8) * TAU) * r * 0.92).addScaledVector(e2, Math.sin((j / 8) * TAU) * r));
    };
    const back = Array(8).fill(curve.getPoint(0.02).addScaledVector(curve.getTangent(0.02), -0.0085));
    const [hem, end] = [ring(0.42, 0.0174), ring(0.5, 0.0166)];
    parts.push(loft([back, ring(0.02, 0.017), ring(0.22, 0.0185), hem], SLEEVE));
    parts.push(loft([hem, end], CUFF));
    parts.push(loft([end, Array(8).fill(curve.getPoint(0.5))], CUFF, null, true));
  }
  return parts;
}

// Where the other arm was: a ragged socket with the stuffing pulling out of it.
function stump(side, shirt, rnd) {
  const parts = [];
  const out = v3(0.12, -0.04, side).normalize();
  const root = v3(-0.022, -0.022, side * 0.026);
  const [e1, e2] = frame(out);
  const n = 10;
  const ring = (h, r, ragged) =>
    Array.from({ length: n }, (_, j) => {
      const a = (j / n) * TAU;
      const jag = ragged ? (j % 2 ? 0.0055 : -0.001) + rnd(-0.0015, 0.0015) : 0;
      return root
        .clone()
        .addScaledVector(e1, Math.cos(a) * r)
        .addScaledVector(e2, Math.sin(a) * r)
        .addScaledVector(out, h + jag);
    });
  const rim = ring(0.0185, 0.0175, true);
  const rect = shirt ? SLEEVE : PLUSH;
  const back = Array(n).fill(root.clone().addScaledVector(out, -0.006));
  parts.push(loft([back, ring(0, 0.0135, false), rim], rect));
  // The inside of the skin, going in.
  const pit = Array.from({ length: n }, () => root.clone().addScaledVector(out, 0.012));
  parts.push(loft([rim, pit], STUFF, null, true));

  // The tuft: lumps of fill spilling out and down, and a few wisps.
  const lumps = [
    [0.022, 0.002, -0.001, 0.0122],
    [0.031, 0.007, 0.006, 0.0082],
    [0.03, -0.006, -0.007, 0.0088],
    [0.039, -0.006, 0.003, 0.0072],
    [0.044, -0.013, -0.004, 0.0052],
  ];
  for (const [h, a, b, r] of lumps) {
    const c = root.clone().addScaledVector(out, h).addScaledVector(e1, a).addScaledVector(e2, b);
    const lump = new THREE.IcosahedronGeometry(r, 0);
    const pos = lump.attributes.position;
    const moved = new Map();
    for (let i = 0; i < pos.count; i++) {
      const key = `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
      if (!moved.has(key)) moved.set(key, rnd(0.65, 1.4));
      const s = moved.get(key);
      // Lit as one soft ball, however ragged its outline.
      const way = v3(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      lump.attributes.normal.setXYZ(i, way.x, way.y, way.z);
      pos.setXYZ(i, pos.getX(i) * s + c.x, pos.getY(i) * s + c.y, pos.getZ(i) * s + c.z);
    }
    const uv = lump.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (STUFF[0] + 1 + uv.getX(i) * 62) / 256, 1 - (STUFF[1] + 1 + uv.getY(i) * 30) / 256);
    parts.push(lump);
  }
  for (let k = 0; k < 6; k++) {
    const from = root.clone().addScaledVector(out, rnd(0.028, 0.038)).add(v3(0, rnd(-0.002, 0.006), 0));
    const to = from.clone().add(v3(rnd(-0.018, 0.018), rnd(-0.008, 0.011), side * rnd(0.004, 0.016)));
    const mid = from.clone().lerp(to, 0.5).add(v3(rnd(-0.005, 0.005), 0.005, 0));
    parts.push(strip([from, mid, to], v3(0, 1, 0), (i) => [0.0045, 0.0028, 0.0004][i], STUFF));
  }
  return parts;
}

function leg(side, [x, z, lift, tip]) {
  const s = (v) => side * v;
  const hip = v3(0.044, -0.024, s(0.02));
  const foot = v3(x, -0.025 + lift, s(z));
  const knee = hip.clone().lerp(foot, 0.5).add(v3(-0.002, -0.006, s(0.004)));
  const way = foot.clone().sub(knee).normalize();
  const heel = foot.clone().addScaledVector(way, -0.004);
  const parts = [limb([hip, knee, heel], [0.016, 0.0195, 0.0172, 0.017], 8, PLUSH)];
  // The sole turns up and outward, toes to the sky.
  const facing = way.clone().add(v3(0.15, 0.85, s(tip))).normalize();
  parts.push(...paw(heel, facing, 0.0205, 0.95));
  return parts;
}

// The sewn-in label, poking out of the side seam above the torn arm's leg.
function tag(side) {
  const s = (v) => side * v;
  const points = [v3(0.029, -0.03, s(0.036)), v3(0.029, -0.035, s(0.052)), v3(0.032, -0.042, s(0.065))];
  const up = v3(0, 1, s(0.35)).normalize();
  // The first line of print is at the seam.
  return strip(points, up, 0.017, TAG, (i, j) => [j % 2, 1 - i / 2]);
}

// ---------------------------------------------------------------- the whole bear

// Poses: which arm is torn off, which eye is gone, how the head lolls and where
// the limbs flopped. Legs are [foot x, foot z, lift, how far the sole tips out].
const POSES = [
  { torn: -1, gone: 1, roll: 0.17, yaw: 0.12, arm: [0, 0.028], legs: { '-1': [0.096, 0.061, 0, 0.35], 1: [0.101, 0.054, 0.004, 0.1] } },
  { torn: 1, gone: -1, roll: -0.2, yaw: -0.1, arm: [0.002, 0.016], legs: { '-1': [0.1, 0.052, 0.005, 0.1], 1: [0.092, 0.065, -0.001, 0.4] } },
  { torn: -1, gone: -1, roll: -0.12, yaw: 0.16, arm: [-0.004, -0.014], legs: { '-1': [0.093, 0.066, -0.001, 0.3], 1: [0.103, 0.048, 0.002, 0.2] } },
  { torn: 1, gone: 1, roll: 0.22, yaw: -0.14, arm: [-0.002, 0.04], legs: { '-1': [0.102, 0.05, 0, 0.2], 1: [0.096, 0.061, 0.005, 0.3] } },
];

function bearGeometry(pose, outfit, seed) {
  const rnd = seeded(seed);
  const shirt = outfit === 'shirt';
  const { cloth, eyes } = head(pose.gone);
  // The head lolls to one side.
  const place = new THREE.Matrix4().compose(v3(-0.067, -0.011, pose.yaw * -0.012), new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.roll, pose.yaw, 0, 'YXZ')), v3(1, 1, 1));
  for (const geo of [...cloth, ...eyes]) geo.applyMatrix4(place);

  cloth.push(...body(outfit));
  if (!shirt) cloth.push(...ribbon());
  cloth.push(...arm(-pose.torn, pose, shirt));
  cloth.push(...stump(pose.torn, shirt, rnd));
  for (const side of [-1, 1]) cloth.push(...leg(side, pose.legs[side]));
  cloth.push(tag(pose.torn));

  const fabric = mergeGeometries(cloth.map((g) => (g.index ? g.toNonIndexed() : g)));
  const buttons = mergeGeometries(eyes);
  // Whatever would go into the ground lies flat on it instead.
  for (const geo of [fabric, buttons]) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < FLOOR) pos.setY(i, FLOOR);
    }
  }
  const geo = mergeGeometries([fabric, buttons], true);
  geo.computeBoundingBox();
  const centre = geo.boundingBox.getCenter(v3(0, 0, 0));
  geo.translate(-centre.x, FLOOR - geo.boundingBox.min.y, -centre.z);
  return geo;
}

// ---------------------------------------------------------------- cloth and print

const FURS = {
  brown: { fur: '#865b3b', deep: '#6a452b', light: '#a37751', felt: '#cba87f' },
  honey: { fur: '#bd8c4a', deep: '#9c7038', light: '#d6aa68', felt: '#e4c99c' },
  grey: { fur: '#8f8b85', deep: '#716d68', light: '#aca8a1', felt: '#ccc6ba' },
};

// Short tufts of pile, all lying roughly one way.
function pile(ctx, [x, y, w, h], colours, count, rnd, long = 4) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.lineWidth = 0.9;
  for (let k = 0; k < count; k++) {
    const px = x + rnd(0, w);
    const py = y + rnd(0, h);
    ctx.strokeStyle = colours[k % colours.length];
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + rnd(-1.8, 1.8), py + rnd(long * 0.5, long));
    ctx.stroke();
  }
  ctx.restore();
}

const fill = (ctx, colour, [x, y, w, h]) => {
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w, h);
};

function words(ctx, text, x, y, size, colour, max, face = 'sans-serif') {
  ctx.font = `bold ${size}px ${face}`;
  ctx.fillStyle = colour;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y, max);
}

function disc(ctx, x, y, r, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

// Shirt pictures, drawn about (0, 0), some 24 across.
const PICTURES = {
  bee(ctx, ink) {
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#dce6e8';
      ctx.beginPath();
      ctx.ellipse(s * 4, -6, 4, 6, s * 0.6, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#dba833';
    ctx.beginPath();
    ctx.ellipse(0, 1, 11, 7, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = ink;
    for (const x of [-4, 2]) ctx.fillRect(x, -5.5, 2.8, 13);
    disc(ctx, 11, 0, 3.6, ink);
  },
  sun(ctx) {
    disc(ctx, 0, 2, 7, '#dba833');
    ctx.strokeStyle = '#dba833';
    ctx.lineWidth = 2;
    for (let k = 0; k < 7; k++) {
      const a = Math.PI + (k / 6) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 9.5, 2 + Math.sin(a) * 9.5);
      ctx.lineTo(Math.cos(a) * 13, 2 + Math.sin(a) * 13);
      ctx.stroke();
    }
    ctx.fillStyle = '#56794f';
    ctx.beginPath();
    ctx.moveTo(-17, 10);
    ctx.quadraticCurveTo(-7, -3, 3, 10);
    ctx.quadraticCurveTo(10, 1, 17, 10);
    ctx.fill();
  },
  heart(ctx, ink) {
    ctx.fillStyle = '#b6483c';
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.bezierCurveTo(-18, -2, -9, -14, 0, -5);
    ctx.bezierCurveTo(9, -14, 18, -2, 0, 10);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.fillRect(-15, -1, 4, 2);
    ctx.fillRect(11, -1, 4, 2);
  },
};

const SHIRTS = [
  { cloth: '#e4dcc6', ink: '#33466b', trim: '#b6483c', top: 'HONEY HILL', foot: 'FUN RUN', picture: 'bee' },
  { cloth: '#4d7a86', ink: '#f0e8d2', trim: '#dba833', top: 'WORLD’S OKAYEST', foot: 'BEAR', picture: 'heart' },
  { cloth: '#b6584a', ink: '#f2e9d4', trim: '#33466b', top: 'I SURVIVED', foot: 'NAP TIME', picture: 'sun' },
  { cloth: '#6d8a5c', ink: '#f1ead0', trim: '#e4dcc6', top: 'CAMP BRAMBLE', foot: 'JUNIOR RANGER', picture: 'sun' },
];

// The torso part: print is drawn in true proportion, centred on the front.
function shirtPrint(ctx, { cloth, ink, trim, top, foot, picture }, rnd) {
  const [x, y, w, h] = TORSO;
  fill(ctx, cloth, TORSO);
  pile(ctx, TORSO, ['rgba(255,255,255,0.08)', 'rgba(0,0,0,0.05)'], 500, rnd, 2);
  fill(ctx, trim, [x, y, w, 12]); // collar
  fill(ctx, trim, [x, y + h - 14, w, 14]); // hem, and the sleeve cuffs cut from it
  fill(ctx, ink, [x, y + h - 17, w, 2]);
  ctx.save();
  // The sheet is stretched about twice as far along the body as round it.
  ctx.translate(x + w / 2, y);
  ctx.scale(1, 1.9);
  words(ctx, top, 0, 18, 12, ink, 66);
  ctx.save();
  ctx.translate(0, 34);
  ctx.scale(0.95, 0.8);
  PICTURES[picture](ctx, '#2f2a28');
  ctx.restore();
  words(ctx, foot, 0, 49, foot.length > 6 ? 11 : 15, ink, 64);
  // Round the sides, a stripe of dots.
  for (const sx of [-70, -58, 58, 70]) for (const sy of [14, 28, 42]) disc(ctx, sx, sy, 2.6, trim);
  words(ctx, 'EST. 1987', -112, 30, 8, ink, 30);
  words(ctx, 'EST. 1987', 112, 30, 8, ink, 30);
  ctx.restore();
}

// A plain front: the paler belly and the seam it was sewn up by.
function bellyPrint(ctx, { fur, deep, light, felt }, rnd) {
  const [x, y, w, h] = TORSO;
  fill(ctx, fur, TORSO);
  pile(ctx, TORSO, [deep, light], 1100, rnd);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h * 0.55, 36, 50, 0, 0, TAU);
  ctx.clip();
  fill(ctx, felt, TORSO);
  pile(ctx, TORSO, ['rgba(255,255,255,0.22)', 'rgba(90,60,30,0.14)'], 700, rnd, 3);
  ctx.restore();
  ctx.strokeStyle = deep;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([5, 3]);
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h * 0.55, 36, 50, 0, 0, TAU);
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  ctx.setLineDash([]);
}

const RIBBONS = [
  { satin: '#a83d3b', print: '#f1e3bd', says: '★ BEST PAL ★' },
  { satin: '#3f5f92', print: '#eee8d6', says: '♥ HUG ME ♥' },
  { satin: '#4f7a52', print: '#f0e4b8', says: '♣ LUCKY CUB ♣' },
];

function sheet({ fur, outfit, shirt, ribbon: band }, seed) {
  const colours = FURS[fur];
  return canvasTexture(256, 256, (ctx) => {
    const rnd = seeded(seed);
    const { deep, light, felt } = colours;
    fill(ctx, colours.fur, [0, 0, 256, 256]);
    pile(ctx, PLUSH, [deep, light], 900, rnd);

    fill(ctx, felt, FELT);
    pile(ctx, FELT, ['rgba(255,255,255,0.25)', 'rgba(90,60,30,0.14)'], 220, rnd, 2.5);

    // Satin stitch.
    fill(ctx, '#33261f', THREAD);
    for (let x = THREAD[0] + 2; x < 256; x += 5) fill(ctx, '#4b382c', [x, 0, 2, 32]);

    fill(ctx, '#e6dcc2', STUFF);
    pile(ctx, STUFF, ['#f6f0df', '#c9bc9c', '#efe7d1'], 260, rnd, 7);

    const satin = band ?? RIBBONS[0];
    fill(ctx, satin.satin, RIBBON);
    fill(ctx, satin.satin, SATIN);
    for (const y of [RIBBON[1] + 2, RIBBON[1] + 20]) fill(ctx, satin.print, [RIBBON[0], y, 128, 2]);
    for (let x = SATIN[0] + 8; x < SATIN[0] + 64; x += 14) {
      for (let y = SATIN[1] + 8; y < SATIN[1] + 40; y += 13) disc(ctx, x + ((y - SATIN[1]) % 2) * 5, y, 2.4, satin.print);
    }
    // The tail is nearly three times as long as wide: print in its proportion.
    ctx.save();
    ctx.translate(RIBBON[0] + 64, RIBBON[1] + 12);
    ctx.scale(1, 1.25);
    words(ctx, satin.says, 0, 0.5, 13, satin.print, 118);
    ctx.restore();

    const [tx, ty, tw, th] = TAG;
    fill(ctx, '#eeeae0', TAG);
    ctx.save();
    ctx.translate(tx + tw / 2, ty);
    words(ctx, 'PUDDLE TOYS', 0, 8, 9, '#a83d3b', 56);
    words(ctx, 'ALL NEW FILLING', 0, 18, 6, '#2f2a28', 54);
    words(ctx, 'SURFACE WASH', 0, 26, 6, '#2f2a28', 54);
    words(ctx, 'AGES 3+', 0, th - 6, 7, '#33466b', 54);
    ctx.restore();

    if (outfit === 'shirt') shirtPrint(ctx, shirt, rnd);
    else bellyPrint(ctx, colours, rnd);
  });
}

const cloth = (options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = 'fabric';
  return material;
};

const EYE = new THREE.MeshStandardMaterial({ color: '#1f1a17', roughness: 0.18 });
EYE.userData.weather = 'glass';

const SKINS = [
  { fur: 'brown', outfit: 'shirt', shirt: SHIRTS[0] },
  { fur: 'honey', outfit: 'shirt', shirt: SHIRTS[1] },
  { fur: 'grey', outfit: 'shirt', shirt: SHIRTS[2] },
  { fur: 'brown', outfit: 'shirt', shirt: SHIRTS[3] },
  { fur: 'honey', outfit: 'ribbon', ribbon: RIBBONS[0] },
  { fur: 'grey', outfit: 'ribbon', ribbon: RIBBONS[1] },
  { fur: 'brown', outfit: 'ribbon', ribbon: RIBBONS[2] },
].map((skin, i) => ({ outfit: skin.outfit, material: cloth({ map: sheet(skin, 101 + i * 13), roughness: 0.95 }) }));

const GEOS = Object.fromEntries(['shirt', 'ribbon'].map((outfit) => [outfit, POSES.map((pose, i) => bearGeometry(pose, outfit, 7 + i * 31))]));

export default function makeTeddyBear() {
  const skin = pick(SKINS);
  const obj = new THREE.Mesh(pick(GEOS[skin.outfit]), [skin.material, EYE]);
  return { obj, groundY: HALF, lie: meta.lie };
}
