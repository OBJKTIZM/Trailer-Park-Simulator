import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';
import { group } from '../common.js';

// A one-pound propane cylinder for a camp stove or a torch, used up and thrown
// out. Built standing, valve up (+y); the scene lays it on its side. Clean print
// only: the dents and the bent foot ring are what was done to it, the shared
// weathering layer does the rest.

export const meta = {
  name: 'gas canister',
  ready: true,
  size: [0.2, 0.102, 0.102],
  lie: 'side',
  notes:
    'One-pound (16.4 oz) camp-stove propane cylinder, empty: painted steel body with a domed top and a foot ring, brass threaded valve on a short collar, cap gone. Green or blue, two made-up brands. Every copy has the foot ring knocked in on one side; most are dented too. One mesh, two draws (painted steel, brass); one texture. Real ones are about 0.10 across and 0.20 tall with the valve: the spec said 0.29, which is the tall torch cylinder.',
};

// Built in millimetres (the crease finder welds points within 0.01 of a unit) and
// scaled to metres at the end.
const MM = 0.001;
const R = 51; // the body's radius
const BODY_SEGMENTS = 12;
const VALVE_SEGMENTS = 8;

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

// ---------------------------------------------------------------- the profile

// Half the cylinder as [radius, height, what the band up to the next point is].
// 'print' bands carry the label, 'plain' bands the body colour, 'brass' the valve.
const LABEL_TOP = 48;
const LABEL_BOTTOM = -86;
const BODY = [
  [0, -95, 'plain'], // the bottom, pressed up inside the foot ring
  [50.3, -102.5, 'plain'], // the foot ring: its outside,
  [50.3, -91, 'plain'], // its top, into the groove
  [47.6, -89.5, 'plain'],
  [R, LABEL_BOTTOM, 'print'], // the printed side
  [R, -52, 'print'],
  [R, -18, 'print'],
  [R, 16, 'print'],
  [R, LABEL_TOP, 'plain'], // the domed top
  [48.6, 59, 'plain'],
  [38, 71, 'plain'],
  [16.5, 78.5, 'plain'], // the collar the valve is brazed into
  [9, 78.5, null],
];
// The brass valve: a plain stem, two coarse thread ridges, a lip and the pin.
const VALVE = [
  [12.4, 78.5],
  [12.4, 83],
  [11.2, 84.6],
  [12.4, 86.2],
  [11.2, 87.8],
  [12.4, 89.4],
  [12.4, 94],
  [10.2, 97.5],
  [4.6, 97.5],
  [3.6, 95.5],
  [0, 95.5],
];

// ---------------------------------------------------------------- print layout

// One canvas, 256 x 256: a skin in each half, top and bottom. Each skin's cell is
// 256 x 128: the label wraps once round in its top 112 rows, the rest is plain
// body colour for the dome, the foot ring and the bottom.
const W = 256;
const CELL = 128;
const LABEL_ROWS = 112;
const labelRow = (y) => ((LABEL_TOP - y) / (LABEL_TOP - LABEL_BOTTOM)) * LABEL_ROWS;
const PLAIN_UV = [0.5, 1 - 121 / CELL];

// ---------------------------------------------------------------- damage

// A dent is a dish pressed in along `n` (into the can) at `c`, `wide` across.
// `ring` knocks the foot ring in over a stretch of bearings round `at`.
const polar = (r, y, a) => [Math.sin(a) * r, y, Math.cos(a) * r];

function damage(p, { dents, ring }) {
  let [x, y, z] = p;
  const r = Math.hypot(x, z);
  if (r < 1e-6) return p;
  const a = Math.atan2(x, z);
  if (y < -88) {
    const off = Math.abs(Math.atan2(Math.sin(a - ring.at), Math.cos(a - ring.at)));
    const f = Math.max(0, 1 - (off / ring.span) ** 2);
    const low = THREE.MathUtils.clamp((-88 - y) / 14, 0, 1);
    const s = 1 - (ring.depth * f * (0.4 + 0.6 * low)) / r;
    x *= s;
    z *= s;
    y += ring.lift * f * low;
  }
  // Dents bend the shell, not the foot ring, nor the collar and valve: those stay
  // rigid by distance from the axis, or the valve tilts and opens a gap under it.
  const stiff = THREE.MathUtils.clamp((r - 18) / 10, 0, 1);
  if (y > -88 && stiff > 0) {
    let dx = 0;
    let dy = 0;
    let dz = 0;
    for (const d of dents) {
      const dist = Math.hypot(x - d.c[0], (y - d.c[1]) * d.squash, z - d.c[2]);
      const s = Math.max(0, 1 - (dist / d.wide) ** 2);
      const f = d.depth * s * s * (3 - 2 * s) * stiff;
      dx += d.n[0] * f;
      dy += d.n[1] * f;
      dz += d.n[2] * f;
    }
    x += dx;
    y += dy;
    z += dz;
  }
  return [x, y, z];
}

// A dent on the side at bearing `at` (in turns) and height y, or on the shoulder.
const side = (at, y, depth, wide = 40, squash = 0.9) => {
  const a = at * TAU;
  return { c: polar(R, y, a), n: [-Math.sin(a), 0, -Math.cos(a)], depth, wide, squash };
};
const shoulder = (at, depth, wide = 34) => {
  const a = at * TAU;
  // Pressed in and down, across the dome's slope.
  const n = [-Math.sin(a) * 0.7, -0.72, -Math.cos(a) * 0.7];
  return { c: polar(42, 69, a), n, depth, wide, squash: 1 };
};

// ---------------------------------------------------------------- building

function canisterGeometry(hurt) {
  const lists = [[], []]; // 0 painted steel, 1 brass: corners { p, uv }
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const tri = (slot, a, b, c) => {
    const pa = new THREE.Vector3(...a.p);
    ab.set(...b.p).sub(pa);
    ac.set(...c.p).sub(pa);
    if (ab.cross(ac).lengthSq() < 1e-4) return; // no slivers
    lists[slot].push(a, b, c);
  };
  // Lathe bands between successive profile points, outward faces, u round once.
  const lathe = (profile, segments, slot, uvOf) => {
    for (let i = 0; i < profile.length - 1; i++) {
      const [r0, y0, what] = profile[i];
      const [r1, y1] = profile[i + 1];
      for (let j = 0; j < segments; j++) {
        const corner = (r, y, k) => ({
          p: damage(polar(r, y, (k / segments) * TAU), hurt),
          uv: uvOf(what, k / segments, y),
        });
        const a = corner(r0, y0, j);
        const b = corner(r0, y0, j + 1);
        const c = corner(r1, y1, j + 1);
        const d = corner(r1, y1, j);
        tri(slot, a, b, c);
        tri(slot, a, c, d);
      }
    }
  };
  const bodyUv = (what, u, y) => (what === 'print' ? [u, 1 - labelRow(y) / CELL] : PLAIN_UV);
  lathe(BODY, BODY_SEGMENTS, 0, bodyUv);
  lathe(VALVE, VALVE_SEGMENTS, 1, () => [0, 0]);

  const positions = [];
  const uvs = [];
  for (const list of lists) {
    for (const { p, uv } of list) {
      positions.push(...p);
      uvs.push(...uv);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.addGroup(0, lists[0].length, 0);
  geo.addGroup(lists[0].length, lists[1].length, 1);
  // Its middle at the origin (only the height is off centre).
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox;
  geo.translate(0, -(min.y + max.y) / 2, 0);
  return toCreasedNormals(geo, THREE.MathUtils.degToRad(40)).scale(MM, MM, MM);
}

// Every one has the foot ring knocked in where it was dropped; most are dented.
// The first is the sheet's main copy: the strongest damage goes there.
const ring = (at, depth = 5.5, lift = 4.5, span = 0.8) => ({ at: at * TAU, depth, lift, span });
const SHAPES = [
  { dents: [side(0.0, -18, 14, 46), shoulder(0.5, 10)], ring: ring(0.25) },
  { dents: [side(0.75, 16, 11, 42), side(0.25, -52, 8, 36)], ring: ring(0.5) },
  { dents: [shoulder(0.0, 16, 44), side(0.4, -40, 6, 34)], ring: ring(0.75, 6.5, 5) },
  { dents: [], ring: ring(0.0, 7, 5.5) },
].map(canisterGeometry);

// ---------------------------------------------------------------- print

const SKINS = [
  {
    base: '#3f6a47', // camp-stove green
    ink: '#ece6cf',
    accent: '#d6a838',
    brand: 'EMBERLY',
  },
  {
    base: '#2f5a86', // torch blue
    ink: '#ebe8dc',
    accent: '#d7a23a',
    brand: 'TRAILHEAT',
  },
];

const WARNINGS = [
  'EXTREMELY FLAMMABLE GAS',
  'CONTENTS UNDER PRESSURE',
  'DO NOT PUNCTURE OR INCINERATE',
  'STORE BELOW 120 F (49 C)',
  'USE OUTDOORS ONLY. NEVER REFILL',
  'KEEP OUT OF REACH OF CHILDREN',
];

const PRINT = canvasTexture(W, W, (ctx, w) => {
  SKINS.forEach((skin, i) => {
    const top = i * CELL;
    const y = (row) => top + row;
    ctx.fillStyle = skin.base;
    ctx.fillRect(0, top, w, CELL);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const text = (words, x, row, size, fill, max = 110, weight = 'bold') => {
      ctx.font = `${weight} ${size}px sans-serif`;
      ctx.fillStyle = fill;
      ctx.fillText(words, x, y(row), max);
    };

    // Thin bands round the top and bottom of the label.
    ctx.fillStyle = skin.accent;
    ctx.fillRect(0, y(4), w, 2.5);
    ctx.fillRect(0, y(LABEL_ROWS - 6.5), w, 2.5);

    // The front, centred a quarter of the way round.
    const fx = w * 0.25;
    // The brand on a cream lozenge.
    ctx.fillStyle = skin.ink;
    ctx.beginPath();
    ctx.roundRect(fx - 42, y(13), 84, 21, 10);
    ctx.fill();
    text(skin.brand, fx, 29, 15, skin.base, 76);
    // A flame.
    const flame = (cx, cy, s, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 14 * s);
      ctx.bezierCurveTo(cx + 9 * s, cy - 4 * s, cx + 10 * s, cy + 6 * s, cx, cy + 9 * s);
      ctx.bezierCurveTo(cx - 10 * s, cy + 6 * s, cx - 9 * s, cy - 4 * s, cx, cy - 14 * s);
      ctx.fill();
    };
    flame(fx, y(50), 1, skin.accent);
    flame(fx, y(53), 0.55, skin.ink);
    text('PROPANE', fx, 78, 21, skin.ink, 84);
    text('16.4 OZ (465 g)', fx, 92, 10, skin.ink, 80);
    text('CAMP STOVE & TORCH FUEL', fx, 102, 6.5, skin.accent, 80);

    // The back: the warning panel and a bar code.
    const bx = w * 0.75;
    ctx.fillStyle = skin.ink;
    ctx.fillRect(bx - 52, y(11), 104, 92);
    ctx.fillStyle = '#b23a2c';
    ctx.fillRect(bx - 52, y(11), 104, 14);
    text('DANGER', bx + 6, 22, 11, skin.ink, 90);
    // The warning triangle by it.
    ctx.fillStyle = skin.ink;
    ctx.beginPath();
    ctx.moveTo(bx - 34, y(13.5));
    ctx.lineTo(bx - 27, y(23.5));
    ctx.lineTo(bx - 41, y(23.5));
    ctx.fill();
    ctx.fillStyle = '#b23a2c';
    ctx.fillRect(bx - 34.6, y(16.5), 1.2, 4);
    ctx.fillRect(bx - 34.6, y(21.4), 1.2, 1.2);
    text('PROPANE  16.4 OZ', bx, 36, 9, '#2a2724', 98);
    WARNINGS.forEach((line, k) => text(line, bx, 46 + k * 7, 5.2, '#2a2724', 98, '600'));
    // Bar code and the cylinder's marks.
    ctx.fillStyle = '#2a2724';
    for (let k = 0; k < 26; k++) ctx.fillRect(bx - 48 + k * 1.6, y(88), k % 3 === 1 ? 1 : 0.6, 11);
    text('DOT-39 NRC 240/300', bx + 22, 92, 4.6, '#2a2724', 52, '600');
    text(`${skin.brand} CO.  555-0163`, bx + 22, 98, 4.6, '#2a2724', 52, '600');

    // Between the two: the brand again, turned up the side, small.
    for (const sx of [w * 0.5, w * 0.995]) {
      ctx.save();
      ctx.translate(sx - (sx > w * 0.9 ? 6 : 0), y(LABEL_ROWS / 2));
      ctx.rotate(-Math.PI / 2);
      text(skin.brand, 0, -top + 3, 8, skin.ink, 80);
      ctx.restore();
    }
  });
});

const PAINTED = SKINS.map((_, i) => {
  const map = PRINT.clone();
  map.repeat.set(1, CELL / W);
  map.offset.set(0, 1 - (i + 1) * (CELL / W));
  return kind('paintedSteel', { map, roughness: 0.42, metalness: 0.2 });
});
const BRASS = kind('steel', { color: '#b8954f', roughness: 0.32, metalness: 0.85 });

// ---------------------------------------------------------------- a copy

export default function makeGasCanister() {
  const painted = pick(PAINTED);
  const obj = group(new THREE.Mesh(pick(SHAPES), [painted, BRASS]));
  return { obj, groundY: R * MM, lie: meta.lie };
}
