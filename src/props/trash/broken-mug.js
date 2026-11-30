import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, rand, TAU } from '../../util.js';

export const meta = {
  name: 'broken mug',
  ready: true,
  size: [0.095, 0.082, 0.082],
  lie: 'side',
  notes: 'China mug, handle snapped to two stubs, a chunk out of the rim. Clean glaze: needs weathering on top. One mesh, two draws (glaze, bare clay).',
};

// Metres, standing up. The handle was at angle 0 (+x), which is up once the mug
// is laid on its side; the print is a quarter turn to each side of it.
const R = 0.041; // outside of the wall
const RI = 0.036; // inside
const HALF = 0.0475; // half the height
const FLOOR = -0.0395; // inside bottom
const BEVEL = 0.0055; // how far the break slopes down to the outside, so the clay shows
const STEP = 0.3; // widest angle between columns round the unbroken part

// The bites out of the rim, as [angle from the middle of the break, depth].
const BREAKS = [
  [[-0.62, 0], [-0.5, 0.013], [-0.34, 0.015], [-0.19, 0.027], [-0.03, 0.037], [0.1, 0.024], [0.28, 0.027], [0.45, 0.01], [0.6, 0]],
  [[-0.72, 0], [-0.55, 0.02], [-0.4, 0.029], [-0.2, 0.024], [0, 0.029], [0.2, 0.017], [0.36, 0.02], [0.5, 0.006], [0.6, 0]],
  [[-0.55, 0], [-0.44, 0.008], [-0.26, 0.02], [-0.1, 0.026], [0.05, 0.042], [0.2, 0.031], [0.33, 0.015], [0.55, 0.012], [0.64, 0]],
];

// ---------------------------------------------------------------- shape

// Where a point of the printed wall falls on the texture, whose pixels are
// millimetres: the wall is rows 5 to 100 of 128.
const TEX_W = 256;
const TEX_H = 128;
const row = (y) => 52.5 - y * 1000;
const wallUv = (theta, y) => [theta / TAU, 1 - row(y) / TEX_H];
// Plain patches under the print: the inside glaze, and the outside's own colour.
const INSIDE_UV = [0.25, 1 - 118 / TEX_H];
const BODY_UV = [0.75, 1 - 118 / TEX_H];

const at = (theta, r, y) => new THREE.Vector3(Math.cos(theta) * r, y, -Math.sin(theta) * r);

// One cut down through the mug at `theta`: from the middle of the base, out and
// up the wall, over the rim and down inside. `depth` is how much has broken off.
function column(theta, depth) {
  const top = HALF - depth;
  let rim;
  if (depth === 0) {
    rim = [[R, top - 0.0017], [R - 0.0013, top], [RI + 0.0013, top], [RI, top - 0.0017]];
  } else {
    // The break: from the outside edge up to the inside one, a little uneven.
    const edge = (t, lump) => [R + (RI - R) * t, top - BEVEL * (1 - t) + lump];
    rim = [edge(0, 0), edge(0.36, 0.0009), edge(0.7, -0.0004), edge(1, 0)];
  }
  const low = FLOOR + 0.004;
  return [
    [0, -0.0445], [0.029, -0.0445], [0.031, -HALF], [0.036, -HALF], // foot ring
    [0.039, -0.045], [R, -0.039],
    ...rim,
    [RI, (low + rim[3][1]) / 2], [RI, low], [RI - 0.004, FLOOR], [0, FLOOR],
  ].map(([r, y]) => ({ p: at(theta, r, y), theta, y, depth }));
}

// Triangles, sorted into glaze (0) and bare clay (1).
function soup() {
  const groups = [{ pos: [], uv: [] }, { pos: [], uv: [] }];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const tri = (group, corners) => {
    const [p, q, r] = corners.map((c) => c.p);
    // Columns meet in the middle of the base and floor: skip the empty halves.
    if (a.subVectors(q, p).cross(b.subVectors(r, p)).lengthSq() < 1e-16) return;
    for (const c of corners) {
      groups[group].pos.push(c.p.x, c.p.y, c.p.z);
      groups[group].uv.push(...c.uv);
    }
  };
  const quad = (group, a0, a1, a2, a3) => {
    tri(group, [a0, a1, a2]);
    tri(group, [a0, a2, a3]);
  };
  return { groups, tri, quad };
}

function buildBody(s, side, bite) {
  const middle = side * 1.45;
  const cuts = bite.map(([off, depth]) => [middle + off, depth]);
  const from = cuts[cuts.length - 1][0];
  const left = cuts[0][0] + TAU - from;
  const n = Math.ceil(left / STEP);
  for (let i = 1; i < n; i++) cuts.push([from + (left * i) / n, 0]);
  cuts.push([cuts[0][0] + TAU, 0]);

  const columns = cuts.map(([theta, depth]) => column(theta, depth));
  for (let i = 0; i < columns.length - 1; i++) {
    const left = columns[i];
    const right = columns[i + 1];
    const broken = left[7].depth > 0 || right[7].depth > 0;
    for (let j = 0; j < left.length - 1; j++) {
      const corners = [left[j], right[j], right[j + 1], left[j + 1]];
      const foot = j === 1 || j === 2;
      const fracture = broken && j >= 6 && j <= 8;
      const printed = j >= 3 && j <= 6;
      const inside = j >= 7;
      const withUv = corners.map((c) => ({ p: c.p, uv: printed ? wallUv(c.theta, c.y) : inside ? INSIDE_UV : BODY_UV }));
      s.quad(foot || fracture ? 1 : 0, ...withUv);
    }
  }
}

// What is left of one end of the handle: rooted in the wall, sticking out
// along +x and snapped off at a slant, the clay showing.
function buildStub(s, y, length, droop, jag) {
  const SIDES = 8;
  const ring = (x, yc, tall, wide, ragged = false) =>
    Array.from({ length: SIDES }, (_, k) => {
      const a = (k / SIDES) * TAU;
      const out = ragged ? jag[k] : 0;
      return { p: new THREE.Vector3(x + out, yc + Math.cos(a) * tall, Math.sin(a) * wide), uv: BODY_UV };
    });
  // A flat strap, flaring where it joins the wall and already curving round.
  const root = ring(R - 0.002, y, 0.0078, 0.0095);
  const neck = ring(R + 0.0045, y + droop * 0.25, 0.0048, 0.0072);
  const end = ring(R + length, y + droop, 0.0043, 0.007, true);
  for (let k = 0; k < SIDES; k++) {
    const l = (k + 1) % SIDES;
    s.quad(0, root[k], root[l], neck[l], neck[k]);
    s.quad(0, neck[k], neck[l], end[l], end[k]);
  }
  const heart = { p: new THREE.Vector3(R + length + jag[SIDES], y + droop, 0.0008), uv: BODY_UV };
  for (let k = 0; k < SIDES; k++) s.tri(1, [heart, end[k], end[(k + 1) % SIDES]]);
}

const mm = (list) => list.map((v) => v / 1000);

// One prepared shape: which side of the handle the rim broke on, which bite, and
// how the two stubs snapped.
function mugGeometry({ side, bite, upper, lower }) {
  const s = soup();
  buildBody(s, side, BREAKS[bite]);
  buildStub(s, 0.023, upper[0] / 1000, -0.004, mm(upper[1]));
  buildStub(s, -0.025, lower[0] / 1000, 0.003, mm(lower[1]));

  const [glaze, clay] = s.groups;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([...glaze.pos, ...clay.pos], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([...glaze.uv, ...clay.uv], 2));
  geo.addGroup(0, glaze.pos.length / 3, 0);
  geo.addGroup(glaze.pos.length / 3, clay.pos.length / 3, 1);
  // toCreasedNormals joins corners about a centimetre apart as one, so work big.
  geo.scale(1000, 1000, 1000);
  return toCreasedNormals(geo, 0.9).scale(0.001, 0.001, 0.001);
}

const SHAPES = [
  { side: 1, bite: 0, upper: [13, [1.5, 0.5, -1, -2.5, -1.5, 0, 2, 0.5, -1]], lower: [9.5, [-1, 1, 2, 0, -1.5, -1, 0.5, -2, 1]] },
  { side: -1, bite: 1, upper: [10, [-1.5, 0, 2, 1, -1, -2, 0, 1.5, 0.5]], lower: [11, [2, 0.5, -1.5, -2, 0, 1, -0.5, 1.5, -1]] },
  { side: 1, bite: 2, upper: [11.5, [0, 2, 0.5, -1.5, -2, 0.5, 1.5, -0.5, 1]], lower: [8.5, [1.5, -1, 0, 1, 2, -1.5, -1, 0, -1]] },
  { side: -1, bite: 0, upper: [12, [-2, -0.5, 1, 2, 0, -1.5, 0, 1, -1.5]], lower: [8, [0, 1.5, -1, 0.5, -1, 1, 2, -0.5, 0.5]] },
].map((shape) => ({ side: shape.side, geo: mugGeometry(shape) }));

// ---------------------------------------------------------------- the glaze

const kind = (options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = 'ceramic';
  return material;
};

const CLAY = kind({ color: '#c1a782', roughness: 0.93 });

const band = (ctx, y, tall, colour) => {
  ctx.fillStyle = colour;
  ctx.fillRect(0, y, TEX_W, tall);
};

const words = (ctx, text, x, y, size, colour, face = 'sans-serif') => {
  ctx.font = `bold ${size}px ${face}`;
  ctx.fillStyle = colour;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y, 92);
};

const dot = (ctx, x, y, r, colour) => {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
};

const SIDES = [64, 192]; // the two printed faces

// Colour outside and inside, and what is printed on it. Rows run from the rim
// (5) down to the foot (100); the break takes the top of one face down to 40.
const DESIGNS = [
  {
    body: '#d9d0b8',
    inside: '#dcd5c1',
    print(ctx) {
      // Banded kitchen ware.
      const blue = '#44618b';
      band(ctx, 9, 3, blue);
      for (const [y, tall] of [[26, 11], [45, 11], [64, 11]]) band(ctx, y, tall, blue);
      band(ctx, 83, 3, blue);
      band(ctx, 90, 3, blue);
    },
  },
  {
    body: '#3d6b69',
    inside: '#d8d1bd',
    print(ctx) {
      const cream = '#e2d9c0';
      band(ctx, 9, 4, cream);
      band(ctx, 88, 3, cream);
      for (const x of SIDES) {
        // A little cup, steaming.
        ctx.fillStyle = cream;
        ctx.fillRect(x - 11, 33, 20, 6);
        ctx.beginPath();
        ctx.ellipse(x - 1, 39, 10, 7, 0, 0, Math.PI);
        ctx.fill();
        ctx.strokeStyle = cream;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x + 10, 37, 4, -Math.PI / 2, Math.PI / 2);
        ctx.stroke();
        for (const dx of [-6, 1]) {
          ctx.beginPath();
          ctx.moveTo(x + dx, 30);
          ctx.bezierCurveTo(x + dx + 5, 26, x + dx - 4, 23, x + dx + 1, 18);
          ctx.stroke();
        }
        words(ctx, 'TEA FIRST', x, 60, 18, cream);
        words(ctx, 'questions after', x, 76, 11, cream, 'serif');
      }
      // Small dots between the faces.
      for (const x of [0, 128, 256]) for (const y of [38, 52, 66]) dot(ctx, x, y, 3, cream);
    },
  },
  {
    body: '#a34f3d',
    inside: '#ddd4be',
    print(ctx) {
      const cream = '#e4dac2';
      band(ctx, 5, 6, cream);
      // Polka dots, every other row set over by half.
      [24, 44, 64, 84].forEach((y, j) => {
        for (let i = 0; i < 10; i++) dot(ctx, ((i + (j % 2) / 2) * TEX_W) / 10, y, 6.5, cream);
      });
      dot(ctx, TEX_W, 24, 6.5, cream); // the other halves of the dots on the seam
      dot(ctx, TEX_W, 64, 6.5, cream);
    },
  },
  {
    body: '#dbd7ca',
    inside: '#dbd7ca',
    print(ctx) {
      const green = '#4d6a48';
      const ink = '#2f3436';
      band(ctx, 7, 4, green);
      band(ctx, 14, 1.5, green);
      band(ctx, 91, 4, green);
      for (const x of SIDES) {
        words(ctx, "WORLD'S", x, 36, 14, ink, 'serif');
        words(ctx, 'OKAYEST', x, 54, 19, '#a8473a');
        words(ctx, 'GARDENER', x, 71, 14, ink, 'serif');
        // A sprig under it.
        ctx.strokeStyle = green;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x - 20, 84);
        ctx.quadraticCurveTo(x, 80, x + 20, 84);
        ctx.stroke();
        ctx.fillStyle = green;
        for (const [dx, dy, tilt] of [[-12, 79, -0.6], [-3, 86, 0.6], [6, 78, -0.6], [13, 86, 0.6]]) {
          ctx.beginPath();
          ctx.ellipse(x + dx, dy, 5, 2.4, tilt, 0, TAU);
          ctx.fill();
        }
      }
    },
  },
  {
    body: '#c49a3d',
    inside: '#e0d8c2',
    print(ctx) {
      const ink = '#3a332c';
      band(ctx, 10, 3, ink);
      band(ctx, 90, 8, ink);
      for (const x of SIDES) {
        // An alarm clock at five to.
        dot(ctx, x - 9, 22, 5, ink);
        dot(ctx, x + 9, 22, 5, ink);
        dot(ctx, x, 33, 13, ink);
        dot(ctx, x, 33, 10, '#e6dcc0');
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 4, 26);
        ctx.lineTo(x, 33);
        ctx.lineTo(x + 6, 36);
        ctx.stroke();
        words(ctx, 'FIVE MORE', x, 59, 15, ink);
        words(ctx, 'MINUTES', x, 76, 18, ink);
      }
    },
  },
];

const GLAZES = DESIGNS.map(({ body, inside, print }) => {
  const map = canvasTexture(TEX_W, TEX_H, (ctx, w, h) => {
    ctx.fillStyle = body;
    ctx.fillRect(0, 0, w, h);
    print(ctx);
    ctx.fillStyle = inside;
    ctx.fillRect(0, 108, w / 2, h - 108);
    ctx.fillStyle = body;
    ctx.fillRect(w / 2, 108, w / 2, h - 108);
  });
  map.wrapS = THREE.RepeatWrapping; // the print wraps right round
  return kind({ map, roughness: 0.2 });
});

export default function makeBrokenMug() {
  const { geo, side } = pick(SHAPES);
  const mug = new THREE.Mesh(geo, [pick(GLAZES), CLAY]);
  // Rolled so the stubs and the break both show from above.
  mug.rotation.y = -side * 0.68 + rand(-0.15, 0.15);
  return { obj: new THREE.Group().add(mug), groundY: R, lie: meta.lie };
}
