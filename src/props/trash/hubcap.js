import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';
import { group } from '../common.js';

// A 15-inch wheel cover off a car: a domed disc with a rolled lip, a ring of
// spokes or vents cut right through it and a maker's badge in the middle. Every
// one has been thrown out: a piece of the rim snapped off and the edge bent. It
// lies face up on its lip, or face down on its badge. Clean silver paint or
// chrome only: the shared weathering layer does the rest.

export const meta = {
  name: 'hubcap',
  ready: true,
  size: [0.38, 0.054, 0.38],
  lie: 'flat',
  notes:
    'Wheel cover, 15 in. Three designs (eight spokes, a ring of vents, turbine) cut through; a made-up maker badge (four makers) in the middle. Silver-painted plastic or chrome steel (one material, kind per copy). Every copy has a piece of the rim snapped out and an edge bent; face up (on the lip) or face down (on the badge; plastic ones show the bare grey back). 750 to 980 triangles. One mesh, one draw, one texture.',
};

// Built in millimetres (the crease finder welds points within 0.01 of a unit) and
// scaled to metres at the end.
const MM = 0.001;
const N = 32; // columns round the rim and the spokes
const M = 16; // round the middle

// The shell as rings from the lip in, each a point on its face and its back:
// [face radius, face height, back radius, back height]. Face up, the lip's
// bottom edge is at height 0.
const RINGS = [
  [189.5, 0, 189.5, 0], // 0 the lip's edge
  [186, 16, 182.5, 13], // 1 the crest of the rim
  [168, 14, 168, 11], // 2 the groove inside it
  [150, 22, 150, 19], // 3 the slots start
  [133, 28, 133, 25], // 4
  [117, 33, 117, 30], // 5
  [100, 37, 100, 34], // 6 the slots end; from here in, M columns
  [62, 43, 62, 40], // 7 the hub
  [47, 44.5, 47, 41.5], // 8 the foot of the badge
  [45.5, 48, 47, 41.5], // 9 the badge's raised edge
];
const CENTRE = [50, 42.5]; // face and back height in the middle
const OUTER_BANDS = 6; // bands 0..5 have N cells; band 6 joins N to M
const SLOT_BANDS = [3, 4, 5];
const BADGE_R = 62; // the badge's print covers the face inside this

// Spoke designs: which cells of the slot bands are cut, and how far the slots
// turn between their outer and inner ends.
// `dark` is the band whose face is painted charcoal, if any.
const DESIGNS = [
  { name: 'spokes', twist: 0, cut: (b, j) => j % 4 === 1 || j % 4 === 2, dark: 6 },
  { name: 'turbine', twist: 0.42, cut: (b, j) => j % 4 !== 3 },
  { name: 'vents', twist: 0, cut: (b, j) => b < 5 && j % 2 === 0, dark: 5 },
];

const deg = THREE.MathUtils.degToRad;
const hash = (i, j, k = 0) => {
  const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

// ---------------------------------------------------------------- the shape

// The badge's print fills a circle 0.92 of the square across; the corners are
// patches of plain body colour, charcoal paint, and the bare plastic of the back.
const BADGE_UV = 0.46 / BADGE_R;
const PLAIN = [0.07, 0.93];
const DARK = [0.93, 0.07];
const RAW = [0.93, 0.93];

function hubcapGeometry({ design, bite, bend, oval, down, raw }) {
  const { twist, cut, dark } = design;
  const twistOf = (i) => (i < 3 ? 0 : twist * Math.min(1, (150 - RINGS[i][0]) / 50));
  const cols = (i) => (i <= 6 ? N : M);
  // The bite: cells of the outer bands snapped off, deeper in the middle of it.
  const broken = (b, j) => {
    const k = (((j - bite.at) % N) + N) % N;
    return k < bite.depths.length && b < bite.depths[k];
  };
  const present = (b, j) => {
    if (b < 0) return false;
    if (b >= OUTER_BANDS) return true;
    const jj = ((j % N) + N) % N;
    if (broken(b, jj)) return false;
    return !(SLOT_BANDS.includes(b) && cut(b, jj));
  };
  // The broken edge is ragged: corners round the bite are shifted a little.
  const ragged = (i, j) => {
    if (i < 1 || i > 3) return null;
    const jj = ((j % N) + N) % N;
    let near = false;
    for (const [b, c] of [[i - 1, jj - 1], [i - 1, jj], [i, jj - 1], [i, jj]]) {
      if (b >= 0 && b < OUTER_BANDS && broken(b, ((c % N) + N) % N)) near = true;
    }
    if (!near) return null;
    return { dr: (hash(i, jj, bite.at) - 0.5) * 12, da: (hash(jj, i, 7) - 0.5) * 0.07, dy: (hash(i, jj, 3) - 0.5) * 3 };
  };

  // A corner of the shell: ring i, column j, face or back.
  const corner = (i, j, back) => {
    const [rf, yf, rb, yb] = RINGS[i];
    let r = back ? rb : rf;
    let y = back ? yb : yf;
    let a = twistOf(i) + (j / cols(i)) * TAU;
    if (i >= 7) a = twistOf(6) + (j / M) * TAU;
    const jag = ragged(i, j);
    if (jag) {
      r += jag.dr;
      a += jag.da;
      y += jag.dy;
    }
    const x = r * Math.cos(a);
    const z = r * Math.sin(a);
    const uv = back ? (raw ? RAW : PLAIN) : i >= 7 ? [0.5 + x * BADGE_UV, 0.5 - z * BADGE_UV] : PLAIN;
    return { p: new THREE.Vector3(x, y, z), uv, a };
  };
  // The same corner with another patch of the sheet.
  const as = (c, uv) => ({ ...c, uv });
  const middle = (back) => ({ p: new THREE.Vector3(0, back ? CENTRE[1] : CENTRE[0], 0), uv: back ? (raw ? RAW : PLAIN) : [0.5, 0.5] });

  const tris = [];
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const tri = (a, b, c, hint) => {
    ab.subVectors(b.p, a.p);
    ac.subVectors(c.p, a.p);
    const n = ab.clone().cross(ac);
    if (n.lengthSq() < 1e-3) return; // no slivers
    if (n.dot(hint) < 0) tris.push(a, c, b);
    else tris.push(a, b, c);
  };
  const quad = (a, b, c, d, hint) => {
    tri(a, b, c, hint);
    tri(a, c, d, hint);
  };
  const mean = (...cs) => cs.reduce((s, c) => s.add(c.p), new THREE.Vector3()).divideScalar(cs.length);
  // Outward from the shell: from its back to its face.
  const outward = (f, b) => mean(...f).sub(mean(...b));

  // The outer bands, cell by cell, with walls wherever a cell meets a hole.
  for (let b = 0; b < OUTER_BANDS; b++) {
    for (let j = 0; j < N; j++) {
      if (!present(b, j)) continue;
      const f = [corner(b, j, false), corner(b, j + 1, false), corner(b + 1, j + 1, false), corner(b + 1, j, false)];
      const k = [corner(b, j, true), corner(b, j + 1, true), corner(b + 1, j + 1, true), corner(b + 1, j, true)];
      const out = outward(f, k);
      quad(...(b === dark ? f.map((c) => as(c, DARK)) : f), out);
      quad(...k, out.clone().negate());
      const centre = mean(...f, ...k);
      const wall = (f0, f1, k0, k1) => quad(f0, f1, as(k1, PLAIN), as(k0, PLAIN), mean(f0, f1, k0, k1).sub(centre));
      if (!present(b - 1, j)) wall(f[0], f[1], k[0], k[1]);
      if (!present(b + 1, j)) wall(f[3], f[2], k[3], k[2]);
      if (!present(b, j - 1)) wall(f[0], f[3], k[0], k[3]);
      if (!present(b, j + 1)) wall(f[1], f[2], k[1], k[2]);
    }
  }

  // Band 6 on the face: N columns zipped to M, in one colour.
  {
    const uv = dark === 6 ? DARK : PLAIN;
    const lower = Array.from({ length: N + 1 }, (_, j) => as(corner(6, j, false), uv));
    const upper = Array.from({ length: M + 1 }, (_, j) => as(corner(7, j, false), uv));
    const hint = new THREE.Vector3(0, 1, 0);
    let i = 0;
    let j = 0;
    while (i < N || j < M) {
      if (j >= M || (i < N && lower[i + 1].a <= upper[j + 1].a + 1e-9)) {
        tri(lower[i], lower[i + 1], upper[j], hint);
        i++;
      } else {
        tri(lower[i], upper[j + 1], upper[j], hint);
        j++;
      }
    }
  }

  // The middle of the face: the hub, the badge's edge and the badge.
  for (let b = 7; b < 9; b++) {
    for (let j = 0; j < M; j++) {
      const f = [corner(b, j, false), corner(b, j + 1, false), corner(b + 1, j + 1, false), corner(b + 1, j, false)];
      // Outward: up, and out from the badge's edge.
      const hint = mean(...f).setY(0).normalize().multiplyScalar(b === 8 ? 0.2 : 0).add(new THREE.Vector3(0, 1, 0));
      quad(...f, hint);
    }
  }
  const up = new THREE.Vector3(0, 1, 0);
  for (let j = 0; j < M; j++) tri(corner(9, j, false), corner(9, j + 1, false), middle(false), up);
  // Behind it, a plain cone in from the slots.
  const under = new THREE.Vector3(0, -1, 0);
  for (let j = 0; j < N; j++) tri(corner(6, j, true), corner(6, j + 1, true), middle(true), under);

  // What was done to it: pressed out of round, and an edge bent toward the face.
  const H = 26; // height the edge is bent about
  const EASE = 22;
  const cx = Math.cos(bend.at);
  const cz = Math.sin(bend.at);
  const moved = new Map();
  const deform = (v) => {
    const key = `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`;
    if (moved.has(key)) return moved.get(key);
    const p = v.clone();
    const r = Math.hypot(p.x, p.z);
    const th = Math.atan2(p.z, p.x);
    const give = THREE.MathUtils.smoothstep(r, 80, 150);
    const s = 1 + (give * oval.by * Math.cos(2 * (th - oval.at))) / Math.max(r, 1);
    p.x *= s;
    p.z *= s;
    const u = p.x * cx + p.z * cz;
    const past = u - bend.from;
    if (past > 0) {
      const radius = EASE / bend.angle;
      const turned = bend.angle * Math.min(1, past / EASE);
      const beyond = Math.max(0, past - EASE);
      const tall = p.y - H;
      const reach = bend.from + radius * Math.sin(turned) + beyond * Math.cos(turned) - tall * Math.sin(turned);
      p.y = H + radius * (1 - Math.cos(turned)) + beyond * Math.sin(turned) + tall * Math.cos(turned);
      p.x += cx * (reach - u);
      p.z += cz * (reach - u);
    }
    moved.set(key, p);
    return p;
  };
  const pts = tris.map((c) => deform(c.p));

  // Face down: turned over about x, then tipped the way it settles.
  let rest = pts;
  if (down) {
    const over = new Map([...new Set(pts)].map((p) => [p, new THREE.Vector3(p.x, -p.y, -p.z)]));
    rest = pts.map((p) => over.get(p));
    const unique = [...over.values()];
    const e = new THREE.Euler();
    const q = new THREE.Quaternion();
    const t = new THREE.Vector3();
    let best = { cost: Infinity, e: [0, 0] };
    for (let ax = -0.3; ax <= 0.3001; ax += 0.02) {
      for (let az = -0.3; az <= 0.3001; az += 0.02) {
        q.setFromEuler(e.set(ax, 0, az));
        let lo = Infinity;
        let sum = 0;
        for (const p of unique) {
          const y = t.copy(p).applyQuaternion(q).y;
          lo = Math.min(lo, y);
          sum += y;
        }
        const cost = sum / unique.length - lo;
        if (cost < best.cost - 1e-6) best = { cost, e: [ax, az] };
      }
    }
    q.setFromEuler(e.set(best.e[0], 0, best.e[1]));
    const turned = new Map(unique.map((p) => [p, p.clone().applyQuaternion(q)]));
    rest = rest.map((p) => turned.get(p));
  }

  const positions = [];
  const uvs = [];
  rest.forEach((p, i) => {
    positions.push(p.x, p.y, p.z);
    uvs.push(...tris[i].uv);
  });
  const built = new THREE.BufferGeometry();
  built.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  built.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  built.computeBoundingBox();
  const c = built.boundingBox.getCenter(new THREE.Vector3());
  built.translate(-c.x, -c.y, -c.z);
  const height = built.boundingBox.max.y - built.boundingBox.min.y;
  const geo = toCreasedNormals(built, deg(40)).scale(MM, MM, MM);
  geo.computeBoundingBox();
  return { geo, groundY: (height / 2) * MM };
}

// Every one is broken: a bite out of the rim and an edge bent up, on different
// sides. Two bites, three designs, face up and face down.
const BITES = [
  { at: 2, depths: [1, 2, 3, 3, 2] },
  { at: 19, depths: [2, 3, 2, 1] },
];
// SHAPES[design][pose][bite]: face up; face down (chrome, the back bare steel);
// face down (plastic, the back bare grey plastic).
const SHAPES = DESIGNS.map((design, d) =>
  [[false, false], [true, false], [true, true]].map(([down, raw]) =>
    BITES.map((bite, k) =>
      hubcapGeometry({
        design,
        bite,
        down,
        raw,
        bend: { at: ((bite.at + 2) / N) * TAU + deg(150 + 40 * k), from: 118 + 8 * d, angle: deg(32 + 7 * k) },
        oval: { by: 2.5, at: deg(30 + 50 * d + 70 * k) },
      }),
    ),
  ),
);

// ---------------------------------------------------------------- the badges

// One canvas: four makers' badges, each in a quarter, drawn in mm about its middle
// (the quarter spans a little more than the hub). Outside the badge it is white: the
// material's colour is the silver.
const SPAN = 0.92 * 2 * BADGE_R; // mm across the badge's square, so its print sits within the circle
const INK = { navy: '#24324c', red: '#7d2a2a', black: '#1f2023', green: '#2c4a3c' };
const LIGHT = '#e8e8e6';
const CHARCOAL = '#3a3c40';
const BARE = '#7c7f84'; // under the tint of the silver, the grey of unpainted plastic

function disc(ctx, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
}
function ringLine(ctx, r, wide, stroke) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = wide;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
}
function poly(ctx, points, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
}
function word(ctx, text, y, size, fill, wide) {
  ctx.font = `bold ${size}px sans-serif`;
  ctx.fillStyle = fill;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, y, wide);
}

const BADGES = [
  // Vantrel: a chevron V on navy.
  (ctx) => {
    disc(ctx, 45.5, LIGHT);
    disc(ctx, 41, INK.navy);
    ringLine(ctx, 37, 1.2, LIGHT);
    poly(ctx, [[-22, -20], [-11, -20], [0, 4], [11, -20], [22, -20], [0, 22]], LIGHT);
    poly(ctx, [[-15, -20], [-11, -20], [0, 4], [11, -20], [15, -20], [0, 12]], INK.navy);
    word(ctx, 'VANTREL', 29, 8, LIGHT, 44);
  },
  // Kesta: wings either side of a shield, on black.
  (ctx) => {
    disc(ctx, 45.5, LIGHT);
    disc(ctx, 41, INK.black);
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        poly(ctx, [[s * 9, -10 + k * 7], [s * (34 - k * 5), -16 + k * 6], [s * (30 - k * 6), -12 + k * 7], [s * 9, -6 + k * 7]], LIGHT);
      }
    }
    poly(ctx, [[-9, -16], [9, -16], [9, 2], [0, 12], [-9, 2]], LIGHT);
    poly(ctx, [[-6, -13], [6, -13], [6, 1], [0, 8], [-6, 1]], '#8b2f2b');
    word(ctx, 'KESTA', 27, 10, LIGHT, 46);
  },
  // Marden: a diamond and a bar, on green.
  (ctx) => {
    disc(ctx, 45.5, LIGHT);
    disc(ctx, 41, INK.green);
    poly(ctx, [[0, -27], [20, -6], [0, 15], [-20, -6]], LIGHT);
    poly(ctx, [[0, -19], [12, -6], [0, 7], [-12, -6]], INK.green);
    ctx.fillStyle = LIGHT;
    ctx.fillRect(-30, -8.5, 60, 5);
    word(ctx, 'MARDEN', 28, 9, LIGHT, 46);
  },
  // Orlan: a four-point star on red.
  (ctx) => {
    disc(ctx, 45.5, LIGHT);
    disc(ctx, 41, INK.red);
    const star = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU - Math.PI / 2;
      const r = i % 2 ? 7 : 25;
      star.push([Math.cos(a) * r, Math.sin(a) * r - 5]);
    }
    poly(ctx, star, LIGHT);
    ringLine(ctx, 16, 1.6, LIGHT);
    word(ctx, 'ORLAN', 28, 10, LIGHT, 46);
  },
];

const PRINT = canvasTexture(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  BADGES.forEach((draw, i) => {
    // Charcoal paint in the cell's bottom right corner, bare plastic in its top right.
    const x0 = (i % 2) * (w / 2);
    const y0 = Math.floor(i / 2) * (h / 2);
    ctx.fillStyle = CHARCOAL;
    ctx.fillRect(x0 + 0.86 * (w / 2), y0 + 0.86 * (h / 2), 0.14 * (w / 2), 0.14 * (h / 2));
    ctx.fillStyle = BARE;
    ctx.fillRect(x0 + 0.86 * (w / 2), y0, 0.14 * (w / 2), 0.14 * (h / 2));
    ctx.save();
    ctx.translate(((i % 2) + 0.5) * (w / 2), (Math.floor(i / 2) + 0.5) * (h / 2));
    ctx.scale(w / 2 / SPAN, h / 2 / SPAN);
    // A fine moulded line round the hub, painted.
    ringLine(ctx, 55, 1, '#9a9c9e');
    draw(ctx);
    ctx.restore();
  });
});

const MAPS = BADGES.map((_, i) => {
  const map = PRINT.clone();
  map.offset.set((i % 2) * 0.5, (1 - Math.floor(i / 2)) * 0.5);
  map.repeat.set(0.5, 0.5);
  return map;
});

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};
// Silver-painted plastic, or chromed steel.
const PAINTED = MAPS.map((map) => kind('plastic', { map, color: '#aeb3b8', metalness: 0.6, roughness: 0.32 }));
const CHROME = MAPS.map((map) => kind('steel', { map, color: '#eceef0', metalness: 1, roughness: 0.14 }));
const FINISHES = [PAINTED, PAINTED, CHROME]; // mostly plastic

// ---------------------------------------------------------------- a copy

export default function makeHubcap() {
  // In this order, the library's first copies show all three designs.
  const down = Math.random() >= 0.6; // face up more often than not
  const bite = Math.random();
  const design = pick(SHAPES);
  const finish = pick(FINISHES);
  const material = pick(finish);
  const pose = down ? (finish === PAINTED ? 2 : 1) : 0;
  const { geo, groundY } = design[pose][(bite * 2) | 0];
  return { obj: group(new THREE.Mesh(geo, material)), groundY, lie: meta.lie };
}
