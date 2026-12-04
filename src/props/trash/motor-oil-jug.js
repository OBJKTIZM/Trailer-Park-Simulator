import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';
import { group } from '../common.js';

// A one-quart motor oil bottle, emptied into an engine and thrown away. Built
// standing up in the bottle's own frame (x across, handle at +x; y up from the
// base; z through it, front label at +z), then laid on its back: the bottle's
// height runs along x, its front faces up. Clean print only: the caved-in face,
// the twist and the bent neck are what was done to it; the shared weathering
// layer does the rest.

export const meta = {
  name: 'motor oil jug',
  ready: true,
  size: [0.23, 0.07, 0.105],
  lie: 'flat',
  notes:
    'Empty quart of motor oil lying on its back label, front up: a face caved in, the body twisted or the neck bent. Cap on or gone. Two meshes, two draws: printed body (plastic), cap (plastic).',
};

// Everything is built in millimetres (the crease finder rounds to 0.01 of a
// unit) and scaled to metres at the end.
const MM = 0.001;
const CREASE = THREE.MathUtils.degToRad(50);
const clamp = THREE.MathUtils.clamp;
const smooth = THREE.MathUtils.smoothstep;

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

// ---------------------------------------------------------------- the bottle

const X = 50; // half the width
const D = 32.5; // half the depth
const R = 12; // how round the edges are
const EX = X - R;
const EZ = D - R;

// The top edge seen from the front, as [x, height]: up to the neck at the left
// corner, then the shoulder sloping down under the handle.
const TOP = [[-50, 188], [-40, 198], [-28, 204], [-16, 200], [-4, 189], [10, 174], [24, 162], [38, 154], [50, 150]];
function top(x) {
  let i = 0;
  while (i < TOP.length - 2 && x > TOP[i + 1][0]) i++;
  const [[x0, y0], [x1, y1]] = [TOP[i], TOP[i + 1]];
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
}

const NECK_X = -28;
const FACE = 2; // rows inside each broad face, so a face can cave in
const ARC = 2; // steps round each long edge

// A cross-section at `x`, a rounded rectangle in (y, z) taken in by `s` from
// the full size: up the front, over the top, down the back and under the bottom.
function section(x, s) {
  const lo = s;
  const hi = top(x) - s;
  const hz = D - s;
  const rho = R - s;
  const pts = [];
  const at = (y, z) => pts.push(new THREE.Vector3(x, y, z));
  // a turns from +z toward +y
  const arc = (cy, cz, a0) => {
    for (let k = 1; k < ARC; k++) {
      const a = a0 + ((Math.PI / 2) * k) / ARC;
      at(cy + rho * Math.sin(a), cz + rho * Math.cos(a));
    }
  };
  const face = (z, from, to) => {
    for (let k = 0; k <= FACE + 1; k++) at(from + ((to - from) * k) / (FACE + 1), z);
  };
  face(hz, lo + rho, hi - rho);
  arc(hi - rho, hz - rho, 0);
  at(hi, hz - rho);
  at(hi, rho - hz);
  arc(hi - rho, rho - hz, Math.PI / 2);
  face(-hz, hi - rho, lo + rho);
  arc(lo + rho, rho - hz, Math.PI);
  at(lo, rho - hz);
  at(lo, hz - rho);
  arc(lo + rho, hz - rho, Math.PI * 1.5);
  return pts;
}

// Sections from end to end; the ends are rounded over by taking them in.
const ROUND = [Math.PI / 2, Math.PI / 4];
const STATIONS = [
  ...ROUND.map((a) => [-X + R - R * Math.sin(a), R * (1 - Math.cos(a)) * (a === ROUND[0] ? 0.85 : 1)]),
  ...[-EX, -28, -4, 10, 24, EX].map((x) => [x, 0]),
  ...[...ROUND].reverse().map((a) => [X - R + R * Math.sin(a), R * (1 - Math.cos(a)) * (a === ROUND[0] ? 0.85 : 1)]),
];

// The handle: a flattened tube over the corner from the shoulder down to the
// side, leaving the hole between it and the shoulder. Its centre line, [x, y].
const GRIP = 6.5; // half its width seen from the front
const GRIP_DEEP = 27.5; // half how thick it is through the bottle
const HANDLE = [[-12, 190], [4, 200.5], [30, 202.5], [41.5, 195.5], [43.5, 178], [43.5, 146]];
const AROUND = 8;

// The neck, on the high corner, leaning out: [radius, height] up from where it
// grows out of the shoulder, then down inside to the dregs.
const NECK = [
  [19.2, -8], [19.2, 3], [15.2, 4.5], [15.2, 9], [17, 10.6], [15.2, 12.2], [15.2, 20.5], [11.6, 21.4], [11.4, 14], [0, 14],
];
const NECK_SIDES = 7;
// The cap, screwed down on the neck.
const CAP = [[18.6, 3.8], [18.6, 20.2], [17.2, 22.4], [0, 22.4]];
const CAP_SIDES = 10;
const NECK_AT = new THREE.Matrix4()
  .makeTranslation(NECK_X, top(NECK_X) - 3, 0)
  .multiply(new THREE.Matrix4().makeRotationZ(0.22));

// ---------------------------------------------------------------- where the print goes

// Round the bottle at one height, from the middle of the handle side toward the
// back, across the back, round the neck side and across the front.
const P = 4 * EZ + 2 * Math.PI * R + 4 * EX;
const S_BACK = EZ + (Math.PI * R) / 2 + EX;
const S_LEFT = 2 * EZ + Math.PI * R + 2 * EX;
const S_FRONT = 3 * EZ + 1.5 * Math.PI * R + 3 * EX;
const V = 210; // the texture covers this much of the height

function around(x, z) {
  let ox = x - clamp(x, -EX, EX);
  let oz = z - clamp(z, -EZ, EZ);
  if (ox === 0 && oz === 0) {
    if (EX - Math.abs(x) < EZ - Math.abs(z)) ox = Math.sign(x) || 1;
    else oz = Math.sign(z) || 1;
  }
  if (oz === 0) return x > 0 ? (z <= 0 ? -z : P - z) : S_LEFT + z;
  if (ox === 0) return z < 0 ? S_BACK - x : S_FRONT + x;
  const a = Math.atan2(oz, ox);
  if (ox > 0 && oz < 0) return EZ - R * a;
  if (ox < 0 && oz < 0) return EZ + (Math.PI * R) / 2 + 2 * EX + R * (-Math.PI / 2 - a);
  if (ox < 0) return 3 * EZ + Math.PI * R + 2 * EX + R * (Math.PI - a);
  return 3 * EZ + 1.5 * Math.PI * R + 4 * EX + R * (Math.PI / 2 - a);
}

// Two corners of the texture are kept plain: the bare plastic, and the dark
// inside of the neck.
const BARE = [0.3, 0.992];
const DREGS = [0.97, 0.992];

// ---------------------------------------------------------------- building

function soup() {
  const tris = []; // [p, p, p, uv, uv, uv]
  const n = new THREE.Vector3();
  const e = new THREE.Vector3();
  const tri = (a, b, c, uvs) => {
    n.subVectors(b, a).cross(e.subVectors(c, a));
    if (n.lengthSq() < 1e-6) return;
    tris.push([a, b, c, uvs ? uvs(a, b, c, n.normalize()) : [BARE, BARE, BARE]]);
  };
  return { tris, tri };
}

// The print is wrapped on round the sides; tops and bottoms are bare plastic.
function printed(a, b, c, normal) {
  if (Math.abs(normal.y) > 0.7) return [BARE, BARE, BARE];
  const us = [a, b, c].map((p) => around(p.x, p.z) / P);
  if (Math.max(...us) - Math.min(...us) > 0.5) us.forEach((u, i) => (us[i] = u < 0.5 ? u + 1 : u));
  return [a, b, c].map((p, i) => [us[i], p.y / V]);
}

function lathe(s, profile, sides, matrix, uvs) {
  const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides).toNonIndexed();
  geo.applyMatrix4(matrix);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, i + k));
    s.tri(a, b, c, uvs);
  }
}

function body(s) {
  const rings = STATIONS.map(([x, inset]) => section(x, inset));
  for (let i = 0; i < rings.length - 1; i++) {
    const [a, b] = [rings[i], rings[i + 1]];
    for (let k = 0; k < a.length; k++) {
      const j = (k + 1) % a.length;
      s.tri(a[k], b[k], b[j], printed);
      s.tri(a[k], b[j], a[j], printed);
    }
  }
  // The two ends.
  for (const [ring, sign] of [[rings[0], 1], [rings[rings.length - 1], -1]]) {
    const mid = ring.reduce((m, p) => m.add(p), new THREE.Vector3()).divideScalar(ring.length);
    for (let k = 0; k < ring.length; k++) {
      const j = (k + 1) % ring.length;
      if (sign > 0) s.tri(mid, ring[k], ring[j], printed);
      else s.tri(mid, ring[j], ring[k], printed);
    }
  }
}

function handle(s) {
  const path = HANDLE.map(([x, y]) => new THREE.Vector3(x, y, 0));
  const rings = path.map((p, i) => {
    const back = path[Math.max(0, i - 1)];
    const ahead = path[Math.min(path.length - 1, i + 1)];
    const t = new THREE.Vector3().subVectors(ahead, back).normalize();
    const before = new THREE.Vector3().subVectors(p, back).normalize();
    const miter = i > 0 && i < path.length - 1 ? 1 / Math.max(0.6, t.dot(before)) : 1;
    const side = new THREE.Vector3(-t.y, t.x, 0).multiplyScalar(GRIP * miter);
    return Array.from({ length: AROUND }, (_, k) => {
      const a = ((k + 0.5) / AROUND) * TAU;
      // squarish, so its faces stay flat like the bottle's
      const c = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.75;
      const z = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.75;
      return p.clone().addScaledVector(side, c).setZ(z * GRIP_DEEP);
    });
  });
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < AROUND; k++) {
      const j = (k + 1) % AROUND;
      s.tri(rings[i][k], rings[i][j], rings[i + 1][j]);
      s.tri(rings[i][k], rings[i + 1][j], rings[i + 1][k]);
    }
  }
}

// Inside the mouth is dark: the last of the oil.
const neckPrint = (a, b, c) => {
  const inside = [a, b, c].every((p) => {
    const local = p.clone().applyMatrix4(NECK_INVERSE);
    return Math.hypot(local.x, local.z) < 11.9;
  });
  return inside ? [DREGS, DREGS, DREGS] : [BARE, BARE, BARE];
};
const NECK_INVERSE = NECK_AT.clone().invert();

// What was done to it, as a change to a point of the whole bottle.
function damage(shape) {
  const turn = new THREE.Vector3();
  return (p) => {
    const q = p.clone();
    // Stepped on: one end pressed flat toward the face it lies on, the narrow
    // sides bulging out as it goes.
    if (shape.squash) {
      const [amount, from, to] = shape.squash;
      const w = amount * smooth(q.y, from, to);
      q.z = -D + (q.z + D) * (1 - w);
      q.x *= 1 + w * 0.22;
    }
    // Faces caved in: a panel pushed into a broad face, flat at the bottom,
    // the edges stiffer.
    for (const cave of shape.caves) {
      const off = ((q.x - cave.x) / cave.rx) ** 2 + ((q.y - cave.y) / cave.ry) ** 2;
      const f = smooth(1 - off, 0, cave.soft);
      const onFace = smooth(q.z * cave.side, D - 8, D - 0.5);
      q.z -= cave.side * cave.depth * f * onFace;
      // what goes in on the face pushes the narrow sides out
      const onSide = smooth(Math.abs(q.x), EX, X);
      q.x += Math.sign(q.x) * cave.depth * 0.2 * f * onSide;
    }
    // A narrow side kicked in, which shows in the outline.
    if (shape.kick) {
      const { wall, y, ry, depth } = shape.kick;
      const f = smooth(1 - ((q.y - y) / ry) ** 2 - (q.z / (D + 6)) ** 2, 0, 0.45);
      q.x -= wall * depth * f * smooth(q.x * wall, EX - 14, X);
      // the faces beside it buckle in a little too
      q.z -= Math.sign(q.z) * depth * 0.25 * f * smooth(q.x * wall, 0, X);
    }
    // The neck and the shoulder under it bent over.
    if (shape.bend) {
      const [inPlane, outOf] = shape.bend;
      const w = smooth(q.y, 182, 206) * (1 - smooth(Math.abs(q.x - NECK_X), 20, 34));
      turn.set(NECK_X, 194, 0);
      q.sub(turn);
      q.applyAxisAngle(new THREE.Vector3(0, 0, 1), inPlane * w);
      q.applyAxisAngle(new THREE.Vector3(1, 0, 0), outOf * w);
      q.add(turn);
    }
    // Twisted about its height.
    if (shape.twist) q.applyAxisAngle(new THREE.Vector3(0, 1, 0), (shape.twist * (q.y - 100)) / 100);
    return q;
  };
}

// Into a finished shape: damaged, given creased normals, laid on its back in
// metres.
const LAY = new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1);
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
  // front stoved in low down, the base end trodden thinner
  { caves: [{ side: 1, x: -6, y: 80, rx: 48, ry: 66, depth: 24, soft: 0.35 }], kick: { wall: 1, y: 82, ry: 46, depth: 13 }, squash: [0.15, 120, 20] },
  // twisted, a dent near the shoulder
  { caves: [{ side: 1, x: -12, y: 128, rx: 38, ry: 46, depth: 13, soft: 0.5 }], twist: 0.3 },
  // neck bent over and up, a dent low down
  { caves: [{ side: 1, x: 16, y: 56, rx: 38, ry: 48, depth: 14, soft: 0.4 }], kick: { wall: -1, y: 60, ry: 36, depth: 9 }, twist: -0.06, bend: [0.8, 0.5] },
  // the base half trodden flat, twisted the other way
  { caves: [{ side: 1, x: -4, y: 120, rx: 46, ry: 50, depth: 12, soft: 0.5 }], twist: -0.16, squash: [0.42, 110, 30] },
].map((shape) => {
  const s = soup();
  body(s);
  handle(s);
  lathe(s, NECK, NECK_SIDES, NECK_AT, neckPrint);
  const capSoup = soup();
  lathe(capSoup, CAP, CAP_SIDES, NECK_AT);
  const hurt = damage(shape);
  const bottle = finish(s.tris, hurt);
  const cap = finish(capSoup.tris, hurt);
  bottle.computeBoundingBox();
  const box = bottle.boundingBox;
  const centre = box.getCenter(new THREE.Vector3());
  bottle.translate(-centre.x, -centre.y, -centre.z);
  cap.translate(-centre.x, -centre.y, -centre.z);
  return { bottle, cap, groundY: (box.max.y - box.min.y) / 2 };
});

// ---------------------------------------------------------------- print

const LABEL_TOP = 140; // the label runs from here down to LABEL_LOW, all round
const LABEL_LOW = 22;
const LH = LABEL_TOP - LABEL_LOW;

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

// Each brand: the bands that run right round, then the front and the back,
// drawn in millimetres on the bottle about the middle of the face, y down from
// the top of the label.
const BRANDS = {
  OXBOW: {
    round(ctx, k) {
      ctx.fillStyle = k.paper;
      ctx.fillRect(0, 0, P, LH);
      ctx.fillStyle = k.deep;
      ctx.fillRect(0, 0, P, 30);
      ctx.fillRect(0, LH - 17, P, 17);
      ctx.fillStyle = k.accent;
      ctx.fillRect(0, 30, P, 2.5);
      ctx.fillRect(0, LH - 19.5, P, 1.2);
    },
    front(ctx, k) {
      // the yoke: a bow with two pegs
      ctx.strokeStyle = k.accent;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 4, 7, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      text(ctx, 'OXBOW', 0, 24, 15, k.paper, 66, 'italic bold');
      text(ctx, 'MOTOR OIL', 0, 42, 8.5, k.ink, 64);
      text(ctx, k.line, 0, 49.5, 4.6, k.deep, 64);
      box(ctx, -27, 54, 54, 21, 3, k.ink);
      text(ctx, k.grade, 0, 70.5, 14, k.paper, 50);
      // chevrons running toward the handle
      ctx.fillStyle = k.deep;
      for (let i = 0; i < 4; i++) {
        const x = -27 + i * 15;
        ctx.beginPath();
        ctx.moveTo(x, 79);
        ctx.lineTo(x + 7, 79);
        ctx.lineTo(x + 13, 86);
        ctx.lineTo(x + 7, 93);
        ctx.lineTo(x, 93);
        ctx.lineTo(x + 6, 86);
        ctx.fill();
      }
      text(ctx, '1 QUART / 946 mL', 0, LH - 6, 6.4, k.paper, 64);
    },
    back(ctx, k) {
      text(ctx, 'OXBOW', 0, 13, 9, k.paper, 50, 'italic bold');
      text(ctx, `${k.grade} MOTOR OIL`, 0, 24, 5, k.paper, 60);
      backPrint(ctx, k);
      text(ctx, '1 QT  946 mL', 0, LH - 6, 5.2, k.paper, 60);
    },
  },
  HALDEN: {
    round(ctx, k) {
      ctx.fillStyle = k.paper;
      ctx.fillRect(0, 0, P, LH);
      ctx.fillStyle = k.ink;
      ctx.fillRect(0, 0, P, 5);
      ctx.fillRect(0, LH - 15, P, 15);
      ctx.fillStyle = k.accent;
      ctx.fillRect(0, 5, P, 2.2);
      ctx.fillRect(0, LH - 17.2, P, 2.2);
    },
    front(ctx, k) {
      // a sweep running up across the face
      const sweep = (fill, from, wide) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(-50, from);
        ctx.lineTo(50, from - 52);
        ctx.lineTo(50, from - 52 + wide);
        ctx.lineTo(-50, from + wide);
        ctx.fill();
      };
      sweep(k.accent, 78, 13);
      sweep(k.deep, 94, 4);
      text(ctx, 'HALDEN', 0, 24, 14.5, k.ink, 68);
      text(ctx, 'PREMIUM MOTOR OIL', 0, 32.5, 5, k.ink, 66);
      // a drop of oil
      ctx.fillStyle = k.ink;
      ctx.beginPath();
      ctx.moveTo(-22, 40);
      ctx.quadraticCurveTo(-15, 50, -15, 54);
      ctx.arc(-22, 54, 7, 0, Math.PI);
      ctx.quadraticCurveTo(-29, 50, -22, 40);
      ctx.fill();
      // the grade on a round badge
      ctx.beginPath();
      ctx.arc(13, 63, 16, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = k.paper;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(13, 63, 13.6, 0, TAU);
      ctx.stroke();
      text(ctx, 'SAE', 13, 57, 4, k.paper, 20);
      text(ctx, k.grade.replace('SAE ', ''), 13, 67.5, 8.6, k.paper, 25);
      text(ctx, k.line, 0, 98, 5, k.ink, 66);
      text(ctx, '1 QT (946 mL)', 0, LH - 5, 6.6, k.paper, 64);
    },
    back(ctx, k) {
      text(ctx, 'HALDEN', 0, 17, 8, k.ink, 50);
      text(ctx, `${k.grade} PREMIUM MOTOR OIL`, 0, 24, 4, k.ink, 60);
      backPrint(ctx, k);
      text(ctx, '1 QT  946 mL', 0, LH - 5, 5, k.paper, 60);
    },
  },
};

// Directions, the service mark and a bar code: the same on both brands.
function backPrint(ctx, k) {
  const left = (words, y, size = 3, face = '') => text(ctx, words, -30, y, size, k.ink, 60, face, 'left');
  left('DIRECTIONS', 34, 3.6, 'bold');
  left('Check level with engine off. Add a little at a time', 38.5);
  left('and check again. Do not overfill. Change oil and', 42.5);
  left('filter as the vehicle maker recommends.', 46.5);
  left('CAUTION', 53, 3.6, 'bold');
  left('Used oil can harm the skin. Wash well after use.', 57.5);
  left('Take used oil to a collection point.', 61.5);
  // the service mark: a ring with the grade in it
  ctx.strokeStyle = k.ink;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(-17, 78, 9, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-26, 78);
  ctx.lineTo(-8, 78);
  ctx.stroke();
  text(ctx, 'SERVICE', -17, 75.5, 2.6, k.ink, 14);
  text(ctx, k.grade, -17, 82.5, 2.8, k.ink, 14);
  // bar code
  ctx.fillStyle = '#f2eee2';
  ctx.fillRect(2, 69, 28, 18);
  ctx.fillStyle = '#1d1b19';
  for (let i = 0, x = 4; x < 27.5; i++) {
    const bar = [0.5, 1.2, 0.5, 0.9, 0.5][i % 5];
    ctx.fillRect(x, 71, bar, 11);
    x += bar + [0.7, 0.5, 1][i % 3];
  }
  text(ctx, '0 71834 22609 4', 16, 85.6, 2.6, '#1d1b19', 25, '');
}

// The level window down the neck side: a strip left bare, with its marks.
function levelWindow(ctx, k) {
  ctx.save();
  ctx.translate(S_LEFT, 0);
  const row = (y) => V - y; // millimetres down from the top of the texture
  ctx.fillStyle = k.window;
  ctx.fillRect(-4.5, row(176), 9, 176 - 16);
  ctx.fillStyle = k.ink;
  const marks = [['1 QT', 168], ['3/4', 132], ['1/2', 96], ['1/4', 60]];
  for (const [mark, y] of marks) {
    ctx.fillRect(-4.5, row(y), 5, 0.8);
    text(ctx, mark, 2, row(y) + 4.4, 2.8, k.ink, 7, 'bold');
  }
  for (let y = 24; y < 168; y += 9) ctx.fillRect(-4.5, row(y), 2.5, 0.5);
  ctx.restore();
}

function jugMaterial(k) {
  const map = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = k.body;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#16120d';
    ctx.fillRect(w * 0.9, 0, w * 0.1, 6);
    ctx.save();
    ctx.scale(w / P, h / V); // millimetres on the bottle from here on
    ctx.save();
    ctx.translate(0, V - LABEL_TOP);
    const brand = BRANDS[k.brand];
    brand.round(ctx, k);
    for (const [s, side] of [[S_FRONT, brand.front], [S_BACK, brand.back]]) {
      ctx.save();
      ctx.translate(s, 0);
      side(ctx, k);
      ctx.restore();
    }
    ctx.restore();
    levelWindow(ctx, k);
    ctx.restore();
  });
  map.wrapS = THREE.RepeatWrapping; // the label wraps right round
  return kind('plastic', { map, roughness: 0.5 });
}

const CAPS = {
  red: kind('plastic', { color: '#93372b', roughness: 0.45 }),
  black: kind('plastic', { color: '#262523', roughness: 0.45 }),
  cream: kind('plastic', { color: '#d4cebf', roughness: 0.45 }),
  mustard: kind('plastic', { color: '#be9330', roughness: 0.45 }),
};

const OXBOW = { brand: 'OXBOW', paper: '#e2dac4', deep: '#80302a', accent: '#c99a35', ink: '#25221f' };
const HALDEN = { brand: 'HALDEN', paper: '#c9c8bf', deep: '#2f5a44', accent: '#a5422f', ink: '#1f2b45' };
const SKINS = [
  { ...OXBOW, body: '#2a2a2c', window: '#bdb7a6', grade: '10W-30', line: 'HIGH MILEAGE', caps: ['red', 'mustard'] },
  { ...HALDEN, body: '#253a5c', window: '#c9c6b4', grade: '5W-20', line: 'SYNTHETIC BLEND', caps: ['cream', 'red'] },
  { ...OXBOW, body: '#c29a35', window: '#ddd3b2', grade: 'SAE 30', line: 'FOR MOWERS & SMALL ENGINES', caps: ['black'] },
  { ...HALDEN, body: '#59603a', window: '#cfcab0', grade: '10W-30', line: 'HIGH MILEAGE', caps: ['black', 'cream'] },
  { ...OXBOW, body: '#253a5c', window: '#c9c6b4', grade: '5W-20', line: 'FULL SYNTHETIC', caps: ['cream'] },
].map((k) => ({ material: jugMaterial(k), caps: k.caps.map((c) => CAPS[c]) }));

export default function makeMotorOilJug() {
  const skin = pick(SKINS);
  const shape = pick(SHAPES);
  const meshes = [new THREE.Mesh(shape.bottle, skin.material)];
  if (Math.random() < 0.6) meshes.push(new THREE.Mesh(shape.cap, pick(skin.caps)));
  return { obj: group(...meshes), groundY: shape.groundY, lie: meta.lie };
}
