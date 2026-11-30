import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, smoothstep, TAU } from '../../util.js';
import { group } from '../common.js';

// An enamelled iron camping plate, bent: the rim out of true, knocked in at one
// place and one edge folded up. Clean enamel and print only: the chips down to
// the black iron and the rust come from the shared weathering layer.

export const meta = {
  name: 'enamel plate',
  ready: true,
  size: [0.22, 0.03, 0.22],
  lie: 'flat',
  notes: 'Camping plate, rolled rim bent and one edge folded up. White, cream or pale blue with a coloured rim; flower, made-up campsite or just pinstripes. One mesh, one draw. Clean: needs weathering on top.',
};

// ---------------------------------------------------------------- shape

// Cross-section in millimetres, as [radius, height]: from the middle underneath,
// out and up the wall, round the rolled rim and back across the well.
const PROFILE = [
  [0, 0], [70, 0], [76.5, 2.6], [83, 9.6], [89, 16.2], [95.5, 18.5], [102.5, 18.2], // underneath
  [104.5, 15.5], [108, 15], [110, 18], [108.5, 21.1], [105, 21.9], // the roll
  [94.5, 21.3], [87.5, 18.3], [81.5, 11.7], [75.5, 5], [69, 2.2], [63, 2], [0, 2], // the face
];
const FIRST_PRINTED = 6; // bands before this one are plain underneath

// The texture is a view straight down on the flat plate, this many mm across.
const SPAN = 232;
const PLAIN_UV = [0.015, 0.015]; // a corner of it: bare body colour

const deg = THREE.MathUtils.degToRad;
const turnFrom = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// What was done to it. `p` is a point of the plate as it was pressed, in mm.
function bend(p, theta, r, { oval, twist, knock, fold }) {
  // Only the wall and rim give: the flat bottom still sits flat.
  const give = smoothstep(72, 108, r);
  const knocked = Math.max(0, 1 - (turnFrom(theta, knock.at) / knock.wide) ** 2) ** 2;
  const scale = 1 + (give * (oval.by * Math.cos(2 * (theta - oval.at)) - knock.in * knocked)) / Math.max(r, 1);
  p.x *= scale;
  p.z *= scale;
  p.y += give * (twist.by * Math.sin(2 * (theta - twist.at)) - knock.down * knocked);

  // The folded edge: everything past a straight line turns up about it.
  const cx = Math.cos(fold.at);
  const cz = Math.sin(fold.at);
  const u = p.x * cx + p.z * cz;
  const past = u - fold.from;
  if (past <= 0) return p;
  const EASE = 12; // mm over which the crease turns
  const HINGE = 8; // height it turns about
  const radius = EASE / fold.angle;
  const turned = fold.angle * Math.min(1, past / EASE);
  const beyond = Math.max(0, past - EASE);
  const tall = p.y - HINGE;
  const reach = fold.from + radius * Math.sin(turned) + beyond * Math.cos(turned) - tall * Math.sin(turned);
  p.y = HINGE + radius * (1 - Math.cos(turned)) + beyond * Math.sin(turned) + tall * Math.cos(turned);
  p.x += cx * (reach - u);
  p.z += cz * (reach - u);
  return p;
}

// Bearings of the columns round the plate: close together where the edge is
// folded, so that the crease comes out straight, and wider apart elsewhere.
function bearings(middle) {
  const NEAR = deg(48);
  const fine = 18;
  const coarse = 22;
  return [
    ...Array.from({ length: fine }, (_, i) => middle - NEAR + (2 * NEAR * i) / fine),
    ...Array.from({ length: coarse }, (_, i) => middle + NEAR + ((TAU - 2 * NEAR) * i) / coarse),
  ];
}

function plateGeometry(shape) {
  const columns = bearings(shape.fold.at);
  const positions = [];
  const uvs = [];
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const tri = (a, b, c) => {
    if (ab.subVectors(b.p, a.p).cross(ac.subVectors(c.p, a.p)).lengthSq() < 1e-6) return;
    for (const { p, uv } of [a, b, c]) {
      positions.push(p.x, p.y, p.z);
      uvs.push(...uv);
    }
  };
  const corner = (k, j, printed) => {
    const [r, y] = PROFILE[k];
    const theta = columns[j % columns.length];
    const x = r * Math.cos(theta);
    const z = r * Math.sin(theta);
    const uv = printed ? [0.5 + x / SPAN, 0.5 - z / SPAN] : PLAIN_UV;
    return { p: bend(new THREE.Vector3(x, y, z), theta, r, shape), uv };
  };
  for (let k = 0; k < PROFILE.length - 1; k++) {
    const printed = k >= FIRST_PRINTED;
    for (let j = 0; j < columns.length; j++) {
      const a = corner(k, j, printed);
      const b = corner(k, j + 1, printed);
      const c = corner(k + 1, j + 1, printed);
      const d = corner(k + 1, j, printed);
      tri(a, d, c);
      tri(a, c, b);
    }
  }
  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  raw.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  // Built in mm so that creasing does not join corners a centimetre apart. The
  // roll is smooth to look at, though its facets are sharp enough to wear.
  const geo = toCreasedNormals(raw, 1.25).scale(0.001, 0.001, 0.001);
  geo.computeBoundingBox();
  const middle = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-middle.x, -middle.y, -middle.z);
  geo.computeBoundingBox();
  return { geo, groundY: -geo.boundingBox.min.y };
}

// Bearings are from +x toward +z (the front), in degrees.
const SHAPES = [
  { oval: [3, 20], twist: [2, 7], knock: [140, 26, 8, 4], fold: [-38, 84, 52] },
  { oval: [2.5, 100], twist: [2.2, -87], knock: [20, 30, 7, 4.5], fold: [-132, 85, 55] },
  { oval: [3.5, 150], twist: [1.8, 207], knock: [-70, 24, 9, 3], fold: [162, 83, 48] },
  { oval: [3, 60], twist: [2.2, 78], knock: [-150, 28, 7, 4], fold: [33, 85, 55] },
].map(({ oval, twist, knock, fold }) =>
  plateGeometry({
    oval: { by: oval[0], at: deg(oval[1]) },
    twist: { by: twist[0], at: deg(twist[1]) },
    knock: { at: deg(knock[0]), wide: deg(knock[1]), in: knock[2], down: knock[3] },
    fold: { at: deg(fold[0]), from: fold[1], angle: deg(fold[2]) },
  }),
);

// ---------------------------------------------------------------- print

// Everything below is drawn in mm about the middle of the plate.
function disc(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function ring(ctx, r, wide, stroke) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = wide;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
}

function shapeOf(ctx, points, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.fill();
}

// A pointed oval from (x, y), `long` in the direction `turn`.
function leaf(ctx, x, y, long, turn, fill, vein) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(long * 0.5, -long * 0.42, long, 0);
  ctx.quadraticCurveTo(long * 0.5, long * 0.42, 0, 0);
  ctx.fill();
  if (vein) {
    ctx.strokeStyle = vein;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(1, 0);
    ctx.lineTo(long * 0.78, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function stalk(ctx, from, bendTo, to, stroke, wide = 1.8) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = wide;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(...from);
  ctx.quadraticCurveTo(...bendTo, ...to);
  ctx.stroke();
}

// Petals round a middle.
function bloom(ctx, x, y, r, count, fill, eye, turn = 0, round = 0.3) {
  for (let i = 0; i < count; i++) {
    const a = turn + (i / count) * TAU;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * r * 0.56, y + Math.sin(a) * r * 0.56, r * 0.48, r * round, a, 0, TAU);
    ctx.fill();
  }
  disc(ctx, x, y, r * 0.27, eye);
}

// Lettering round a circle of radius r: over the top, or under the bottom.
function arched(ctx, text, r, size, fill, under = false) {
  ctx.font = `bold ${size}px serif`;
  ctx.fillStyle = fill;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const widths = [...text].map((c) => ctx.measureText(c).width + size * 0.09);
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

function badge(ctx, ink, top, foot, scene) {
  ring(ctx, 55, 2.6, ink);
  ring(ctx, 51, 0.9, ink);
  ring(ctx, 35, 1.2, ink);
  arched(ctx, top, 43, 11, ink);
  arched(ctx, foot, 43.5, 8, ink, true);
  for (const side of [-1, 1]) bloom(ctx, side * 43, 3, 4.2, 5, ink, ink, -Math.PI / 2);
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 33, 0, TAU);
  ctx.clip();
  scene(ctx);
  ctx.restore();
}

function pine(ctx, x, foot, tall, fill) {
  ctx.fillStyle = '#6e533a';
  ctx.fillRect(x - 1, foot - 3, 2, 5);
  for (let i = 0; i < 3; i++) {
    const y = foot - 2 - i * tall * 0.24;
    const half = tall * (0.3 - i * 0.06);
    shapeOf(ctx, [[x - half, y], [x, y - tall * 0.46], [x + half, y]], fill);
  }
}

// A tent among pines under a low sun.
function tentScene(ctx) {
  disc(ctx, 11, -14, 8, '#d49a3c');
  shapeOf(ctx, [[-36, 8], [-17, -9], [-4, 3], [13, -7], [36, 9], [36, 14], [-36, 14]], '#7c93a3');
  ctx.fillStyle = '#6f8752';
  ctx.fillRect(-36, 11, 72, 25);
  pine(ctx, -23, 14, 28, '#345443');
  pine(ctx, -15, 17, 19, '#45664c');
  pine(ctx, 24, 15, 24, '#345443');
  shapeOf(ctx, [[-12, 21], [3, -2], [18, 21]], '#b24f38');
  shapeOf(ctx, [[3, -2], [18, 21], [23, 18], [9, -3]], '#8e3b2e');
  shapeOf(ctx, [[-2, 21], [3, 7], [8, 21]], '#332b27');
  stalk(ctx, [-26, 27], [0, 22], [28, 28], '#d9cda6', 2.4);
}

// A canoe on a lake below the hills.
function lakeScene(ctx) {
  disc(ctx, -12, -13, 7.5, '#d49a3c');
  shapeOf(ctx, [[-36, 5], [-14, -4], [3, 4], [18, -12], [36, 2], [36, 8], [-36, 8]], '#5f7a63');
  for (const [x, tall] of [[-27, 17], [-21, 12], [24, 15], [29, 20]]) pine(ctx, x, 8, tall, '#2f4b3d');
  ctx.fillStyle = '#5f87a0';
  ctx.fillRect(-36, 7, 72, 29);
  ctx.fillStyle = '#a8483a';
  ctx.beginPath();
  ctx.moveTo(-19, 14);
  ctx.quadraticCurveTo(0, 18, 19, 14);
  ctx.quadraticCurveTo(10, 24, 0, 23);
  ctx.quadraticCurveTo(-10, 24, -19, 14);
  ctx.fill();
  disc(ctx, -3, 8, 3, '#40332c');
  stalk(ctx, [-3, 11], [-4, 13], [-3, 16], '#40332c', 3.4);
  stalk(ctx, [-11, 6], [0, 13], [8, 20], '#e4d9b8', 1.5);
  for (const [x, y, long] of [[-24, 20, 10], [18, 22, 11], [-8, 28, 16], [10, 31, 9]]) {
    stalk(ctx, [x, y], [x + long / 2, y - 1.8], [x + long, y], '#d6e0dc', 1.1);
  }
}

function poppies(ctx) {
  const green = '#51693f';
  const vein = '#8a9c68';
  stalk(ctx, [-4, 52], [-1, 24], [-13, -8], green, 2.2);
  stalk(ctx, [-3, 50], [12, 30], [22, 8], green);
  stalk(ctx, [-4, 46], [-24, 34], [-31, 12], green, 1.5);
  leaf(ctx, -3, 40, 31, -0.45, green, vein);
  leaf(ctx, -3, 44, 27, -2.8, green, vein);
  leaf(ctx, -2, 27, 20, -2.4, green, vein);
  leaf(ctx, 7, 31, 18, 0.1, green, vein);
  const poppy = (x, y, r) => {
    for (const [dx, dy] of [[-0.45, -0.3], [0.45, -0.3], [0.4, 0.34], [-0.4, 0.34]]) disc(ctx, x + dx * r, y + dy * r, r * 0.68, '#ac3c31');
    for (const [dx, dy] of [[-0.45, -0.38], [0.45, -0.38]]) disc(ctx, x + dx * r, y + dy * r, r * 0.46, '#c5533c');
    disc(ctx, x, y, r * 0.33, '#2c2826');
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      disc(ctx, x + Math.cos(a) * r * 0.46, y + Math.sin(a) * r * 0.46, r * 0.07, '#2c2826');
    }
    disc(ctx, x, y, r * 0.14, '#7d8a55');
  };
  poppy(-14, -19, 23);
  poppy(23, 3, 15);
  // A bud still shut.
  leaf(ctx, -31, 13, 14, -1.75, green);
  leaf(ctx, -31.5, 9, 8, -1.75, '#ac3c31');
}

function daisies(ctx) {
  const green = '#4d6a49';
  stalk(ctx, [2, 52], [4, 22], [-10, -6], green, 2.2);
  stalk(ctx, [2, 46], [14, 28], [26, 12], green);
  stalk(ctx, [1, 44], [-20, 36], [-28, 18], green);
  leaf(ctx, 2, 42, 30, -0.3, green, '#8ea577');
  leaf(ctx, 1, 40, 27, -2.9, green, '#8ea577');
  leaf(ctx, 4, 28, 18, -0.9, green);
  const daisy = (x, y, r, turn) => {
    bloom(ctx, x, y, r + 1.2, 13, '#4f6579', '#4f6579', turn, 0.17); // outline
    bloom(ctx, x, y, r, 13, '#f1eee2', '#f1eee2', turn, 0.14);
    disc(ctx, x, y, r * 0.3, '#c8932f');
    disc(ctx, x - r * 0.06, y - r * 0.07, r * 0.18, '#deb04a');
  };
  daisy(-11, -16, 27, 0.1);
  daisy(26, 7, 18, 0.35);
  daisy(-29, 16, 13, 0);
}

function forgetMeNots(ctx) {
  const green = '#55704a';
  const blue = '#47679a';
  // A posy: stems fanning out of a ribbon.
  const heads = [[-31, -18, 11], [-11, -35, 12], [14, -29, 11.5], [32, -9, 10], [3, -11, 12.5], [-19, 3, 9.5], [22, 12, 9]];
  for (const [x, y] of heads) stalk(ctx, [0, 34], [x * 0.2, y * 0.4 + 12], [x, y], green, 1.4);
  for (const [x, y, long, turn] of [[-3, 28, 31, -2.75], [3, 28, 31, -0.4], [-2, 22, 24, -2.2], [3, 20, 22, -1]]) {
    leaf(ctx, x, y, long, turn, green, '#93a87c');
  }
  heads.forEach(([x, y, r], i) => {
    bloom(ctx, x, y, r, 5, blue, '#ecd27a', i * 1.3, 0.44);
    disc(ctx, x, y, r * 0.11, '#7b5a2c');
  });
  for (const [x, y] of [[-24, -33], [27, -26], [-35, -2], [13, -45]]) disc(ctx, x, y, 2.6, '#a2647c');
  const ribbon = '#a4433a';
  for (const side of [-1, 1]) {
    leaf(ctx, 0, 35, 17, side < 0 ? Math.PI + 0.35 : -0.35, ribbon);
    stalk(ctx, [0, 35], [side * 4, 44], [side * 11, 51], ribbon, 3.4);
  }
  disc(ctx, 0, 35, 3.6, '#82332d');
}

const WHITE = '#e7e5dc';
const CREAM = '#e5dabb';
const BLUE = '#bdcfd3';
const COBALT = '#2e4a76';
const RED = '#963c34';
const GREEN = '#466248';
const NAVY = '#2c3953';

// Body colour, rim colour, and what is printed in the well.
const DESIGNS = [
  { body: WHITE, rim: COBALT, print: (ctx) => badge(ctx, COBALT, 'WILLOW REACH', 'CAMPING PARK', tentScene) },
  { body: CREAM, rim: GREEN, print: poppies },
  { body: BLUE, rim: NAVY, print: daisies },
  { body: CREAM, rim: RED, print: (ctx) => badge(ctx, RED, 'OTTER BEND', 'CAMPSITE', lakeScene) },
  { body: WHITE, rim: RED, print: forgetMeNots },
  // The plain sort: nothing but the lines round it.
  {
    body: WHITE,
    rim: COBALT,
    print(ctx) {
      ring(ctx, 82, 2.4, COBALT);
      ring(ctx, 60, 1.6, COBALT);
      ring(ctx, 56, 0.8, COBALT);
    },
  },
];

const ENAMELS = DESIGNS.map(({ body, rim, print }) => {
  const map = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = body;
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.scale(w / SPAN, h / SPAN);
    // The dipped rim, over the roll and onto the flat of it, and a line inside.
    ring(ctx, 106.5, 19, rim);
    ring(ctx, 92.5, 1.6, rim);
    print(ctx);
  });
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.22 });
  material.userData.weather = 'enamel';
  return material;
});

export default function makeEnamelPlate() {
  const { geo, groundY } = pick(SHAPES);
  return { obj: group(new THREE.Mesh(geo, pick(ENAMELS))), groundY, lie: meta.lie };
}
