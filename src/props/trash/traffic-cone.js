import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick } from '../../util.js';
import { group } from '../common.js';

// A 28-inch road cone that ended up in the yard, knocked over. It is built
// standing (axis +y, the base's underside at y = 0), then tipped into the pose it
// falls into: propped on one edge of its square rubber base and the side of the
// cone near the tip, the hollow underside facing back (-x) and the tip forward
// (+x). Clean print only: the squashed or sawn-off tip and the torn base corner
// are what was done to it; the shared weathering layer does the rest.

export const meta = {
  name: 'traffic cone',
  ready: true,
  size: [0.7, 0.357, 0.36],
  lie: 'flat',
  notes:
    'Orange PVC road cone, 28 in, two white reflective bands, black rubber base with cut corners; lying knocked over on the base edge and the tip. Tip squashed flat or sawn off, one top corner of the base torn away. Two stencils (road department or a paving firm). One mesh, two draws (orange plastic, rubber); one texture.',
};

// Built in millimetres (the crease finder welds points within 0.01 of a unit) and
// scaled to metres at the end.
const MM = 0.001;
const TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

// ---------------------------------------------------------------- sizes, mm

const TOP = 710; // the tip, standing
const COLLAR = 48; // where the cone comes out of the base
const R_LOW = 135; // the cone's outside radius at the collar
const R_TOP = 24; // and at the tip
const WALL = 4.5;
const SIDE = 180; // half the base's square
const CUT = 42; // the legs of its cut corners
const EDGE = 30; // the base's thickness at its edge
const SEGMENTS = 16; // round the cone (two halves of 8, one print each)

const rOut = (y) => R_LOW + ((y - COLLAR) * (R_TOP - R_LOW)) / (TOP - COLLAR);
const rIn = (y) => rOut(y) - WALL;

// Bearings: 0 is +z, going toward +x. Standing +x ends up underneath, -x on top.
const at = (r, y, a) => [Math.sin(a) * r, y, Math.cos(a) * r];
const bearing = (x, z) => {
  const a = Math.atan2(x, z);
  return a < 0 ? a + TAU : a;
};

// ---------------------------------------------------------------- the outline of the base

// The square with its corners cut, as [x, z] going round by bearing. `torn` names a
// corner by its signs [sx, sz]: a bite is taken out of it, ragged.
const TEAR = [
  [88, SIDE],
  [104, 162],
  [118, 167],
  [131, 146],
  [151, 141],
  [161, 121],
  [SIDE, 101],
];
function outline(torn) {
  const points = [];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const mine = torn && torn[0] === sx && torn[1] === sz;
    const corner = mine ? TEAR : [[SIDE - CUT, SIDE], [SIDE, SIDE - CUT]];
    for (const [x, z] of corner) points.push([sx * x, sz * z, mine ? 1 : 0]);
  }
  for (const [x, z] of [[0, SIDE], [SIDE, 0], [0, -SIDE], [-SIDE, 0]]) points.push([x, z, 0]);
  return points.map(([x, z, ragged]) => ({ x, z, a: bearing(x, z), ragged })).sort((p, q) => p.a - q.a);
}

// ---------------------------------------------------------------- building

// The cone's own picture: u goes once across a skin per half turn, v up the cone.
const outUv = (a, y, half) => [(a - half * Math.PI) / Math.PI, y / TOP];
const PLAIN = () => [0.5, 0.025]; // plain orange, below all the print
const NONE = () => [0.02, 0.02];

// A ring is a list of corners { a, p, uv } going round by bearing over one half
// (half 0: bearings 0 to pi, half 1: pi to 2 pi).
function circle(half, r, y, uvOf) {
  return Array.from({ length: SEGMENTS / 2 + 1 }, (_, k) => {
    const a = half * Math.PI + (k / (SEGMENTS / 2)) * Math.PI;
    const yy = typeof y === 'function' ? y(a) : y;
    const rr = typeof r === 'function' ? r(yy) : r;
    return { a, p: at(rr, yy, a), uv: uvOf(a, yy, half) };
  });
}

function outlineRing(half, points, y, uvOf) {
  const from = half * Math.PI;
  const to = from + Math.PI;
  const inHalf = points.filter((q) => q.a >= from - 1e-6 && q.a <= to + 1e-6);
  if (half === 1 && inHalf[inHalf.length - 1].a < to - 1e-6) inHalf.push({ ...points[0], a: TAU });
  return inHalf.map((q) => {
    const yy = typeof y === 'function' ? y(q) : y;
    return { a: q.a, p: [q.x, yy, q.z], uv: uvOf(q.a, yy, half) };
  });
}

function soup() {
  const lists = [[], []]; // 0 orange plastic, 1 rubber: [position..., uv...] per corner
  const a3 = new THREE.Vector3();
  const b3 = new THREE.Vector3();
  const c3 = new THREE.Vector3();
  const tri = (a, b, c, slot) => {
    a3.fromArray(a.p);
    b3.fromArray(b.p).sub(a3);
    c3.fromArray(c.p).sub(a3);
    if (b3.cross(c3).lengthSq() < 1e-4) return; // no slivers
    for (const corner of [a, b, c]) lists[slot].push(corner);
  };
  // Two rings joined like a zip; `lower` comes first along the profile, so the band
  // faces the way a lathe's would.
  const zip = (lower, upper, slot) => {
    let i = 0;
    let j = 0;
    while (i < lower.length - 1 || j < upper.length - 1) {
      if (j >= upper.length - 1 || (i < lower.length - 1 && lower[i + 1].a <= upper[j + 1].a)) {
        tri(lower[i], lower[i + 1], upper[j], slot);
        i++;
      } else {
        tri(lower[i], upper[j + 1], upper[j], slot);
        j++;
      }
    }
  };
  return { lists, zip };
}

// The tip flattened (by a wheel, lying): the underside (+x) stays where it was and
// the top comes down to it, spreading sideways.
function squasher(amount, from) {
  return ([x, y, z]) => {
    const s = clamp((y - from) / (TOP - from), 0, 1);
    const f = amount * s * (2 - s);
    const r = rOut(Math.min(y, TOP));
    return [r - (r - x) * (1 - f), y, z * (1 + 0.7 * f)];
  };
}

function coneGeometry({ tip, torn }) {
  const s = soup();
  const points = outline(torn);
  // The sawn-off tip leans: higher on one side.
  const cutY = (a) => 598 + 24 * Math.cos(a - 0.6);
  // The ragged corner is a little thinner where it tore.
  const edgeY = (q) => (q.ragged ? EDGE - 4 - 3 * Math.sin(q.x * 0.31 + q.z * 0.17) : EDGE);

  for (const half of [0, 1]) {
    const C = (r, y, uv = PLAIN) => circle(half, r, y, uv);
    // The profile once round the solid, from the hole underneath, across the bottom,
    // up the base's edge and over its top, up the cone, over the lip and down inside.
    const rubber = [
      C(rIn, 0, NONE),
      outlineRing(half, points, 0, NONE),
      outlineRing(half, points, edgeY, NONE),
      C(150, 44, NONE),
      C(rOut, COLLAR, NONE),
    ];
    const heights = tip === 'cut' ? [COLLAR, 260, 470, 545, cutY] : [COLLAR, 250, 380, 470, 560, 625, 675, TOP];
    const outside = heights.map((y) => C(rOut, y, outUv));
    const lip =
      tip === 'cut'
        ? [] // a bare sawn edge: straight across to the inside
        : [C(R_TOP - WALL / 2, TOP + 3.5)];
    const inside = (tip === 'cut' ? [cutY, 545, 470] : [TOP, 625, 560, 470, 380]).map((y) => C(rIn, y));
    const low = [C(rIn, COLLAR), C(rIn, COLLAR, NONE), C(rIn, 0, NONE)];

    for (let i = 0; i < rubber.length - 1; i++) s.zip(rubber[i], rubber[i + 1], 1);
    // The rim takes plain orange, not a smear of the print: the last ring again with
    // the plain patch's uv (the band between the two has no area and is dropped).
    const rim = C(rOut, heights[heights.length - 1]);
    const orange = [...outside, rim, ...lip, ...inside, low[0]];
    for (let i = 0; i < orange.length - 1; i++) s.zip(orange[i], orange[i + 1], 0);
    s.zip(low[1], low[2], 1);
  }

  // Positions in order, the squash applied.
  const squash = tip === 'cut' ? null : tip === 'flat' ? squasher(0.82, 330) : squasher(0.6, 430);
  const pts = [];
  const uvs = [];
  for (const list of s.lists) {
    for (const c of list) {
      pts.push(squash ? squash(c.p) : c.p);
      uvs.push(...c.uv);
    }
  }

  // Tip it over: on the base's edge (+x side, standing) and the cone near the tip.
  // Turned about z so the axis points along +x, then a little more until the tip
  // comes down to the ground too.
  const lowest = (d, test) => {
    const c = Math.cos(-Math.PI / 2 - d);
    const sn = Math.sin(-Math.PI / 2 - d);
    let m = Infinity;
    for (const [x, y] of pts) if (test(y)) m = Math.min(m, x * sn + y * c);
    return m;
  };
  const base = (y) => y < 60;
  const top = (y) => y > 380;
  let lo = 0;
  let hi = 0.6;
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2;
    if (lowest(mid, top) > lowest(mid, base)) lo = mid;
    else hi = mid;
  }
  const turn = -Math.PI / 2 - lo;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const positions = pts.flatMap(([x, y, z]) => [x * cos - y * sin, x * sin + y * cos, z]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.addGroup(0, s.lists[0].length, 0);
  geo.addGroup(s.lists[0].length, s.lists[1].length, 1);
  // Its middle at the origin.
  geo.computeBoundingBox();
  const centre = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-centre.x, -centre.y, -centre.z);
  const height = geo.boundingBox.max.y - geo.boundingBox.min.y;
  const out = toCreasedNormals(geo, THREE.MathUtils.degToRad(40)).scale(MM, MM, MM);
  return { geo: out, groundY: (height / 2) * MM };
}

// Every one is damaged: the tip squashed hard, squashed, or sawn off; and a top
// corner of the base torn away, at the front or the back.
const TIPS = ['squashed', 'flat', 'cut'];
const CORNERS = [[-1, 1], [-1, -1]];
const SHAPES = TIPS.flatMap((tip) => CORNERS.map((torn) => coneGeometry({ tip, torn })));

// ---------------------------------------------------------------- print

// One canvas: two skins side by side, each printed once per half turn of the cone.
const W = 256;
const H = 256;
const ORANGE = '#d8642c';
const WHITE = '#e9e8e2';
const STENCIL = '#24211f';
const row = (y) => (1 - y / TOP) * H; // canvas row for a height up the cone

// The reflective bands: 6 in from 3.5 in below the tip, then 4 in from 2 in below that.
const BANDS = [[468, 620], [316, 418]];

const SKINS = [
  { lines: [['PROPERTY OF', 9], ['ELM FORK', 21], ['ROAD DEPT', 13]], number: 'No 14' },
  { lines: [['DUVALL', 20], ['PAVING', 17], ['555-0147', 11]], number: 'D-7' },
];

const PRINT = canvasTexture(W, H, (ctx, w, h) => {
  ctx.fillStyle = ORANGE;
  ctx.fillRect(0, 0, w, h);
  for (const [from, to] of BANDS) {
    const y0 = row(to);
    const y1 = row(from);
    ctx.fillStyle = WHITE;
    ctx.fillRect(0, y0, w, y1 - y0);
    // The prismatic sheeting's faint diamond weave.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y0, w, y1 - y0);
    ctx.clip();
    ctx.strokeStyle = '#d9d8d1';
    ctx.lineWidth = 0.35;
    for (let x = -60; x < w + 60; x += 4) {
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x + (y1 - y0), y1);
      ctx.moveTo(x, y1);
      ctx.lineTo(x + (y1 - y0), y0);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.textAlign = 'center';
  SKINS.forEach((skin, i) => {
    const mid = i * (w / 2) + w / 4;
    // Stencilled on below the bands.
    let y = row(285);
    for (const [words, size] of skin.lines) {
      y += size * 0.95;
      ctx.font = `bold ${size}px sans-serif`;
      ctx.fillStyle = STENCIL;
      ctx.fillText(words, mid, y, 82);
      // The stencil's bridges.
      ctx.fillStyle = ORANGE;
      const wide = Math.min(82, ctx.measureText(words).width);
      for (let k = 1; k < words.length; k++) {
        if (words[k] === ' ' || words[k - 1] === ' ') continue;
        ctx.fillRect(mid - wide / 2 + (k / words.length) * wide - 0.4, y - size * 0.45, 0.8, size * 0.12);
      }
      y += size * 0.25;
    }
    // A number up between the bands.
    ctx.font = 'bold 9px sans-serif';
    ctx.fillStyle = STENCIL;
    ctx.fillText(skin.number, mid, row(438), 60);
    // The maker's line moulded in just above the collar.
    ctx.font = 'bold 5px sans-serif';
    ctx.fillStyle = '#b4501f';
    ctx.fillText('OVELL SAFETY  28 IN  PVC  MADE IN USA', mid, row(66), 110);
  });
});

const CONES = SKINS.map((_, i) => {
  const map = PRINT.clone();
  map.offset.set(i / SKINS.length, 0);
  map.repeat.set(1 / SKINS.length, 1);
  return kind('plastic', { map, roughness: 0.5 });
});
const RUBBER = kind('rubber', { color: '#2b2927', roughness: 0.9 });

// ---------------------------------------------------------------- a copy

export default function makeTrafficCone() {
  const cone = pick(CONES);
  const { geo, groundY } = pick(SHAPES);
  const obj = group(new THREE.Mesh(geo, [cone, RUBBER]));
  return { obj, groundY, lie: meta.lie };
}
