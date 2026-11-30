import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';

// A football gone flat, its top caved in to a deep bowl. Clean print only: the
// dent and its folds are in the shape, and the shared weathering layer does the
// rest.

export const meta = {
  name: 'flat football',
  ready: true,
  size: [0.22, 0.1, 0.22],
  lie: 'flat',
  notes: 'Deflated ball sitting as a bowl, dent up. Half black and white, three in eight red, navy or green, one in eight a child\'s ball with a face. One mesh, one draw.',
};

// ---------------------------------------------------------------- the print atlas

// The print is the whole ball, seen from the six sides of a cube round it. Each
// view reaches past its cube face (EDGE, as a tangent) so that a triangle near
// the border of one still finds the right print.
const CELL = 85;
const W = CELL * 3;
const H = CELL * 2;
const EDGE = 1.4;
const vec = (x, y, z) => new THREE.Vector3(x, y, z);
// [out of the face, up on it]. The first four are the sides, then top and bottom.
const VIEWS = [
  [vec(0, 0, 1), vec(0, 1, 0)], [vec(1, 0, 0), vec(0, 1, 0)], [vec(0, 0, -1), vec(0, 1, 0)],
  [vec(-1, 0, 0), vec(0, 1, 0)], [vec(0, 1, 0), vec(0, 0, -1)], [vec(0, -1, 0), vec(0, 0, 1)],
].map(([out, up]) => ({ out, up, right: new THREE.Vector3().crossVectors(up, out) }));

// ---------------------------------------------------------------- shape

// Built in millimetres (the crease finder rounds to 0.01 of a unit) and scaled to
// metres at the end. Rings from the middle of the underside, out and up the wall,
// over the lip and down into the dent:
//   r, y   radius and height
//   phi    degrees from the top of the ball this bit of skin was, before it caved
//   poly   how much the ring takes the many-sided outline of the dent
//   lift   how much it follows the rise and fall of the lip
const RINGS = [
  [0, 0, 180, 0, 0],
  [40, 0, 160, 0, 0],
  [70, 4, 143, 0, 0],
  [92, 15, 129, 0, 0],
  [105, 31, 115, 0.02, 0],
  [110, 50, 101, 0.05, 0.08],
  [106, 69, 87, 0.18, 0.35],
  [96, 86, 74, 0.5, 0.75],
  [87, 96, 66, 0.85, 1],
  [78, 99, 60, 1, 1], // the lip, where the skin folds over
  [71, 91, 53, 1, 0.95],
  [60, 71, 42, 1, 0.65],
  [45, 54, 30, 0.8, 0.4],
  [23, 43, 15, 0.45, 0.15],
  [0, 40, 0, 0, 0],
].map(([r, y, phi, poly, lift]) => ({ r, y, phi: THREE.MathUtils.degToRad(phi), poly, lift }));
const LIP = 9; // the ring along the top of the lip
const STEPS = 6; // columns along each side of the dent

// One prepared shape.
//   corners  degrees round to each fold, and how far the lip is creased down
//            there (mm)
//   sides    for the stretch after each fold: how far the lip arches up (+) or has
//            slumped (-) in mm, and how far it bows out (+) or in (-), as a part
//            of the radius
//   off      where the middle of the dent has slid to [x, z]
//   twist    how far the folds wind round on their way down (radians)
//   pinch    a buckle in the wall: [degrees, depth in mm]
//   tilt     turn of the print on the ball [x, y, z] (radians)
function ballGeometry({ corners, sides, off, twist, pinch, tilt }) {
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(...tilt));
  const columns = [];
  corners.forEach(([deg, high], k) => {
    const [nextDeg, nextHigh] = corners[(k + 1) % corners.length];
    const from = THREE.MathUtils.degToRad(deg);
    const span = THREE.MathUtils.euclideanModulo(THREE.MathUtils.degToRad(nextDeg) - from, TAU);
    const [arch, bow] = sides[k];
    for (let s = 0; s < STEPS; s++) {
      const f = s / STEPS;
      const swell = Math.sin(Math.PI * f);
      columns.push({
        theta: from + span * f,
        // A straight line from fold to fold, bowed.
        chord: (Math.cos(span / 2) / Math.cos(span * (f - 0.5))) * (1 + bow * swell) * 1.05,
        rise: high + (nextHigh - high) * f + arch * Math.sqrt(swell),
        corner: s === 0,
      });
    }
  });

  const point = (i, j) => {
    const ring = RINGS[i];
    const col = columns[j % columns.length];
    // How far down into the dent, 0 at the lip.
    const deep = Math.max(0, i - LIP) / (RINGS.length - 1 - LIP);
    const angle = col.theta + twist * deep;
    let r = ring.r * (1 + (col.chord - 1) * ring.poly);
    let y = ring.y + col.rise * ring.lift;
    // The folds stand up as ridges inside the dent.
    if (col.corner && i > LIP + 1 && i < RINGS.length - 1) y += 6;
    // and each runs a little way down the outside as a crease.
    if (col.corner && (i === 6 || i === 7)) r -= i === 7 ? 6 : 3;
    // The buckle low in the wall.
    const near = Math.cos(col.theta - THREE.MathUtils.degToRad(pinch[0]));
    if (i >= 4 && i <= 6) r -= pinch[1] * Math.max(0, (near - 0.75) / 0.25) * (i === 5 ? 1 : 0.55);
    const slid = i > LIP ? Math.min(1, deep * 1.2) : 0;
    const p = vec(Math.cos(angle) * r + off[0] * slid, y, Math.sin(angle) * r + off[1] * slid);
    // Where on the unhurt ball this skin was, for the print.
    const d = vec(
      Math.sin(ring.phi) * Math.cos(col.theta),
      Math.cos(ring.phi),
      Math.sin(ring.phi) * Math.sin(col.theta),
    ).applyQuaternion(turn);
    return { p, d };
  };

  const positions = [];
  const uvs = [];
  const middle = new THREE.Vector3();
  const tri = (...corner) => {
    middle.set(0, 0, 0);
    for (const c of corner) middle.add(c.d);
    let view = 0;
    for (let v = 1; v < 6; v++) if (middle.dot(VIEWS[v].out) > middle.dot(VIEWS[view].out)) view = v;
    const { out, up, right } = VIEWS[view];
    for (const { p, d } of corner) {
      positions.push(p.x, p.y, p.z);
      const ahead = d.dot(out);
      const x = (view % 3 + 0.5 + d.dot(right) / ahead / (2 * EDGE)) * CELL;
      const y = (Math.floor(view / 3) + 0.5 - d.dot(up) / ahead / (2 * EDGE)) * CELL;
      uvs.push(x / W, 1 - y / H);
    }
  };
  for (let i = 0; i < RINGS.length - 1; i++) {
    for (let j = 0; j < columns.length; j++) {
      const a = point(i, j);
      const b = point(i + 1, j);
      const c = point(i + 1, j + 1);
      const e = point(i, j + 1);
      // The first and last bands close to a point: one triangle each.
      if (i < RINGS.length - 2) tri(a, b, c);
      if (i > 0) tri(a, c, e);
    }
  }

  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeBoundingBox();
  const centre = geo.boundingBox.getCenter(new THREE.Vector3());
  const size = geo.boundingBox.getSize(new THREE.Vector3());
  geo.translate(-centre.x, -centre.y, -centre.z).scale(220 / size.x, 100 / size.y, 220 / size.z);
  geo = toCreasedNormals(geo, THREE.MathUtils.degToRad(29));
  return geo.scale(0.001, 0.001, 0.001);
}

const SHAPES = [
  {
    corners: [[8, -12], [62, -18], [131, -9], [188, -20], [250, -13], [305, -17]],
    sides: [[5, 0.03], [4, 0.04], [6, 0.02], [-22, -0.13], [6, 0.04], [4, 0.02]],
    off: [8, -6], twist: 0.28, pinch: [40, 9], tilt: [0.12, 0.05, -0.1],
  },
  {
    corners: [[30, -14], [104, -10], [166, -21], [236, -12], [318, -17]],
    sides: [[7, 0.04], [-20, -0.12], [6, 0.03], [8, 0.02], [5, 0.05]],
    off: [-9, 4], twist: -0.3, pinch: [285, 10], tilt: [-0.1, 0.4, 0.1],
  },
  {
    corners: [[0, -10], [48, -20], [122, -12], [194, -16], [262, -9], [312, -21]],
    sides: [[4, 0.02], [7, 0.01], [6, 0.04], [5, 0.02], [-21, -0.13], [4, 0.03]],
    off: [5, 9], twist: 0.2, pinch: [155, 8], tilt: [0.08, -0.35, 0.14],
  },
  {
    corners: [[44, -10], [112, -20], [196, -13], [258, -21], [340, -14]],
    sides: [[-24, -0.11], [6, 0.03], [8, 0.02], [6, 0.05], [7, 0.02]],
    off: [-4, -9], twist: -0.22, pinch: [225, 10], tilt: [-0.14, 0.22, -0.06],
  },
].map(ballGeometry);

// ---------------------------------------------------------------- the panels

// The ball is painted with canvas paths. Seen from its centre, a straight edge
// stays straight on a cube face, so each panel is a plain polygon in every view.

// Where a direction falls on the canvas in one view.
function flat({ out, up, right }, view, d) {
  const ahead = d.dot(out);
  return [
    (view % 3 + 0.5 + d.dot(right) / ahead / (2 * EDGE)) * CELL,
    (Math.floor(view / 3) + 0.5 - d.dot(up) / ahead / (2 * EDGE)) * CELL,
  ];
}

// The part of a polygon in front of a view; what is behind it cannot be drawn.
function inFront(points, out) {
  const kept = [];
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    const da = a.dot(out) - 0.2;
    const db = b.dot(out) - 0.2;
    if (da >= 0) kept.push(a);
    if (da >= 0 !== db >= 0) kept.push(a.clone().lerp(b, da / (da - db)));
  });
  return kept;
}

// Fill and line shapes given as directions from the middle of the ball, in all
// six views.
function onBall(ctx, shapes, { fill, stroke, width }) {
  VIEWS.forEach((view, v) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect((v % 3) * CELL, Math.floor(v / 3) * CELL, CELL, CELL);
    ctx.clip();
    ctx.beginPath();
    for (const shape of shapes) {
      const points = inFront(shape, view.out);
      points.forEach((d, i) => ctx[i ? 'lineTo' : 'moveTo'](...flat(view, v, d)));
      if (points.length) ctx.closePath();
    }
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();
  });
}

// A stitched ball's thirty-two panels: a five-sided one round each corner of a
// twenty-sided solid, six-sided ones on its faces.
const { PENTAGONS, JOINS, HEXAGONS } = (() => {
  const golden = (1 + Math.sqrt(5)) / 2;
  // Turned so that a six-sided panel looks straight out to front and back.
  const turn = new THREE.Euler(0, -Math.atan(1 / golden ** 2), 0);
  const corners = [];
  for (const a of [-1, 1]) {
    for (const b of [-golden, golden]) {
      corners.push(vec(0, a, b), vec(a, b, 0), vec(b, 0, a));
    }
  }
  for (const c of corners) c.applyEuler(turn);
  const joined = (a, b) => Math.abs(a.distanceTo(b) - 2) < 0.01;
  // Cut a little past a third, so the dark panels are generous.
  const CUT = 0.36;
  const toward = (a, b, t = CUT) => a.clone().lerp(b, t);

  const pentagons = corners.map((c) => {
    const first = corners.find((n) => joined(c, n));
    const x = first.clone().projectOnPlane(c.clone().normalize()).normalize();
    const y = c.clone().normalize().cross(x);
    return corners
      .filter((n) => joined(c, n))
      .sort((m, n) => Math.atan2(m.dot(y), m.dot(x)) - Math.atan2(n.dot(y), n.dot(x)))
      .map((n) => toward(c, n));
  });
  const joins = [];
  const hexagons = [];
  corners.forEach((a, i) => {
    corners.forEach((b, j) => {
      if (j <= i || !joined(a, b)) return;
      joins.push([toward(a, b), toward(a, b, 1 - CUT)]);
      corners.forEach((c, k) => {
        if (k > j && joined(a, c) && joined(b, c)) hexagons.push(a.clone().add(b).add(c).normalize());
      });
    });
  });
  return { PENTAGONS: pentagons, JOINS: joins, HEXAGONS: hexagons };
})();

// ---------------------------------------------------------------- print

function star(ctx, x, y, r, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU - TAU / 4;
    const reach = i % 2 ? r * 0.44 : r;
    ctx.lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach);
  }
  ctx.fill();
}

function words(ctx, text, x, y, size, colour, max = 46) {
  ctx.font = `bold ${size}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y, max);
}

function disc(ctx, x, y, rx, ry, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

// Draw in the middle of one of the six views.
function on(ctx, view, scale, draw) {
  ctx.save();
  ctx.translate((view % 3 + 0.5) * CELL, (Math.floor(view / 3) + 0.5) * CELL);
  ctx.scale(scale, scale);
  draw(ctx);
  ctx.restore();
}

// Draw in the middle of the six-sided panel nearest to a direction.
function onPanel(ctx, toward, draw) {
  const nearest = (list, d, of) => list.reduce((best, item) => (of(item).dot(d) > of(best).dot(d) ? item : best));
  const panel = nearest(HEXAGONS, toward, (d) => d);
  const view = nearest(VIEWS, panel, (v) => v.out);
  ctx.save();
  ctx.translate(...flat(view, VIEWS.indexOf(view), panel));
  draw(ctx);
  ctx.restore();
}

// A stitched ball: white, the five-sided panels in one strong colour, dark seams.
// The maker's name and a star each keep inside a white panel.
function football({ panel, accent, name, model }) {
  const ink = '#1c1e24';
  return (ctx) => {
    ctx.fillStyle = '#eef1f3';
    ctx.fillRect(0, 0, W, H);
    onBall(ctx, PENTAGONS, { fill: panel });
    onBall(ctx, [...PENTAGONS, ...JOINS], { stroke: '#2b2e35', width: 0.85 });
    for (const z of [1, -1]) {
      onPanel(ctx, vec(0, 0, z), () => {
        star(ctx, 0, -6.2, 2.6, accent);
        words(ctx, name, 0, -0.8, 6, ink, 19);
        ctx.fillStyle = accent;
        ctx.fillRect(-9, 3, 18, 1.2);
        ctx.fillRect(-6, 5, 15, 0.8);
        words(ctx, model, 0, 8, 3.2, ink, 16);
      });
    }
    for (const x of [1, -1]) {
      onPanel(ctx, vec(x, -0.2, 0), () => {
        for (const [dy, long] of [[-3, 7], [0, 9], [3, 6]]) {
          ctx.fillStyle = accent;
          ctx.fillRect(-long - 1, dy - 0.5, long, 1);
        }
        star(ctx, 3, 0, 6.5, ink);
        star(ctx, 3, 0, 4, accent);
        words(ctx, 'SIZE 5', 0, 9, 3.2, ink, 16);
      });
    }
  };
}

// A child's ball: eight gores of two colours moulded in, a face on two sides and
// the ball's name on the other two.
function toy({ first, second, skin, ink, cheek, name }) {
  // `around` a circle of latitude, `down` from the top, both in radians.
  const at = (around, down) =>
    vec(Math.sin(down) * Math.cos(around), Math.cos(down), Math.sin(down) * Math.sin(around));
  const meridian = (around) => Array.from({ length: 13 }, (_, i) => at(around, (i / 12) * Math.PI));
  const gores = [0, 1, 2, 3].map((k) => {
    const from = ((2 * k + 0.5) / 8) * TAU;
    return [...meridian(from), ...meridian(from + TAU / 8).reverse()];
  });
  const seam = Array.from({ length: 32 }, (_, i) => at((i / 32) * TAU, 2.24));
  return (ctx) => {
    ctx.fillStyle = first;
    ctx.fillRect(0, 0, W, H);
    onBall(ctx, gores, { fill: second });
    onBall(ctx, [...gores, seam], { stroke: ink, width: 0.7 });
    for (const view of [0, 2]) {
      on(ctx, view, 0.82, () => {
        disc(ctx, 0, -1, 28, 26, ink);
        disc(ctx, 0, -1, 26, 24, skin);
        for (const side of [-1, 1]) {
          disc(ctx, side * 9, -9, 6.5, 8.5, ink);
          disc(ctx, side * 9, -9, 5.2, 7.2, '#f0f1ee');
          disc(ctx, side * 9 + 1.2, -7, 3, 4, ink);
          disc(ctx, side * 9 + 2.2, -8.8, 1.1, 1.3, '#f0f1ee');
          disc(ctx, side * 18, 3, 4.5, 3.2, cheek);
        }
        // A wide grin with two teeth and a tongue.
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.moveTo(-15, 4);
        ctx.quadraticCurveTo(0, 8, 15, 4);
        ctx.bezierCurveTo(11, 23, -11, 23, -15, 4);
        ctx.fill();
        disc(ctx, 2, 15, 6.5, 3, cheek);
        ctx.fillStyle = '#f0f1ee';
        ctx.fillRect(-6, 5.6, 5.5, 4.5);
        ctx.fillRect(0.8, 5.7, 5.5, 4.5);
      });
    }
    for (const view of [1, 3]) {
      on(ctx, view, 0.85, () => {
        disc(ctx, 0, 0, 27, 17, ink);
        disc(ctx, 0, 0, 25, 15, skin);
        words(ctx, name, 0, -2, 11, ink, 42);
        words(ctx, 'PLAY BALL  ·  AGE 3+', 0, 8, 4.5, ink, 40);
        for (const [x, y, r] of [[-17, -23, 7], [4, -27, 5], [20, -21, 6], [-6, 25, 5], [15, 23, 4]]) {
          star(ctx, x, y, r + 1.4, ink);
          star(ctx, x, y, r, skin);
        }
      });
    }
  };
}

const material = (roughness, draw) => {
  const made = new THREE.MeshStandardMaterial({ map: canvasTexture(W, H, draw), roughness });
  made.userData.weather = 'plastic';
  return made;
};

const CLASSIC = material(0.45, football({ panel: '#15161a', accent: '#a83a34', name: 'VELDRO', model: 'MATCH' }));
const RED = material(0.42, football({ panel: '#8e2226', accent: '#2b3a5e', name: 'KESTRA', model: 'LEAGUE' }));
const NAVY = material(0.42, football({ panel: '#1d2c55', accent: '#a83a34', name: 'STRIVOX', model: 'STREET' }));
const GREEN = material(0.42, football({ panel: '#1d513a', accent: '#a83a34', name: 'ORVANE', model: 'TRAINER' }));
const TOY = material(0.32, toy({ first: '#4f86ad', second: '#a83f3a', skin: '#e6e8e4', ink: '#24272e', cheek: '#c4666a', name: 'GRINNY' }));

// One in each place is as likely as any other: the old black and white is half
// of them, the child's ball one in eight.
const MIX = [CLASSIC, CLASSIC, CLASSIC, CLASSIC, RED, NAVY, GREEN, TOY];

export default function makeFlatFootball() {
  const obj = new THREE.Mesh(pick(SHAPES), pick(MIX));
  return { obj, groundY: 0.05, lie: meta.lie };
}
