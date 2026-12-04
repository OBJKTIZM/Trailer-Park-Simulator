import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, smoothstep, TAU } from '../../util.js';

// One cheap flip-flop, thrown out. Clean print: the strap pulled out of its plug,
// the toe bent up, the twisted forefoot and the bite out of the heel are all
// shape; nothing is worn on.

export const meta = {
  name: 'flip-flop',
  ready: true,
  size: [0.25, 0.055, 0.1],
  lie: 'flat',
  notes: 'One rubber flip-flop on its sole, toe toward +x; left or right, four ways broken (toe bent up, a strap side pulled out over the edge or across the footbed, twisted with a bite out of the heel). One mesh, two draws (rubber sole, plastic strap).',
};

// ---------------------------------------------------------------- measurements
// Built in millimetres: x from heel (-130) to toe (130), y up from the ground,
// z across with the big toe toward +z on a right foot. Shrunk to metres at the end.

// The outline as ribs across the sole, heel to toe: [x, z] on the big-toe side,
// then [x, z] on the little-toe side.
const RIBS = [
  [-130.0, 0.0, -130.0, 0.0],
  [-128.1, 10.6, -128.1, -10.6],
  [-120.9, 21.9, -120.9, -21.9],
  [-110.6, 28.7, -110.6, -28.7],
  [-99.0, 31.0, -99.0, -31.0],
  [-75.0, 30.5, -75.0, -31.5],
  [-52.0, 27.0, -52.0, -31.0],
  [-30.0, 27.0, -30.0, -32.5],
  [-8.0, 30.5, -8.0, -36.5],
  [15.0, 38.0, 15.0, -42.0],
  [38.0, 45.5, 38.0, -47.0],
  [71.0, 49.5, 53.0, -49.5],
  [95.9, 48.0, 78.6, -48.0],
  [111.4, 43.6, 96.1, -43.6],
  [122.1, 36.3, 110.1, -36.3],
  [128.6, 26.2, 120.7, -26.2],
  [130.7, 14.8, 127.0, -14.8],
  [130.0, 0.0, 130.0, 0.0],
];
const N = RIBS.length;
const LAYER = 9; // the bottom layer is this thick; the top layer is another colour
const SOLE = 15; // whole thickness

// Round the outline: big-toe side heel to toe, then back along the other.
// `bite` takes a chunk out of the little-toe side of the heel: how far each
// rib there is pulled in, from the heel tip forward.
function outline(hand, bite = []) {
  return [
    ...RIBS.map(([x, z]) => [x, z * hand]),
    ...RIBS.map(([, , x, z], i) => [x + (bite[i] ?? 0) * 0.3, (z + (bite[i] ?? 0)) * hand]).reverse(),
  ];
}
const ribAt = (i) => [i, 2 * N - 1 - i]; // the two loop points of rib i

// Which way round a loop runs: 1 anticlockwise with x right and z up, -1 not.
function winding(loop) {
  const n = loop.length;
  return Math.sign(loop.reduce((sum, [x, z], i) => {
    const [x2, z2] = loop[(i + 1) % n];
    return sum + x * z2 - x2 * z;
  }, 0));
}

// The loop moved in by `by` (out if negative).
function inset(loop, by) {
  const n = loop.length;
  const turn = winding(loop);
  return loop.map(([x, z], i) => {
    const [ax, az] = loop[(i + n - 1) % n];
    const [bx, bz] = loop[(i + 1) % n];
    let dx = bx - ax;
    let dz = bz - az;
    const len = Math.hypot(dx, dz);
    dx /= len;
    dz /= len;
    // Inward is the edge direction turned a quarter toward the inside.
    return [x - dz * by * turn, z + dx * by * turn];
  });
}

// ---------------------------------------------------------------- where the print is

const SHEET = 256;
const COL = SHEET / 262; // columns to a millimetre along the sole
const BED_ROWS = 104; // a footbed, one row to a millimetre across
const bedRow = (hand) => (hand > 0 ? 0 : BED_ROWS); // right foot above, left below
const TREAD = [208, 32]; // first row, rows: the bottom, squeezed across
const EDGE = { bottom: 244, top: 252 }; // rows of plain colour for the two layers
const uvAt = (col, row) => [col / SHEET, 1 - row / SHEET];
const bedUv = (x, z, hand) => uvAt((x + 131) * COL, bedRow(hand) + 52 + z);
const treadUv = (x, z) => uvAt((x + 131) * COL, TREAD[0] + ((z + 52) / 104) * TREAD[1]);

// The strap sheet is 256 by 64: rows 0-40 its outer face, the rest plain.
const STRAP_PLAIN = [0.5, 1 - 54 / 64];
const strapUv = (u, across) => [0.02 + u * 0.96, 1 - (3 + across * 34) / 64];

// ---------------------------------------------------------------- shape

// Triangle soup in two runs: 0 sole, 1 strap. Each triangle is turned to face
// `want`, so nothing here has to keep track of winding, mirrored or not.
function soup() {
  const runs = [[], []];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const tri = (mat, want, p, q, r) => {
    a.subVectors(q.p, p.p);
    b.subVectors(r.p, p.p);
    a.cross(b);
    if (a.lengthSq() < 1e-4) return;
    if (a.dot(want) < 0) runs[mat].push(p, r, q);
    else runs[mat].push(p, q, r);
  };
  const quad = (mat, want, p, q, r, s) => {
    tri(mat, want, p, q, r);
    tri(mat, want, p, r, s);
  };
  return { runs, tri, quad };
}
const corner = (p, uv) => ({ p, uv });
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const DOWN = V(0, -1, 0);

function sole(s3, hand, bite) {
  const loop = outline(hand, bite);
  const n = loop.length;
  const ring = (by, y) => inset(loop, by).map(([x, z]) => V(x, y, z));
  // Bottom edge, the colour change, and the top, turned in a little.
  const rings = [ring(0.6, 0), ring(0, LAYER), ring(1.2, SOLE)];
  const rows = [EDGE.bottom, EDGE.top];
  const turn = winding(loop);
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [ax, az] = loop[i];
      const [bx, bz] = loop[j];
      // Out from the wall: the edge turned a quarter, away from the inside.
      const out = V(bz - az, 0, ax - bx).multiplyScalar(turn);
      const c = (ring, k, u) => corner(rings[ring][k], uvAt(u, rows[r]));
      s3.quad(0, out, c(r, i, 10), c(r, j, 20), c(r + 1, j, 20), c(r + 1, i, 10));
    }
  }
  // Top (printed) and bottom (tread), rib by rib.
  for (const [r, up] of [[rings.length - 1, true], [0, false]]) {
    for (let i = 0; i < N - 1; i++) {
      const [m0, l0] = ribAt(i);
      const [m1, l1] = ribAt(i + 1);
      const c = (k) => {
        const p = rings[r][k];
        return corner(p, up ? bedUv(p.x, p.z, hand) : treadUv(p.x, p.z));
      };
      s3.quad(0, up ? UP : DOWN, c(m0), c(m1), c(l1), c(l0));
    }
  }
}

// A flat band swept along `points`. `faces` gives, at each point, which way the
// broad outer face looks; the band's width runs across it.
function band(s3, points, faces, { wide = 15, thick = 4.2, steps = 7, knob = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const lengths = curve.getLengths(steps);
  const total = lengths[steps];
  const frames = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = curve.getPoint(t);
    const along = curve.getTangent(t);
    const f = t * (faces.length - 1);
    const k = Math.min(faces.length - 2, Math.floor(f));
    const look = faces[k].clone().lerp(faces[k + 1], f - k);
    const n = look.addScaledVector(along, -look.dot(along)).normalize();
    const w = new THREE.Vector3().crossVectors(n, along).normalize();
    frames.push({ p, n, w, u: lengths[i] / total });
  }
  // Keep the print the right way up: its top edge toward the sky.
  const mid = frames[steps >> 1];
  const flip = mid.w.y < -0.05 || (Math.abs(mid.w.y) <= 0.05 && mid.w.x < 0);
  for (const f of frames) {
    if (flip) {
      f.w.negate();
      f.u = 1 - f.u;
    }
  }
  // The plug that pulled out: a short knob past the end.
  if (knob) {
    const { p, n, w, u } = frames[steps];
    const along = curve.getTangent(1);
    for (const d of [0.8, 6.5]) frames.push({ p: p.clone().addScaledVector(along, d), n, w, u, plug: true });
  }
  const rings = frames.map(({ p, n, w, plug }) => {
    const tn = (thick / 2) * (plug ? 1.6 : 1);
    const tw = (wide / 2) * (plug ? 0.7 : 1);
    return [
      p.clone().addScaledVector(n, tn).addScaledVector(w, tw),
      p.clone().addScaledVector(n, tn).addScaledVector(w, -tw),
      p.clone().addScaledVector(n, -tn).addScaledVector(w, -tw),
      p.clone().addScaledVector(n, -tn).addScaledVector(w, tw),
    ];
  });
  const last = frames.length - 1;
  for (let i = 0; i < last; i++) {
    const A = frames[i];
    const B = frames[i + 1];
    const n = A.n.clone().add(B.n);
    const w = A.w.clone().add(B.w);
    const plain = (k, ring) => corner(rings[ring][k], STRAP_PLAIN);
    // Outer face, printed: corner 0 is the top edge.
    s3.quad(1, n,
      corner(rings[i][0], strapUv(A.u, 0)), corner(rings[i + 1][0], strapUv(B.u, 0)),
      corner(rings[i + 1][1], strapUv(B.u, 1)), corner(rings[i][1], strapUv(A.u, 1)));
    s3.quad(1, n.clone().negate(), plain(2, i), plain(2, i + 1), plain(3, i + 1), plain(3, i));
    s3.quad(1, w, plain(3, i), plain(3, i + 1), plain(0, i + 1), plain(0, i));
    s3.quad(1, w.clone().negate(), plain(1, i), plain(1, i + 1), plain(2, i + 1), plain(2, i));
  }
  for (const [i, s] of [[0, -1], [last, 1]]) {
    const along = curve.getTangent(i ? 1 : 0).multiplyScalar(s);
    s3.quad(1, along, ...rings[i].map((p) => corner(p, STRAP_PLAIN)));
  }
}

// A six-sided peg from `from` to `to`: the toe post.
function peg(s3, from, to, r0, r1) {
  const axis = to.clone().sub(from).normalize();
  const side = new THREE.Vector3().crossVectors(axis, V(0, 0, 1)).normalize();
  const other = new THREE.Vector3().crossVectors(axis, side);
  const ring = (c, r) => Array.from({ length: 6 }, (_, k) => {
    const a = (k / 6) * TAU;
    return c.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(other, Math.sin(a) * r);
  });
  const lo = ring(from, r0);
  const hi = ring(to, r1);
  for (let k = 0; k < 6; k++) {
    const j = (k + 1) % 6;
    const out = lo[k].clone().add(lo[j]).multiplyScalar(0.5).sub(from);
    s3.quad(1, out, ...[lo[k], lo[j], hi[j], hi[k]].map((p) => corner(p, STRAP_PLAIN)));
  }
}

// The head of a plug, showing flush under the sole.
function plugHead(s3, x, z) {
  const ring = Array.from({ length: 6 }, (_, k) => V(x + Math.cos((k / 6) * TAU) * 6, -0.3, z + Math.sin((k / 6) * TAU) * 6));
  const c = V(x, -0.3, z);
  for (let k = 0; k < 6; k++) s3.tri(1, DOWN, ...[c, ring[k], ring[(k + 1) % 6]].map((p) => corner(p, STRAP_PLAIN)));
}

// Where the strap goes in, for a right foot (z is multiplied by `hand`).
const POST = [74, 21]; // between the first and second toes
const JOIN = [69, 37, 19]; // top of the post, where the two sides meet
const PLUG = { big: [-20, 21.5], small: [-20, -30] };

// One side of the Y, still in its plug, as [x, y, z] points.
const SIDES = {
  big: [JOIN, [52, 43, 30], [28, 44, 33], [5, 36, 30], [-13, 23, 24], [-20, 11, 21.5]],
  small: [JOIN, [55, 43, 2], [32, 44, -20], [8, 37, -31], [-13, 23, -31], [-20, 11, -30]],
};
// Which way their outer faces look.
const LOOKS = {
  big: [[0, 0.3, 1], [0, 0.2, 1], [0, 0, 1], [0, 0, 1], [0.2, 0, 1], [0.4, 0, 1]],
  small: [[0, 0.3, -1], [0.2, 0.2, -1], [0, 0, -1], [0, 0, -1], [0.2, 0, -1], [0.4, 0, -1]],
};

// Ways a side has come out of its plug: [x, y, z] points and outer-face looks.
const LOOSE = {
  // The little-toe side, flopped out over the edge and lying on the ground.
  overSide: {
    side: 'small',
    points: [JOIN, [58, 41, -2], [46, 33, -30], [36, 16, -47], [24, 4, -52], [8, 2.3, -51.5]],
    looks: [[0, 0.3, -1], [0, 0.5, -1], [0, 0.6, -1], [0, 0.8, -0.6], [0, 1, -0.1], [0, 1, 0]],
  },
  // The big-toe side, fallen in across the footbed.
  across: {
    side: 'big',
    points: [JOIN, [54, 35, 25], [36, 22, 22], [14, 18, 13], [-6, 17.6, 4], [-22, 17.4, -3]],
    looks: [[0, 0.3, 1], [0, 0.8, 1], [0, 1, 0.3], [0, 1, 0], [0, 1, 0], [0, 1, 0]],
  },
};

function strap(s3, hand, loose) {
  const at = ([x, y, z]) => V(x, y, z * hand);
  const look = ([x, y, z]) => V(x, y, z * hand).normalize();
  peg(s3, V(POST[0], SOLE - 2, POST[1] * hand), at(JOIN).add(V(0, 2, 0)), 4.2, 3.6);
  plugHead(s3, POST[0], POST[1] * hand);
  for (const side of ['big', 'small']) {
    if (loose && loose.side === side) {
      band(s3, loose.points.map(at), loose.looks.map(look), { knob: true });
    } else {
      band(s3, SIDES[side].map(at), LOOKS[side].map(look));
      plugHead(s3, PLUG[side][0], PLUG[side][1] * hand);
    }
  }
  // A collar where the two sides meet the post.
  peg(s3, at(JOIN).add(V(0, -5, 0)), at(JOIN).add(V(-1, 3.5, 0)), 5.8, 4.2);
}

// What has happened to it, applied to every point: the toe bent up off the
// ground about a bend starting at `bendAt`, and the forefoot twisted, one edge up.
function deform(p, { bend = 0, bendAt = 50, twist = 0 }, hand) {
  if (bend > 0 && p.x > bendAt) {
    const R = 70;
    const s = p.x - bendAt;
    const a = Math.min(s, R * bend) / R;
    const extra = Math.max(0, s - R * bend);
    const cx = bendAt + R * Math.sin(a) + extra * Math.cos(a);
    const cy = R * (1 - Math.cos(a)) + extra * Math.sin(a);
    p.set(cx - p.y * Math.sin(a), cy + p.y * Math.cos(a), p.z);
  }
  if (twist !== 0) {
    // Turned about the little-toe edge, which stays on the ground.
    const pivot = -50 * hand * Math.sign(twist);
    const a = Math.abs(twist) * smoothstep(-40, 125, p.x) * Math.sign(twist) * hand;
    const dz = p.z - pivot;
    const y = p.y;
    p.set(p.x, y * Math.cos(a) + dz * Math.sin(a), pivot + dz * Math.cos(a) - y * Math.sin(a));
  }
  return p;
}

function flipFlopGeometry(spec, hand) {
  const s3 = soup();
  sole(s3, hand, spec.bite);
  strap(s3, hand, spec.loose && LOOSE[spec.loose]);

  const corners = s3.runs.flat();
  const seen = new Map();
  const moved = (p) => {
    if (!seen.has(p)) seen.set(p, deform(p.clone(), spec, hand));
    return seen.get(p);
  };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap((c) => moved(c.p).toArray()), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(corners.flatMap((c) => c.uv), 2));
  geo.computeBoundingBox();
  const centre = geo.boundingBox.getCenter(new THREE.Vector3());
  const halfHeight = (geo.boundingBox.max.y - geo.boundingBox.min.y) / 2;
  geo.translate(-centre.x, -centre.y, -centre.z);
  // Smoothed while still in millimetres: the helper rounds corners to 0.01 units.
  const smooth = toCreasedNormals(geo, THREE.MathUtils.degToRad(40)).scale(0.001, 0.001, 0.001);
  smooth.clearGroups();
  smooth.addGroup(0, s3.runs[0].length, 0);
  smooth.addGroup(s3.runs[0].length, s3.runs[1].length, 1);
  smooth.userData.groundY = halfHeight * 0.001;
  return smooth;
}

const SHAPES = [
  { bend: 0.6, bendAt: 45 },
  { loose: 'overSide', twist: 0.06 },
  { loose: 'across', bend: 0.45, bendAt: 55 },
  { twist: 0.26, bite: [0, 0, 7, 12, 6] },
];
const GEOS = SHAPES.flatMap((spec) => [1, -1].map((hand) => flipFlopGeometry(spec, hand)));

// ---------------------------------------------------------------- the print

// `top` is the footbed and the top layer, `base` the layer under it.
const SKINS = [
  { top: '#34496e', base: '#d4cebd', strap: '#b5523c', ink: '#e4dccb', line: '#d4cebd', brand: 'TIDEWAY', bed: 'plain' },
  { top: '#2b2b2d', base: '#3f7a78', strap: '#3f7a78', ink: '#dcd6c4', line: '#6aa3a0', brand: 'TIDEWAY', bed: 'waves' },
  { top: '#a84b3f', base: '#d6cfba', strap: '#2c3d5c', ink: '#d6cfba', line: '#e0d6bf', brand: 'SANDFLEA', bed: 'plain' },
  { top: '#3f7c7a', base: '#2b2f33', strap: '#d6cfba', ink: '#2b2f33', line: '#d6cfba', brand: 'SANDFLEA', bed: 'waves' },
  { top: '#cfa645', base: '#3a4a66', strap: '#3a4a66', ink: '#e3cf8f', line: '#3a4a66', brand: 'TIDEWAY', bed: 'plain' },
];

// A wave, the maker's mark, drawn about (0, 0) some 12 across.
function wave(ctx, colour) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (const dy of [-2.2, 2.2]) {
    ctx.beginPath();
    for (let k = 0; k <= 12; k++) {
      const x = -6 + k;
      ctx.lineTo(x, dy + Math.sin((k / 12) * TAU * 1.5) * 1.6);
    }
    ctx.stroke();
  }
}

// One footbed, drawn in millimetres with x along the sole and z across.
function footbed(ctx, hand, skin) {
  const { top, line, brand, bed } = skin;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, bedRow(hand), SHEET, BED_ROWS);
  ctx.clip();
  ctx.fillStyle = top;
  ctx.fillRect(0, bedRow(hand), SHEET, BED_ROWS);
  ctx.translate(131 * COL, bedRow(hand) + 52);
  ctx.scale(COL, 1);
  const trace = (points) => {
    ctx.beginPath();
    for (const [x, z] of points) ctx.lineTo(x, z);
    ctx.closePath();
  };
  const edge = outline(hand);
  if (bed === 'waves') {
    // Rows of thin printed waves inside the rim, a plain band at the heel for the name.
    ctx.save();
    trace(inset(edge, 7));
    ctx.clip();
    ctx.strokeStyle = line;
    ctx.lineWidth = 1.3;
    for (let z = -54; z < 56; z += 7) {
      ctx.beginPath();
      for (let x = -64; x <= 140; x += 3) ctx.lineTo(x, z + Math.sin(x * 0.21) * 1.8);
      ctx.stroke();
    }
    ctx.fillStyle = line;
    ctx.fillRect(-69, -60, 2, 120);
    ctx.restore();
  }
  // A printed rule round the edge.
  trace(inset(edge, 5));
  ctx.strokeStyle = line;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // The maker's name across the heel, the wave and the size under it.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = line;
  ctx.save();
  ctx.translate(-92, 0);
  ctx.rotate(Math.PI / 2); // reads across the heel, toes up
  ctx.font = 'bold 10px sans-serif';
  ctx.fillText(brand, 0, 0, 48);
  ctx.translate(0, 11);
  wave(ctx, line);
  ctx.font = 'bold 6px sans-serif';
  ctx.fillText(hand > 0 ? 'R  9/10' : 'L  9/10', 0, 10);
  ctx.restore();
  ctx.restore();
}

function tread(ctx, { base }) {
  const [y0, rows] = TREAD;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y0, SHEET, rows);
  ctx.clip();
  ctx.fillStyle = base;
  ctx.fillRect(0, y0, SHEET, rows);
  // Pressed-in chevrons, squeezed across as the sheet squeezes the sole.
  ctx.translate(0, y0);
  ctx.scale(1, rows / 104);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.lineWidth = 2.2;
  for (let x = -20; x < SHEET + 20; x += 9) {
    ctx.beginPath();
    ctx.moveTo(x, 4);
    ctx.lineTo(x + 8, 52);
    ctx.lineTo(x, 100);
    ctx.stroke();
  }
  ctx.restore();
}

function soleSheet(skin) {
  return canvasTexture(SHEET, SHEET, (ctx) => {
    footbed(ctx, 1, skin);
    footbed(ctx, -1, skin);
    tread(ctx, skin);
    ctx.fillStyle = skin.base;
    ctx.fillRect(0, 240, SHEET, 8);
    ctx.fillStyle = skin.top;
    ctx.fillRect(0, 248, SHEET, 8);
  });
}

function strapSheet({ strap, ink, brand }) {
  return canvasTexture(SHEET, 64, (ctx, w) => {
    ctx.fillStyle = strap;
    ctx.fillRect(0, 0, w, 64);
    // A moulded rib along each edge of the outer face, and the name in the middle.
    ctx.fillStyle = ink;
    ctx.fillRect(0, 5, w, 2);
    ctx.fillRect(0, 31, w, 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(brand, w * 0.5, 19.5, 96);
    ctx.save();
    ctx.translate(w * 0.5 - 62, 19);
    wave(ctx, ink);
    ctx.restore();
  });
}

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

const MATERIALS = SKINS.map((skin) => [
  kind('rubber', { map: soleSheet(skin), roughness: 0.85 }),
  kind('plastic', { map: strapSheet(skin), roughness: 0.5 }),
]);

export default function makeFlipFlop() {
  const geo = pick(GEOS);
  const obj = new THREE.Mesh(geo, pick(MATERIALS));
  return { obj, groundY: geo.userData.groundY, lie: meta.lie };
}
