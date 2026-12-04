import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick } from '../../util.js';
import { group } from '../common.js';

// A string of big old outdoor bulbs, pulled off the eaves after the holidays and
// thrown out in a tangle: green zip wire looping over and under itself, cone-shaped
// bulbs in green sockets sticking out all ways, a few of them snapped off at the
// socket or gone, and the plug trailing out at one end. The tangle is dropped piece
// by piece onto a height map, so every loop and bulb rests on the sand or on what
// lies under it. Clean: the bulbs' paint is their colour, the weathering layer does
// the rest.

export const meta = {
  name: 'christmas lights',
  ready: true,
  size: [0.295, 0.046, 0.256],
  lie: 'flat',
  notes:
    'A tangled string of 21 big cone bulbs (red, green, blue, yellow, orange) in green sockets on green zip wire, plug at one end. Three tangles x two sets of broken bulbs (snapped off at the socket, or gone); the colour order turns per copy through texture clones. One mesh, two draws (green PVC weathered as bag, since as plastic the thin wire chips white; glass); one 64 px texture. Lower than the spec\'s 0.08: a dumped string lies nearly flat.',
};

// Built in millimetres (the crease finder welds points within 0.01 of a unit) and
// scaled to metres at the end.
const MM = 0.001;
const TAU = Math.PI * 2;

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

// The same tangles every load, so what was checked is what is thrown.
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

// ---------------------------------------------------------------- the palette

// One small canvas: the five bulb paints across the top half, and below them the
// wire's green, the dark of a bulb's broken-off base, and the plug's brass prongs.
// Glass shows the top half through clones whose offset turns the colour order; the
// plastic shows the bottom half as it is.
const BULB_PAINT = ['#b3272c', '#2f7d3f', '#2b4c9b', '#d6ab2e', '#d4652b'];
const PALETTE = canvasTexture(64, 64, (ctx, w, h) => {
  BULB_PAINT.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect((i * w) / 5 - 1, 0, w / 5 + 2, h / 2);
  });
  // The wire takes a darker green than the moulded sockets: it lies face up to the sky.
  ['#2b5b34', '#21482a', '#2d2620', '#9c8550'].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect((i * w) / 4 - 1, h / 2, w / 4 + 2, h / 2);
  });
});
PALETTE.wrapS = THREE.RepeatWrapping; // set before cloning, so every clone shares one upload
const PAINT_UV = (c) => [(c + 0.5) / 5, 0.75];
const MOULD_UV = [1 / 8, 0.25];
const WIRE_UV = [3 / 8, 0.25];
const DARK_UV = [5 / 8, 0.25];
const PRONG_UV = [7 / 8, 0.25];

// Soft PVC, green all through, weathered as `bag` (no paler layer under a coat): as
// `plastic` the 5 mm ribbon is all rim and the six-sided sockets all edge, and both
// chipped nearly white by age 0.4.
const PLASTIC = kind('bag', { map: PALETTE, roughness: 0.55, side: THREE.DoubleSide });
const GLASSES = BULB_PAINT.map((_, k) => {
  const map = PALETTE.clone();
  map.offset.set(k / 5, 0);
  return kind('glass', { map, roughness: 0.28 });
});

// ---------------------------------------------------------------- soup

function soup() {
  const lists = [[], []]; // 0 plastic, 1 glass: corners { p: [x, y, z], uv }
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const tri = (slot, a, b, c) => {
    e1.set(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]);
    e2.set(c.p[0] - a.p[0], c.p[1] - a.p[1], c.p[2] - a.p[2]);
    if (e1.cross(e2).lengthSq() < 1e-6) return; // no slivers
    lists[slot].push(a, b, c);
  };
  const quad = (slot, a, b, c, d) => {
    tri(slot, a, b, c);
    tri(slot, a, c, d);
  };
  return { lists, tri, quad };
}

// ---------------------------------------------------------------- a bulb in its socket

// Along the axis from the socket's foot on the wire (x = 0): [x, radius]. Six sides,
// a flat face down; the triangles go on the bulbs, which carry the piece.
const SIDES = 6;
const SOCKET = [[0, 0], [2.5, 6], [21, 8]];
const GLASS = [[19, 6.8], [29, 14], [45, 9.5], [59, 0]];
const STUB = (j) => 23.5 + [4.5, 0.5, 3, 6, 1, 2.5][j]; // a snapped bulb's jagged glass
const LENGTH = 59;
// The outline for resting: [x, radius to the flat underside].
const REST = [[2.5, 6], [12, 7], [21, 8], [29, 14], [37, 12], [45, 9.5], [53, 4.5]];
const FLAT = Math.cos(Math.PI / SIDES);
const radiusAt = (x) => {
  for (let i = 0; i < REST.length - 1; i++) {
    const [x0, r0] = REST[i];
    const [x1, r1] = REST[i + 1];
    if (x <= x1) return r0 + ((r1 - r0) * Math.max(0, x - x0)) / (x1 - x0);
  }
  return REST[REST.length - 1][1];
};

// A bulb laid along `axis` (unit, tilted) from `foot`, `state` intact, snapped or gone.
function bulb(s, foot, axis, colour, state) {
  const up = new THREE.Vector3(0, 1, 0).addScaledVector(axis, -axis.y).normalize();
  const side = new THREE.Vector3().crossVectors(axis, up);
  const at = (x, r, j) => {
    const a = ((j + 0.5) / SIDES) * TAU;
    const p = foot.clone().addScaledVector(axis, x).addScaledVector(up, -Math.cos(a) * r).addScaledVector(side, Math.sin(a) * r);
    return [p.x, p.y, p.z];
  };
  const ring = (x, r, uv, jag) =>
    Array.from({ length: SIDES + 1 }, (_, j) => ({ p: at(jag ? jag(j % SIDES) : x, r, j), uv }));
  const band = (slot, A, B) => {
    for (let j = 0; j < SIDES; j++) s.quad(slot, A[j], B[j], B[j + 1], A[j + 1]);
  };
  const rings = (slot, profile, uv) => profile.map(([x, r]) => ring(x, r, uv));
  const paint = PAINT_UV(colour);

  const socket = rings(0, SOCKET, MOULD_UV);
  band(0, socket[0], socket[1]);
  band(0, socket[1], socket[2]);
  if (state === 'intact') {
    const g = rings(1, GLASS, paint);
    for (let i = 0; i < g.length - 1; i++) band(1, g[i], g[i + 1]);
  } else if (state === 'snapped') {
    // A jagged collar of glass standing out of the socket, the dark base inside.
    const neck = ring(21, 7.6, paint);
    const jag = ring(0, 7.6, paint, STUB);
    band(0, socket[2], ring(21, 7.6, MOULD_UV));
    band(1, neck, jag);
    const inner = ring(0, 7.3, DARK_UV, STUB);
    const base = ring(20, 0, DARK_UV);
    band(0, inner, base);
  } else {
    // Gone: the socket's empty mouth.
    const lip = ring(21, 6.6, DARK_UV);
    band(0, socket[2], ring(21, 6.6, MOULD_UV));
    band(0, lip, ring(14, 0, DARK_UV));
  }
}

// ---------------------------------------------------------------- the plug

// Moulded green, wire in at the back, two flat brass prongs out of the front.
function plug(s, at, dir) {
  const side = new THREE.Vector3(-dir.z, 0, dir.x);
  const P = (x, y, z) => {
    const p = at.clone().addScaledVector(dir, x).addScaledVector(side, z);
    return { p: [p.x, y, p.z], uv: MOULD_UV };
  };
  // [x, half width, height], back to front.
  const S = [[0, 5, 8], [10, 10.5, 12.5], [30, 11, 13]];
  const R = S.map(([x, w, hgt]) => [P(x, 0, -w), P(x, 0, w), P(x, hgt, w), P(x, hgt, -w)]);
  for (let i = 0; i < R.length - 1; i++) {
    for (let k = 0; k < 4; k++) s.quad(0, R[i][k], R[i + 1][k], R[i + 1][(k + 1) % 4], R[i][(k + 1) % 4]);
  }
  s.quad(0, R[0][0], R[0][1], R[0][2], R[0][3]);
  s.quad(0, R[2][3], R[2][2], R[2][1], R[2][0]);
  for (const z of [-6.3, 6.3]) {
    const q = (x, dz) => ({ ...P(x, 6.5, z + dz), uv: PRONG_UV });
    s.quad(0, q(30, -3.2), q(30, 3.2), q(46, 3.2), q(46, -3.2));
  }
}

// ---------------------------------------------------------------- the height map

// What has been laid down so far, a cell every 3 mm: everything that comes later
// rests on it.
const CELL = 3;
const HALF = 270;
const N = (2 * HALF) / CELL;
function heights() {
  const h = new Float32Array(N * N);
  const cells = (x, z, r, fn) => {
    const i0 = Math.max(0, Math.floor((x - r + HALF) / CELL));
    const i1 = Math.min(N - 1, Math.ceil((x + r + HALF) / CELL));
    const k0 = Math.max(0, Math.floor((z - r + HALF) / CELL));
    const k1 = Math.min(N - 1, Math.ceil((z + r + HALF) / CELL));
    for (let i = i0; i <= i1; i++) {
      for (let k = k0; k <= k1; k++) {
        const cx = i * CELL - HALF;
        const cz = k * CELL - HALF;
        const d = Math.hypot(cx - x, cz - z);
        if (d <= r) fn(i * N + k, d, cx, cz);
      }
    }
  };
  return {
    under(x, z, r) {
      let m = 0;
      cells(x, z, r, (c) => (m = Math.max(m, h[c])));
      return m;
    },
    raise(x, z, r, top) {
      cells(x, z, r, (c, d, cx, cz) => (h[c] = Math.max(h[c], typeof top === 'function' ? top(cx, cz) : top)));
    },
  };
}

// ---------------------------------------------------------------- the tangle

const STEP = 12; // mm of wire per segment
const WIDE = 5; // the zip wire, across
const SOCKETS = 21;
const LEAD = 140; // wire from the plug to the first loop

// The wire's path on the ground: a few loops of different sizes winding round each
// other, figure-eights where one runs against the next, the heap drifting as it was
// dropped. Resampled to even steps.
function path(rnd) {
  const loops = [
    { a: rnd(62, 74), w: 1, ph: rnd(0, TAU) },
    { a: rnd(30, 40), w: rnd(-2.6, -1.8), ph: rnd(0, TAU) },
    { a: rnd(14, 22), w: rnd(3.2, 4.4), ph: rnd(0, TAU) },
  ];
  const squash = rnd(0.7, 0.85);
  const turns = rnd(3.4, 3.8);
  const drift = [rnd(-40, 40), rnd(-25, 25)];
  const raw = [];
  for (let i = 0; i <= 2400; i++) {
    const t = (i / 2400) * turns * TAU;
    let x = drift[0] * (i / 2400 - 0.5);
    let z = drift[1] * Math.sin((i / 2400) * Math.PI * 1.3);
    for (const l of loops) {
      x += l.a * Math.cos(l.w * t + l.ph);
      z += l.a * squash * Math.sin(l.w * t + l.ph);
    }
    raw.push([x, z]);
  }
  // Fit the heap in its box (the bulbs stick out past it).
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [x, z] of raw) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z);
  }
  const k = Math.min(185 / (x1 - x0), 150 / (z1 - z0));
  const fit = raw.map(([x, z]) => [(x - (x0 + x1) / 2) * k, (z - (z0 + z1) / 2) * k]);
  // The lead: out from the start of the heap, away from its middle, to the plug.
  const [sx, sz] = fit[0];
  const out = Math.atan2(sz, sx) + rnd(-0.4, 0.4);
  const lead = [];
  for (let i = 12; i >= 1; i--) {
    const f = (i / 12) * LEAD;
    const bend = Math.sin((i / 12) * Math.PI) * 14;
    lead.push([sx + Math.cos(out) * f - Math.sin(out) * bend, sz + Math.sin(out) * f + Math.cos(out) * bend]);
  }
  const all = [...lead, ...fit];
  const even = [all[0]];
  let left = STEP;
  for (let i = 1; i < all.length; i++) {
    let [px, pz] = all[i - 1];
    const [qx, qz] = all[i];
    let d = Math.hypot(qx - px, qz - pz);
    while (d >= left) {
      const f = left / d;
      px += (qx - px) * f;
      pz += (qz - pz) * f;
      even.push([px, pz]);
      d -= left;
      left = STEP;
    }
    left -= d;
  }
  return even;
}

function tangleGeometry(seed, broken) {
  const rnd = seeded(seed);
  const s = soup();
  // Two maps: the wire's, which takes things a little late (it must not climb onto
  // itself or the socket it just left), and the bulbs', which takes them at once.
  const map = heights();
  const now = heights();
  const pts = path(rnd);
  const n = pts.length;
  const tangent = (i) => {
    const [ax, az] = pts[Math.max(0, i - 1)];
    const [bx, bz] = pts[Math.min(n - 1, i + 1)];
    const l = Math.hypot(bx - ax, bz - az);
    return [(bx - ax) / l, (bz - az) / l];
  };

  // The plug, first, on the sand.
  const [tx, tz] = tangent(0);
  const back = new THREE.Vector3(-tx, 0, -tz);
  const plugAt = new THREE.Vector3(pts[0][0], 0, pts[0][1]);
  plug(s, plugAt, back);
  for (const m of [map, now]) m.raise(plugAt.x + back.x * 15, plugAt.z + back.z * 15, 17, 13.5);

  // Sockets spaced evenly along the heap.
  const first = Math.round(LEAD / STEP) + 2;
  const space = (n - 3 - first) / (SOCKETS - 1);
  const sockets = Array.from({ length: SOCKETS }, (_, i) => Math.round(first + i * space));

  // Lay the wire and the bulbs down in order. What is laid is added to the height
  // map a few steps late, so the wire does not climb onto itself or its own socket.
  const LAG = 6;
  const late = [];
  const soon = [];
  const y = new Float32Array(n);
  const roll = new Float32Array(n);
  const rollPhase = rnd(0, TAU);
  const lean = rnd(0.35, 0.6);
  const outward = (i) => {
    const [x, z] = pts[i];
    const l = Math.hypot(x, z) || 1;
    return [x / l, z / l];
  };
  for (let i = 0; i < n; i++) {
    const [x, z] = pts[i];
    // The zip wire lies tipped on its side a little, rolling as it goes.
    roll[i] = lean * Math.sin(i * 0.23 + rollPhase) + 0.35 * Math.sin(i * 0.61 + 2 * rollPhase);
    y[i] = map.under(x, z, 3.5) + (WIDE / 2) * Math.abs(Math.sin(roll[i])) + 0.25;
    now.raise(x, z, 3, y[i] + 1.6);
    late.push(() => map.raise(x, z, 3, y[i] + 1.6));

    const b = sockets.indexOf(i);
    if (b !== -1) {
      const state = broken.snapped.includes(b) ? 'snapped' : broken.gone.includes(b) ? 'gone' : 'intact';
      const [dx, dz] = tangent(i);
      const [ox, oz] = outward(i);
      let best = null;
      for (const sideways of [1, -1]) {
        for (const turn of [-0.55, -0.2, 0.2, 0.55]) {
          const a = Math.atan2(dx * sideways, -dz * sideways) + turn + rnd(-0.15, 0.15);
          // a is a bearing in xz: (cos a, sin a), at right angles to the wire.
          const ax = Math.cos(a);
          const az = Math.sin(a);
          const fx = x + ax * 3;
          const fz = z + az * 3;
          const sup = REST.map(([px, r]) => [px, now.under(fx + ax * px, fz + az * px, r * 0.55) + r * FLAT]);
          // The tilt that lets it sit lowest, resting on the two highest supports.
          let pose = null;
          for (let t = -0.5; t <= 0.5; t += 0.025) {
            const base = Math.max(...sup.map(([px, need]) => need - t * px));
            const mid = base + t * 30;
            if (!pose || mid < pose.mid) pose = { base, t, mid };
          }
          // Off the heap's box costs; pointing outward is a little favoured.
          const tipX = fx + ax * LENGTH;
          const tipZ = fz + az * LENGTH;
          const off = Math.max(0, Math.abs(tipX) - 140) + Math.max(0, Math.abs(tipZ) - 115);
          const score = pose.mid + off * 0.6 - 1.5 * (ax * ox + az * oz) + rnd(0, 12);
          if (!best || score < best.score) best = { score, ax, az, fx, fz, ...pose };
        }
      }
      const axis = new THREE.Vector3(best.ax, best.t, best.az).normalize();
      const foot = new THREE.Vector3(best.fx, best.base, best.fz);
      bulb(s, foot, axis, b % 5, state);
      const reach = state === 'intact' ? LENGTH : 27;
      // Added to the map two steps on (the wire leaving its own socket must not climb
      // it), as a row of rounded humps along its axis, past the socket's foot.
      const lay = (m) => {
        for (let px = 10; px <= reach; px += 6) {
          const r = radiusAt(px) * FLAT;
          const h = best.base + best.t * px;
          m.raise(best.fx + best.ax * px, best.fz + best.az * px, r, (cx, cz) =>
            h + Math.sqrt(Math.max(0, r * r - (cx - best.fx - best.ax * px) ** 2 - (cz - best.fz - best.az * px) ** 2)),
          );
        }
      };
      lay(now);
      soon.push([i + 2, () => lay(map)]);
    }
    while (soon.length && soon[0][0] <= i) soon.shift()[1]();
    if (late.length > LAG) {
      while (late.length > LAG) late.shift()();
    }
  }

  // The wire drapes: it comes down off what it crosses at no more than a slope,
  // rather than dropping straight.
  const draped = Float32Array.from(y);
  for (let i = 0; i < n; i++) {
    for (let j = Math.max(0, i - 6); j <= Math.min(n - 1, i + 6); j++) {
      draped[i] = Math.max(draped[i], y[j] - 0.45 * STEP * Math.abs(i - j));
    }
  }

  // The zip wire: a flat ribbon, two triangles a step.
  const edges = pts.map(([x, z], i) => {
    const [dx, dz] = tangent(i);
    const across = new THREE.Vector3(-dz, 0, dx).applyAxisAngle(new THREE.Vector3(dx, 0, dz), roll[i]);
    const c = new THREE.Vector3(x, draped[i], z);
    const a = c.clone().addScaledVector(across, -WIDE / 2);
    const b = c.clone().addScaledVector(across, WIDE / 2);
    return [{ p: [a.x, a.y, a.z], uv: WIRE_UV }, { p: [b.x, b.y, b.z], uv: WIRE_UV }];
  });
  for (let i = 0; i < n - 1; i++) s.quad(0, edges[i][0], edges[i][1], edges[i + 1][1], edges[i + 1][0]);

  // To a geometry, its middle at the origin.
  const positions = [];
  const uvs = [];
  for (const list of s.lists) {
    for (const c of list) {
      positions.push(...c.p);
      uvs.push(...c.uv);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.addGroup(0, s.lists[0].length, 0);
  geo.addGroup(s.lists[0].length, s.lists[1].length, 1);
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox;
  geo.translate(-(min.x + max.x) / 2, -(min.y + max.y) / 2, -(min.z + max.z) / 2);
  const height = max.y - min.y;
  const out = toCreasedNormals(geo, THREE.MathUtils.degToRad(70)).scale(MM, MM, MM);
  return { geo: out, groundY: (height / 2) * MM };
}

// Three tangles, each with two sets of broken bulbs: snapped off at the socket, or
// gone and the socket empty.
const TANGLES = [11, 29, 47];
const BROKEN = [
  { snapped: [3, 12, 17], gone: [8] },
  { snapped: [5, 15], gone: [1, 10, 19] },
];
const SHAPES = TANGLES.flatMap((seed) => BROKEN.map((broken) => tangleGeometry(seed, broken)));

// ---------------------------------------------------------------- a copy

export default function makeChristmasLights() {
  const glass = pick(GLASSES);
  const { geo, groundY } = pick(SHAPES);
  const obj = group(new THREE.Mesh(geo, [PLASTIC, glass]));
  return { obj, groundY, lie: meta.lie };
}
