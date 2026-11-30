import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';

export const meta = {
  name: 'video cassette',
  ready: true,
  size: [0.19, 0.03, 0.105],
  lie: 'flat',
  notes: 'Home tape, back corner cracked off, front flap broken open, a loop of tape pulled out beside its right end. Lies label up. One mesh, three draws (shell, labels, tape).',
};

// ---------------------------------------------------------------- shape
// Built in millimetres (the crease finder rounds to 0.01 of a unit) and scaled
// to metres at the end. +x is across, +y is up, +z is the front with the flap;
// -z is the spine.

const HX = 93.5; // half the length
const HZ = 51.5; // half the depth
const TOP = 25;
const WINDOW = { x: 48, z: 12, r: 25, glass: 22, floor: 20.5 };
const MOUTH = { x: 86, low: 3, high: 20, back: 43 };
const LABEL = { left: -55, right: 70, back: -45, front: -16 };
const SPINE = { left: -53, right: 82, low: 4, high: 21 };
const TAPE_HALF = 6.35; // half inch tape

// The shell's atlas, 256 square: where each patch sits, in canvas pixels.
const S = 256;
const uvS = (x, y) => [x / S, 1 - y / S];
const topUv = ([x, , z]) => uvS(x + HX, z + HZ); // one pixel to the millimetre
const WALL_ROW = 106; // the side walls, 25 rows
const FLAP_ROW = 134; // the flap, 20 rows
const wallUv = (along, y) => uvS(Math.min(along, 187), WALL_ROW + TOP - y);
const DARK = uvS(206, 8); // the inside
const BROKEN_ROW = 106; // snapped edge, light at both skins, dark between
const brokenUv = (y) => uvS(216, BROKEN_ROW + TOP - y);
const WHITE = uvS(236, 8); // the guide posts and hubs
const RIM = uvS(250, 8); // the bezel round each window
const REEL = [[24, 182], [74, 182]]; // centres of the two reel pictures
const HUB = [118, 172];

// The labels' atlas, 256 by 96.
const L = { w: 256, h: 96, top: 56, spine: 62 };
const uvL = (x, y) => [x / L.w, 1 - y / L.h];
const BLANK = uvL(2, 59); // the back of the paper

function soup() {
  const positions = [];
  const uvs = [];
  const tri = (...corners) => {
    for (const c of corners) {
      positions.push(...c.p);
      uvs.push(...c.uv);
    }
  };
  // Anticlockwise seen from the side it faces.
  const quad = (a, b, c, d) => {
    tri(a, b, c);
    tri(a, c, d);
  };
  return { positions, uvs, tri, quad };
}

const at = (p, uv) => ({ p, uv });

// A flat outline, seen from above: `up` says which way it faces, `holes` are
// cut out of it.
function slab(s, ring, holes, y, uv, up) {
  const flat = (list) => list.map(([x, z]) => new THREE.Vector2(x, z));
  const all = [ring, ...holes].flat();
  for (const face of THREE.ShapeUtils.triangulateShape(flat(ring), holes.map(flat))) {
    const [a, b, c] = face.map((i) => [all[i][0], y, all[i][1]]);
    const facesUp = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0;
    const corners = facesUp === up ? [a, b, c] : [a, c, b];
    s.tri(...corners.map((p) => at(p, uv(p))));
  }
}

// Upright face under the edge from a to b, `ring`s running anticlockwise seen
// from above.
function wall(s, [ax, az], [bx, bz], low, high, uvAt) {
  s.quad(
    at([ax, low, az], uvAt(0, low)),
    at([bx, low, bz], uvAt(1, low)),
    at([bx, high, bz], uvAt(1, high)),
    at([ax, high, az], uvAt(0, high)),
  );
}

const outerWall = (s, a, b, low = 0, high = TOP) => {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  wall(s, a, b, low, high, (t, y) => wallUv(t * long, y));
};
const brokenWall = (s, a, b) => wall(s, a, b, 0, TOP, (t, y) => brokenUv(y));

const circle = (cx, cz, r, n) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU;
    return [cx + Math.cos(a) * r, cz - Math.sin(a) * r];
  });

// Join two rings of the same count, each [x, z] at its own height.
function band(s, low, lowY, high, highY, uv) {
  for (let i = 0; i < low.length; i++) {
    const j = (i + 1) % low.length;
    s.quad(
      at([low[i][0], lowY, low[i][1]], uv),
      at([low[j][0], lowY, low[j][1]], uv),
      at([high[j][0], highY, high[j][1]], uv),
      at([high[i][0], highY, high[i][1]], uv),
    );
  }
}

// The two sides of the break, from the spine to the left end: what the corner
// kept, and what the body kept. A sliver between them is gone.
const SNAPPED = [[-59, -HZ], [-64, -42], [-73, -42.5], [-75, -33], [-86, -31], [-HX, -22]];
const CRACK = [[-54, -HZ], [-58, -41], [-68, -39], [-69, -29], [-82, -27], [-HX, -17]];

// ---- the body of the case, less its corner
function buildBody(s) {
  const front = [[-HX + 3, HZ], [HX - 3, HZ]];
  const ring = [
    front[1], [HX, HZ - 3], [HX, -HZ + 3], [HX - 3, -HZ],
    ...CRACK,
    [-HX, HZ - 3], front[0],
  ];
  const holes = [-1, 1].map((side) => circle(side * WINDOW.x, WINDOW.z, WINDOW.r, 20));
  slab(s, ring, holes, TOP, topUv, true);
  slab(s, ring, [], 0, () => DARK, false);

  const from = 4; // where the crack starts in the ring
  const to = from + CRACK.length - 1;
  for (let i = 0; i < ring.length - 1; i++) {
    if (i >= from && i < to) brokenWall(s, ring[i], ring[i + 1]);
    else outerWall(s, ring[i], ring[i + 1]);
  }

  // The front: a lip above and below the mouth, a pillar at each end of it.
  const [a, b] = front;
  outerWall(s, a, b, 0, MOUTH.low);
  outerWall(s, a, b, MOUTH.high, TOP);
  outerWall(s, a, [-MOUTH.x, HZ], MOUTH.low, MOUTH.high);
  outerWall(s, [MOUTH.x, HZ], b, MOUTH.low, MOUTH.high);

  // The mouth itself, dark inside.
  const m = MOUTH.x;
  const dark = () => DARK;
  const { low, high, back } = MOUTH;
  wall(s, [-m, back], [m, back], low, high, dark);
  wall(s, [-m, HZ], [-m, back], low, high, dark);
  wall(s, [m, back], [m, HZ], low, high, dark);
  const inside = [[m, HZ], [m, back], [-m, back], [-m, HZ]];
  slab(s, inside, [], low, dark, true);
  slab(s, inside, [], high, dark, false);

  // The two posts the tape runs round.
  for (const x of [-79, 79]) {
    const post = circle(x, 46.5, 3, 6);
    band(s, post, low, post, high, WHITE);
  }
}

// ---- the two windows, each on its reel
function buildWindow(s, side, picture) {
  const cx = side * WINDOW.x;
  const cz = WINDOW.z;
  const ring = (r) => circle(cx, cz, r, 20);
  const outer = ring(WINDOW.r);
  const lip = ring(WINDOW.r - 0.9);
  const glass = ring(WINDOW.glass);
  band(s, outer, TOP, lip, TOP + 1, RIM);
  band(s, lip, TOP + 1, glass, TOP + 1, RIM);
  band(s, glass, TOP + 1, glass, WINDOW.floor, RIM);
  const [px, py] = REEL[picture];
  slab(s, glass, [], WINDOW.floor, ([x, , z]) => uvS(px + x - cx, py + z - cz), true);

  const hub = circle(cx, cz, 7.5, 12);
  band(s, hub, WINDOW.floor, hub, TOP - 0.8, WHITE);
  const turn = side * 0.4;
  slab(s, hub, [], TOP - 0.8, ([x, , z]) => {
    const dx = x - cx;
    const dz = z - cz;
    return uvS(HUB[0] + dx * Math.cos(turn) - dz * Math.sin(turn), HUB[1] + dx * Math.sin(turn) + dz * Math.cos(turn));
  }, true);
}

// ---- the corner that snapped: shifted out and riding up on its broken edge
function buildCorner(s, { gap, turn, ride }) {
  const piece = soup();
  const ring = [SNAPPED[0], [-HX + 3, -HZ], [-HX, -HZ + 3], ...SNAPPED.slice(1).reverse()];
  slab(piece, ring, [], TOP, topUv, true);
  slab(piece, ring, [], 0, () => DARK, false);
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    if (i < 3) outerWall(piece, a, b);
    else brokenWall(piece, a, b);
  }
  const angle = THREE.MathUtils.degToRad(turn);
  const pivot = [-75, -37];
  for (let i = 0; i < piece.positions.length; i += 3) {
    const [x, y, z] = piece.positions.slice(i, i + 3);
    // 0 at the outer tip, 1 at the broken line.
    const near = THREE.MathUtils.clamp((x + HX + (z + HZ)) / 32, 0, 1);
    const dx = x - pivot[0];
    const dz = z - pivot[1];
    s.positions.push(
      pivot[0] + dx * Math.cos(angle) + dz * Math.sin(angle) - gap * 0.8,
      y + near * ride,
      pivot[1] - dx * Math.sin(angle) + dz * Math.cos(angle) - gap * 0.55,
    );
  }
  s.uvs.push(...piece.uvs);
}

// ---- the flap: still on its left pin, the right one gone
// `open` is how far it has swung out (degrees, 90 sticks straight forward),
// `cock` how far its free end has ridden up.
function buildFlap(s, { open, cock }) {
  const a = THREE.MathUtils.degToRad(open);
  const b = THREE.MathUtils.degToRad(cock);
  const pin = new THREE.Vector3(-MOUTH.x, 22, HZ);
  const width = 2 * MOUTH.x;
  const drop = 14;
  const thick = 1.8;
  // u along it from the pin, v down from the hinge, w out of its face.
  const place = (u, v, w) =>
    new THREE.Vector3(u, -v * Math.cos(a) + w * Math.sin(a), v * Math.sin(a) + w * Math.cos(a))
      .applyAxisAngle(new THREE.Vector3(0, 0, 1), b)
      .add(pin)
      .toArray();
  // The bottom corner of the free end has snapped off.
  const outline = [[0, 0], [0, drop], [width - 30, drop], [width - 21, drop - 5], [width - 14, drop - 3], [width, drop - 9], [width, 0]];
  const printed = (u, v) => uvS((u / width) * 172, FLAP_ROW + v);
  const faces = THREE.ShapeUtils.triangulateShape(outline.map(([u, v]) => new THREE.Vector2(u, v)), []);
  for (const face of faces) {
    const [p, q, r] = face.map((i) => outline[i]);
    // Anticlockwise in (u, up) faces out.
    const out = (q[0] - p[0]) * (p[1] - r[1]) - (p[1] - q[1]) * (r[0] - p[0]) > 0;
    const corners = out ? [p, q, r] : [p, r, q];
    s.tri(...corners.map(([u, v]) => at(place(u, v, 0), printed(u, v))));
    s.tri(...[...corners].reverse().map(([u, v]) => at(place(u, v, -thick), DARK)));
  }
  for (let i = 0; i < outline.length; i++) {
    const p = outline[i];
    const q = outline[(i + 1) % outline.length];
    s.quad(at(place(...p, 0), RIM), at(place(...p, -thick), RIM), at(place(...q, -thick), RIM), at(place(...q, 0), RIM));
  }
}

// ---- the labels: one on top with a corner come unstuck, one on the spine
function buildLabels(s, peel) {
  const { left, right, back, front } = LABEL;
  const nx = 5;
  const nz = 2;
  const point = (i, j) => {
    const u = i / nx;
    const v = j / nz;
    const lifted = i === nx && j === nz ? 1 : 0;
    return at(
      [left + (right - left) * u - lifted * 3, TOP + 0.35 + lifted * peel, back + (front - back) * v - lifted * 2],
      uvL(u * L.w, v * L.top),
    );
  };
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const corners = [point(i, j + 1), point(i + 1, j + 1), point(i + 1, j), point(i, j)];
      s.quad(...corners);
      if (i === nx - 1 && j === nz - 1) s.quad(...[...corners].reverse().map((c) => at(c.p, BLANK)));
    }
  }
  const z = -HZ - 0.3;
  const corner = (x, y) =>
    at([x, y, z], uvL(((SPINE.right - x) / (SPINE.right - SPINE.left)) * L.w, L.spine + ((SPINE.high - y) / (SPINE.high - SPINE.low)) * (L.h - L.spine)));
  s.quad(corner(SPINE.right, SPINE.low), corner(SPINE.left, SPINE.low), corner(SPINE.left, SPINE.high), corner(SPINE.right, SPINE.high));
}

// ---- the tape pulled out. Each point is [x, y, z, twist]: twist 90 stands the
// ribbon on its edge, 0 lays it flat.
function buildTape(s, path) {
  const curve = new THREE.CatmullRomCurve3(path.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal');
  const STEPS = 5;
  const count = (path.length - 1) * STEPS;
  const up = new THREE.Vector3(0, 1, 0);
  const edges = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const p = curve.getPoint(t);
    const k = Math.min(path.length - 2, Math.floor(i / STEPS));
    const twist = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(path[k][3], path[k + 1][3], i / STEPS - k));
    const side = new THREE.Vector3().crossVectors(up, curve.getTangent(t)).normalize();
    const across = side.multiplyScalar(Math.cos(twist)).addScaledVector(up, Math.sin(twist)).multiplyScalar(TAPE_HALF);
    // Never through the sand, nor through the top of the case.
    const onCase = Math.abs(p.x) < HX && Math.abs(p.z) < HZ - 3 && p.y > 18;
    p.y = Math.max(p.y, (onCase ? TOP + 0.8 : 0.4) + Math.abs(across.y));
    edges.push([p.clone().sub(across).toArray(), p.add(across).toArray()]);
  }
  for (let i = 0; i < count; i++) {
    const [a, b] = edges[i];
    const [d, c] = edges[i + 1];
    const corners = [a, b, c, d].map((p) => at(p, [0, 0]));
    s.quad(...corners);
    s.quad(...[...corners].reverse());
  }
}

function cassetteGeometry({ corner, flap, peel, tape }) {
  const shell = soup();
  const labels = soup();
  const film = soup();
  buildBody(shell);
  buildWindow(shell, -1, 0);
  buildWindow(shell, 1, 1);
  buildCorner(shell, corner);
  buildFlap(shell, flap);
  buildLabels(labels, peel);
  buildTape(film, tape);

  // The case keeps hard edges; the tape bends smoothly.
  const parts = [[shell, 30], [labels, 30], [film, 70]].map(([part, crease]) => {
    const own = new THREE.BufferGeometry();
    own.setAttribute('position', new THREE.Float32BufferAttribute(part.positions, 3));
    own.setAttribute('uv', new THREE.Float32BufferAttribute(part.uvs, 2));
    return toCreasedNormals(own, THREE.MathUtils.degToRad(crease));
  });
  const geo = mergeGeometries(parts, true);
  geo.computeBoundingBox();
  const centre = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-centre.x, -centre.y, -centre.z).scale(0.001, 0.001, 0.001);
  geo.computeBoundingBox();
  return { geo, groundY: geo.boundingBox.max.y };
}

// ---------------------------------------------------------------- shared

// Out of the mouth, round the right end in loose loops, and back in.
const SHAPES = [
  {
    corner: { gap: 2.4, turn: 5, ride: 3.5 },
    flap: { open: 94, cock: 2.2 },
    peel: 4,
    tape: [
      [-79, 11, 49, 90], [-25, 11, 49.5, 90], [30, 11, 49, 90], [52, 9, 55, 78], [72, 7, 61, 65],
      [97, 7, 62, 80], [112, 7, 52, 90], [110, 7, 39, 90], [99, 6, 36, 70], [96, 7, 47, 80],
      [105, 7, 54, 55], [115, 7, 34, 80], [114, 7, 10, 90], [105, 17, 0, 45], [93, 29, -6, 8],
      [80, 26, -13, 0], [80, 26, -27, 0], [93, 29, -34, 8], [106, 15, -37, 45], [115, 7, -29, 85],
      [108, 7, -15, 90], [98, 6, 0, 70], [100, 5, 22, 50], [97, 8, 57, 75], [82, 10, 57, 85],
      [73, 11, 52, 90], [79, 11, 49, 90],
    ],
  },
  {
    corner: { gap: 2, turn: -3, ride: 4 },
    flap: { open: 88, cock: 2.6 },
    peel: 3,
    tape: [
      [-79, 11, 49, 90], [-10, 11, 49.5, 90], [45, 11, 49, 90], [62, 9, 56, 75], [86, 7, 62, 65],
      [108, 7, 57, 85], [114, 7, 40, 90], [104, 6, 22, 65], [96, 7, 6, 85], [101, 7, -10, 90],
      [113, 7, -12, 90], [114, 7, 4, 75], [102, 5, 14, 45], [97, 6, -4, 60], [100, 7, -30, 80],
      [111, 7, -41, 90], [115, 7, -28, 90], [106, 7, -16, 70], [98, 9, 24, 55], [108, 9, 38, 85],
      [101, 7, 50, 70], [86, 9, 57, 80], [73, 11, 52, 90], [79, 11, 49, 90],
    ],
  },
  {
    corner: { gap: 2.6, turn: 3, ride: 3 },
    flap: { open: 99, cock: 1.7 },
    peel: 4.5,
    tape: [
      [-79, 11, 49, 90], [-40, 11, 49.5, 90], [10, 11, 49, 90], [30, 9, 55, 75], [52, 7, 61, 65],
      [78, 7, 61, 85], [98, 7, 55, 80], [113, 7, 39, 90], [112, 7, 22, 90], [104, 18, 16, 45],
      [93, 29, 14, 8], [80, 26, 6, 0], [81, 26, -8, 0], [93, 29, -10, 8], [106, 15, -8, 45],
      [115, 7, -18, 80], [110, 7, -36, 90], [99, 7, -33, 90], [99, 6, -20, 70], [111, 4, -2, 45],
      [101, 7, 26, 75], [96, 7, 45, 85], [104, 7, 57, 80], [88, 7, 59, 65], [74, 11, 53, 85],
      [79, 11, 49, 90],
    ],
  },
].map(cassetteGeometry);

// ---------------------------------------------------------------- print

const SANS = 'Helvetica, Arial, sans-serif';
const PEN = '"Bradley Hand", "Noteworthy", "Segoe Print", "Comic Sans MS", cursive';
const PAPER = '#e6e0cd';

function words(ctx, text, x, y, size, fill, { max = 200, font = SANS, weight = 'bold', align = 'center' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y, max);
}

function disc(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function ring(ctx, x, y, r, stroke, width = 0.7) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
}

function box(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
}

function drawShell(ctx) {
  const plastic = '#29282d';
  const ridge = '#3d3b42';
  const ink = '#a5a2a8';
  box(ctx, 0, 0, S, S, plastic);

  // The top, a pixel to the millimetre: moulded lines and a little print.
  ctx.strokeStyle = ridge;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(HX + LABEL.left - 2.5, HZ + LABEL.back - 2.5, LABEL.right - LABEL.left + 5, LABEL.front - LABEL.back + 5);
  for (const side of [-1, 1]) ring(ctx, HX + side * WINDOW.x, HZ + WINDOW.z, WINDOW.r + 2.5, ridge, 1.2);
  const mid = HX;
  words(ctx, 'KESTRO', mid, 58, 11, ink, { max: 38 });
  box(ctx, mid - 18, 61, 36, 1.4, '#9c4a3a');
  box(ctx, mid - 18, 63.4, 36, 1.4, '#b48a3c');
  box(ctx, mid - 18, 65.8, 36, 1.4, '#4d7480');
  words(ctx, 'E-180', mid, 76, 9, ink, { max: 36 });
  words(ctx, 'VIDEO CASSETTE', mid, 83, 4.2, ink, { max: 38 });
  words(ctx, 'INSERT THIS SIDE', mid, 96, 4.6, ink, { max: 60 });
  for (const x of [mid - 38, mid + 38]) {
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(x - 4, 91);
    ctx.lineTo(x + 4, 91);
    ctx.lineTo(x, 97);
    ctx.fill();
  }
  for (let i = 0; i < 6; i++) {
    box(ctx, 6, 70 + i * 4, 12, 1.4, ridge);
    box(ctx, 169, 70 + i * 4, 12, 1.4, ridge);
  }

  // The side walls: the seam between the halves, and grip ribs at one end.
  box(ctx, 0, WALL_ROW + 12, 190, 1.2, '#17161a');
  box(ctx, 0, WALL_ROW + 13.2, 190, 0.8, ridge);
  for (let x = 12; x < 40; x += 4) box(ctx, x, WALL_ROW + 3, 1.6, 7, ridge);

  // The flap.
  box(ctx, 0, FLAP_ROW, 172, 20, '#302f35');
  box(ctx, 0, FLAP_ROW + 2.5, 172, 1, ridge);
  box(ctx, 0, FLAP_ROW + 13.5, 172, 1, ridge);
  words(ctx, 'DO NOT OPEN  ·  DO NOT TOUCH THE TAPE', 86, FLAP_ROW + 10.5, 5.5, ink, { max: 150 });

  // The reels, seen through the windows: one nearly full, one nearly run out.
  REEL.forEach(([x, y], i) => {
    const wound = i === 0 ? 20 : 12.5;
    box(ctx, x - 24, y - 24, 48, 48, '#141317');
    ring(ctx, x, y, 21, '#8f9296', 1);
    disc(ctx, x, y, wound, '#5d3b26');
    for (let r = 10; r < wound; r += 2.2) ring(ctx, x, y, r, '#74503a', 0.6);
    ring(ctx, x, y, wound - 0.4, '#8a6247', 0.8);
    disc(ctx, x, y, 9.5, '#d9d6cc');
  });

  // The hub's face: the spindle hole, with six teeth reaching into it.
  const [hx, hy] = HUB;
  disc(ctx, hx, hy, 9, '#dedbd1');
  ring(ctx, hx, hy, 6.4, '#b4b1a8', 0.8);
  disc(ctx, hx, hy, 4.4, '#1b1a1e');
  ctx.strokeStyle = '#dedbd1';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    ctx.beginPath();
    ctx.moveTo(hx + Math.cos(a) * 3, hy + Math.sin(a) * 3);
    ctx.lineTo(hx + Math.cos(a) * 4.8, hy + Math.sin(a) * 4.8);
    ctx.stroke();
  }

  // Plain patches: the inside, the snapped edge, white plastic, the bezels.
  box(ctx, 200, 0, 16, 20, '#121115');
  box(ctx, 208, BROKEN_ROW - 4, 16, 33, '#17161a');
  box(ctx, 208, BROKEN_ROW - 4, 16, 8, '#57545c');
  box(ctx, 208, BROKEN_ROW + 10.5, 16, 4, '#4a474f');
  box(ctx, 208, BROKEN_ROW + 21, 16, 8, '#57545c');
  box(ctx, 228, 0, 16, 20, '#d6d3c9');
  box(ctx, 245, 0, 11, 20, '#45434b');
}

// The paper labels: the tape maker's, filled in with a ballpoint.
function drawLabels(ctx, { title, under, spine, stripes, pen }) {
  const [one, two, three] = stripes;
  box(ctx, 0, 0, L.w, L.h, PAPER);

  // On top: a band across the head, ruled lines, the maker down one end.
  box(ctx, 0, 0, L.w, 9, one);
  box(ctx, 0, 9, L.w, 2.5, two);
  box(ctx, 0, 11.5, L.w, 1.5, three);
  words(ctx, 'KESTRO', 5, 7.6, 8.5, PAPER, { align: 'left' });
  words(ctx, 'HIGH GRADE  ·  E-180  ·  3 HOURS', L.w - 5, 7, 6, PAPER, { align: 'right' });
  box(ctx, 8, 34, 200, 0.7, '#9fa3a8');
  box(ctx, 8, 50, 200, 0.7, '#9fa3a8');
  words(ctx, title, 11, 31.5, 19, pen, { font: PEN, align: 'left', max: 196 });
  words(ctx, under, 18, 48, 13, pen, { font: PEN, align: 'left', max: 186 });
  box(ctx, 216, 17, 34, 34, one);
  words(ctx, 'E', 233, 31, 12, PAPER);
  words(ctx, '180', 233, 46, 15, PAPER, { max: 30 });
  words(ctx, 'SP  ☒    LP  ☐', 11, 55, 5, '#55524c', { align: 'left' });

  // The spine: the maker's band at each end, the name written between.
  const y = L.spine;
  const h = L.h - L.spine;
  box(ctx, 0, y - 2, L.w, h + 2, PAPER);
  box(ctx, 0, y, 50, h, one);
  box(ctx, 50, y, 5, h, two);
  box(ctx, 55, y, 3, h, three);
  words(ctx, 'KESTRO', 25, y + 17, 10.5, PAPER, { max: 44 });
  words(ctx, 'HIGH GRADE', 25, y + 27, 5.5, PAPER, { max: 44 });
  box(ctx, 222, y, 34, h, one);
  box(ctx, 218, y, 3, h, two);
  words(ctx, 'E-180', 239, y + 21, 11, PAPER, { max: 30 });
  box(ctx, 64, y + h - 8, 148, 0.7, '#9fa3a8');
  words(ctx, spine, 138, y + h - 10, 17, pen, { font: PEN, max: 146 });
}

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

const SHELL = kind('plastic', { map: canvasTexture(S, S, drawShell), roughness: 0.42 });

const LABELS = [
  {
    title: "Nan's 80th Birthday", under: 'garden + speeches  (KEEP)', spine: "NAN'S 80th",
    stripes: ['#8f3f34', '#c08a3e', '#3f5d6e'], pen: '#233a73',
  },
  {
    title: 'The Last Ferry to Gullholm', under: 'film, off the telly, Boxing Day', spine: 'LAST FERRY (film)',
    stripes: ['#2f4f6b', '#6f9490', '#c2a04a'], pen: '#26242a',
  },
  {
    title: "Pete & Mags' Wedding", under: 'copy 2  -  do NOT tape over!', spine: 'P + M WEDDING',
    stripes: ['#4d6b4a', '#b9a75a', '#8c5136'], pen: '#233a73',
  },
  {
    title: 'Holiday - Skelby Sands', under: 'caravan, crabbing, Jo on donkey', spine: 'SKELBY SANDS',
    stripes: ['#a4602f', '#c9a24a', '#5b4a6a'], pen: '#8a2a2a',
  },
].map((words) => kind('paper', { map: canvasTexture(L.w, L.h, (ctx) => drawLabels(ctx, words)), roughness: 0.75 }));

const TAPE = kind('bag', { color: '#62391f', roughness: 0.2, metalness: 0.45 });

export default function makeVideoCassette() {
  const { geo, groundY } = pick(SHAPES);
  const obj = new THREE.Mesh(geo, [SHELL, pick(LABELS), TAPE]);
  return { obj, groundY, lie: meta.lie };
}
