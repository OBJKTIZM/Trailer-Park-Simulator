import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';

// CLEAN PRINT: the splayed, bent bristles and the paint set hard on them and up
// the band are the piece itself. Dirt, rust and fading are left to the shared
// weathering layer. Each material says what it is made of in `userData.weather`.

export const meta = {
  name: 'paintbrush',
  ready: true,
  size: [0.23, 0.025, 0.06],
  lie: 'flat',
  notes: 'Decorator’s brush thrown out with the paint set hard in it. Lies as built, mark up. One mesh, three draws (wooden handle, tinplate band, dried paint).',
};

// ---------------------------------------------------------------- shape
// Built in millimetres (the crease finder rounds to 0.01 of a unit) and scaled to
// metres at the end. +x runs from the handle's end to the bristle tips, +y is up,
// z is across. The band lies on y = 0 and reaches down to -9, the ground.

const FLOOR = -9;
const HANDLE = { from: -115, to: -3, half: 25 };
const BAND = { from: -6, to: 40, half: 25, thick: 9 };
// Where in its texture the band finds a nail's head, and the bristles' texture
// plain paint.
const NAIL_UV = [0.04, 0.04];
const PAINT_UV = [0.035, 0.5];

function soup() {
  const positions = [];
  const uvs = [];
  const tri = (...corners) => {
    for (const [p, uv] of corners) {
      positions.push(...p);
      uvs.push(...uv);
    }
  };
  const quad = (a, b, c, d) => {
    tri(a, b, c);
    tri(a, c, d);
  };
  return { positions, uvs, tri, quad };
}

const centre = (ring) => ring.reduce((sum, p) => sum.map((v, i) => v + p[i] / ring.length), [0, 0, 0]);

// Join two cross-sections, `a` nearer the handle. Rings run from +z toward +y.
function sleeve(out, a, b, uvA, uvB) {
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length;
    out.quad([a[i], uvA(i)], [b[i], uvB(i)], [b[j], uvB(i + 1)], [a[j], uvA(i + 1)]);
  }
}

// Close a ring, facing back toward the handle or on toward the tips.
function cap(out, ring, uv, onward) {
  const mid = centre(ring);
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    const [a, b] = onward ? [q, p] : [p, q];
    out.tri([mid, uv(mid)], [a, uv(a)], [b, uv(b)]);
  });
}

// The handle, cut from one board: flared at the shoulders, waisted for the hand,
// round-ended with a hole to hang it by. Its end has sagged to the ground.
const OUTLINE = [
  [-113.4, 8], [-108, 13.5], [-98, 15.5], [-86, 14], [-70, 10.5], [-54, 10], [-38, 12], [-24, 16], [-15, 22], [-3, 23.5],
];

function handleSoup(out) {
  const shape = new THREE.Shape(
    [[HANDLE.from, 0], ...OUTLINE.map(([x, w]) => [x, -w]), ...[...OUTLINE].reverse()].map(([x, y]) => new THREE.Vector2(x, y)),
  );
  const hole = Array.from({ length: 8 }, (_, i) => {
    const a = -(i / 8) * TAU;
    return new THREE.Vector2(-101 + Math.cos(a) * 4.6, Math.sin(a) * 4.6);
  });
  shape.holes.push(new THREE.Path(hole));
  const bevel = 2.6;
  const depth = 8;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelOffset: -bevel * 0.8, bevelSegments: 1,
  });
  geo.rotateX(-Math.PI / 2).translate(0, -depth / 2, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const t = (x - HANDLE.from) / (HANDLE.to - HANDLE.from);
    const thick = 11 + 3 * t; // a little thinner toward the end
    const mid = (FLOOR + thick / 2) * (1 - t);
    out.positions.push(x, (pos.getY(i) / (depth + bevel * 2)) * thick + mid, z);
    // The print is laid on from above.
    out.uvs.push(t, 0.5 - z / (HANDLE.half * 2));
  }
  geo.dispose();
}

// Cross-section of the band, a flattened oval: [across (z, in half widths), up (in
// half thicknesses)].
const SECTION = [
  [1, -0.45], [1, 0.45], [0.84, 1], [0.42, 1], [0, 1], [-0.42, 1], [-0.84, 1], [-1, 0.45], [-1, -0.45], [-0.84, -1], [0.84, -1],
];
const bandRing = (x, half, thick) =>
  SECTION.map(([a, b], i) => [Array.isArray(x) ? x[i] : x, b * thick, a * half]);
// Planar from above, so the pressed lines run straight across.
const bandUv = ([x, , z]) => [(x - BAND.from) / (BAND.to - BAND.from), 0.5 - z / 58];

// `creep` is how far up the band the paint reached at each point round it.
function bandSoup(metal, paint, creep) {
  const { from, to, half, thick } = BAND;
  const steel = [
    bandRing(from, half - 1.2, thick - 1),
    bandRing(from + 1.6, half, thick),
    bandRing(2.5, half, thick),
    bandRing(4.5, half - 1, thick - 0.9), // a pressed groove
    bandRing(6.5, half, thick),
    bandRing(creep.map((c) => to - c), half, thick),
  ];
  for (let s = 0; s < steel.length - 1; s++) {
    const uv = (ring) => (i) => bandUv(ring[i % ring.length]);
    sleeve(metal, steel[s], steel[s + 1], uv(steel[s]), uv(steel[s + 1]));
  }
  cap(metal, steel[0], bandUv, false);
  const mouth = bandRing(to, half + 0.5, thick);
  const solid = () => PAINT_UV;
  sleeve(paint, steel[steel.length - 1], mouth, solid, solid);
  cap(paint, mouth, solid, true);

  // Three nails through the band into the handle.
  for (const z of [-14, 0, 14]) {
    const head = Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * TAU;
      return [-0.8 + Math.sin(a) * 2.5, thick - 0.1, z + Math.cos(a) * 2.5];
    });
    const top = [-0.8, thick + 1.4, z];
    head.forEach((p, i) => metal.tri([p, NAIL_UV], [head[(i + 1) % 6], NAIL_UV], [top, NAIL_UV]));
  }
}

// The bristles, gone hard in clumps. Each clump leaves the band side by side with
// its neighbours, then goes its own way.
//   z      where it leaves the band
//   long   how far it reaches past it
//   splay  how far it parts from the rest at its tip (z)
//   lift   how far its tip has dried off the ground, or curled up (y)
function clumpSoup(out, { z, long, splay, lift }, bend, index) {
  const STEPS = [0, 0.34, 0.68, 1];
  const HALF = [4.9, 5.3, 4.4, 2.2];
  const THICK = [7.8, 6.2, 4.6, 1.8];
  const root = BAND.to - 2;
  const rings = STEPS.map((t, s) => {
    const x = root + (long + 2) * t;
    const y = lift * t * t - t * (1 - t) * 3;
    const across = z + splay * t * t + bend * t * t;
    return Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * TAU;
      // The tip is cut on the slant, as bristles that have worn to one side are.
      const slant = s === STEPS.length - 1 ? Math.cos(a) * 2.2 * Math.sign(bend) : 0;
      return [x + slant, Math.max(FLOOR, y + Math.sin(a) * THICK[s]), across + Math.cos(a) * HALF[s]];
    });
  });
  const uv = (s) => (i) => [0.08 + 0.92 * STEPS[s], (((index * 5) % 6) + i) / 12];
  for (let s = 0; s < rings.length - 1; s++) sleeve(out, rings[s], rings[s + 1], uv(s), uv(s + 1));
  cap(out, rings[rings.length - 1], () => [0.99, (index + 0.5) / 12], true);
}

// A few hairs that set standing out on their own: [from], [to].
function hairSoup(out, from, to) {
  const foot = [[0, 0, 1.3], [0, 1.3, 0], [0, -0.7, -1]].map((o) => from.map((v, i) => v + o[i]));
  foot.forEach((p, i) => {
    const q = foot[(i + 1) % 3];
    out.tri([p, [0.5, 0.3]], [to, [0.95, 0.35]], [q, [0.5, 0.4]]);
  });
}

function brushGeometry({ bend, creep, clumps, hairs }) {
  const wood = soup();
  const metal = soup();
  const paint = soup();
  handleSoup(wood);
  bandSoup(metal, paint, creep);
  clumps.forEach(([z, long, splay, lift], i) => clumpSoup(paint, { z, long, splay, lift }, bend, i));
  hairs.forEach(([from, to]) => hairSoup(paint, from, to));

  let geo = new THREE.BufferGeometry();
  const parts = [wood, metal, paint];
  geo.setAttribute('position', new THREE.Float32BufferAttribute(parts.flatMap((p) => p.positions), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(parts.flatMap((p) => p.uvs), 2));
  let start = 0;
  parts.forEach((p, slot) => {
    geo.addGroup(start, p.positions.length / 3, slot);
    start += p.positions.length / 3;
  });
  geo = toCreasedNormals(geo, THREE.MathUtils.degToRad(50));
  geo.computeBoundingBox();
  const middle = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-middle.x, -middle.y, -middle.z).scale(0.001, 0.001, 0.001);
  geo.computeBoundingBox();
  return { geo, groundY: geo.boundingBox.max.y };
}

// Bent one way or the other, never straight.
const SHAPES = [
  {
    bend: 14,
    creep: [6, 8, 17, 11, 13, 21, 9, 7, 6, 6, 6],
    clumps: [[-19, 71, -5, -6], [-11.4, 66, -3, -5], [-3.8, 74, -2, -6.5], [3.8, 69, 0, 15], [11.4, 73, -1, -5], [19, 65, -1, -6]],
    hairs: [[[62, 1, -17], [93, -7, -21]], [[78, 2, 12], [107, 11, 14]], [[66, 0, 25], [88, -6, 36]]],
  },
  {
    bend: -14,
    creep: [9, 7, 8, 19, 12, 10, 18, 12, 6, 6, 6],
    clumps: [[-19, 67, 1, -6], [-11.4, 73, 1, -5], [-3.8, 68, 0, 14], [3.8, 74, 2, -6.5], [11.4, 70, 3, -5], [19, 64, 5, -6]],
    hairs: [[[64, 1, 17], [94, -7, 20]], [[76, 2, -13], [106, 10, -14]], [[68, 0, -26], [90, -6, -36]]],
  },
  {
    bend: 12,
    creep: [7, 13, 10, 12, 22, 14, 11, 16, 8, 6, 6],
    clumps: [[-19, 69, -7, -5], [-11.4, 74, -5, -6], [-3.8, 65, -1, -5], [3.8, 72, -1, -6.5], [11.4, 68, 0, 13], [19, 71, 1, -6]],
    hairs: [[[60, 1, -19], [90, -7, -26]], [[74, 2, 3], [103, 13, 4]], [[70, 0, 24], [95, -7, 34]]],
  },
].map(brushGeometry);

// ---------------------------------------------------------------- print

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

// A fixed scatter, so the grain and hair lines are the same on every load.
const scatter = (i, n) => (((Math.sin(i * 91.7 + n * 13.3) * 4375.85) % 1) + 1) % 1;

function words(ctx, text, x, y, size, fill, max, font = 'sans-serif') {
  ctx.font = `bold ${size}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y, max);
}

// The maker's marks, each about 20 px across round (x, y).
const MARKS = {
  // A crown.
  crown(ctx, x, y, ink) {
    ctx.fillStyle = ink;
    ctx.beginPath();
    for (const [dx, dy] of [[-9, 6], [-10, -6], [-4, 0], [0, -8], [4, 0], [10, -6], [9, 6]]) ctx.lineTo(x + dx, y + dy);
    ctx.fill();
    ctx.fillRect(x - 9, y + 8, 18, 2.5);
  },
  // A star in a ring.
  star(ctx, x, y, ink) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU - Math.PI / 2;
      const r = i % 2 ? 3.2 : 8;
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.fill();
  },
  // A bird in flight over a bar.
  wren(ctx, x, y, ink) {
    ctx.fillStyle = ink;
    ctx.beginPath();
    for (const [dx, dy] of [[-11, -2], [-4, -2], [1, -10], [4, -2], [8, -4], [12, -2], [8, 0], [4, 5], [-3, 4], [-11, 8], [-7, 2]]) {
      ctx.lineTo(x + dx, y + dy);
    }
    ctx.fill();
    ctx.fillRect(x - 11, y + 10, 22, 2);
  },
};

// The handle from above, 256 px for its 112 mm: the end with the hole on the left.
const WOODS = [
  { base: '#c69c68', grain: '#a97c4c', ink: '#332822', accent: '#9c3d30', dip: '#9c3d30', name: 'HOBKIN', sub: 'PURE BRISTLE', mark: 'crown', gloss: false },
  { base: '#d4b788', grain: '#b8945f', ink: '#2b3a52', accent: '#2b3a52', dip: null, name: 'WRENFIELD', sub: 'THE TRADE BRUSH', mark: 'wren', gloss: false },
  { base: '#9e3b30', ink: '#e6dcc2', accent: '#c9a55a', dip: '#2f2b28', name: 'MARLOW', sub: 'PURE BRISTLE', mark: 'star', gloss: true },
  { base: '#2f6064', ink: '#e8e0c8', accent: '#cfa955', dip: '#e1d8bd', name: 'HOBKIN', sub: 'DECORATOR’S', mark: 'crown', gloss: true },
  { base: '#2d3f63', ink: '#e4ddc8', accent: '#c7a04e', dip: '#a64334', name: 'WRENFIELD', sub: 'ALL PAINTS', mark: 'wren', gloss: true },
].map(({ base, grain, ink, accent, dip, name, sub, mark, gloss }) => {
  const map = canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    if (grain) {
      ctx.strokeStyle = grain;
      for (let i = 0; i < 34; i++) {
        const y = (i + scatter(i, 1)) * (h / 34);
        const swell = (scatter(i, 2) - 0.5) * 8;
        ctx.lineWidth = 0.6 + scatter(i, 3) * 1.2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.35, y + swell, w * 0.65, y - swell, w, y + swell * 0.4);
        ctx.stroke();
      }
    }
    // The end beyond the hole, dipped, and the lines round the neck.
    if (dip) {
      ctx.fillStyle = dip;
      ctx.fillRect(0, 0, 54, h);
    }
    ctx.fillStyle = accent;
    ctx.fillRect(56, 0, 4, h);
    ctx.fillRect(63, 0, 1.5, h);
    // A ring round the hole, in the ink where the dip is the accent's colour.
    ctx.strokeStyle = dip === accent ? '#e6dcc2' : accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(32, h / 2, 17, 0, TAU);
    ctx.stroke();

    // The mark: its device where the handle widens, the name down the neck.
    words(ctx, name, 128, h / 2 - 6, 21, ink, 114, 'serif');
    ctx.fillStyle = accent;
    ctx.fillRect(74, h / 2 + 6, 108, 1.5);
    words(ctx, sub, 128, h / 2 + 15, 10, ink, 106);
    MARKS[mark](ctx, 202, h / 2 - 8, accent);
    words(ctx, '60 mm', 202, h / 2 + 12, 12, ink, 36);
    words(ctx, 'No. 25 · SET IN RUBBER', 211, h / 2 + 26, 6.5, ink, 50);
  });
  return kind('wood', { map, roughness: gloss ? 0.38 : 0.62 });
});

// The band: bright tinplate with the lines pressed into it and a stamp.
const BAND_MAP = canvasTexture(128, 128, (ctx, w, h) => {
  const u = (x) => ((x - BAND.from) / (BAND.to - BAND.from)) * w;
  ctx.fillStyle = '#b4b5ae';
  ctx.fillRect(0, 0, w, h);
  for (const [x, wide, fill] of [[-3.4, 1, '#8e908b'], [-2.4, 0.8, '#d2d3cc'], [2.8, 1, '#84867f'], [5.5, 1, '#d6d7d0'], [9, 0.7, '#8e908b'], [10, 0.7, '#d0d1ca']]) {
    ctx.fillStyle = fill;
    ctx.fillRect(u(x), 0, u(x + wide) - u(x), h);
  }
  ctx.save();
  ctx.translate(u(15), h / 2);
  ctx.rotate(Math.PI / 2); // reads across the band
  words(ctx, 'BEST QUALITY', 0, 0, 9, '#5f625e', 70);
  words(ctx, '60', 0, -13, 12, '#5f625e', 30);
  ctx.restore();
  // The nails' heads take their colour from this corner.
  ctx.fillStyle = '#6c6a63';
  ctx.fillRect(0, h - 11, 11, 11);
});
const METAL = kind('tinplate', { map: BAND_MAP, roughness: 0.36, metalness: 0.7 });

// Dried paint over the bristles, with the hairs showing through where it ran thin.
const PAINTS = [
  { paint: '#ded9c8', ridge: '#c6c0ae', hair: '#4a3a2c' },
  { paint: '#7d9a7a', ridge: '#69856a', hair: '#bfa173' },
  { paint: '#a54a3a', ridge: '#8c3a2e', hair: '#3b2e25' },
  { paint: '#4c7098', ridge: '#3d5d82', hair: '#bda074' },
  { paint: '#cc9d42', ridge: '#b18433', hair: '#43342a' },
].map(({ paint, ridge, hair }) => {
  const map = canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = paint;
    ctx.fillRect(0, 0, w, h);
    const stroke = (x, y, long, thick, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + long * 0.5, y - thick / 2);
      ctx.lineTo(x + long, y);
      ctx.lineTo(x + long * 0.5, y + thick / 2);
      ctx.fill();
    };
    // Hairs set in ridges, along the whole length.
    for (let i = 0; i < 90; i++) {
      stroke(14 + scatter(i, 4) * 90, scatter(i, 5) * h, 24 + scatter(i, 6) * 55, 1.6, ridge);
    }
    // Bare bristle between the band and the tips, and at the very ends.
    for (let i = 0; i < 46; i++) {
      stroke(9 + scatter(i, 7) * 26, ((i + scatter(i, 8)) / 46) * h, 10 + scatter(i, 9) * 30, 1.5, hair);
    }
    for (let i = 0; i < 26; i++) {
      const long = 10 + scatter(i, 10) * 18;
      stroke(w - long * 0.7, ((i + scatter(i, 11)) / 26) * h, long, 2, hair);
    }
    // Plain paint, for what went up the band.
    ctx.fillStyle = paint;
    ctx.fillRect(0, 0, 9, h);
  });
  return kind('plastic', { map, roughness: 0.48 });
});

export default function makePaintbrush() {
  const { geo, groundY } = pick(SHAPES);
  const obj = new THREE.Mesh(geo, [pick(WOODS), METAL, pick(PAINTS)]);
  return { obj, groundY, lie: meta.lie };
}
