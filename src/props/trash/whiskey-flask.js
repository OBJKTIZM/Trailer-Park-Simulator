import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';
import { group } from '../common.js';

// A pint flask of cheap whiskey, empty. Built standing in millimetres (mouth at +y,
// the label on the front, +z), then laid on its back: the neck points along +x and
// the front faces up. The body is a flat oval bent round a hip, so it rests on the
// two long edges of its hollow back. Clean print only: the torn label and the
// missing cap are what was done to it; the shared weathering layer does the rest.

export const meta = {
  name: 'whiskey flask',
  ready: true,
  size: [0.165, 0.039, 0.099],
  lie: 'flat',
  notes:
    'Pint (375 mL) flask of cheap whiskey, empty, lying on its curved back. Amber-brown or clear-grey glass (opaque), paper label (OLD RATTLER or MESA GOLD), aluminium screw cap on or gone (its tamper ring left on the neck). Label whole or half torn away; a whole label always has its cap gone. Up to three meshes, three draws; one texture.',
};

const MM = 0.001;
const BODY_SEGMENTS = 14; // round the flat body, each face turning by the same angle
const NECK_SEGMENTS = 12;
const LIFT = 0.8; // how far the label stands off the glass
const BEND = 0.55; // keeps the neck on the middle of the bent section

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

// ---------------------------------------------------------------- the shape

// A section across the body: a superellipse a wide, b deep, squareness n, its
// middle pushed forward by c and its edges back, so the back is hollow.
const lerp = THREE.MathUtils.lerp;
const KEYS = [
  // y, a, b, n, c
  [4, 46.5, 15.8, 2.9, 10.5],
  [14, 48.5, 16.6, 3, 11.5],
  [60, 49.5, 16.9, 3, 12],
  [100, 50, 16.9, 3, 12],
  [112, 47.5, 16.5, 2.9, 10.8],
  [123, 39, 15.3, 2.6, 7.4],
  [131, 27.5, 13.7, 2.3, 3.4],
  [136.5, 17, 12.3, 2.05, 0.8],
];
function section(y) {
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1][0] < y) i++;
  const [y0, ...p] = KEYS[i];
  const [y1, ...q] = KEYS[i + 1];
  const t = THREE.MathUtils.clamp((y - y0) / (y1 - y0), 0, 1);
  const [a, b, n, c] = p.map((v, k) => lerp(v, q[k], t));
  return { a, b, n, c };
}

// The point of a section whose outward normal is at bearing th (0 is +z, the front,
// going toward +x). Spacing the points by their normals keeps every face's turn equal.
function sectionPoint({ a, b, n, c }, th, shrink = 0) {
  a -= shrink;
  b -= shrink;
  const sx = Math.sin(th);
  const cz = Math.cos(th);
  const m = n / (n - 1);
  const lam = (Math.abs(a * sx) ** m + Math.abs(b * cz) ** m) ** (-1 / m);
  const x = Math.sign(sx) * (lam * Math.abs(sx) * a ** n) ** (1 / (n - 1));
  const z = Math.sign(cz) * (lam * Math.abs(cz) * b ** n) ** (1 / (n - 1));
  const s = x / (a + shrink);
  return [x, z + c * (1 - s * s - BEND)];
}

// The front face over the label, and its outward normal in the x-z plane.
function front(x, y) {
  const { a, b, n, c } = section(y);
  const z = (xx) => b * Math.max(0, 1 - Math.abs(xx / a) ** n) ** (1 / n) + c * (1 - (xx / a) ** 2 - BEND);
  const d = (z(x + 0.1) - z(x - 0.1)) / 0.2;
  const len = Math.hypot(d, 1);
  return { z: z(x), nx: -d / len, nz: 1 / len };
}

// Triangle soup in millimetres, standing, laid down when done.
function soup() {
  const positions = [];
  const uvs = [];
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const tri = (a, b, c) => {
    if (ab.subVectors(b.p, a.p).cross(ac.subVectors(c.p, a.p)).lengthSq() < 1e-6) return; // no slivers
    for (const { p, uv } of [a, b, c]) {
      positions.push(p.y, p.z, p.x); // laid on its back: up the flask is +x, its front +y
      uvs.push(...uv);
    }
  };
  const quad = (a, b, c, d) => {
    tri(a, b, c);
    tri(a, c, d);
  };
  const facing = (a, b, c, d, toward) => {
    const n = ab.subVectors(b.p, a.p).cross(ac.subVectors(d.p, a.p));
    if (n.dot(toward) < 0) quad(d, c, b, a);
    else quad(a, b, c, d);
  };
  // Two closed rings of corners { a, p, uv } joined like a zip, `lower` first along the profile.
  const zip = (lower, upper) => {
    let i = 0;
    let j = 0;
    while (i < lower.length - 1 || j < upper.length - 1) {
      if (j >= upper.length - 1 || (i < lower.length - 1 && lower[i + 1].a <= upper[j + 1].a)) {
        tri(lower[i], lower[i + 1], upper[j]);
        i++;
      } else {
        tri(lower[i], upper[j + 1], upper[j]);
        j++;
      }
    }
  };
  // Creased while still in millimetres: it joins corners within a hundredth of a unit.
  const done = (crease) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return toCreasedNormals(geo, THREE.MathUtils.degToRad(crease)).scale(MM, MM, MM);
  };
  return { tri, quad, facing, zip, done };
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// A ring of the body at height y, or a round ring of radius r.
function bodyRing(y, uv, shrink = 0) {
  const sec = section(y);
  return Array.from({ length: BODY_SEGMENTS + 1 }, (_, k) => {
    const a = (k / BODY_SEGMENTS) * TAU;
    const [x, z] = sectionPoint(sec, a, shrink);
    return { a, p: V(x, y, z), uv };
  });
}
function roundRing(n, r, y, uv) {
  return Array.from({ length: n + 1 }, (_, k) => {
    const a = (k / n) * TAU;
    return { a, p: V(Math.sin(a) * r, y, Math.cos(a) * r), uv };
  });
}
const centre = (y, z, uv) => [{ a: 0, p: V(0, y, z), uv }, { a: TAU, p: V(0, y, z), uv }];

// ---------------------------------------------------------------- the print

// One canvas for the piece: the two labels side by side across the top, and under
// them plain patches for the glass (tinted by its material), the dark inside of
// the neck, and the paper's edge (under both labels, so either one's clone finds it).
const W = 256;
const H = 256;
const LABEL_PX = 168; // rows of the labels
const GLASS_UV = [20 / W, 1 - 216 / H];
const DARK_UV = [88 / W, 1 - 216 / H];
const EDGE_UV = [52 / W, 1 - 216 / H]; // and 52 + 128 for the second label

// The label in millimetres on the flask: x across, y up.
const L_X = 36;
const L_LOW = 24;
const L_HIGH = 104; // the top of the arch
const labelTop = (x) => 98 + 6 * (1 - (x / L_X) ** 2);
const labelUv = (x, y) => [((x + L_X) / (2 * L_X)) * 0.5, 1 - ((L_HIGH - y) * (LABEL_PX / (L_HIGH - L_LOW))) / H];

const CREAM = '#e8dfc6';
const PAPER_EDGE = '#efeadf'; // the paper itself, under the print

function arch(ctx, inset) {
  // The label's outline in label millimetres (0..72 across, 0..80 down), inset.
  ctx.beginPath();
  ctx.moveTo(inset, 80 - inset);
  for (let k = 0; k <= 24; k++) {
    const x = -L_X + inset + ((2 * L_X - 2 * inset) * k) / 24;
    ctx.lineTo(x + L_X, L_HIGH - labelTop(x) + inset);
  }
  ctx.lineTo(2 * L_X - inset, 80 - inset);
  ctx.closePath();
}

function text(ctx, words, x, y, font, fill, max) {
  ctx.font = font;
  ctx.fillStyle = fill;
  ctx.textAlign = 'center';
  ctx.fillText(words, x, y, max);
}

function rattler(ctx) {
  const RED = '#8d2f24';
  const INK = '#3b2a20';
  ctx.fillStyle = CREAM;
  arch(ctx, 0);
  ctx.fill();
  ctx.strokeStyle = RED;
  ctx.lineWidth = 1.4;
  arch(ctx, 2.2);
  ctx.stroke();
  ctx.lineWidth = 0.5;
  arch(ctx, 3.8);
  ctx.stroke();
  text(ctx, 'OLD', 36, 13.5, 'bold 6px serif', INK, 30);
  text(ctx, 'RATTLER', 36, 24, 'bold 11.5px serif', RED, 62);
  // The picture: a rattlesnake coiled to strike, on a mustard disc.
  ctx.fillStyle = '#c99a48';
  ctx.beginPath();
  ctx.arc(36, 42, 14, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.6;
  ctx.stroke();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#6e6a3c';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.ellipse(36, 48, 9.5, 4, 0, 0.2, TAU - 0.4); // the coil
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(35, 45.5, 6.5, 2.8, 0, Math.PI * 0.9, TAU * 1.05);
  ctx.stroke();
  ctx.beginPath(); // the neck rising in an S
  ctx.moveTo(41, 45);
  ctx.bezierCurveTo(44, 40, 34, 38, 37, 33);
  ctx.stroke();
  ctx.fillStyle = '#6e6a3c';
  ctx.beginPath(); // the head
  ctx.ellipse(39.5, 32, 3.4, 2.2, -0.3, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#a0294a';
  ctx.lineWidth = 0.5;
  ctx.beginPath(); // the tongue
  ctx.moveTo(42.5, 31);
  ctx.lineTo(45, 30);
  ctx.lineTo(46, 28.8);
  ctx.moveTo(45, 30);
  ctx.lineTo(46.3, 30.6);
  ctx.stroke();
  ctx.fillStyle = '#d9c38a'; // the rattle
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    ctx.ellipse(25.5 - k * 1.6, 47.8 - k * 1.2, 1.1, 0.8, 0.6, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#3f3a22'; // the diamonds down its back
  for (let k = 0; k < 9; k++) {
    const a = 0.5 + k * 0.62;
    ctx.save();
    ctx.translate(36 + Math.cos(a) * 9.5, 48 + Math.sin(a) * 4);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillRect(-0.7, -0.7, 1.4, 1.4);
    ctx.restore();
  }
  ctx.fillStyle = '#20180f';
  ctx.beginPath();
  ctx.arc(40.6, 31.4, 0.45, 0, TAU);
  ctx.fill();
  ctx.lineCap = 'butt';
  text(ctx, 'BLENDED WHISKEY', 36, 62, 'bold 4.6px serif', INK, 56);
  text(ctx, 'bottled at the old stand', 36, 66.5, 'italic 3.2px serif', INK, 50);
  // The foot band.
  ctx.fillStyle = RED;
  ctx.fillRect(4, 69, 64, 7.5);
  text(ctx, '40% ALC/VOL', 21, 74.6, 'bold 4px sans-serif', CREAM, 28);
  text(ctx, '375 mL', 54, 74.6, 'bold 4px sans-serif', CREAM, 24);
}

function mesa(ctx) {
  const GOLD = '#dcb45a';
  const BROWN = '#4c2e1c';
  const RUST = '#a4532e';
  ctx.fillStyle = GOLD;
  arch(ctx, 0);
  ctx.fill();
  ctx.strokeStyle = BROWN;
  ctx.lineWidth = 1;
  arch(ctx, 2);
  ctx.stroke();
  text(ctx, 'MESA', 36, 17, 'bold 12px serif', BROWN, 56);
  text(ctx, 'GOLD', 36, 28, 'bold 10px serif', RUST, 50);
  // The picture: a mesa against a low sun, in flat bands of colour.
  ctx.save();
  ctx.beginPath();
  ctx.rect(9, 31, 54, 25);
  ctx.clip();
  ctx.fillStyle = '#e39a52';
  ctx.fillRect(9, 31, 54, 25);
  ctx.fillStyle = '#eec16e';
  ctx.fillRect(9, 31, 54, 6);
  ctx.fillStyle = '#f2dc96';
  ctx.beginPath();
  ctx.arc(48, 43, 6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = RUST;
  ctx.beginPath();
  ctx.moveTo(9, 56);
  ctx.lineTo(9, 47);
  ctx.lineTo(15, 45);
  ctx.lineTo(18, 39);
  ctx.lineTo(37, 39);
  ctx.lineTo(39, 43);
  ctx.lineTo(43, 44);
  ctx.lineTo(47, 50);
  ctx.lineTo(63, 51);
  ctx.lineTo(63, 56);
  ctx.fill();
  ctx.fillStyle = '#7d3d22'; // the strata
  ctx.fillRect(18, 41.5, 19, 0.8);
  ctx.fillRect(15.5, 45.2, 25, 0.8);
  ctx.fillStyle = '#5f6b3a'; // a saguaro
  ctx.fillRect(53, 45, 1.6, 8);
  ctx.fillRect(51, 47, 1.2, 3);
  ctx.fillRect(51, 47, 2.4, 1);
  ctx.fillRect(55.4, 46, 1.2, 3);
  ctx.fillRect(54.4, 48.4, 2.2, 1);
  ctx.restore();
  ctx.strokeStyle = BROWN;
  ctx.lineWidth = 0.6;
  ctx.strokeRect(9, 31, 54, 25);
  text(ctx, 'Fine Blended Whiskey', 36, 62.5, 'italic bold 4.6px serif', BROWN, 58);
  text(ctx, '40% ALC/VOL', 36, 68.5, 'bold 4.4px sans-serif', BROWN, 50);
  text(ctx, '375 mL', 36, 74.5, 'bold 4.4px sans-serif', BROWN, 40);
}

const PRINT = canvasTexture(W, H, (ctx, w, h) => {
  ctx.fillStyle = PAPER_EDGE;
  ctx.fillRect(0, 0, w, h);
  [rattler, mesa].forEach((draw, i) => {
    ctx.save();
    ctx.translate(i * 128, 0);
    ctx.scale(128 / (2 * L_X), LABEL_PX / (L_HIGH - L_LOW)); // label millimetres from here
    draw(ctx);
    ctx.restore();
  });
  ctx.fillStyle = '#f2f2f0'; // the glass, tinted by its material
  ctx.fillRect(0, 184, 40, 64);
  ctx.fillStyle = '#2a2826'; // looking down the neck
  ctx.fillRect(68, 184, 40, 64);
});

const GLASSES = [
  kind('glass', { map: PRINT, color: '#8e9a95', roughness: 0.05, metalness: 0.25 }), // clear, greyed
  kind('glass', { map: PRINT, color: '#5c3819', roughness: 0.08, metalness: 0.15 }), // amber-brown
];
const LABELS = [0, 1].map((i) => {
  const map = PRINT.clone();
  map.offset.set(i * 0.5, 0);
  return kind('paper', { map, roughness: 0.78 });
});
const CAPS = [
  kind('aluminium', { color: '#bdbcb6', roughness: 0.32, metalness: 0.7 }), // silver
  kind('aluminium', { color: '#b8954c', roughness: 0.32, metalness: 0.7 }), // gold
];

// ---------------------------------------------------------------- the glass

const NECK = 141;
const LIP = 162;

function glassGeometry() {
  const s = soup();
  const G = GLASS_UV;
  const D = DARK_UV;
  const rings = [
    centre(1.4, section(1.4).c * (1 - BEND), G), // the base, pushed up a little
    bodyRing(0, G, 3.4),
    bodyRing(4, G),
    ...[14, 100, 112, 123, 131, 136.5].map((y) => bodyRing(y, G)),
    roundRing(NECK_SEGMENTS, 12.2, NECK, G),
    roundRing(NECK_SEGMENTS, 12.2, 151.5, G), // a turn of thread
    roundRing(NECK_SEGMENTS, 13, 152.6, G),
    roundRing(NECK_SEGMENTS, 12.2, 153.8, G),
    roundRing(NECK_SEGMENTS, 12.2, 160.4, G),
    roundRing(NECK_SEGMENTS, 11.2, LIP, G),
    roundRing(NECK_SEGMENTS, 9, LIP, G),
    roundRing(NECK_SEGMENTS, 9, LIP, D), // the same ring, dark: no smear over the lip
    roundRing(NECK_SEGMENTS, 9, 146, D),
    centre(146, 0, D),
  ];
  for (let i = 0; i < rings.length - 1; i++) s.zip(rings[i], rings[i + 1]);
  return s.done(42);
}

const GLASS_GEO = glassGeometry();

// ---------------------------------------------------------------- the label

// Columns across the label; a torn one says, for each, from how far up to how far
// up it is still there (0 the foot, 1 the top). The brand stays: tears take the
// lower half from one side or the other, up through the picture.
const COLUMNS = Array.from({ length: 10 }, (_, i) => -L_X + (i * 2 * L_X) / 9);
const TEARS = [
  null,
  { lo: [0, 0, 0.03, 0.16, 0.12, 0.38, 0.33, 0.58, 0.52, 0.7], hi: Array(10).fill(1) }, // the lower right
  { lo: [0.72, 0.6, 0.66, 0.4, 0.46, 0.2, 0.24, 0.04, 0, 0], hi: Array(10).fill(1) }, // the lower left
];

function labelGeometry(tear) {
  const s = soup();
  const ROWS = 2;
  const torn = (i) => tear && tear.lo[i] > 0;
  const y = (i, r) => {
    const full = labelTop(COLUMNS[i]);
    const lo = tear ? lerp(L_LOW, full, tear.lo[i]) : L_LOW;
    const hi = tear ? lerp(L_LOW, full, tear.hi[i]) : full;
    return lerp(lo, hi, r / ROWS);
  };
  // Along a tear, a strip of the paper's bare white where the printed skin split off.
  const FRINGE = 1.8;
  const fringe = (i, top) => {
    const yy = y(i, 0) + (top && torn(i) ? FRINGE : 0);
    return at(COLUMNS[i], yy, LIFT, top ? labelUv(COLUMNS[i], yy) : EDGE_UV);
  };
  const fringeTop = (i) => {
    const yy = y(i, 0) + (torn(i) ? FRINGE : 0);
    return at(COLUMNS[i], yy, LIFT, EDGE_UV);
  };
  const at = (x, yy, lift, uv) => {
    const f = front(x, yy);
    return { p: V(x + f.nx * lift, yy, f.z + f.nz * lift), uv };
  };
  const paper = (i, r) => at(COLUMNS[i], y(i, r), LIFT, labelUv(COLUMNS[i], y(i, r)));
  const edge = (i, r, lift) => at(COLUMNS[i], y(i, r), lift, EDGE_UV);
  // An edge strip from the paper down to the glass, between two corners of its outline.
  const strip = (i, r, j, q, away) => s.facing(edge(i, r, LIFT), edge(j, q, LIFT), edge(j, q, 0.05), edge(i, r, 0.05), away);
  for (let i = 0; i < COLUMNS.length - 1; i++) {
    if (tear) {
      s.quad(fringe(i, false), fringe(i + 1, false), fringeTop(i + 1), fringeTop(i));
      s.quad(fringe(i, true), fringe(i + 1, true), paper(i + 1, 1), paper(i, 1));
    } else s.quad(paper(i, 0), paper(i + 1, 0), paper(i + 1, 1), paper(i, 1));
    for (let r = 1; r < ROWS; r++) s.quad(paper(i, r), paper(i + 1, r), paper(i + 1, r + 1), paper(i, r + 1));
    const dx = COLUMNS[i + 1] - COLUMNS[i];
    strip(i, 0, i + 1, 0, V(y(i + 1, 0) - y(i, 0), -dx, 0)); // the foot, or the tear
    strip(i, ROWS, i + 1, ROWS, V(-(y(i + 1, ROWS) - y(i, ROWS)), dx, 0)); // the top
  }
  // The two ends.
  for (const [i, out] of [[0, -1], [COLUMNS.length - 1, 1]]) {
    for (let r = 0; r < ROWS; r++) strip(i, r, i, r + 1, V(out, 0, 0));
  }
  return s.done(50);
}

const LABEL_GEOS = TEARS.map(labelGeometry);

// ---------------------------------------------------------------- the cap

const CAP_SEGMENTS = 12;

function capGeometry() {
  const s = soup();
  const ring = (r, y) => roundRing(CAP_SEGMENTS, r, y, [0, 0]);
  const rings = [
    ring(12.4, 144.6),
    ring(14.5, 144.6),
    ring(14.5, 148.8), // the tamper band, and the line of nicks above it
    ring(13.9, 149.5),
    ring(14.5, 150.2),
    ring(14.5, 166.6),
    ring(13.4, 168.2),
    centre(168.5, 0, [0, 0]),
  ];
  for (let i = 0; i < rings.length - 1; i++) s.zip(rings[i], rings[i + 1]);
  return s.done(40);
}

// Left on the neck when the cap was screwed off: the tamper band, torn from it.
function bandGeometry() {
  const s = soup();
  const ring = (r, y) => roundRing(NECK_SEGMENTS, r, y, [0, 0]);
  const rings = [ring(12.3, 143.4), ring(13.4, 143.4), ring(13.4, 146.8), ring(12.3, 147.2), ring(12.3, 143.4)];
  for (let i = 0; i < rings.length - 1; i++) s.zip(rings[i], rings[i + 1]);
  return s.done(40);
}

const CAP_GEO = capGeometry();
const BAND_GEO = bandGeometry();

// ---------------------------------------------------------------- a copy

// Where the middle is, and how high it sits, with the cap on and with it gone.
const FRAMES = [CAP_GEO, BAND_GEO].map((geo) => {
  const box = new THREE.Box3();
  for (const g of [GLASS_GEO, ...LABEL_GEOS, geo]) {
    g.computeBoundingBox();
    box.union(g.boundingBox);
  }
  return { middle: box.getCenter(new THREE.Vector3()), groundY: (box.max.y - box.min.y) / 2 };
});

// A whole label always comes with the cap gone: every one has been opened and thrown.
const STATES = [
  { tear: 2, cap: false },
  { tear: 1, cap: false },
  { tear: 2, cap: true },
  { tear: 0, cap: false },
  { tear: 1, cap: true },
];

export default function makeWhiskeyFlask() {
  const glass = pick(GLASSES);
  const brand = pick([0, 1]);
  const state = pick(STATES);
  const meshes = [new THREE.Mesh(GLASS_GEO, glass), new THREE.Mesh(LABEL_GEOS[state.tear], LABELS[brand])];
  meshes.push(new THREE.Mesh(state.cap ? CAP_GEO : BAND_GEO, CAPS[brand]));
  const inner = group(...meshes);
  const { middle, groundY } = FRAMES[state.cap ? 0 : 1];
  inner.position.copy(middle).negate();
  return { obj: group(inner), groundY, lie: meta.lie };
}
