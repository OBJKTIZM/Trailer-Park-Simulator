import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, smoothstep, TAU } from '../../util.js';
import { group } from '../common.js';

// An old non-stick frying pan, thrown out: the handle bent at its bracket or
// snapped off at a stub, the base domed so it rocks, the rim knocked out of true.
// Lying face up or face down. Clean surfaces only: the dark coating inside is a
// plain painted material, and the shared weathering layer chips it.

export const meta = {
  name: 'frying pan',
  ready: true,
  size: [0.37, 0.098, 0.26],
  lie: 'flat',
  notes:
    'Spun aluminium pan, 26 cm, dark non-stick inside, plastic handle on a riveted bracket. Face up or face down; handle bent, snapped to a stub or on; base domed so it sits tipped, rim knocked in. One mesh, three draws (aluminium, coating, plastic); one texture (the maker\'s stamp underneath, two makers).',
};

// Built in millimetres (the crease finder welds points within 0.01 of a unit) and
// scaled to metres at the end.
const MM = 0.001;
const deg = THREE.MathUtils.degToRad;
const turnFrom = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

// ---------------------------------------------------------------- the pan

// Cross-section as [radius, height]: from the middle underneath, out across the
// base, up the flared wall, over the lip and back down inside to the middle.
const PROFILE = [
  [0, 0], [84, 0], [95, 3.5], [101, 12], [127.5, 50], // underneath and outside
  [130.5, 53], [127.5, 54.5], // the lip
  [124.5, 51.5], [98.5, 14.5], [93, 7.5], [84, 4.5], [0, 4.5], // inside
];
// Which material each band of the profile is: 0 aluminium, 1 the coating.
const BAND_SLOT = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1];
const STAMPED = 2; // bands before this one carry the maker's stamp
const COLUMNS = 20;

// The outside wall's radius at a height, and the inside's.
const lerpAt = (a, b, y) => a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]);
const rOut = (y) => lerpAt(PROFILE[3], PROFILE[4], y);
const rIn = (y) => lerpAt(PROFILE[8], PROFILE[7], y);

// The texture is a view of the base from underneath, this many mm across a skin.
const SPAN = 200;
const PLAIN = [0.97, 0.03];
const baseUv = (x, z) => [0.5 + x / SPAN, 0.5 + z / SPAN];

// What was done to the pan body. `p` is [x, y, z] as spun, `r` its radius then.
function dent(p, r, { dome, knock, oval }) {
  const theta = Math.atan2(p[2], p[0]);
  let [x, y, z] = p;
  // The base domed down: sits on its middle and rocks.
  if (r < 100) y -= dome * Math.max(0, 1 - (r / 100) ** 2);
  // The wall and lip: squeezed out of round, and knocked in and down in one place.
  const give = smoothstep(96, 128, r);
  const knocked = Math.max(0, 1 - (turnFrom(theta, knock.at) / knock.wide) ** 2) ** 2;
  const scale = 1 + (give * (oval.by * Math.cos(2 * (theta - oval.at)) - knock.in * knocked)) / Math.max(r, 1);
  x *= scale;
  z *= scale;
  y -= give * knock.down * knocked;
  return [x, y, z];
}

// ---------------------------------------------------------------- the handle

// Where the bracket meets the outside wall, and how the handle rises from it.
const ROOT_Y = 38;
const RISE = deg(12);
const ROOT = [rOut(ROOT_Y), ROOT_Y, 0];
const ALONG = [Math.cos(RISE), Math.sin(RISE), 0];
const UP = [-Math.sin(RISE), Math.cos(RISE), 0];
const SIDES = 12;

// Rings along the handle: [distance out, half width, half depth, slot]. The slot
// is the material of the band from the ring before: a flat riveted bracket and
// ferrule in aluminium, then the plastic grip, widening to its end.
const HANDLE = [
  [0, 11, 4.5, 0],
  [10, 8, 5, 0],
  [17, 8.2, 5.4, 0],
  [23, 9, 7.5, 0],
  [24, 10.5, 8.5, 2],
  [60, 9.8, 8, 2],
  [125, 12, 8.6, 2],
  [168, 14.5, 9, 2],
  [180, 12, 7.6, 2],
  [185, 6.5, 4, 2],
];
const STUB = 44; // how much of it is left when it snaps
const BEND_AT = 18; // the bracket bends here, about the inside of the bend

// ---------------------------------------------------------------- building

function soup() {
  const lists = [[], [], []]; // per material: corners { p, uv }
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const tri = (a, b, c, slot) => {
    ab.set(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]);
    ac.set(c.p[0] - a.p[0], c.p[1] - a.p[1], c.p[2] - a.p[2]);
    if (ab.cross(ac).lengthSq() < 1e-4) return; // no slivers
    lists[slot].push(a, b, c);
  };
  return { lists, tri };
}

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

// Turns about y (sideways, toward +z) and then about the turned handle's own
// sideways axis (up).
function bender(yaw, pitch) {
  const m = new THREE.Matrix4()
    .makeRotationY(-yaw)
    .multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(0, 0, 1), pitch));
  return (v) => new THREE.Vector3(...v).applyMatrix4(m).toArray();
}

function panGeometry(shape) {
  const s = soup();
  const columns = Array.from({ length: COLUMNS + 1 }, (_, j) => (j / COLUMNS) * TAU);

  // The body, spun.
  const corner = (k, j) => {
    const [r, y] = PROFILE[k];
    const a = columns[j];
    const x = r * Math.cos(a);
    const z = r * Math.sin(a);
    return { p: dent([x, y, z], r, shape), x, z };
  };
  for (let k = 0; k < PROFILE.length - 1; k++) {
    const slot = BAND_SLOT[k];
    for (let j = 0; j < COLUMNS; j++) {
      const c = [corner(k, j), corner(k, j + 1), corner(k + 1, j + 1), corner(k + 1, j)].map((q) => ({
        p: q.p,
        uv: k < STAMPED ? baseUv(q.x, q.z) : PLAIN,
      }));
      s.tri(c[0], c[3], c[2], slot);
      s.tri(c[0], c[2], c[1], slot);
    }
  }

  // Two rivet heads inside, through the wall and the bracket.
  for (const side of [-1, 1]) {
    const z = side * 7.5;
    const y = ROOT_Y + 1;
    const at = [Math.sqrt(rIn(y) ** 2 - z * z), y, z];
    const n = new THREE.Vector3(-Math.cos(deg(35)), Math.sin(deg(35)), 0); // off the inside wall
    const t = new THREE.Vector3(0, 0, 1);
    const b = new THREE.Vector3().crossVectors(n, t);
    const ring = (rad, lift) =>
      Array.from({ length: 9 }, (_, i) => {
        const a = (i / 8) * TAU;
        const v = new THREE.Vector3(...at)
          .addScaledVector(n, lift)
          .addScaledVector(t, Math.cos(a) * rad)
          .addScaledVector(b, Math.sin(a) * rad);
        return { p: dent(v.toArray(), Math.hypot(v.x, v.z), shape), uv: PLAIN };
      });
    const foot = ring(4.2, -0.6);
    const shoulder = ring(3.4, 1.4);
    const top = { p: dent(new THREE.Vector3(...at).addScaledVector(n, 2.3).toArray(), rIn(y), shape), uv: PLAIN };
    for (let i = 0; i < 8; i++) {
      s.tri(foot[i], foot[i + 1], shoulder[i + 1], 0);
      s.tri(foot[i], shoulder[i + 1], shoulder[i], 0);
      s.tri(shoulder[i], shoulder[i + 1], top, 0);
    }
  }

  // The handle, lofted out from the wall. It is rigid: it only moves with the
  // wall where it is riveted on.
  const moved = dent(ROOT, ROOT[0], shape);
  const shift = [moved[0] - ROOT[0], moved[1] - ROOT[1], moved[2] - ROOT[2]];
  const bend = bender(shape.handle.yaw ?? 0, shape.handle.pitch ?? 0);
  const snapped = shape.handle.snapped;
  const rings = snapped ? [...HANDLE.filter((h) => h[0] < STUB), [STUB, 10, 8.1, 2]] : HANDLE;
  // The snapped end is ragged: each corner broke off a different length out.
  const RAGGED = [2, 4, 1, -2, -3, -1, 3, 6, 4, 0, -2, 0];
  const handleMid = [];
  const ringAt = (dist, wide, deep, ragged) =>
    Array.from({ length: SIDES + 1 }, (_, i) => {
      const a = (i / SIDES) * TAU;
      const along = dist + (ragged ? RAGGED[i % SIDES] : 0);
      const off = [0, Math.sin(a) * deep, Math.cos(a) * wide];
      // In the handle's own frame: along, up, sideways.
      let p = add(add([along * ALONG[0], along * ALONG[1], 0], UP, off[1]), [0, 0, off[2]]);
      if (dist === 0) {
        // The bracket's foot lies on the wall.
        const y = ROOT[1] + p[1];
        const zz = p[2];
        p = [Math.sqrt((rOut(y) - 1.2) ** 2 - zz * zz) - ROOT[0], p[1], zz];
      }
      if (along > BEND_AT) {
        const inner = add([0, 0, Math.sign(shape.handle.yaw ?? 0) * 8], UP, Math.sign(shape.handle.pitch ?? 0) * 5);
        const pivot = add([BEND_AT * ALONG[0], BEND_AT * ALONG[1], 0], inner);
        p = add(pivot, bend([p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]]));
      }
      return { p: add(add(p, ROOT), shift), uv: PLAIN };
    });
  const made = rings.map(([dist, wide, deep], i) => ringAt(dist, wide, deep, snapped && i === rings.length - 1));
  for (let i = 0; i < made.length - 1; i++) {
    const slot = rings[i + 1][3];
    for (let k = 0; k < SIDES; k++) {
      s.tri(made[i][k], made[i][k + 1], made[i + 1][k + 1], slot);
      s.tri(made[i][k], made[i + 1][k + 1], made[i + 1][k], slot);
    }
  }
  // The end: rounded shut, or the broken face.
  const last = made[made.length - 1];
  const tipDist = snapped ? STUB + 1 : 186.5;
  const tip = { p: ringAt(tipDist, 0, 0, false)[0].p, uv: PLAIN };
  for (let k = 0; k < SIDES; k++) s.tri(last[k], last[k + 1], tip, 2);
  const mid = ringAt(snapped ? STUB / 2 : 95, 0, 0, false)[0].p;
  handleMid.push(...mid);

  // Positions in order, by material.
  let pts = [];
  const uvs = [];
  const counts = s.lists.map((list) => list.length);
  for (const list of s.lists) {
    for (const c of list) {
      pts.push(c.p);
      uvs.push(...c.uv);
    }
  }

  // Face down: turned over about the handle's axis.
  let heart = [0, 22, 0];
  let hand = handleMid;
  const flip = (p) => (shape.down ? [p[0], -p[1], -p[2]] : p);
  pts = pts.map(flip);
  heart = flip(heart);
  hand = flip(hand);

  // How it comes to rest: tipped until its middle is as low as it can be, the
  // pan weighing far more than the handle.
  const weight = snapped ? 0.04 : 0.18;
  const rest = new THREE.Matrix4();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const sink = (ax, az) => {
    rest.makeRotationFromEuler(e.set(ax, 0, az));
    let low = Infinity;
    for (const p of pts) low = Math.min(low, v.fromArray(p).applyMatrix4(rest).y);
    const ch = v.fromArray(heart).applyMatrix4(rest).y * (1 - weight) + v.fromArray(hand).applyMatrix4(rest).y * weight;
    return ch - low;
  };
  let best = [0, 0, sink(0, 0)];
  for (let step = deg(2), span = deg(30); step > deg(0.05); span = step * 2, step /= 4) {
    const [cx, cz] = best;
    for (let ax = cx - span; ax <= cx + span + 1e-9; ax += step) {
      for (let az = cz - span; az <= cz + span + 1e-9; az += step) {
        const h = sink(ax, az);
        if (h < best[2] - 1e-6) best = [ax, az, h];
      }
    }
  }
  rest.makeRotationFromEuler(e.set(best[0], 0, best[1]));
  const positions = pts.flatMap((p) => v.fromArray(p).applyMatrix4(rest).toArray());

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  let start = 0;
  counts.forEach((count, slot) => {
    geo.addGroup(start, count, slot);
    start += count;
  });
  geo.computeBoundingBox();
  const centre = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-centre.x, -centre.y, -centre.z);
  const height = geo.boundingBox.max.y - geo.boundingBox.min.y;
  const out = toCreasedNormals(geo, deg(40)).scale(MM, MM, MM);
  return { geo: out, groundY: (height / 2) * MM };
}

// Every one is damaged. Bearings are from +x (the handle) toward +z, in degrees.
const SHAPES = [
  { down: true, dome: 7, knock: [-150, 38, 13, 6], oval: [2, 130], handle: {} },
  { down: false, dome: 7, knock: [-120, 36, 12, 5], oval: [2.5, 100], handle: { snapped: true } },
  { down: true, dome: 5, knock: [170, 36, 12, 6], oval: [3, 20], handle: { snapped: true } },
  // The one the sheet shows first: face up, the handle bent up and over.
  { down: false, dome: 2, knock: [150, 40, 15, 7], oval: [3, 40], handle: { yaw: -34, pitch: 28 } },
  { down: true, dome: 3, knock: [120, 36, 13, 6], oval: [3, 70], handle: { yaw: -30, pitch: -22 } },
  { down: false, dome: 7, knock: [200, 40, 14, 6], oval: [3, 10], handle: {} },
].map(({ down, dome, knock, oval, handle }) =>
  panGeometry({
    down,
    dome,
    knock: { at: deg(knock[0]), wide: deg(knock[1]), in: knock[2], down: knock[3] },
    oval: { by: oval[0], at: deg(oval[1]) },
    handle: { snapped: handle.snapped, yaw: deg(handle.yaw ?? 0), pitch: deg(handle.pitch ?? 0) },
  }),
);

// ---------------------------------------------------------------- print

// The maker's stamp pressed into the base, as seen from underneath. Two makers,
// side by side on one canvas; each material shows its half.
const METAL = '#c9cac7';
const PRESSED = '#9c9d99';

function arched(ctx, text, r, size, under = false) {
  ctx.font = `bold ${size}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const widths = [...text].map((c) => ctx.measureText(c).width + size * 0.12);
  const total = widths.reduce((a, b) => a + b, 0);
  let along = -total / 2;
  [...text].forEach((c, i) => {
    const a = (along + widths[i] / 2) / r;
    along += widths[i];
    ctx.save();
    ctx.rotate(under ? -a : a);
    ctx.fillText(c, 0, under ? r : -r);
    ctx.restore();
  });
}

function circle(ctx, r, wide) {
  ctx.lineWidth = wide;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
}

const STAMPS = [
  (ctx) => {
    circle(ctx, 62, 1.6);
    circle(ctx, 40, 1);
    arched(ctx, 'HEARTHLINE', 51, 11);
    arched(ctx, 'COOKWARE', 51.5, 8, true);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('26', 0, -6);
    ctx.font = 'bold 8px sans-serif';
    ctx.fillText('cm', 0, 9);
    ctx.font = '6px sans-serif';
    ctx.fillText('NON-STICK', 0, 20);
  },
  (ctx) => {
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-46, -24, 92, 48);
    ctx.font = 'bold 15px serif';
    ctx.fillText('PRAIRIE', 0, -11);
    ctx.font = 'bold 9px serif';
    ctx.fillText('KITCHEN  CO.', 0, 4);
    ctx.font = '6.5px sans-serif';
    ctx.fillText('EVERYDAY 26 cm  ALUMINIUM', 0, 16);
    circle(ctx, 70, 1);
    ctx.font = '6px sans-serif';
    arched(ctx, 'DO NOT HEAT EMPTY', 60, 6.5, true);
  },
];

const STAMP = canvasTexture(256, 128, (ctx, w, h) => {
  ctx.fillStyle = METAL;
  ctx.fillRect(0, 0, w, h);
  STAMPS.forEach((stamp, i) => {
    ctx.save();
    ctx.translate((i + 0.5) * (w / 2), h / 2);
    ctx.scale(h / SPAN, h / SPAN);
    ctx.fillStyle = PRESSED;
    ctx.strokeStyle = PRESSED;
    stamp(ctx);
    ctx.restore();
  });
});

// Bare spun aluminium, or the darker grey of a hard-anodised outside.
const OUTSIDES = STAMPS.flatMap((_, i) =>
  ['#ffffff', '#8c8f93'].map((color) => {
    const map = STAMP.clone();
    map.offset.set(i / STAMPS.length, 0);
    map.repeat.set(1 / STAMPS.length, 1);
    return kind('aluminium', { map, color, roughness: 0.38, metalness: 0.75 });
  }),
);
const COATINGS = ['#29292b', '#3b3936', '#2c323c'].map((color) => kind('aluminium', { color, roughness: 0.42, metalness: 0.15 }));
const GRIPS = ['#1f1e1d', '#3a2921'].map((color) => kind('plastic', { color, roughness: 0.5 }));

// ---------------------------------------------------------------- a copy

export default function makeFryingPan() {
  const outside = pick(OUTSIDES);
  const coating = pick(COATINGS);
  const grip = pick(GRIPS);
  const { geo, groundY } = pick(SHAPES);
  return { obj: group(new THREE.Mesh(geo, [outside, coating, grip])), groundY, lie: meta.lie };
}
