import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, rand, TAU } from '../../util.js';
import { group } from '../common.js';

// An amber prescription bottle, cap off. Built standing up, mouth at +y; lying as
// the scene lays it, +x is up. Bearings go from +z (0) toward +x. Clean print
// only: the cap off, beside it or pushed half on, and the label's peeling corner
// are what was done to it, and the shared weathering layer does the rest.

export const meta = {
  name: 'pill bottle',
  ready: true,
  size: [0.104, 0.045, 0.055],
  lie: 'side',
  notes: 'Amber pharmacy bottle, two sizes, paper label round three quarters of it, a corner peeling on some. White child-proof cap lying beside it, pushed half on, or gone. Two meshes, three draws: amber plastic, paper label, white plastic cap.',
};

const MM = 0.001;
const SEGMENTS = 12;
const LIFT = 0.5; // how far the label stands off the plastic
const LABEL_COLUMNS = 9; // of the twelve: the other three are the gap
const START = -1.05; // bearing where the label begins

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

const around = (r, y, a) => new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);

// Triangle soup in millimetres, one list of corners per material.
function soup(slots = 1) {
  const lists = Array.from({ length: slots }, () => ({ positions: [], uvs: [] }));
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const tri = (a, b, c, slot = 0) => {
    if (ab.subVectors(b.p, a.p).cross(ac.subVectors(c.p, a.p)).lengthSq() < 1e-6) return; // no slivers
    for (const { p, uv } of [a, b, c]) {
      lists[slot].positions.push(p.x, p.y, p.z);
      lists[slot].uvs.push(...uv);
    }
  };
  const quad = (a, b, c, d, slot) => {
    tri(a, b, c, slot);
    tri(a, c, d, slot);
  };
  // A quad turned to face `toward`, for the little steps whose winding is fiddly.
  const facing = (a, b, c, d, toward, slot) => {
    const n = ab.subVectors(b.p, a.p).cross(ac.subVectors(d.p, a.p));
    if (n.dot(toward) < 0) quad(d, c, b, a, slot);
    else quad(a, b, c, d, slot);
  };
  // Two rings of corners joined like a zip, each [{ a, p, uv }] closed (last at a + TAU).
  // `lower` comes first along the profile, so the band faces out as a lathe's would.
  const zip = (lower, upper, slot, uv) => {
    if (uv) [lower, upper] = [lower, upper].map((r) => r.map((c) => ({ ...c, uv: uv(c.p) })));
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
  const done = (crease) => {
    const geo = new THREE.BufferGeometry();
    const all = lists.flatMap((l) => l.positions);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(all, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(lists.flatMap((l) => l.uvs), 2));
    let start = 0;
    lists.forEach((l, slot) => {
      geo.addGroup(start, l.positions.length / 3, slot);
      start += l.positions.length / 3;
    });
    // Creased while still in millimetres: it joins corners within a hundredth of a unit.
    return toCreasedNormals(geo, THREE.MathUtils.degToRad(crease)).scale(MM, MM, MM);
  };
  return { tri, quad, facing, zip, done };
}

// A ring of `n` corners at radius r (or r(k)) and height y.
function ring(n, r, y, uvOf, from = 0) {
  return Array.from({ length: n + 1 }, (_, k) => {
    const a = from + (k / n) * TAU;
    const rk = typeof r === 'function' ? r(k) : r;
    return { a, p: around(rk, y, a), uv: uvOf(rk, y, a) };
  });
}

// ---------------------------------------------------------------- the bottle

// The amber's picture: outside on the left, the inside on the right.
const OUT_UV = () => [0.25, 0.5];
const IN_UV = () => [0.75, 0.5];

// The label's picture: the printed face on top, a strip of its plain back under it.
const LABEL_W = 256;
const LABEL_H = 112;
const FACE_ROWS = 100;
const BACK_UV = [0.5, ((LABEL_H - FACE_ROWS) / 2) / LABEL_H];

// The big bottle, in millimetres; the small one is this scaled.
const BIG = { R: 22.5, H: 75 };

// `sr` scales across, `sy` up. `flap` is the peeling corner, or null.
function bottleGeometry({ sr, sy, flap }) {
  const s = soup(2);
  const R = BIG.R * sr;
  const RN = R - 1.9 * sr; // the neck
  const B = (-BIG.H / 2) * sy;
  const T = (BIG.H / 2) * sy;
  const LOW = -22 * sy; // bottom and top of the label
  const HIGH = 14 * sy;
  const RL = R + LIFT;

  // Base, foot and the plastic below the label.
  const base = [
    ring(1, 0, B + 1.2 * sy, OUT_UV),
    ring(SEGMENTS, R - 2.4 * sr, B, OUT_UV, START),
    ring(SEGMENTS, R, B + 3.4 * sy, OUT_UV, START),
    ring(SEGMENTS, R, LOW, OUT_UV, START),
  ];
  // Above the label: the shoulder, neck, lip and down the inside.
  const top = [
    ring(SEGMENTS, R, HIGH, OUT_UV, START),
    ring(SEGMENTS, R, 27 * sy, OUT_UV, START),
    ring(SEGMENTS, RN, 27 * sy + 2 * sr, OUT_UV, START),
    ring(SEGMENTS, RN, T, OUT_UV, START),
    ring(SEGMENTS, RN - 1.4 * sr, T, IN_UV, START),
    ring(SEGMENTS, RN - 1.4 * sr, B + 3 * sy, IN_UV, START),
    ring(1, 0, B + 3 * sy, IN_UV),
  ];
  // Fans have one corner; the zip wants it closed at both ends.
  for (const rings of [base, top]) {
    for (let i = 0; i < rings.length - 1; i++) s.zip(rings[i], rings[i + 1], 0, rings === top && i >= 4 ? IN_UV : OUT_UV);
  }

  // The label band, column by column. u is millimetres round the label from its start.
  const step = TAU / SEGMENTS;
  const LONG = RL * step * LABEL_COLUMNS;
  const labelUv = (u, y) => [u / LONG, 1 - ((1 - (y - LOW) / (HIGH - LOW)) * FACE_ROWS) / LABEL_H];
  const at = (r, y, j, uv) => ({ p: around(r, y, START + j * step), uv });
  const paper = (y, j) => at(RL, y, j, labelUv(j * step * RL, y));
  const edge = (r, y, j) => at(r, y, j, BACK_UV);
  const tangent = (j) => new THREE.Vector3(Math.cos(START + j * step), 0, -Math.sin(START + j * step));

  for (let j = 0; j < SEGMENTS; j++) {
    if (j >= LABEL_COLUMNS) {
      // The gap: bare plastic.
      s.quad(at(R, LOW, j, OUT_UV()), at(R, LOW, j + 1, OUT_UV()), at(R, HIGH, j + 1, OUT_UV()), at(R, HIGH, j, OUT_UV()), 0);
      continue;
    }
    const last = j === LABEL_COLUMNS - 1;
    // Its bottom edge.
    s.quad(edge(R, LOW, j), edge(R, LOW, j + 1), edge(RL, LOW, j + 1), edge(RL, LOW, j), 1);
    if (!(last && flap)) {
      s.quad(paper(LOW, j), paper(LOW, j + 1), paper(HIGH, j + 1), paper(HIGH, j), 1);
      s.quad(edge(RL, HIGH, j), edge(RL, HIGH, j + 1), edge(R, HIGH, j + 1), edge(R, HIGH, j), 1);
    }
    if (j === 0) s.facing(edge(R, LOW, 0), edge(RL, LOW, 0), edge(RL, HIGH, 0), edge(R, HIGH, 0), tangent(0).negate(), 1);
    if (!last) continue;
    const endTop = flap ? THREE.MathUtils.lerp(HIGH, LOW, flap.down) : HIGH;
    s.facing(edge(R, LOW, j + 1), edge(RL, LOW, j + 1), edge(RL, endTop, j + 1), edge(R, endTop, j + 1), tangent(j + 1), 1);
    if (!flap) continue;

    // The peeling corner. Unpeeled it is the triangle D, E, C at the top of the
    // last column; it lifts about the line D to E and curls away.
    const u0 = j * step * RL;
    const u1 = (j + 1) * step * RL;
    const D = [u0, HIGH];
    const E = [u1, endTop];
    const C = [u1, HIGH];
    // What is still stuck: A, B, E, D.
    s.tri(paper(LOW, j), paper(LOW, j + 1), paper(endTop, j + 1), 1);
    s.tri(paper(LOW, j), paper(endTop, j + 1), paper(HIGH, j), 1);
    // Bare plastic where it came away.
    s.tri(at(R, endTop, j + 1, OUT_UV()), at(R, HIGH, j + 1, OUT_UV()), at(R, HIGH, j, OUT_UV()), 0);
    // The label's torn edge along the fold.
    const toward = around(1, 0, START + (j + 0.7) * step).add(new THREE.Vector3(0, 1, 0));
    s.facing(edge(RL, HIGH, j), edge(RL, endTop, j + 1), edge(R, endTop, j + 1), edge(R, HIGH, j), toward, 1);

    // The flap: each point is found from its foot on the fold line.
    const hinge = new THREE.Vector2(E[0] - D[0], E[1] - D[1]);
    const len = hinge.length();
    hinge.divideScalar(len);
    const out2 = new THREE.Vector2(-hinge.y, hinge.x); // in the label's plane, away from the fold
    if (out2.dot(new THREE.Vector2(C[0] - D[0], C[1] - D[1])) < 0) out2.negate();
    const k = flap.curl;
    const lifted = (u, v, back) => {
      const rel = new THREE.Vector2(u - D[0], v - D[1]);
      const along = rel.dot(hinge);
      const off = rel.dot(out2);
      const fu = D[0] + hinge.x * along;
      const fv = D[1] + hinge.y * along;
      const a = START + fu / RL;
      const foot = around(RL, fv, a);
      const t3 = new THREE.Vector3(Math.cos(a) * out2.x, out2.y, -Math.sin(a) * out2.x);
      const n3 = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      const p = foot.addScaledVector(t3, Math.sin(k * off) / k).addScaledVector(n3, (1 - Math.cos(k * off)) / k);
      if (back) p.addScaledVector(n3.multiplyScalar(Math.cos(k * off)).addScaledVector(t3, -Math.sin(k * off)), -0.25);
      return { p, uv: back ? BACK_UV : labelUv(u, v) };
    };
    const LEVELS = 4;
    const level = (t) => [
      [D[0] + t * (C[0] - D[0]), D[1] + t * (C[1] - D[1])],
      [E[0] + t * (C[0] - E[0]), E[1] + t * (C[1] - E[1])],
    ];
    for (let i = 0; i < LEVELS; i++) {
      const [l0, r0] = level(i / LEVELS);
      const [l1, r1] = level((i + 1) / LEVELS);
      for (const back of [false, true]) {
        const q = [l0, r0, r1, l1].map(([u, v]) => lifted(u, v, back));
        if (back) s.quad(q[3], q[2], q[1], q[0], 1);
        else s.quad(q[0], q[1], q[2], q[3], 1);
      }
    }
  }
  return s.done(40);
}

// Two sizes, and for each: whole label, a small corner lifting, a big one curled.
const SIZES = [
  { sr: 1, sy: 1 },
  { sr: 0.84, sy: 0.8 },
];
const FLAPS = [null, { down: 0.5, curl: 0.13 }, { down: 0.68, curl: 0.2 }];
const BOTTLE_GEOS = SIZES.map((size) => FLAPS.map((flap) => bottleGeometry({ ...size, flap })));

// ---------------------------------------------------------------- the cap

const CAP = { R: 25, H: 18 };
const RIDGES = 16;

// Built with its middle at the origin, open side down (-y).
function capGeometry(sr) {
  const s = soup(1);
  const R = CAP.R * sr;
  const h = (CAP.H / 2) * sr;
  const rim = (r) => (k) => (k % 2 ? r - 0.9 * sr : r); // ridged round the edge
  const top = (p) => [0.5 + (p.x / (2 * R)) * 0.98, 0.5 - (p.z / (2 * R)) * 0.98];
  const plain = () => [0.03, 0.03];
  const rings = [
    ring(1, 0, h - 2.2 * sr, plain),
    ring(SEGMENTS, R - 2.1 * sr, h - 2.2 * sr, plain),
    ring(SEGMENTS, R - 2.1 * sr, -h, plain),
    ring(RIDGES * 2, rim(R), -h, plain),
    ring(RIDGES * 2, rim(R), h - 1.6 * sr, plain),
    ring(SEGMENTS, R - 1.3 * sr, h, plain),
    ring(1, 0, h, plain),
  ];
  for (let i = 0; i < rings.length - 1; i++) s.zip(rings[i], rings[i + 1], 0, i >= 4 ? top : plain);
  return s.done(28);
}

const CAP_GEOS = SIZES.map(({ sr }) => capGeometry(sr));

// ---------------------------------------------------------------- print

const PAPER = '#f1eee6';
const INK = '#2d2c2a';

const LABELS = [
  {
    shop: 'PINEWAY PHARMACY', where: '1420 ROUTE 9  ELM FORK  (555) 014-2290', head: '#3f5f86',
    rx: '0482615', date: '06/14/26', who: 'DALE RUSKIN', take: ['TAKE 1 TABLET BY MOUTH', 'TWICE DAILY WITH FOOD'],
    drug: 'LORAVEX 20 MG TABLET', qty: 'QTY 60   REFILLS 2   DR L MARSH',
    sticker: { fill: '#dcbc4a', ink: INK, words: ['MAY CAUSE', 'DROWSINESS'], small: 'Alcohol may add to it' },
  },
  {
    shop: 'BLUE HERON DRUG', where: '88 MILL STREET  CASS VALLEY  (555) 017-4471', head: '#4b7a5c',
    rx: '1170394', date: '11/02/26', who: 'BRENDA K. TOLLIVER', take: ['TAKE 1 CAPSULE BY MOUTH', 'EVERY 8 HOURS UNTIL GONE'],
    drug: 'OXAFLURIN 250 MG CAPSULE', qty: 'QTY 21   NO REFILLS   DR P ANAND',
    sticker: { fill: '#d68a4a', ink: INK, words: ['FINISH ALL', 'THIS MEDICINE'], small: 'unless told otherwise' },
  },
  {
    shop: 'HARLAN DRUG & GIFT', where: '3 COURTHOUSE SQ  HARLAN  (555) 012-6608', head: '#97493e',
    rx: '0937750', date: '09/27/26', who: 'WAYNE D. PRUITT', take: ['TAKE 2 TABLETS BY MOUTH', 'AT BEDTIME AS NEEDED'],
    drug: 'TEMBRIDONE 5 MG TABLET', qty: 'QTY 30   REFILLS 1   DR S VOLK',
    sticker: { fill: '#86a9c9', ink: INK, words: ['DO NOT CHEW', 'OR CRUSH'], small: 'swallow whole' },
  },
];

// Millimetres on the big bottle's label; the small one's is the same shape.
const LONG = (BIG.R + LIFT) * (TAU / SEGMENTS) * LABEL_COLUMNS;
const TALL = 36;

function labelTexture(label) {
  return canvasTexture(LABEL_W, LABEL_H, (ctx, w, h) => {
    ctx.fillStyle = '#e6e2d8'; // the back
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, w, FACE_ROWS);
    ctx.save();
    ctx.scale(w / LONG, FACE_ROWS / TALL);
    const text = (words, x, y, font, fill, max, align = 'left') => {
      ctx.font = font;
      ctx.fillStyle = fill;
      ctx.textAlign = align;
      ctx.fillText(words, x, y, max);
    };
    const bars = (x, y, lengths, gap = 1.6) => {
      ctx.fillStyle = '#8b8780';
      lengths.forEach((l, i) => ctx.fillRect(x, y + i * gap, l, 0.6));
    };
    const LEFT = 2.5;
    const MAIN = 80; // width of the main block

    // The pharmacy's band, with an Rx mark.
    ctx.fillStyle = label.head;
    ctx.fillRect(0, 0, MAIN, 7.6);
    ctx.fillStyle = PAPER;
    ctx.beginPath();
    ctx.arc(LEFT + 2.7, 3.8, 2.6, 0, TAU);
    ctx.fill();
    text('Rx', LEFT + 2.7, 5, 'bold italic 3.3px serif', label.head, 4.6, 'center');
    text(label.shop, LEFT + 7.2, 5.5, 'bold 4.5px sans-serif', PAPER, MAIN - LEFT - 9);
    text(label.where, LEFT, 10, '1.9px sans-serif', INK, MAIN - 2 * LEFT);
    ctx.fillStyle = label.head;
    ctx.fillRect(LEFT, 11, MAIN - 2 * LEFT, 0.3);

    text(`Rx# ${label.rx}`, LEFT, 14.3, 'bold 2.7px sans-serif', INK, 30);
    text(`FILLED ${label.date}`, MAIN - LEFT, 14.3, 'bold 2.3px sans-serif', INK, 30, 'right');
    text(label.who, LEFT, 18.9, 'bold 4px sans-serif', INK, MAIN - 2 * LEFT);
    text(label.take[0], LEFT, 23.1, 'bold 3.2px sans-serif', INK, MAIN - 2 * LEFT);
    text(label.take[1], LEFT, 26.7, 'bold 3.2px sans-serif', INK, MAIN - 2 * LEFT);
    ctx.fillStyle = label.head;
    ctx.fillRect(LEFT, 27.9, MAIN - 2 * LEFT, 0.3);
    text(label.drug, LEFT, 30.8, 'bold 2.5px sans-serif', INK, MAIN - 2 * LEFT);
    text(label.qty, LEFT, 33.3, '1.9px sans-serif', INK, 50);
    text('USE BEFORE 06/27', MAIN - LEFT, 33.3, 'bold 1.9px sans-serif', INK, 24, 'right');
    bars(LEFT, 34.5, [46], 1);
    bars(MAIN - LEFT - 20, 34.5, [20], 1);

    // Warning sticker at the end.
    const sx = MAIN + 2;
    const sw = LONG - sx - 2.5;
    const st = label.sticker;
    ctx.fillStyle = st.fill;
    ctx.beginPath();
    ctx.roundRect(sx, 1.6, sw, 17, 1.5);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath(); // a little warning triangle
    ctx.moveTo(sx + sw / 2, 2.8);
    ctx.lineTo(sx + sw / 2 + 2.3, 6.6);
    ctx.lineTo(sx + sw / 2 - 2.3, 6.6);
    ctx.closePath();
    ctx.fill();
    text('!', sx + sw / 2, 6.3, 'bold 2.7px sans-serif', st.fill, 3, 'center');
    text(st.words[0], sx + sw / 2, 10.2, 'bold 2.8px sans-serif', st.ink, sw - 1.5, 'center');
    text(st.words[1], sx + sw / 2, 13.4, 'bold 2.8px sans-serif', st.ink, sw - 1.5, 'center');
    text(st.small, sx + sw / 2, 16.6, 'italic 1.8px sans-serif', st.ink, sw - 1.5, 'center');

    // Bar code and the store's number under it.
    ctx.fillStyle = INK;
    for (let k = 0, x = sx + 1; x < sx + sw - 1.5; k++) {
      const bar = [0.5, 1.1, 0.4, 0.8, 0.4][k % 5];
      ctx.fillRect(x, 21, bar, 9);
      x += bar + [0.6, 0.4, 0.9][k % 3];
    }
    text(label.rx.split('').join(' '), sx + sw / 2, 33, '2px sans-serif', INK, sw, 'center');
    ctx.restore();
  });
}

const SKINS = LABELS.map((label) => kind('paper', { map: labelTexture(label), roughness: 0.7 }));

const AMBER = kind('plastic', {
  map: canvasTexture(16, 16, (ctx) => {
    ctx.fillStyle = '#bf661b';
    ctx.fillRect(0, 0, 8, 16);
    ctx.fillStyle = '#8c4513'; // looking into it
    ctx.fillRect(8, 0, 8, 16);
  }),
  roughness: 0.22,
});

const CAP_MAT = kind('plastic', {
  map: canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#ecebe5';
    ctx.fillRect(0, 0, w, h);
    const c = w / 2;
    // Moulded in: a ring, the words round it and an arrow.
    ctx.strokeStyle = '#b9bcbd';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(c, c, 57, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#9ea4a8';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    const words = 'PUSH DOWN & TURN';
    for (const from of [-Math.PI * 0.95, Math.PI * 0.05]) {
      [...words].forEach((ch, i) => {
        const a = from + i * 0.12;
        ctx.save();
        ctx.translate(c + Math.cos(a) * 46, c + Math.sin(a) * 46);
        ctx.rotate(a + Math.PI / 2);
        ctx.fillText(ch, 0, 0);
        ctx.restore();
      });
    }
    ctx.strokeStyle = '#9ea4a8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c, c, 24, -2.4, 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(0.9) * 24 + 6, c + Math.sin(0.9) * 24 - 5);
    ctx.lineTo(c + Math.cos(1.2) * 24, c + Math.sin(1.2) * 24);
    ctx.lineTo(c + Math.cos(0.9) * 24 - 7, c + Math.sin(0.9) * 24 - 3);
    ctx.fillStyle = '#9ea4a8';
    ctx.fill();
  }),
  roughness: 0.45,
});

// ---------------------------------------------------------------- a copy

const UP = new THREE.Vector3(0, 1, 0);

export default function makePillBottle() {
  const skin = pick(SKINS);
  const size = pick([0, 0, 1]);
  const flapAt = pick([2, 1, 0]);
  const { sr, sy } = SIZES[size];
  const R = BIG.R * sr;
  const T = (BIG.H / 2) * sy;

  const bottle = new THREE.Mesh(BOTTLE_GEOS[size][flapAt], [AMBER, skin]);
  // Rolled so the flap stays clear of the ground.
  bottle.rotation.y = flapAt ? rand(-0.8, 0.25) : rand(-1.2, 2.4);
  const inner = group(bottle);
  let ground = R + LIFT;

  const cap = pick(['beside', 'beside', 'on', 'gone']);
  if (cap !== 'gone') {
    const rc = CAP.R * sr;
    const hc = (CAP.H / 2) * sr;
    const lid = new THREE.Mesh(CAP_GEOS[size], CAP_MAT);
    if (cap === 'on') {
      // Pushed half on, crooked.
      const tilt = rand(0.26, 0.38);
      const toward = rand(0, TAU);
      lid.quaternion.setFromAxisAngle(new THREE.Vector3(Math.cos(toward), 0, -Math.sin(toward)), tilt);
      lid.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, rand(0, TAU)));
      const axis = UP.clone().applyQuaternion(lid.quaternion);
      const centre = new THREE.Vector3(0, T - rand(2, 4) * sy, 0).addScaledVector(axis, hc);
      lid.position.copy(centre).multiplyScalar(MM);
      // The cap is wider than the bottle: it lies tipped, on the cap and the base's edge.
      const reach = (d) => rc * Math.sqrt(1 - d.x * d.x) + hc * Math.abs(d.x);
      const low = reach(axis) - centre.x;
      const base = -(BIG.H / 2 - 3.4) * sy; // where the foot meets the side
      const tip = low > ground ? -Math.atan2(low - ground, centre.y - base) : 0;
      inner.rotation.z = tip;
      const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), tip);
      const c = centre.clone().applyQuaternion(turn);
      ground = Math.max(ground * Math.cos(tip) + base * Math.sin(tip), reach(axis.applyQuaternion(turn)) - c.x);
    } else {
      // Fell off: on the ground past the mouth, either way up.
      const faceUp = Math.random() > 0.2;
      lid.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), faceUp ? -Math.PI / 2 : Math.PI / 2);
      lid.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, rand(0, TAU)));
      lid.position.set(-ground + hc, T + rc + rand(3, 14) * sr, rand(-1, 1) * R).multiplyScalar(MM);
    }
    inner.add(lid);
    // Origin back to the middle of the pair.
    const far = cap === 'beside' ? lid.position.y / MM + rc : T;
    inner.position.set(0, (-(-T + far) / 2) * MM, -lid.position.z / 2);
  }
  return { obj: group(inner), groundY: ground * MM, lie: meta.lie };
}
