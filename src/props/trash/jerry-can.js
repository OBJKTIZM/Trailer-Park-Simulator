import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';
import { group } from '../common.js';

// A plastic five-gallon fuel can, emptied and thrown out cracked. Built standing
// up in millimetres in its own frame (x along it, the spout at +x; y up from the
// base; z across it), then laid on its side: one broad face down, the other up,
// the handle toward the viewer. Clean print only: the caved face, the kicked-in
// side and the split corner are what was done to it; the shared weathering layer
// does the rest.

export const meta = {
  name: 'jerry can',
  ready: true,
  size: [0.43, 0.23, 0.38],
  lie: 'flat',
  notes:
    'Empty plastic five-gallon fuel can lying on a broad face: moulded handle with a hole through it, spout on the front shoulder with a flexible nozzle, a cap or nothing. Every copy has the upper face caved, a narrow side kicked in and a split along a bottom corner. Red GASOLINE mostly, some yellow DIESEL and blue KEROSENE; one texture for all of them. Two meshes, two draws: printed body (plastic), spout (plastic).',
};

// Everything is built in millimetres (the crease finder welds points closer than
// 0.01 of a unit) and scaled to metres at the end.
const MM = 0.001;
const CREASE = THREE.MathUtils.degToRad(50);
const clamp = THREE.MathUtils.clamp;
const smooth = THREE.MathUtils.smoothstep;
const V3 = THREE.Vector3;

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

// ---------------------------------------------------------------- the body

const XL = 195; // half the length
const D = 112; // half the width
const R = 28; // how round the long edges are
const EX = XL - R;
const TOPY = 300; // the top of the body, behind the shoulder
const top = (x) => (x <= 100 ? TOPY : TOPY - ((x - 100) * 72) / 95);

// The rows up each broad face, for a top of TOPY (pulled down under the
// shoulder). The upper face (-z) has a raised label panel, and rows inside it so
// it can cave; the lower face lies on the ground and is plain.
const UP = [R, 32, 110, 190, 268, TOPY - R];
const PANEL = { x0: -163, x1: 96, y0: 32, y1: 268 };
const RECESS = -4; // negative: the panel stands proud (pressed in, a caved face read as an open tub)

// Sections along x: [x, how far taken in (rounding the ends), inside the panel].
const STATIONS = [
  [-XL, 0.85 * R, false],
  [-XL + R - R * Math.SQRT1_2, R * (1 - Math.SQRT1_2), false],
  [-EX, 0, false],
  [PANEL.x0, 0, true],
  [-80, 0, true],
  [10, 0, true],
  [55, 0, true],
  [PANEL.x1, 0, true],
  [100, 0, false],
  [EX, 0, false],
  [XL - R + R * Math.SQRT1_2, R * (1 - Math.SQRT1_2), false],
  [XL, 0.85 * R, false],
];

// Where the parts of each skin are in its cell of the texture (cell u, v).
const BARE = [0.965, 0.75];
const DARK = [0.965, 0.25];
const LABEL_U = [0.012, 0.918];

// A cross-section at x, once round in (y, z): up the upper face, over the top,
// down the lower face, under the base and round the bottom edge of the upper
// face, where the split is. `crack` is [how far in, how far open], 0 for none.
function section(x, s, inPanel, crack) {
  const hi = top(x) - s;
  const lo = s;
  const hz = D - s;
  const rho = R - s;
  const c = D - R; // the corners' centres, across
  const pts = [];
  const at = (y, z, tag) => pts.push({ p: new V3(x, y, z), tag });
  const scale = (top(x) - 2 * R) / (TOPY - 2 * R);
  for (const level of UP) {
    const y = R + (level - R) * scale;
    const rec = inPanel && level >= PANEL.y0 && level <= PANEL.y1;
    at(y, -(hz - (rec ? RECESS : 0)), rec ? 'panel' : 'bare');
  }
  const h = Math.SQRT1_2 * rho;
  at(top(x) - R + h, -c - h, 'bare');
  at(hi, -c, 'bare');
  at(hi, c, 'bare');
  at(top(x) - R + h, c + h, 'bare');
  at(top(x) - R, hz, 'bare');
  at(R, hz, 'bare');
  at(R - h, c + h, 'bare');
  at(lo, c, 'bare');
  at(lo, -c, 'bare');
  // the bottom edge of the upper face: two lips and the bottom of the split
  const [deep, open] = crack;
  const edge = (a, r, tag) => at(R - r * Math.cos(a), -c - r * Math.sin(a), tag);
  edge(Math.PI / 4 - open, rho, 'lip');
  edge(Math.PI / 4, rho - deep, 'split');
  edge(Math.PI / 4 + open, rho, 'lip');
  return pts;
}

const labelUV = (p) => [
  LABEL_U[0] + ((PANEL.x1 - p.x) / (PANEL.x1 - PANEL.x0)) * (LABEL_U[1] - LABEL_U[0]),
  (p.y - PANEL.y0) / (PANEL.y1 - PANEL.y0),
];

// Triangle soup: [a, b, c, uvA, uvB, uvC].
function soup() {
  const tris = [];
  const n = new V3();
  const e = new V3();
  const tri = (a, b, c, uv) => {
    n.subVectors(b, a).cross(e.subVectors(c, a));
    if (n.lengthSq() < 1e-6) return;
    tris.push([a, b, c, uv ?? [BARE, BARE, BARE]]);
  };
  return { tris, tri };
}

function body(s, shape) {
  const { from, to, deep, open } = shape.crack;
  const rings = STATIONS.map(([x, inset, inPanel], i) => {
    const f = clamp((x - from) / (to - from), 0, 1) ** 0.6;
    const rho = R - inset;
    // ragged: wider open at every other section
    return section(x, inset, inPanel, [Math.min(deep * f, rho + 10), open * f * (i % 2 ? 1 : 0.7)]);
  });
  const part = [];
  const add = (a, b, c, uv) => part.push([a, b, c, uv]);
  for (let i = 0; i < rings.length - 1; i++) {
    const [a, b] = [rings[i], rings[i + 1]];
    for (let k = 0; k < a.length; k++) {
      const j = (k + 1) % a.length;
      const quad = [a[k], b[k], b[j], a[j]];
      const tags = quad.map((q) => q.tag);
      let uv;
      if (tags.every((t) => t === 'panel')) uv = (p) => labelUV(p);
      else if (tags.includes('split') && tags.includes('lip')) uv = () => DARK;
      else uv = () => BARE;
      const [p, q, r, t] = quad.map((v) => v.p);
      add(p, q, r, [uv(p), uv(q), uv(r)]);
      add(p, r, t, [uv(p), uv(r), uv(t)]);
    }
  }
  for (const [ring, sign] of [[rings[0], 1], [rings[rings.length - 1], -1]]) {
    // a flat end: a narrow roll round its edge, then a fan
    const mid = ring.reduce((m, v) => m.add(v.p), new V3()).divideScalar(ring.length);
    const inner = ring.map((v) => mid.clone().lerp(v.p, 0.8));
    const flip = (a, b, c) => (sign > 0 ? add(a, b, c, [BARE, BARE, BARE]) : add(a, c, b, [BARE, BARE, BARE]));
    for (let k = 0; k < ring.length; k++) {
      const j = (k + 1) % ring.length;
      flip(inner[k], ring[k].p, ring[j].p);
      flip(inner[k], ring[j].p, inner[j]);
      flip(mid, inner[k], inner[j]);
    }
  }
  // Wound outward: the sweep is closed, so its volume says which way round.
  let volume = 0;
  for (const [a, b, c] of part) volume += a.dot(new V3().crossVectors(b, c));
  for (const [a, b, c, uv] of part) {
    if (volume > 0) s.tri(a, b, c, uv);
    else s.tri(a, c, b, [uv[0], uv[2], uv[1]]);
  }
}

// A tube along a path in the x-y plane: squarish rings, `half(i)` across in the
// plane, `deep` through it. Each quad faces away from its ring's middle.
function tube(s, path, half, deep, around, uv) {
  const rings = path.map((p, i) => {
    const back = path[Math.max(0, i - 1)];
    const ahead = path[Math.min(path.length - 1, i + 1)];
    const t = new V3().subVectors(ahead, back).normalize();
    const before = new V3().subVectors(p, back).normalize();
    const miter = i > 0 && i < path.length - 1 ? 1 / Math.max(0.6, t.dot(before)) : 1;
    const side = new V3(-t.y, t.x, 0).multiplyScalar(half(i) * miter);
    const ring = Array.from({ length: around }, (_, k) => {
      const a = ((k + 0.5) / around) * TAU;
      const c = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.7;
      const z = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.7;
      return p.clone().addScaledVector(side, c).setZ(p.z + z * deep(i));
    });
    return { ring, mid: p };
  });
  for (let i = 0; i < rings.length - 1; i++) {
    const [A, B] = [rings[i], rings[i + 1]];
    const mid = A.mid.clone().add(B.mid).multiplyScalar(0.5);
    for (let k = 0; k < around; k++) {
      const j = (k + 1) % around;
      const [a, b, c, d] = [A.ring[k], A.ring[j], B.ring[j], B.ring[k]];
      const n = new V3().subVectors(b, a).cross(new V3().subVectors(c, a));
      const out = n.dot(new V3().subVectors(a, mid)) > 0;
      const u = uv ?? [BARE, BARE, BARE];
      if (out) {
        s.tri(a, b, c, u);
        s.tri(a, c, d, u);
      } else {
        s.tri(a, c, b, u);
        s.tri(a, d, c, u);
      }
    }
  }
}

// The handle, moulded into the top: a bar from the back corner forward to a leg
// in the middle, the hole for the hand between it and the body.
const HANDLE = [[-176, 276], [-175, 322], [-162, 356], [-132, 370], [-62, 370], [-26, 360], [-4, 330], [2, 280]].map(
  ([x, y]) => new V3(x, y, 0),
);
const HANDLE_HALF = [21, 20, 16, 15, 15, 16, 20, 24];

// The neck on the front shoulder, leaning forward: [radius, height] up its own
// axis, then down inside to the dark.
const NECK = [[23, -16], [23, 29], [17.5, 30], [0, 22]];
const NECK_SIDES = 10;
const NECK_AT = new THREE.Matrix4()
  .makeTranslation(150, top(150) - 8, 0)
  .multiply(new THREE.Matrix4().makeRotationZ(-0.62));
const NECK_INVERSE = NECK_AT.clone().invert();

// What screws on: a cap, or the collar of a flexible nozzle and the nozzle.
const CAP = [[29.5, 12], [29.5, 40], [26, 44.5], [0, 44.5]];
const COLLAR = [[30, 12], [30, 34], [20, 38], [0, 38]];
const NOZZLE = [[0, 36], [0, 66], [10, 96], [32, 116], [60, 124], [86, 122], [104, 116]].map(
  ([x, y]) => new V3(x, y, 0),
);
const NOZZLE_R = [13, 13, 11.5, 13, 11.5, 12, 9];

function lathe(s, profile, sides, matrix, uvs) {
  const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides).toNonIndexed();
  geo.applyMatrix4(matrix);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new V3().fromBufferAttribute(pos, i + k));
    s.tri(a, b, c, uvs ? uvs(a, b, c) : undefined);
  }
}

const neckPrint = (a, b, c) => {
  const inside = [a, b, c].every((p) => {
    const local = p.clone().applyMatrix4(NECK_INVERSE);
    return Math.hypot(local.x, local.z) < 19.5 && local.y < 30.5;
  });
  return inside ? [DARK, DARK, DARK] : [BARE, BARE, BARE];
};

// What was done to it, as a change to a point of the whole can.
function damage(shape) {
  return (p) => {
    const q = p.clone();
    // Stepped on: the upper face pressed toward the one on the ground.
    if (shape.squash) {
      const { x, y, rx, ry, amount } = shape.squash;
      const w = amount * smooth(1 - ((q.x - x) / rx) ** 2 - ((q.y - y) / ry) ** 2, 0, 0.6);
      q.z = D - (D - q.z) * (1 - w);
    }
    // The upper face caved in, the bottom of the dent rounded.
    for (const cave of shape.caves) {
      const off = ((q.x - cave.x) / cave.rx) ** 2 + ((q.y - cave.y) / cave.ry) ** 2;
      const f = smooth(1 - off, 0, cave.soft);
      const onFace = smooth(-q.z, D - 34, D - 12);
      q.z += cave.depth * f * onFace;
    }
    // A narrow side kicked in: the base or the back end, which shows in the
    // outline from above.
    if (shape.base) {
      const { x, rx, depth } = shape.base;
      const f = smooth(1 - ((q.x - x) / rx) ** 2, 0, 0.5) * (1 - smooth(q.y, 0, 110));
      q.y += depth * f * (1 - 0.35 * smooth(q.z, -D, D));
    }
    if (shape.end) {
      const { side, y, ry, depth } = shape.end;
      const f = smooth(1 - ((q.y - y) / ry) ** 2, 0, 0.5) * smooth(side * q.x, EX - 50, XL);
      q.x -= side * depth * f * (1 - 0.35 * smooth(q.z, -D, D));
    }
    // A bottom corner of the upper face crushed in toward the middle, where it split.
    if (shape.corner) {
      const { side, reach, depth } = shape.corner;
      const w = Math.max(0, 1 - Math.hypot(q.x - side * XL, q.y, q.z + D) / reach) ** 1.5;
      q.x -= side * depth * w * 0.8;
      q.y += depth * w * 0.5;
      q.z += depth * w * 0.6;
    }
    // The top kicked in between the handle and the shoulder.
    if (shape.top) {
      const { x, rx, depth } = shape.top;
      const f = smooth(1 - ((q.x - x) / rx) ** 2, 0, 0.5) * smooth(q.y, 170, 290);
      q.y -= depth * f * (1 - 0.4 * smooth(q.z, -D, D));
    }
    // The handle trodden down a little.
    if (shape.grip) {
      const f = smooth(q.y, 300, 350) * smooth(1 - ((q.x + 90) / 90) ** 2, 0, 0.6);
      q.y -= shape.grip * f;
    }
    return q;
  };
}

// Standing up in millimetres to lying on its side in metres: the upper face
// (-z) up, the top (+y) toward the viewer.
const LAY = new THREE.Matrix4().makeRotationX(Math.PI / 2);
function finish(tris, hurt) {
  const positions = [];
  const uvs = [];
  for (const [a, b, c, uv] of tris) {
    for (const p of [a, b, c]) {
      const q = hurt(p);
      positions.push(q.x, q.y, q.z);
    }
    for (const u of uv) uvs.push(...u);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const out = toCreasedNormals(geo, CREASE);
  out.applyMatrix4(LAY);
  return out.scale(MM, MM, MM);
}

const SHAPES = [
  // a dent low toward the front, the back end kicked in, split at the back
  {
    caves: [{ x: 60, y: 90, rx: 80, ry: 65, depth: 20, soft: 0.5 }],
    end: { side: -1, y: 110, ry: 95, depth: 34 },
    crack: { from: -95, to: -192, deep: 30, open: 0.5 },
    corner: { side: -1, reach: 80, depth: 26 },
  },
  // the main copy: the face caved high at the back, the front end and the base
  // kicked in, split at the back
  {
    caves: [{ x: -95, y: 185, rx: 95, ry: 80, depth: 28, soft: 0.5 }],
    end: { side: 1, y: 95, ry: 85, depth: 26 },
    base: { x: -40, rx: 110, depth: 30 },
    top: { x: 56, rx: 48, depth: 34 },
    crack: { from: -80, to: -192, deep: 34, open: 0.55 },
    corner: { side: -1, reach: 95, depth: 34 },
    grip: 6,
  },
  // stepped on toward the back, split at the front
  {
    squash: { x: -70, y: 120, rx: 190, ry: 190, amount: 0.3 },
    caves: [{ x: 20, y: 170, rx: 80, ry: 70, depth: 20, soft: 0.5 }],
    end: { side: -1, y: 70, ry: 80, depth: 24 },
    crack: { from: 95, to: 192, deep: 30, open: 0.5 },
    corner: { side: 1, reach: 80, depth: 24 },
  },
  // caved high up, the base kicked in near the front, the handle trodden
  {
    caves: [{ x: 10, y: 195, rx: 90, ry: 70, depth: 24, soft: 0.5 }],
    base: { x: 70, rx: 100, depth: 32 },
    crack: { from: -95, to: -192, deep: 30, open: 0.5 },
    corner: { side: -1, reach: 85, depth: 28 },
    grip: 10,
  },
].map((shape) => {
  const s = soup();
  body(s, shape);
  tube(s, HANDLE, (i) => HANDLE_HALF[i], () => 24, 10);
  lathe(s, NECK, NECK_SIDES, NECK_AT, neckPrint);
  const capSoup = soup();
  lathe(capSoup, CAP, 12, NECK_AT);
  const nozzleSoup = soup();
  lathe(nozzleSoup, COLLAR, 8, NECK_AT);
  // the nozzle is built in the neck's frame
  const pipe = soup();
  tube(pipe, NOZZLE, (i) => NOZZLE_R[i], (i) => NOZZLE_R[i], 8);
  for (const [a, b, c, uv] of pipe.tris) nozzleSoup.tri(...[a, b, c].map((p) => p.clone().applyMatrix4(NECK_AT)), uv);
  const hurt = damage(shape);
  const can = finish(s.tris, hurt);
  const cap = finish(capSoup.tris, hurt);
  const nozzle = finish(nozzleSoup.tris, hurt);
  can.computeBoundingBox();
  const centre = can.boundingBox.getCenter(new V3());
  for (const g of [can, cap, nozzle]) g.translate(-centre.x, -centre.y, -centre.z);
  const box = can.boundingBox;
  return { can, cap, nozzle, groundY: (box.max.y - box.min.y) / 2 };
});

// ---------------------------------------------------------------- print

// One texture: four cells, one skin each. In each cell the label of the upper
// face (259 x 236 mm on the can) and, down the right, a patch of the bare
// plastic and one of the dark inside.
const LW = PANEL.x1 - PANEL.x0;
const LH = PANEL.y1 - PANEL.y0;

function text(ctx, words, x, y, size, fill, max, face = 'bold', align = 'center') {
  ctx.font = `${face} ${size}px sans-serif`;
  ctx.fillStyle = fill;
  ctx.textAlign = align;
  ctx.fillText(words, x, y, max);
}

function box(ctx, x, y, w, h, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

const INK = '#211f1c';
const CREAM = '#ece4cf';

// A flame in a diamond: the flammable sign.
function flame(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#c8362b';
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size, 0);
  ctx.lineTo(0, size);
  ctx.lineTo(-size, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.82);
  ctx.lineTo(size * 0.82, 0);
  ctx.lineTo(0, size * 0.82);
  ctx.lineTo(-size * 0.82, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = INK;
  const k = size * 0.42;
  ctx.beginPath();
  ctx.moveTo(0, -k * 1.1);
  ctx.quadraticCurveTo(k * 0.9, -k * 0.1, k * 0.55, k * 0.6);
  ctx.lineTo(-k * 0.55, k * 0.6);
  ctx.quadraticCurveTo(-k * 0.9, -k * 0.2, -k * 0.1, -k * 0.5);
  ctx.quadraticCurveTo(0, -k * 0.2, 0, -k * 1.1);
  ctx.fill();
  ctx.fillRect(-k * 0.8, k * 0.75, k * 1.6, k * 0.18);
  ctx.restore();
}

function label(ctx, k) {
  // the maker and the size
  ctx.save();
  ctx.translate(16, 10);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.quadraticCurveTo(19, 13, 19, 19);
  ctx.arc(9, 19, 10, 0, Math.PI);
  ctx.quadraticCurveTo(-1, 13, 9, 0);
  ctx.fill();
  ctx.restore();
  text(ctx, k.maker, 42, 37, 27, INK, 140, 'italic bold', 'left');
  box(ctx, LW - 74, 9, 60, 36, 6, INK);
  text(ctx, '5 GAL', LW - 44, 29, 17, k.body, 54);
  text(ctx, '18.9 L', LW - 44, 41, 9, k.body, 54);
  // the fuel, big, on a black band
  ctx.fillStyle = INK;
  ctx.fillRect(0, 56, LW, 74);
  ctx.fillStyle = k.stripe;
  ctx.fillRect(0, 60, LW, 3);
  ctx.fillRect(0, 123, LW, 3);
  text(ctx, k.fuel, LW / 2, 112, 54, k.word, LW - 26);
  text(ctx, k.line, LW / 2, 148, 12, INK, LW - 30);
  // the warning block
  box(ctx, 12, 160, LW - 24, 68, 4, CREAM);
  flame(ctx, 46, 194, 26);
  box(ctx, 80, 166, 74, 17, 2, '#c8362b');
  text(ctx, 'DANGER', 117, 180, 14, CREAM, 70);
  text(ctx, 'EXTREMELY FLAMMABLE', 160, 180, 9, INK, 80, 'bold', 'left');
  const lines = [
    'Vapors can explode. Keep away from heat,',
    'sparks and flame. Fill on the ground only.',
    'Keep out of reach of children.',
    'Do not store in a vehicle or living space.',
  ];
  lines.forEach((w, i) => text(ctx, w, 81, 196 + i * 8.4, 7.2, INK, LW - 104, '', 'left'));
  text(ctx, `${k.maker} Products  •  Ridge Rd, Dalton  •  555-0147`, LW / 2, LH - 2.5, 5.6, INK, LW - 30, '');
}

const SKIN_INK = {
  red: { body: '#a3362b', fuel: 'GASOLINE', word: '#e8c95a', stripe: '#d9b04a', line: 'UNLEADED  •  PORTABLE FUEL CAN' },
  red2: { body: '#9c3a2f', fuel: 'GASOLINE', word: CREAM, stripe: '#c7c1b2', line: 'FOR GASOLINE ONLY  •  SPILL-PROOF SPOUT' },
  yellow: { body: '#c99c35', fuel: 'DIESEL', word: '#e3c661', stripe: '#a4362b', line: 'FOR DIESEL FUEL ONLY' },
  blue: { body: '#2f5786', fuel: 'KEROSENE', word: CREAM, stripe: '#8fb0cf', line: 'FOR KEROSENE ONLY  •  1-K GRADE' },
};
const CELLS = [
  { ...SKIN_INK.red, maker: 'HAULRITE' },
  { ...SKIN_INK.yellow, maker: 'HAULRITE' },
  { ...SKIN_INK.blue, maker: 'TOTEWELL' },
  { ...SKIN_INK.red2, maker: 'TOTEWELL' },
];

const PRINT = canvasTexture(256, 256, (ctx) => {
  CELLS.forEach((k, i) => {
    const [cx, cy] = [(i % 2) * 128, (i >> 1) * 128];
    ctx.fillStyle = k.body;
    ctx.fillRect(cx, cy, 128, 128);
    // the dark inside, in the lower half of the patch column
    ctx.fillStyle = '#16130f';
    ctx.fillRect(cx + 120, cy + 66, 8, 62);
    ctx.save();
    ctx.translate(cx + 128 * LABEL_U[0], cy);
    ctx.scale((128 * (LABEL_U[1] - LABEL_U[0])) / LW, 128 / LH); // millimetres on the can
    label(ctx, k);
    ctx.restore();
  });
});

function bodyMaterial(i) {
  const map = PRINT.clone();
  map.repeat.set(0.5, 0.5);
  map.offset.set((i % 2) * 0.5, 0.5 - (i >> 1) * 0.5);
  return kind('plastic', { map, roughness: 0.55 });
}
const BODIES = CELLS.map((_, i) => bodyMaterial(i));

const SPOUTS = {
  black: kind('plastic', { color: '#2a2927', roughness: 0.5 }),
  yellow: kind('plastic', { color: '#c9a33f', roughness: 0.5 }),
  cream: kind('plastic', { color: '#d6cfbe', roughness: 0.5 }),
};

// Mostly red. [cell, spout colours]
const SKINS = [
  [0, ['black', 'yellow']],
  [3, ['black', 'cream', 'yellow']],
  [3, ['black']],
  [0, ['yellow', 'black']],
  [1, ['black']],
  [2, ['black', 'cream']],
].map(([cell, spouts]) => ({ body: BODIES[cell], spouts: spouts.map((c) => SPOUTS[c]) }));

export default function makeJerryCan() {
  // Every pick first: making a mesh draws on Math.random too.
  const skin = pick(SKINS);
  const shape = pick(SHAPES);
  const r = Math.random();
  const spout = pick(skin.spouts);
  const meshes = [new THREE.Mesh(shape.can, skin.body)];
  if (r < 0.45) meshes.push(new THREE.Mesh(shape.nozzle, spout));
  else if (r < 0.8) meshes.push(new THREE.Mesh(shape.cap, spout));
  return { obj: group(...meshes), groundY: shape.groundY, lie: meta.lie };
}
