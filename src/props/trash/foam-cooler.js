import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';
import { group } from '../common.js';

// A cheap white polystyrene picnic cooler, thrown out broken: a chunk snapped out
// of one top corner, showing how thick the foam walls are, and the lid snapped
// in two and lying beside it. Built in millimetres in the box's own frame (x along
// it, y up from its base, z across it), each part posed, all of it merged into one
// mesh and scaled to metres at the end. Clean print only: the foam beads are what
// it is made of; the shared weathering layer adds the dirt.

export const meta = {
  name: 'foam cooler',
  ready: true,
  size: [0.91, 0.3, 0.5],
  lie: 'flat',
  notes:
    'White polystyrene 28 qt cooler, 30 mm walls, moulded hand grips in the ends, small blue maker print on the long sides. Every copy has a chunk broken out of a top corner and the lid snapped in two; standing up or knocked on its side, the lid halves lying or leaning beside it (sometimes one half gone). One mesh, one draw (plastic), one texture.',
};

const MM = 0.001;
const CREASE = THREE.MathUtils.degToRad(40);

// ---------------------------------------------------------------- sizes, mm

const H = 295; // the box, without its lid
const WALL = 30;
const FLOOR = 30; // the bottom's thickness
const TAPER = 15; // how far each wall leans out from foot to rim
const HX = 250; // half the rim's outside length
const HZ = 150; // and half its width
const R = 50; // the rim's corners, seen from above
const LID = { top: 32, plug: 20, inset: 31 }; // the lid: slab, the plug under it, and how far in the plug sits
// The hand grips moulded into each end: a pocket under the rim.
const GRIP = { low: 196, in0: 226, in1: 244, top: 248, depth: 17, outer: 60, inner: 44 };
// The print on each long side.
// The print on each long side, off toward -x so a broken corner at +x misses it.
const LOGO = { x0: -160, x1: 40, low: 105, high: 205 };

const QUARTER = (R * Math.PI) / 4; // half a corner's arc, along the rim
const taper = (y) => TAPER * (1 - y / H);

// ---------------------------------------------------------------- the sheet

// One canvas, 256 units square: foam beads over the top (what the faces map into,
// about 2 mm a unit), and two printed panels along the bottom.
const ATLAS = 256;
const BEAD_MM = 2.05; // millimetres a canvas unit, in the plain foam
const FOAM_ROWS = 186;
const CELL = { brand: [0, 190, 128, 66], info: [128, 190, 128, 66] };

const beadUv = (a, b) => [(3 + a / BEAD_MM) / ATLAS, 1 - (3 + b / BEAD_MM) / ATLAS];

// A face's plain foam: projected along whichever axis it faces most.
function foamUv(p, n) {
  const [x, y, z] = p;
  const ax = Math.abs(n[0]);
  const ay = Math.abs(n[1]);
  const az = Math.abs(n[2]);
  if (ay >= ax && ay >= az) return beadUv(x + 255, z + 155);
  if (ax >= az) return beadUv(z + 155, y + 25);
  return beadUv(x + 255, y + 25);
}

// A point of a printed panel: u across, v up, both 0..1.
function cellUv(name, u, v) {
  const [x, y, w, h] = CELL[name];
  return [(x + 0.6 + u * (w - 1.2)) / ATLAS, 1 - (y + 0.6 + (1 - v) * (h - 1.2)) / ATLAS];
}

// ---------------------------------------------------------------- triangles

// Corners are { p: [x, y, z], uv? }. A triangle given `toward` is turned to face
// that way; one without keeps its winding. Corners without a uv get the foam's.
function soup() {
  const tris = [];
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const tri = (a, b, c, toward) => {
    e1.set(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]);
    e2.set(c.p[0] - a.p[0], c.p[1] - a.p[1], c.p[2] - a.p[2]);
    const n = e1.cross(e2);
    if (n.lengthSq() < 1e-3) return; // no slivers
    if (toward && n.x * toward[0] + n.y * toward[1] + n.z * toward[2] < 0) {
      [b, c] = [c, b];
      n.negate();
    }
    tris.push({ corners: [a, b, c], n: n.normalize().toArray() });
  };
  // Two columns of corners up a wall, joined like a zip by height.
  const zip = (A, B, toward) => {
    let i = 0;
    let j = 0;
    while (i < A.length - 1 || j < B.length - 1) {
      if (j >= B.length - 1 || (i < A.length - 1 && A[i + 1].y <= B[j + 1].y)) {
        tri(A[i], A[i + 1], B[j], toward);
        i++;
      } else {
        tri(A[i], B[j + 1], B[j], toward);
        j++;
      }
    }
  };
  return { tris, tri, zip };
}

// ---------------------------------------------------------------- the box

// Where on the rim a station is: along the rim from the middle of a corner's arc,
// toward the short end (+) or the long side (-), in that corner's own quarter.
function onRim(d) {
  if (d < -QUARTER) return { p: [HX - R - (-d - QUARTER), HZ], n: [0, 1] };
  if (d > QUARTER) return { p: [HX, HZ - R - (d - QUARTER)], n: [1, 0] };
  const a = Math.PI / 4 - d / R;
  return { p: [HX - R + R * Math.cos(a), HZ - R + R * Math.sin(a)], n: [Math.cos(a), Math.sin(a)] };
}

// And back: how far along from the middle of the corner a point in the quarter is.
function alongRim(lx, lz) {
  if (lz >= HZ - 1e-6 && lx <= HX - R + 1e-6) return -QUARTER - (HX - R - lx);
  if (lx >= HX - 1e-6 && lz <= HZ - R + 1e-6) return QUARTER + (HZ - R - lz);
  return R * (Math.PI / 4 - Math.atan2(lz - (HZ - R), lx - (HX - R)));
}

// The stations round the rim, sorted by bearing. `broken` names a corner [sx, sz]
// and its break: [along, outside height, inside height] from the long side round.
function stations(broken) {
  const list = [];
  const add = (x, z, nx, nz) => list.push({ x, z, nx, nz });
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    for (let k = 0; k <= 3; k++) {
      const a = (k / 3) * (Math.PI / 2);
      add(sx * (HX - R + R * Math.cos(a)), sz * (HZ - R + R * Math.sin(a)), sx * Math.cos(a), sz * Math.sin(a));
    }
    for (const z of [GRIP.outer, GRIP.inner]) add(sx * HX, sz * z, sx, 0);
  }
  for (const sz of [1, -1]) for (const x of [LOGO.x0, LOGO.x1]) add(x, sz * HZ, 0, sz);
  if (broken) {
    const [cx, cz] = broken.corner;
    for (const [d] of broken.profile) {
      const { p, n } = onRim(d);
      add(cx * p[0], cz * p[1], cx * n[0], cz * n[1]);
    }
  }
  for (const s of list) {
    s.a = Math.atan2(s.z, s.x);
    s.hOut = H;
    s.hIn = H;
    if (broken && Math.sign(s.x) === broken.corner[0] && Math.sign(s.z) === broken.corner[1]) {
      const d = alongRim(Math.abs(s.x), Math.abs(s.z));
      const pr = broken.profile;
      if (d >= pr[0][0] && d <= pr[pr.length - 1][0]) {
        let k = 0;
        while (k < pr.length - 2 && pr[k + 1][0] < d) k++;
        const t = (d - pr[k][0]) / (pr[k + 1][0] - pr[k][0] || 1);
        s.hOut = pr[k][1] + (pr[k + 1][1] - pr[k][1]) * t;
        s.hIn = pr[k][2] + (pr[k + 1][2] - pr[k][2]) * t;
      }
    }
  }
  list.sort((p, q) => p.a - q.a);
  return list.filter((s, i) => i === 0 || Math.hypot(s.x - list[i - 1].x, s.z - list[i - 1].z) > 0.5);
}

// A point of a station's wall at height y, `depth` in from the outside.
const wallAt = (s, y, depth) => {
  const back = taper(y) + depth;
  return [s.x - s.nx * back, y, s.z - s.nz * back];
};

// The rows up the outside of a station: [height, pushed in].
function outsideRows(s) {
  const rows = [[0, 0]];
  const ax = Math.abs(s.x);
  const az = Math.abs(s.z);
  const onEnd = ax > HX - 1e-6 && az <= GRIP.outer + 1e-6;
  const onSide = az > HZ - 1e-6 && (Math.abs(s.x - LOGO.x0) < 1e-6 || Math.abs(s.x - LOGO.x1) < 1e-6);
  if (onSide) rows.push([LOGO.low, 0], [LOGO.high, 0]);
  if (onEnd) {
    rows.push([GRIP.low, 0]);
    if (az <= GRIP.inner + 1e-6) rows.push([GRIP.in0, GRIP.depth], [GRIP.in1, GRIP.depth]);
    rows.push([GRIP.top, 0]);
  }
  const top = rows.filter(([y]) => y < s.hOut - 3);
  top.push([s.hOut, 0]);
  return top;
}

function boxSoup(s, { broken, print }) {
  const ring = stations(broken);
  const N = ring.length;
  const printOf = (z) => (z > 0 ? print.front : print.back);
  // Outside: a column of corners per station; the printed panel carries its uv.
  const cols = ring.map((st) =>
    outsideRows(st).map(([y, push]) => {
      const p = wallAt(st, y, push);
      const c = { p, y };
      const side = Math.abs(Math.abs(st.z) - HZ) < 1e-6 && (Math.abs(st.x - LOGO.x0) < 1e-6 || Math.abs(st.x - LOGO.x1) < 1e-6);
      if (side && y >= LOGO.low - 1e-6 && y <= LOGO.high + 1e-6) {
        const sz = Math.sign(st.z);
        const wide = LOGO.x1 - LOGO.x0;
        const u = sz > 0 ? (st.x - LOGO.x0) / wide : (LOGO.x1 - st.x) / wide;
        c.cell = { name: printOf(st.z), u, v: (y - LOGO.low) / (LOGO.high - LOGO.low) };
      }
      return c;
    }),
  );
  const inner = ring.map((st) => [
    { p: wallAt(st, FLOOR, WALL), y: FLOOR },
    { p: wallAt(st, st.hIn, WALL), y: st.hIn },
  ]);
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    const a = ring[i];
    const b = ring[j];
    const out = [a.nx + b.nx, 0, a.nz + b.nz];
    s.zip(cols[i], cols[j], out);
    s.zip(inner[i], inner[j], [-out[0], 0, -out[2]]);
    // The rim, or the broken face where the rim is gone: outside to inside.
    const oi = cols[i][cols[i].length - 1];
    const oj = cols[j][cols[j].length - 1];
    s.tri(oi, inner[i][1], inner[j][1]);
    s.tri(oi, inner[j][1], oj);
    // The floor inside and the bottom outside.
    s.tri({ p: [0, FLOOR, 0] }, inner[i][0], inner[j][0], [0, 1, 0]);
    s.tri({ p: [0, 0, 0] }, cols[i][0], cols[j][0], [0, -1, 0]);
  }
}

// ---------------------------------------------------------------- the lid

// The rim's outline, `inset` in, as [x, z] by bearing.
function outline(inset) {
  const r = R - inset;
  const pts = [];
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    for (let k = 0; k <= 3; k++) {
      const a = (k / 3) * (Math.PI / 2);
      pts.push([sx * (HX - R + r * Math.cos(a)), sz * (HZ - R + r * Math.sin(a))]);
    }
  }
  return pts.sort((p, q) => Math.atan2(p[1], p[0]) - Math.atan2(q[1], q[0]));
}

// Where the snap crosses the lid: x at each z, from z = -HZ to +HZ.
const SNAP = [[-HZ, 24], [-118, 4], [-84, 30], [-40, 14], [-6, 38], [36, 12], [78, 30], [112, 6], [HZ, 22]];
const snapX = (z) => {
  let k = 0;
  while (k < SNAP.length - 2 && SNAP[k + 1][0] < z) k++;
  const t = (z - SNAP[k][0]) / (SNAP[k + 1][0] - SNAP[k][0]);
  return SNAP[k][1] + (SNAP[k + 1][1] - SNAP[k][1]) * t;
};

// One half of the snapped lid, `inset` in from the rim: the outline on its side of
// the snap, then the snap itself.
function lidHalf(half, inset) {
  const edge = HZ - inset;
  const zs = [-edge, ...SNAP.map(([z]) => z).filter((z) => Math.abs(z) < edge - 1), edge];
  const snap = zs.map((z) => [snapX(z), z]);
  const mine = outline(inset).filter(([x, z]) => (half < 0 ? x < snapX(z) - 1 : x > snapX(z) + 1));
  if (half < 0) {
    // Bearings from +z round through -x to -z: unwrap so they run in order.
    mine.sort((p, q) => ((Math.atan2(p[1], p[0]) + TAU) % TAU) - ((Math.atan2(q[1], q[0]) + TAU) % TAU));
    return [...mine, ...snap];
  }
  return [...mine, ...snap.reverse()];
}

// A flat-topped solid from an outline [x, z] between y0 and y1.
function prism(s, poly, y0, y1, { top = true, bottom = true } = {}) {
  let area = 0;
  poly.forEach(([x, z], i) => {
    const [x2, z2] = poly[(i + 1) % poly.length];
    area += x * z2 - x2 * z;
  });
  const turn = area > 0 ? 1 : -1;
  poly.forEach(([x, z], i) => {
    const [x2, z2] = poly[(i + 1) % poly.length];
    const out = [turn * (z2 - z), 0, -turn * (x2 - x)];
    const a = { p: [x, y0, z] };
    const b = { p: [x2, y0, z2] };
    const c = { p: [x2, y1, z2] };
    const d = { p: [x, y1, z] };
    s.tri(a, b, c, out);
    s.tri(a, c, d, out);
  });
  const faces = THREE.ShapeUtils.triangulateShape(poly.map(([x, z]) => new THREE.Vector2(x, z)), []);
  for (const [i, j, k] of faces) {
    const at = (y) => [i, j, k].map((n) => ({ p: [poly[n][0], y, poly[n][1]] }));
    if (top) s.tri(...at(y1), [0, 1, 0]);
    if (bottom) s.tri(...at(y0), [0, -1, 0]);
  }
}

function lidSoup(s, half) {
  prism(s, lidHalf(half, 0), 0, LID.top);
  prism(s, lidHalf(half, LID.inset), -LID.plug, 0, { top: false });
}

// ---------------------------------------------------------------- posing

// Each part's triangles get their uvs in the part's own frame, then are moved.
function partTris(build, matrix) {
  const s = soup();
  build(s);
  const v = new THREE.Vector3();
  return s.tris.map(({ corners, n }) => ({
    // Printed only where all three corners are in the panel: one foam corner would
    // stretch the whole sheet across the triangle.
    corners: corners.map((c, _, all) => {
      const printed = all.every((k) => k.cell && k.cell.name === all[0].cell.name);
      const uv = printed ? cellUv(c.cell.name, c.cell.u, c.cell.v) : foamUv(c.p, n);
      v.fromArray(c.p).applyMatrix4(matrix);
      return { p: v.toArray(), uv };
    }),
  }));
}

const lowest = (tris) => Math.min(...tris.flatMap((t) => t.corners.map((c) => c.p[1])));
const shift = (tris, dx, dy, dz) => {
  for (const t of tris) for (const c of t.corners) c.p = [c.p[0] + dx, c.p[1] + dy, c.p[2] + dz];
  return tris;
};
const turned = (x, y, z, order = 'XYZ') => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z, order));
const rad = THREE.MathUtils.degToRad;

// A lid half: `flip` upside down (plug up), turned `turn` degrees, its middle at (x, z),
// resting on the ground; or `lean` degrees up against the box's -x end.
function placeLid(half, { x = 0, z = 0, turn = 0, flip = false, lean = 0 }) {
  // Leaning: stood up on its rounded end, the snap at the top toward +x and the top
  // face out; the +x half is turned end for end first.
  const m = new THREE.Matrix4().makeRotationY(rad(turn));
  if (lean) m.multiply(turned(0, 0, rad(lean))).multiply(turned(0, half > 0 ? Math.PI : 0, 0));
  else m.multiply(turned(flip ? Math.PI : 0, 0, 0));
  const tris = partTris((s) => lidSoup(s, half), m);
  // Its own middle over (x, z), on the ground.
  const xs = tris.flatMap((t) => t.corners.map((c) => c.p[0]));
  const zs = tris.flatMap((t) => t.corners.map((c) => c.p[2]));
  shift(tris, x - (Math.min(...xs) + Math.max(...xs)) / 2, -lowest(tris), z - (Math.min(...zs) + Math.max(...zs)) / 2);
  if (lean) {
    // Slide it in until it touches the end wall (which leans out as it rises).
    const wallX = (y) => -(HX - taper(Math.min(y, H)));
    let reach = -Infinity;
    for (const t of tris) for (const c of t.corners) reach = Math.max(reach, c.p[0] - wallX(c.p[1]));
    shift(tris, -reach - 2, 0, 0);
  }
  return tris;
}

// The box standing, or knocked onto its +z side with the open top toward +z.
function placeBox(options, pose) {
  // On its side it rests on the whole of that wall, which leans out by the taper.
  const m = pose === 'side' ? turned(Math.PI / 2 - Math.atan2(TAPER, H), 0, 0) : new THREE.Matrix4();
  const tris = partTris((s) => boxSoup(s, options), m);
  return shift(tris, 0, -lowest(tris), 0);
}

// The corner that broke off, landed standing: an L of wall round the rounded corner,
// its arms snapped off ragged. Drawn about the corner's own middle.
function cornerPiece() {
  const pts = [];
  const arc = (r) => [0, 1, 2, 3].map((k) => {
    const a = (k / 3) * (Math.PI / 2);
    return [HX - R + r * Math.cos(a), HZ - R + r * Math.sin(a)];
  });
  // Outside: the end arm's snapped tip, round the corner, out along the side.
  pts.push([HX, HZ - R - 46], [HX - 12, HZ - R - 58]);
  pts.push(...arc(R));
  pts.push([HX - R - 64, HZ], [HX - R - 82, HZ - 14], [HX - R - 74, HZ - WALL]);
  pts.push(...arc(R - WALL).reverse());
  pts.push([HX - WALL, HZ - R - 38]);
  const mid = [HX - R / 2 - 10, HZ - R / 2 - 10];
  return pts.map(([x, z]) => [x - mid[0], z - mid[1]]);
}
const CORNER = cornerPiece();
const PIECE_TALL = 104;

function placePiece({ x, z, turn }) {
  const m = new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(rad(turn)));
  return partTris((s) => prism(s, CORNER, 0, PIECE_TALL), m);
}

function shapeGeometry({ pose, broken, print, lids, piece }) {
  const tris = [...placeBox({ broken, print }, pose), ...lids.flatMap(([half, where]) => placeLid(half, where))];
  if (piece) tris.push(...placePiece(piece));
  const positions = [];
  const uvs = [];
  for (const t of tris) {
    for (const c of t.corners) {
      positions.push(...c.p);
      uvs.push(...c.uv);
    }
  }
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo = toCreasedNormals(geo, CREASE);
  geo.computeBoundingBox();
  const box = geo.boundingBox.clone();
  const centre = box.getCenter(new THREE.Vector3());
  geo.translate(-centre.x, -centre.y, -centre.z).scale(MM, MM, MM);
  return { geo, groundY: ((box.max.y - box.min.y) / 2) * MM };
}

// ---------------------------------------------------------------- shared shapes

// Breaks: [along the rim from the corner's middle, outside height, inside height].
// Negative runs along the long side, positive round onto the end.
const BREAK_DEEP = [
  [-176, H, H], [-170, 238, 250], [-150, 230, 220], [-128, 216, 226], [-123, 180, 192], [-98, 170, 158],
  [-70, 150, 162], [-40, 134, 122], [-13, 120, 132], [13, 114, 126], [34, 128, 118], [50, 148, 160],
  [55, 198, 188], [70, 208, 220], [76, H, H],
];
// Shallower, but running further round onto the end, through the grip.
const BREAK_WIDE = [
  [-120, H, H], [-115, 232, 244], [-86, 222, 212], [-60, 196, 208], [-30, 178, 168], [0, 170, 182],
  [30, 184, 174], [60, 176, 188], [84, 194, 182], [102, 206, 218], [108, 250, 240], [126, 256, 268], [131, H, H],
];

// The library's sheet shows seed 1, which picks the third: the strongest pose.
const SHAPES = [
  // Standing, the lid halves lying beside its far end, one upside down.
  {
    pose: 'up',
    broken: { corner: [1, 1], profile: BREAK_WIDE },
    print: { front: 'brand', back: 'info' },
    lids: [[-1, { x: -460, z: 40, turn: 14 }], [1, { x: -400, z: -275, turn: -32, flip: true }]],
  },
  // Knocked on its side, the open top toward the viewer; one lid half beside it.
  {
    pose: 'side',
    broken: { corner: [1, -1], profile: BREAK_DEEP },
    print: { front: 'info', back: 'brand' },
    lids: [[1, { x: -430, z: 60, turn: -18 }]],
  },
  // Standing, the corner out toward the viewer; one lid half leant on its end, the
  // other lying in front of it.
  {
    pose: 'up',
    broken: { corner: [1, 1], profile: BREAK_DEEP },
    print: { front: 'brand', back: 'info' },
    lids: [[-1, { lean: 62 }], [1, { x: -320, z: 250, turn: 24 }]],
    piece: { x: 330, z: 230, turn: 200 },
  },
  // Standing, only one half of the lid left, upside down.
  {
    pose: 'up',
    broken: { corner: [1, 1], profile: BREAK_WIDE },
    print: { front: 'brand', back: 'info' },
    lids: [[-1, { x: -420, z: -40, turn: 8, flip: true }]],
    piece: { x: 350, z: 60, turn: 120 },
  },
].map(shapeGeometry);

// ---------------------------------------------------------------- print

const FOAM = '#efeee8';
const SEAM = '#d6d5cc';
const BLUE = '#2f5a96';

// Steady "random" numbers 0..1, so the sheet is the same every time it is drawn.
const noise = (n) => {
  const s = Math.sin(n * 127.1 + 31.7) * 43758.5453;
  return s - Math.floor(s);
};

// Expanded polystyrene: fused beads, each a slightly different white, with faint
// seams between them. `pitch` is the bead spacing in canvas units.
function beads(ctx, x0, y0, w, h, pitch) {
  ctx.fillStyle = SEAM;
  ctx.fillRect(x0, y0, w, h);
  let n = 0;
  const rowH = pitch * 0.866;
  for (let r = 0; r * rowH < h + pitch; r++) {
    for (let c = 0; c * pitch < w + pitch; c++) {
      n++;
      const cx = x0 + c * pitch + (r % 2) * pitch * 0.5 + (noise(n) - 0.5) * pitch * 0.35;
      const cy = y0 + r * rowH + (noise(n + 0.5) - 0.5) * pitch * 0.35;
      const rad0 = pitch * (0.5 + noise(n + 0.25) * 0.08);
      const shade = 236 + Math.round(noise(n + 0.75) * 9);
      ctx.fillStyle = `rgb(${shade}, ${shade}, ${shade - 5})`;
      ctx.beginPath();
      const spin = noise(n + 0.125) * TAU;
      for (let k = 0; k < 6; k++) {
        const a = spin + (k / 6) * TAU;
        const rr = rad0 * (0.88 + noise(n * 7 + k) * 0.14);
        ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
}

function text(ctx, words, x, y, size, { weight = 'bold', max = 120, align = 'center', fill = BLUE } = {}) {
  ctx.font = `${weight} ${size}px "Arial Narrow", Arial, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = fill;
  ctx.fillText(words, x, y, max);
}

// The maker's mark: a snowflake in a ring, the name, what it is.
function drawBrand(ctx) {
  const [x0, y0, w, h] = CELL.brand;
  beads(ctx, x0, y0, w, h, 2.2 * (BEAD_MM / 1.56));
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();
  const cx = x0 + 24;
  const cy = y0 + 30;
  ctx.strokeStyle = BLUE;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 15, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + Math.PI / 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + dx * 10.5, cy + dy * 10.5);
    // Two barbs on each arm.
    for (const t of [5.5, 8.5]) {
      const bx = cx + dx * t;
      const by = cy + dy * t;
      for (const s of [-1, 1]) {
        const b = a + s * 0.75;
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(b) * 3, by + Math.sin(b) * 3);
      }
    }
    ctx.stroke();
  }
  text(ctx, 'COLD', x0 + 81, y0 + 25, 19, { weight: '900', max: 78 });
  text(ctx, 'CAMPER', x0 + 81, y0 + 42, 15, { weight: '900', max: 78 });
  ctx.fillStyle = BLUE;
  ctx.fillRect(x0 + 8, y0 + 50, w - 16, 1.4);
  text(ctx, '28 QT  ·  FOAM COOLER', x0 + w / 2, y0 + 59, 7.2, { max: w - 16 });
  ctx.restore();
}

// The other side: the moulded-in warnings and the maker, and the resin code.
function drawInfo(ctx) {
  const [x0, y0, w, h] = CELL.info;
  beads(ctx, x0, y0, w, h, 2.2 * (BEAD_MM / 1.56));
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();
  text(ctx, 'COLD CAMPER', x0 + w / 2 - 12, y0 + 13, 10, { weight: '900', max: 90 });
  const lines = ['KEEP AWAY FROM HEAT & FLAME', 'NOT A FLOTATION DEVICE', 'DO NOT SIT OR STAND ON LID', 'HOLLIS FOAM CO. · DALTON, GA'];
  lines.forEach((l, i) => text(ctx, l, x0 + w / 2 - 12, y0 + 25 + i * 9, 6.2, { max: 96 }));
  // The recycling triangle with its 6.
  const tx = x0 + w - 13;
  const ty = y0 + 33;
  ctx.strokeStyle = BLUE;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let k = 0; k < 3; k++) {
    const a = -Math.PI / 2 + (k / 3) * TAU;
    ctx.lineTo(tx + Math.cos(a) * 10, ty + 2 + Math.sin(a) * 10);
  }
  ctx.closePath();
  ctx.stroke();
  text(ctx, '6', tx, ty + 6.5, 9, { weight: '900' });
  text(ctx, 'PS', tx, ty + 19, 6.5, { weight: '900' });
  ctx.restore();
}

const SHEET = canvasTexture(ATLAS, ATLAS, (ctx) => {
  beads(ctx, 0, 0, ATLAS, FOAM_ROWS + 4, 2.2);
  ctx.fillStyle = FOAM;
  ctx.fillRect(0, FOAM_ROWS + 4, ATLAS, 190 - FOAM_ROWS - 4);
  drawBrand(ctx);
  drawInfo(ctx);
});

const FOAM_MAT = new THREE.MeshStandardMaterial({ map: SHEET, roughness: 0.88 });
FOAM_MAT.userData.weather = 'bag';

// ---------------------------------------------------------------- a copy

export default function makeFoamCooler() {
  const { geo, groundY } = pick(SHAPES);
  const obj = group(new THREE.Mesh(geo, FOAM_MAT));
  return { obj, groundY, lie: meta.lie };
}
