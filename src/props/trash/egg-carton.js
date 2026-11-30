import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, rand, TAU } from '../../util.js';

// CLEAN PRINT, for trying out shared weathering (reports/Shared weathering layer
// plan.md): the sag, the warp and the torn hinge are in the shape, but the pulp is
// not stained, damp or shaded. The material says what it is in `userData.weather`.

export const meta = {
  name: 'egg carton',
  ready: true,
  size: [0.16, 0.06, 0.2],
  lie: 'flat',
  notes: 'Empty box for six, lid folded back and the hinge part torn. Clean pulp: needs weathering on top. One mesh, one draw.',
};

// The tray sits toward the front (+z), the open lid flat behind it. Heights here
// are measured from the ground; the finished shape is centred on its origin.
const RIM = 0.036; // top edge of the tray
const LAND = 0.03; // the dividers between cups
const TRAY = { x: 0.075, back: 0.008, front: 0.092, lip: 0.004 }; // x and z of the cup area
const LID = { x: 0.074, back: -0.084, front: -0.006, top: 0.034 };

// ---------------------------------------------------------------- shape

// Triangle soup. Rings run anticlockwise seen from above, so band(outer, inner)
// faces up, and band(lower, upper) faces out from a wall.
function soup() {
  const points = [];
  const tri = (...corners) => {
    for (const c of corners) points.push(c.p);
  };
  const quad = (a, b, c, d) => {
    tri(a, b, c);
    tri(a, c, d);
  };
  const band = (a, b) => {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      quad(a[i], a[j], b[j], b[i]);
    }
  };
  const fan = (centre, ring) => {
    for (let i = 0; i < ring.length; i++) tri(centre, ring[i], ring[(i + 1) % ring.length]);
  };
  return { points, tri, quad, band, fan };
}

const at = (x, y, z) => ({ p: new THREE.Vector3(x, y, z) });

// A square cell cut in twelve, used to join each round cup to its neighbours.
const T = 1 / 3;
const CELL = [
  [1, -T], [1, T], [1, 1], [T, 1], [-T, 1], [-1, 1],
  [-1, T], [-1, -T], [-1, -1], [-T, -1], [T, -1], [1, -1],
];

function buildTray(s) {
  const hx = TRAY.x / 3;
  const hz = (TRAY.front - TRAY.back) / 4;
  const mid = (TRAY.front + TRAY.back) / 2;
  const onEdge = (x, z) => Math.abs(x) > TRAY.x - 1e-4 || z < TRAY.back + 1e-4 || z > TRAY.front - 1e-4;
  // The rim dips a little where two cups meet.
  const dip = (x, z) => {
    const alongFront = z < TRAY.back + 1e-4 || z > TRAY.front - 1e-4;
    return alongFront && Math.abs(Math.abs(x) - hx) < 1e-4 ? 0.004 : 0;
  };
  const height = (x, z) => (onEdge(x, z) ? RIM - dip(x, z) : LAND);

  // Six cups.
  for (const cx of [-2 * hx, 0, 2 * hx]) {
    for (const cz of [mid - hz, mid + hz]) {
      const edge = CELL.map(([u, v]) => {
        const x = cx + u * hx;
        const z = cz - v * hz;
        return at(x, height(x, z), z);
      });
      const round = (rx, rz, y) =>
        CELL.map(([u, v]) => {
          const a = Math.atan2(v, u);
          return at(cx + Math.cos(a) * rx, y, cz - Math.sin(a) * rz);
        });
      const mouth = round(0.0222, 0.019, 0.029);
      const belly = round(0.018, 0.0156, 0.012);
      const floor = round(0.011, 0.0096, 0.004);
      s.band(edge, mouth);
      s.band(mouth, belly);
      s.band(belly, floor);
      s.fan(at(cx, 0.005, cz), floor);
    }
  }

  // The two tall cones that hold the lid off the eggs.
  for (const cx of [-hx, hx]) {
    const ring = (r, y) =>
      Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * TAU + TAU / 16;
        return at(cx + Math.cos(a) * r, y, mid - Math.sin(a) * r);
      });
    const foot = ring(0.015, 0.027);
    const waist = ring(0.0095, 0.045);
    const top = ring(0.0062, 0.058);
    s.band(foot, waist);
    s.band(waist, top);
    s.fan(at(cx, 0.06, mid), top);
  }

  // Round the outside: the lip, then walls that swell under each cup.
  const sides = [];
  const steps = (from, to, n) => Array.from({ length: n }, (_, i) => from + ((to - from) * i) / n);
  for (const z of steps(TRAY.front, TRAY.back, 6)) sides.push([TRAY.x, z]);
  for (const x of steps(TRAY.x, -TRAY.x, 9)) sides.push([x, TRAY.back]);
  for (const z of steps(TRAY.back, TRAY.front, 6)) sides.push([-TRAY.x, z]);
  for (const x of steps(-TRAY.x, TRAY.x, 9)) sides.push([x, TRAY.front]);

  const inner = [];
  const outer = [];
  const waist = [];
  const base = [];
  for (const [x, z] of sides) {
    const dx = Math.abs(x) > TRAY.x - 1e-4 ? Math.sign(x) : 0;
    const dz = z < TRAY.back + 1e-4 ? -1 : z > TRAY.front - 1e-4 ? 1 : 0;
    const corner = dx !== 0 && dz !== 0;
    // Where along the side: a whole number of cells means a waist between cups.
    const along = dz !== 0 ? (x + TRAY.x) / (2 * hx) : (z - TRAY.back) / (2 * hz);
    const between = Math.abs(along - Math.round(along)) < 0.01;
    const out = corner ? TRAY.lip * 0.4 : TRAY.lip;
    const y = height(x, z);
    const ox = x + dx * out;
    const oz = z + dz * out;
    const tuck = (t, yy) => at(ox - dx * t, yy, oz - dz * t);
    inner.push(at(x, y, z));
    outer.push(at(ox, y - 0.001, oz));
    waist.push(tuck(between ? 0.01 : 0.003, 0.019));
    base.push(tuck(between ? 0.018 : 0.009, 0));
  }
  s.band(outer, inner);
  s.band(base, waist);
  s.band(waist, outer);
}

// A rectangle with its corners cut, `inset` in from the edge of the lid.
function lidRing(inset, y) {
  const x = LID.x - inset;
  const back = LID.back + inset;
  const front = LID.front - inset;
  const mz = (back + front) / 2;
  const r = 0.01;
  return [
    [x, front - r], [x, mz], [x, back + r], [x - r, back], [0, back], [-x + r, back],
    [-x, back + r], [-x, mz], [-x, front - r], [-x + r, front], [0, front], [x - r, front],
  ].map(([px, pz]) => at(px, y, pz));
}

function buildLid(s) {
  const { top } = LID;
  const underside = lidRing(0.009, 0);
  const rimOut = lidRing(0, top);
  const rimIn = lidRing(0.004, top);
  const floor = lidRing(0.013, 0.005);
  const panelFoot = lidRing(0.022, 0.005);
  const panel = lidRing(0.026, 0.01);
  s.band(underside, rimOut);
  s.band(rimOut, rimIn);
  s.band(rimIn, floor);
  s.band(floor, panelFoot);
  s.band(panelFoot, panel);
  s.fan(at(0, 0.009, (LID.back + LID.front) / 2), panel);

  // The closing flap along the far edge, with its two tongues. Seen from both
  // sides, so each piece is laid twice.
  const xs = [-0.062, -0.044, -0.018, 0.018, 0.044, 0.062];
  const reach = [0.003, 0.009, 0.004, 0.004, 0.009, 0.003];
  for (let i = 0; i < xs.length - 1; i++) {
    const a = at(xs[i], top, LID.back);
    const b = at(xs[i + 1], top, LID.back);
    const c = at(xs[i + 1], top + 0.004, LID.back - reach[i + 1]);
    const d = at(xs[i], top + 0.004, LID.back - reach[i]);
    s.quad(a, b, c, d);
    s.quad(d, c, b, a);
  }
}

// The strip joining lid to tray, in nine steps. The last `torn` of them, toward
// the `side` end, have parted and left ragged stubs on both edges.
function buildHinge(s, side, torn, swing) {
  const trayZ = TRAY.back - TRAY.lip;
  const trayEdge = (i) => {
    const x = side * (-TRAY.x + (i / 9) * 2 * TRAY.x);
    const dipped = Math.abs(Math.abs(x) - TRAY.x / 3) < 1e-4;
    return at(x, RIM - 0.001 - (dipped ? 0.004 : 0), trayZ);
  };
  const lidEdge = (i) => swing(at(side * (-1 + (i / 9) * 2) * (LID.x - 0.01), LID.top, LID.front));
  const fold = (i) => {
    const a = trayEdge(i).p;
    const b = lidEdge(i).p;
    return at((a.x + b.x) / 2, 0.03, (a.z + b.z) / 2);
  };
  // `near` is toward the tray; mirrored copies are wound the other way.
  const face = (near0, near1, far1, far0) =>
    side > 0 ? s.quad(near0, near1, far1, far0) : s.quad(near1, near0, far0, far1);
  const held = 9 - torn;
  for (let i = 0; i < held; i++) {
    face(trayEdge(i), trayEdge(i + 1), fold(i + 1), fold(i));
    face(fold(i), fold(i + 1), lidEdge(i + 1), lidEdge(i));
  }
  // Torn fibres, no two the same length. The first is where the tear
  // stopped, so it still reaches the fold from both edges.
  const teeth = [1, 0.5, 0.2, 0.55, 0.15, 0.45, 0.25, 0.4, 0.1, 0.3];
  const stub = (edge, i) => {
    const from = edge(i);
    if (i === held) return fold(i);
    const to = fold(i);
    const t = teeth[(i - held) % teeth.length];
    return at(
      THREE.MathUtils.lerp(from.p.x, to.p.x, t),
      THREE.MathUtils.lerp(from.p.y, to.p.y, t),
      THREE.MathUtils.lerp(from.p.z, to.p.z, t),
    );
  };
  for (let i = held; i < 9; i++) {
    face(trayEdge(i), trayEdge(i + 1), stub(trayEdge, i + 1), stub(trayEdge, i));
    face(stub(lidEdge, i), stub(lidEdge, i + 1), lidEdge(i + 1), lidEdge(i));
  }
}

// One prepared shape. The hinge has torn along `torn` ninths of its length from
// the +x end (`side` 1) or the -x end (-1) and the lid has twisted `turn`
// radians away there. `sag` is a corner gone soft (x, z, how far).
function cartonGeometry({ torn, side, turn, sag, phase }) {
  const s = soup();

  // The lid pivots about the middle of what still holds it.
  const pivot = new THREE.Vector3(side * (-1 + (9 - torn) / 9) * (LID.x - 0.01), 0, LID.front);
  const axis = new THREE.Vector3(0, 1, 0);
  const swing = (c) => {
    c.p.sub(pivot).applyAxisAngle(axis, side * turn).add(pivot);
    return c;
  };

  buildTray(s);
  const lidFrom = s.points.length;
  buildLid(s);
  const lidTo = s.points.length;
  // Corners are shared between triangles: move each one once.
  for (const p of new Set(s.points.slice(lidFrom, lidTo))) swing({ p });
  buildHinge(s, side, torn, swing);

  const positions = [];
  const uvs = [];
  const v = new THREE.Vector3();
  s.points.forEach((p) => {
    v.copy(p);
    const lift = Math.min(1, v.y / RIM);
    // Nothing stays square once pulp has been wet.
    v.y += Math.sin(v.x * 48 + phase) * Math.sin(v.z * 41 + phase * 1.7) * 0.0022 * lift;
    v.x += Math.sin(v.z * 37 + phase * 2.3) * 0.0012;
    // One corner gone soft and slumped.
    const near = Math.exp(-((v.x - sag[0]) ** 2 + (v.z - sag[1]) ** 2) / 0.032 ** 2);
    v.y *= 1 - sag[2] * near;
    positions.push(v.x, v.y, v.z);

    uvs.push((v.x + v.y * 0.6 + 0.095) / 0.23, (v.z + v.y * 0.8 + 0.12) / 0.27);
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeBoundingBox();
  const centre = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-centre.x, -meta.size[1] / 2, -centre.z);
  return toCreasedNormals(geo, THREE.MathUtils.degToRad(42));
}

// ---------------------------------------------------------------- shared

const GEOS = [
  { torn: 4, side: 1, turn: 0.14, sag: [0.075, -0.09, 0.35], phase: 0.4 },
  { torn: 5, side: -1, turn: 0.13, sag: [-0.075, -0.09, 0.45], phase: 2.1 },
  { torn: 3, side: -1, turn: 0.11, sag: [0.075, 0.095, 0.22], phase: 3.7 },
  { torn: 6, side: 1, turn: 0.15, sag: [-0.08, 0.095, 0.2], phase: 5.2 },
].map(cartonGeometry);

// Grey pulp, flecked with the paper it was made from.
const MATS = ['#a5a298', '#9a9c95', '#aba08c'].map((color) => {
  const map = canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        ctx.fillStyle = pick(['rgba(52, 46, 38, 0.26)', 'rgba(214, 208, 194, 0.28)', 'rgba(104, 90, 70, 0.2)']);
        ctx.fillRect(rand(0, w), rand(0, h), rand(1, 3.5), rand(0.7, 1.6));
      }
    },
    1,
  );
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.97 });
  material.userData.weather = 'pulp';
  return material;
});

export default function makeEggCarton() {
  const obj = new THREE.Mesh(pick(GEOS), pick(MATS));
  return { obj, groundY: meta.size[1] / 2, lie: meta.lie };
}
