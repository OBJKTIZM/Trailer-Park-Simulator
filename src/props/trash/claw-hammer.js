import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';

// A wooden-handled claw hammer, left out. It lies on its side, a cheek of the head
// up, so from above it is the T of head and handle with the claw curling back
// toward the handle. The claw is at +z, the face at -z. Clean print: the split or snapped handle and the head knocked
// loose are what was done to it; rust, dirt and fading are the shared weathering
// layer's. Each material says what it is made of in `userData.weather`.

export const meta = {
  name: 'claw hammer',
  ready: true,
  size: [0.276, 0.03, 0.13],
  lie: 'flat',
  notes:
    'Hickory-handled 16 oz claw hammer lying on its side. Every copy is spoilt: the handle split up from the end, or snapped short and splintered, or the head knocked loose and askew (on some both). Three woods with a burnt-in maker’s mark, two finishes of head. One mesh, two draws (wood, steel); one texture.',
};

// ---------------------------------------------------------------- building

// Built in millimetres (the crease finder welds points within 0.01 of a unit) and
// scaled to metres at the end. +x runs up the handle to the top of the head, z
// along the head (the head is drawn with the face at +z and then turned end for
// end), y is up: the head's cheeks lie
// flat, top and bottom.

const MM = 0.001;
const N = 12; // sides round the handle and the face

function soup() {
  const positions = [];
  const uvs = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  // A corner is { p: [x, y, z], uv: [u, v] }. `out` is the way the face should
  // look: the triangle is turned round if it looks the other way.
  const tri = (p, q, r, out) => {
    a.fromArray(p.p);
    b.fromArray(q.p).sub(a);
    c.fromArray(r.p).sub(a);
    b.cross(c);
    if (b.lengthSq() < 1e-4) return; // no slivers
    const list = out && b.dot(out) < 0 ? [p, r, q] : [p, q, r];
    for (const k of list) {
      positions.push(...k.p);
      uvs.push(...k.uv);
    }
  };
  return { positions, uvs, tri };
}

const v3 = (p) => new THREE.Vector3(...p);
const middle = (ring) => ring.reduce((m, k) => m.add(v3(k.p)), new THREE.Vector3()).divideScalar(ring.length);

// Join rings of corners, one after the next, facing away from the line through
// their middles. Each ring is open: its last corner repeats its first where the
// two need different uvs.
function sweep(s, rings) {
  for (let k = 0; k < rings.length - 1; k++) {
    const r0 = rings[k];
    const r1 = rings[k + 1];
    const axis = middle(r0).add(middle(r1)).multiplyScalar(0.5);
    for (let i = 0; i < r0.length - 1; i++) {
      const out = v3(r0[i].p).add(v3(r1[i + 1].p)).multiplyScalar(0.5).sub(axis);
      s.tri(r0[i], r1[i], r1[i + 1], out);
      s.tri(r0[i], r1[i + 1], r0[i + 1], out);
    }
  }
}

// Close a ring with a fan from `tip`, facing `out`.
function cap(s, ring, tip, out) {
  for (let i = 0; i < ring.length - 1; i++) s.tri(tip, ring[i], ring[i + 1], out);
}

// ---------------------------------------------------------------- the handle

// Where the print is: u along the handle, v round it (a third of the canvas each
// skin). The last strip of u, inside the eye, is fresh wood for the ends and breaks.
const X_END = -322;
const X_TOP = 15;
const U = (x) => THREE.MathUtils.clamp((x - X_END) / (X_TOP - X_END), 0, 1) * 0.955;
const FRESH = [0.985, 0.5];

// The handle's oval, [x, half its depth (z, the way it swings), half its thickness
// (y)]: slim at the throat under the head, swelling to the end.
const PROFILE = [
  [-318.5, 13, 9.5],
  [-312, 17.4, 13],
  [-293, 18.5, 13.6],
  [-190, 15, 11.4],
  [-112, 13.4, 10.4],
  [-52, 12.4, 9.8],
  [X_TOP, 13.6, 10],
];
function oval(x) {
  for (let i = 1; i < PROFILE.length; i++) {
    const [x1, z1, y1] = PROFILE[i];
    if (x <= x1 || i === PROFILE.length - 1) {
      const [x0, z0, y0] = PROFILE[i - 1];
      const t = THREE.MathUtils.clamp((x - x0) / (x1 - x0), 0, 1);
      return [z0 + (z1 - z0) * t, y0 + (y1 - y0) * t];
    }
  }
}

// A ring round the handle, from underneath (v 0) over the top (v 0.5) and back.
// `from`..`to` picks part of it (a half for a split end); `bend(i)` moves a corner.
function handleRing(x, { from = 0, to = N, part = 1, push = () => [0, 0, 0], shrink = () => 1 } = {}) {
  const [hz, hy] = oval(x);
  const ring = [];
  for (let i = from; i <= to; i++) {
    const a = (i / N) * TAU;
    const k = shrink(i);
    const [dx, dy, dz] = push(i);
    const p = [x + dx, -hy * Math.cos(a) * k + dy, hz * Math.sin(a) * k * part + dz];
    ring.push({ p, uv: [U(p[0]), i / N] });
  }
  return ring;
}

const wood = (p) => ({ p, uv: FRESH });

// A whole handle, or one broken at `end`.
//   split  the end split in two up to x = split.from, the halves parted by split.gap
//   snap   snapped off at snap.x, the break splintered by snap.jag (one per corner)
function handleSoup(s, { split, snap }) {
  const stations = PROFILE.map(([x]) => x).slice(1).reverse(); // top first
  if (!split && !snap) {
    const rings = stations.map((x) => handleRing(x));
    rings.push(handleRing(-318.5));
    sweep(s, rings);
    cap(s, rings[rings.length - 1], wood([-322, 0, 0]), v3([-1, 0, 0]));
  }
  if (snap) {
    const keep = stations.filter((x) => x > snap.x + 12);
    const rings = [...keep, snap.x + 10].map((x) => handleRing(x));
    const jag = handleRing(snap.x, {
      push: (i) => [snap.jag[i % N], 0, 0],
      shrink: (i) => 1 - 0.55 * Math.min(1, -snap.jag[i % N] / 30),
    });
    rings.push(jag);
    sweep(s, rings);
    // The broken face, sunk a little, fresh wood.
    const ring = jag.map((k) => wood(k.p));
    cap(s, ring, wood([snap.x + 3, 0, 1.5]), v3([-1, 0, 0]));
  }
  if (split) {
    const keep = stations.filter((x) => x > split.from + 1);
    const rings = [...keep, split.from].map((x) => handleRing(x));
    sweep(s, rings);
    // The two halves, parting toward the end: the +z half (corners 0 to 6) and the
    // -z half (6 to 12), each closed by its flat split face.
    const along = [0, 0.55, 0.9, 1].map((t) => split.from + (-318.5 - split.from) * t);
    for (const side of [1, -1]) {
      const halves = along.map((x) => {
        const t = (split.from - x) / (split.from + 318.5);
        const part = side * split.gap * t ** 1.6; // how far this half has moved off
        const lift = side * split.lift * t * t;
        return handleRing(x, {
          from: side > 0 ? 0 : N / 2,
          to: side > 0 ? N / 2 : N,
          push: () => [0, lift, part],
          shrink: () => (x < -316 ? 0.82 : 1),
        });
      });
      sweep(s, halves);
      // The split face: from the top corner to the bottom one of each ring.
      for (let k = 0; k < halves.length - 1; k++) {
        const h0 = halves[k];
        const h1 = halves[k + 1];
        const face = [wood(h0[h0.length - 1].p), wood(h1[h1.length - 1].p), wood(h1[0].p), wood(h0[0].p)];
        const out = v3([0, 0, -side]);
        s.tri(face[0], face[1], face[2], out);
        s.tri(face[0], face[2], face[3], out);
      }
      // Its end, rounded a little.
      const last = halves[halves.length - 1];
      const tip = middle(last);
      cap(s, [...last, last[0]].map((k) => wood(k.p)), wood([tip.x - 3, tip.y, tip.z]), v3([-1, 0, 0]));
    }
  }
  // The top of the handle shows in the eye, end grain.
  const top = handleRing(X_TOP).map((k) => wood(k.p));
  cap(s, top, wood([X_TOP + 0.4, 0, 0]), v3([1, 0, 0]));
}

// ---------------------------------------------------------------- the head

// Along z, from the face to the back of the eye: [z, middle (x), half across (x),
// half thick (y), squareness (1 round, smaller more square)].
const HEAD = [
  [60.2, 0, 15, 15, 1],
  [49, 0, 15, 15, 1],
  [46.6, 0, 13.2, 13.2, 1],
  [37, 0, 10, 10, 1],
  [26, -2.5, 14.5, 11.2, 0.6],
  [19.5, -5, 19, 12, 0.35],
  [-19.5, -5, 19, 12, 0.35],
];
const NOUV = [0, 0];

function headRing([z, cx, hx, hy, sq]) {
  const ring = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * TAU;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    ring.push({ p: [cx + hx * Math.sign(c) * Math.abs(c) ** sq, hy * Math.sign(sn) * Math.abs(sn) ** sq, z], uv: NOUV });
  }
  return ring;
}

// The claw, one tine a side, curling back toward the handle and parting toward
// the tips: [x, z, thick (across its curve), wide (y), how far off the middle (y)].
const CLAW = [
  [3, -15, 21, 10.8, 6.2],
  [1.5, -38, 17, 10.4, 6.7],
  [-9, -59, 10, 7.6, 7.6],
  [-26, -69, 3.2, 4.6, 8.4],
];
const TINE = [[1, -0.55], [1, 0.55], [0.6, 1], [-0.6, 1], [-1, 0.5], [-1, -0.5], [-0.6, -1], [0.6, -1]];

function headSoup(s) {
  const rings = HEAD.map(headRing);
  sweep(s, rings);
  cap(s, rings[0], { p: [0, 0, 62.6], uv: NOUV }, v3([0, 0, 1])); // the face, a little domed
  cap(s, rings[rings.length - 1], { p: [-5, 0, -19.5], uv: NOUV }, v3([0, 0, -1]));
  for (const side of [1, -1]) {
    const tine = CLAW.map(([x, z, thick, wide, off], k) => {
      const [x0, z0] = CLAW[Math.max(0, k - 1)];
      const [x1, z1] = CLAW[Math.min(CLAW.length - 1, k + 1)];
      const t = new THREE.Vector2(x1 - x0, z1 - z0).normalize();
      const n = [-t.y, t.x]; // across the curve, outward (+x at the root)
      const ring = TINE.map(([a, b]) => ({
        p: [x + n[0] * a * (thick / 2), side * off + b * (wide / 2), z + n[1] * a * (thick / 2)],
        uv: NOUV,
      }));
      ring.push(ring[0]);
      return ring;
    });
    sweep(s, tine);
    const [x, z] = CLAW[CLAW.length - 1];
    cap(s, tine[tine.length - 1], { p: [x - 2.4, side * 8.4, z - 0.4], uv: NOUV }, v3([-0.9, 0, -0.3]));
  }
  // Turned end for end, so the claw faces +z, toward the sheet's cameras: mirrored,
  // each triangle's corners swapped to keep it facing out.
  const p = s.positions;
  for (let i = 0; i < p.length; i += 9) {
    for (let k = i; k < i + 9; k += 3) p[k + 2] = -p[k + 2];
    for (let k = 0; k < 3; k++) [p[i + 3 + k], p[i + 6 + k]] = [p[i + 6 + k], p[i + 3 + k]];
  }
}

// ---------------------------------------------------------------- a prepared shape

function hammerGeometry({ split, snap, loose }) {
  const w = soup();
  const h = soup();
  handleSoup(w, { split, snap });
  headSoup(h);
  // A loose head has turned on the handle and ridden up it.
  if (loose) {
    const [turn, ride] = loose;
    const c = Math.cos(turn);
    const sn = Math.sin(turn);
    for (let i = 0; i < h.positions.length; i += 3) {
      const x = h.positions[i] + 5;
      const z = h.positions[i + 2];
      h.positions[i] = x * c + z * sn - 5 + ride;
      h.positions[i + 2] = -x * sn + z * c;
    }
  }

  // Rest it on the face and the end of the handle: a small turn about z.
  const low = (test) => {
    let best = [0, Infinity];
    for (const p of [w, h]) {
      for (let i = 0; i < p.positions.length; i += 3) {
        const [x, y] = [p.positions[i], p.positions[i + 1]];
        if (test(x) && y < best[1]) best = [x, y];
      }
    }
    return best;
  };
  const [xe, ye] = low((x) => x < -100);
  const [xh, yh] = low((x) => x > -40);
  const tilt = (ye - yh) / (xh - xe);
  const c = Math.cos(tilt);
  const sn = Math.sin(tilt);

  let geo = new THREE.BufferGeometry();
  const all = [...w.positions, ...h.positions];
  for (let i = 0; i < all.length; i += 3) {
    const x = all[i];
    const y = all[i + 1];
    all[i] = x * c - y * sn;
    all[i + 1] = x * sn + y * c;
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(all, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([...w.uvs, ...h.uvs], 2));
  geo.addGroup(0, w.positions.length / 3, 0);
  geo.addGroup(w.positions.length / 3, h.positions.length / 3, 1);
  geo = toCreasedNormals(geo, THREE.MathUtils.degToRad(50));
  geo.computeBoundingBox();
  const centre = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-centre.x, -centre.y, -centre.z).scale(MM, MM, MM);
  geo.computeBoundingBox();
  return { geo, groundY: -geo.boundingBox.min.y };
}

// Every one is broken or has its head knocked loose. The order matters: the library's main copy (seed 1) is the
// third.
const SPLIT = { from: -205, gap: 6.5, lift: 1.5 };
const SHAPES = [
  { split: SPLIT },
  { snap: { x: -168, jag: [-4, -9, -2, -31, -12, -3, -8, -1, -5, -19, -6, -2] } },
  { split: { from: -190, gap: 8, lift: -2 }, loose: [0.21, 7] },
  { snap: { x: -142, jag: [-3, -1, -10, -6, -24, -2, -7, -14, -2, -4, -27, -8] }, loose: [-0.17, 5] },
  { loose: [-0.2, 6] }, // the handle whole, the head knocked crooked
].map(hammerGeometry);

// ---------------------------------------------------------------- print

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

// A fixed scatter, so the grain is the same on every load.
const scatter = (i, n) => (((Math.sin(i * 91.7 + n * 13.3) * 4375.85) % 1) + 1) % 1;

// One canvas, three skins one above the other, each the whole handle unrolled: u
// along it (the end on the left), v round it with the top of the handle across the
// middle of the band.
const W = 256;
const H = 256;
const BAND = H / 3;
const SKINS = [
  // Plain hickory: pale sapwood with darker heart streaks.
  { base: '#d3b07e', grain: '#ba915c', heart: '#a77a48', mark: '#3e2416', name: 'DURNFORD', sub: 'HICKORY · 16 OZ', dip: null, gloss: false },
  // Lacquered amber.
  { base: '#c98d4f', grain: '#ae713a', heart: '#9a5e2e', mark: '#2c170c', name: 'OSWIN', sub: 'HAND FORGED', dip: null, gloss: true },
  // Hickory with the grip end dipped red.
  { base: '#d6b484', grain: '#bd9563', heart: '#a77a4b', mark: '#3a2215', name: 'RIDGEMARK', sub: 'FORGED STEEL', dip: '#8a3a2c', gloss: true },
];
// Canvas pixels per millimetre of handle, along and round it.
const PX_U = (W * 0.955) / (X_TOP - X_END);
const PX_V = BAND / 76;

const PRINT = canvasTexture(W, H, (ctx, w) => {
  SKINS.forEach((skin, k) => {
    const y0 = H - (k + 1) * BAND;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y0, w, BAND);
    ctx.clip();
    ctx.fillStyle = skin.base;
    ctx.fillRect(0, y0, w, BAND);
    // Long heart streaks, then the fine grain lines running the handle's length.
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = skin.heart;
    for (let i = 0; i < 5; i++) {
      const y = y0 + scatter(i, 21 + k) * BAND;
      const tall = 2 + scatter(i, 22 + k) * 5;
      ctx.beginPath();
      ctx.moveTo(-5, y);
      ctx.bezierCurveTo(w * 0.3, y - tall, w * 0.6, y + tall * 1.5, w + 5, y + tall * 0.3);
      ctx.lineTo(w + 5, y + tall * 1.3);
      ctx.bezierCurveTo(w * 0.6, y + tall * 2.5, w * 0.3, y, -5, y + tall);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = skin.grain;
    for (let i = 0; i < 40; i++) {
      const y = y0 + (i + scatter(i, 1 + k)) * (BAND / 40);
      const swell = (scatter(i, 2 + k) - 0.5) * 6;
      ctx.lineWidth = 0.35 + scatter(i, 3 + k) * 0.8;
      ctx.beginPath();
      ctx.moveTo(-2, y);
      ctx.bezierCurveTo(w * 0.33, y + swell, w * 0.66, y - swell, w + 2, y + swell * 0.5);
      ctx.stroke();
    }
    // Where the grain runs out at the swell of the end.
    ctx.strokeStyle = skin.heart;
    ctx.lineWidth = 0.7;
    for (let i = 0; i < 4; i++) {
      const y = y0 + BAND * (0.25 + 0.15 * i);
      ctx.beginPath();
      ctx.ellipse(8 + i * 5, y, 16 + i * 6, 2.2, 0, 0, TAU);
      ctx.stroke();
    }
    // The dipped grip, a straight edge with a fine line.
    if (skin.dip) {
      ctx.fillStyle = skin.dip;
      ctx.fillRect(0, y0, (130 - 4) * PX_U, BAND);
      ctx.fillRect((130 + 1) * PX_U, y0, 1, BAND);
    }

    // The maker's mark, burnt in on the top of the handle below the head, drawn in
    // millimetres.
    ctx.translate((-100 - X_END) * PX_U, y0 + BAND / 2);
    ctx.scale(PX_U, PX_V);
    ctx.fillStyle = skin.mark;
    ctx.strokeStyle = skin.mark;
    ctx.shadowColor = skin.mark;
    ctx.shadowBlur = 1.2;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 9.5, 0, 0, TAU);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 7px serif';
    ctx.fillText(skin.name, 0, -1.4, 50);
    ctx.font = 'bold 3.4px sans-serif';
    ctx.fillText(skin.sub, 0, 5, 40);
    // A small device each side: a diamond.
    for (const x of [-26, 26]) {
      ctx.beginPath();
      ctx.moveTo(x, -2.4);
      ctx.lineTo(x + 1.8, 0);
      ctx.lineTo(x, 2.4);
      ctx.lineTo(x - 1.8, 0);
      ctx.fill();
    }
    ctx.restore();

    // Fresh wood for the ends and breaks, past the print.
    ctx.fillStyle = '#e4cca2';
    ctx.fillRect(w * 0.965, y0, w * 0.035, BAND);
  });
});

const WOODS = SKINS.map((skin, k) => {
  const map = PRINT.clone();
  map.repeat.set(1, 0.94 / SKINS.length);
  map.offset.set(0, (k + 0.03) / SKINS.length);
  return kind('wood', { map, roughness: skin.gloss ? 0.42 : 0.66 });
});

// The head: bright forged steel, or blacked with the face ground bright (one colour
// here; the layer rusts both).
const STEELS = [
  kind('steel', { color: '#9a9c9d', metalness: 0.8, roughness: 0.36 }),
  kind('steel', { color: '#4a4c50', metalness: 0.65, roughness: 0.48 }),
];

// ---------------------------------------------------------------- a copy

export default function makeClawHammer() {
  const { geo, groundY } = pick(SHAPES);
  const obj = new THREE.Mesh(geo, [pick(WOODS), pick(STEELS)]);
  return { obj, groundY, lie: meta.lie };
}
