import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture } from '../../util.js';

// The sign on a street corner: two street-name blades crossed on cast brackets at the
// top of a galvanised round post, and a stop sign bolted to the post below them.
// Clean print: the faces are as made, the weathering layer ages them. Every material
// names its kind in `userData.weather`. One fixed design, no randomness.

export const meta = {
  name: 'street sign',
  ready: true,
  size: [0.91, 3.05, 0.9],
  notes:
    'Stop sign faces +z. The lower blade (SAGEBRUSH LN) runs along x, the upper (MESA VISTA RD) along z. ' +
    'The post leans about 2.4 degrees toward +x and a little toward -z; the parts hang in that leaning frame, ' +
    'so turning them about their own y follows the post. 4 meshes, 7 draws, one 1024 px texture.',
};

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

// ---------------------------------------------------------------- sizes (metres)

const POST_R = 0.03; // 2-3/8 inch round post
const POST_TOP = 2.67;
const BLADE = { long: 0.9, tall: 0.15, thick: 0.002, corner: 0.03 };
const LOW_Y = 2.74; // middle of the lower blade
const HIGH_Y = 2.91; // middle of the upper blade
const STOP_Y = 2.1;
const STOP_ACROSS = 0.76; // across the flats
const STOP_BACK_Z = 0.053; // the sign's back, in front of the post and its bracket
const BOLT_Y = 0.3; // the two bolts, above and below the middle

// ---------------------------------------------------------------- the lettering

// A stroke font drawn the way road-sign alphabets are: one even, heavy stroke with
// round ends, round letters built from half-circles and straight sides. Each glyph is
// [width, strokes] on a skeleton one unit tall (y down); a stroke is a list of points
// and arcs {a: [cx, cy, rx, ry, from, to, anticlockwise]} in degrees.
const arc = (cx, cy, rx, ry, from, to, back = false) => ({ a: [cx, cy, rx, ry, from, to, back] });
const GLYPHS = {
  ' ': [0.12, []],
  A: [0.66, [[[0, 1], [0.33, 0], [0.66, 1]], [[0.12, 0.68], [0.54, 0.68]]]],
  B: [0.56, [
    [[0, 0.48], [0, 0], [0.28, 0], arc(0.28, 0.24, 0.24, 0.24, -90, 90), [0, 0.48]],
    [[0, 0.48], [0.3, 0.48], arc(0.3, 0.74, 0.26, 0.26, -90, 90), [0, 1], [0, 0.48]],
  ]],
  D: [0.6, [[[0, 0], [0.3, 0], arc(0.3, 0.3, 0.3, 0.3, -90, 0), [0.6, 0.7], arc(0.3, 0.7, 0.3, 0.3, 0, 90), [0, 1], [0, 0]]]],
  E: [0.5, [[[0.5, 0], [0, 0], [0, 1], [0.5, 1]], [[0, 0.49], [0.42, 0.49]]]],
  G: [0.62, [
    [arc(0.31, 0.31, 0.31, 0.31, -28, 180, true), [0, 0.69], arc(0.31, 0.69, 0.31, 0.31, 180, 0, true), [0.62, 0.56], [0.36, 0.56]],
  ]],
  H: [0.58, [[[0, 0], [0, 1]], [[0.58, 0], [0.58, 1]], [[0, 0.5], [0.58, 0.5]]]],
  I: [0, [[[0, 0], [0, 1]]]],
  L: [0.48, [[[0, 0], [0, 1], [0.48, 1]]]],
  M: [0.72, [[[0, 1], [0, 0], [0.36, 0.74], [0.72, 0], [0.72, 1]]]],
  N: [0.6, [[[0, 1], [0, 0], [0.6, 1], [0.6, 0]]]],
  O: [0.64, [[arc(0.32, 0.32, 0.32, 0.32, 180, 360), [0.64, 0.68], arc(0.32, 0.68, 0.32, 0.32, 0, 180), [0, 0.32]]]],
  P: [0.56, [[[0, 1], [0, 0], [0.29, 0], arc(0.29, 0.27, 0.27, 0.27, -90, 90), [0, 0.54]]]],
  R: [0.58, [[[0, 1], [0, 0], [0.32, 0], arc(0.32, 0.26, 0.26, 0.26, -90, 90), [0, 0.52]], [[0.3, 0.52], [0.58, 1]]]],
  S: [0.56, [[arc(0.29, 0.245, 0.26, 0.245, -22, 90, true), arc(0.28, 0.745, 0.28, 0.255, -90, 158)]]],
  T: [0.56, [[[0, 0], [0.56, 0]], [[0.28, 0], [0.28, 1]]]],
  U: [0.58, [[[0, 0], [0, 0.71], arc(0.29, 0.71, 0.29, 0.29, 180, 0, true), [0.58, 0]]]],
  V: [0.64, [[[0, 0], [0.32, 1], [0.64, 0]]]],
  0: [0.54, [[arc(0.27, 0.27, 0.27, 0.27, 180, 360), [0.54, 0.73], arc(0.27, 0.73, 0.27, 0.27, 0, 180), [0, 0.27]]]],
  1: [0.24, [[[0, 0.16], [0.24, 0], [0.24, 1]]]],
  2: [0.56, [[arc(0.28, 0.28, 0.28, 0.27, 198, 382), [0, 1], [0.56, 1]]]],
  4: [0.6, [[[0.44, 1], [0.44, 0], [0, 0.68], [0.6, 0.68]]]],
};

// Width in pixels of `words` set `cap` pixels tall, before any squeezing.
function measure(words, cap, { weight = 0.15, gap = 0.18 } = {}) {
  const s = cap * (1 - weight); // skeleton unit, in pixels
  const stroke = cap * weight;
  let width = stroke;
  [...words].forEach((ch, i) => {
    width += GLYPHS[ch][0] * s + (i ? stroke + gap * s : 0);
  });
  return width;
}

// Letter `words` with the left edge of the ink at x and the foot of the capitals on
// `base`, squeezed across by `squeeze`.
function letter(ctx, words, x, base, cap, { weight = 0.15, gap = 0.18, squeeze = 1, color }) {
  const s = cap * (1 - weight);
  const stroke = cap * weight;
  const sx = s * squeeze;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = stroke;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  let left = x + stroke / 2;
  const top = base - cap + stroke / 2;
  for (const ch of words) {
    const [w, strokes] = GLYPHS[ch];
    const X = (u) => left + u * sx;
    const Y = (v) => top + v * s;
    for (const path of strokes) {
      ctx.beginPath();
      path.forEach((step, i) => {
        if (Array.isArray(step)) {
          if (i) ctx.lineTo(X(step[0]), Y(step[1]));
          else ctx.moveTo(X(step[0]), Y(step[1]));
          return;
        }
        const [cx, cy, rx, ry, from, to, back] = step.a;
        const a0 = THREE.MathUtils.degToRad(from);
        if (!i) ctx.moveTo(X(cx + rx * Math.cos(a0)), Y(cy + ry * Math.sin(a0)));
        ctx.ellipse(X(cx), Y(cy), rx * sx, ry * s, 0, a0, THREE.MathUtils.degToRad(to), back);
      });
      ctx.stroke();
    }
    left += (w + gap) * sx + stroke * squeeze;
  }
  ctx.restore();
}

// ---------------------------------------------------------------- the one texture

// 512 x 512 (1024 px drawn): the two blades as strips across the top, the stop face
// in a square below, and a patch of plain white for the blades' cut edges.
const TW = 512;
const BH = (TW * BLADE.tall) / BLADE.long; // a blade strip's height
const KB = TW / BLADE.long; // pixels a metre on a blade
const STRIP = { low: 0, high: BH };
const STOP_TOP = 172;
const STOP_PX = 340;
const KS = STOP_PX / STOP_ACROSS;
const PLAIN = [430 / TW, 1 - 340 / TW];

const GREEN = '#22674a';
const WHITE = '#ece9e0';
const RED = '#a8292b';

// The corners of an octagon with flat top and bottom, `apothem` from its middle.
const octagon = (apothem) =>
  Array.from({ length: 8 }, (_, k) => {
    const a = Math.PI / 8 + (k * Math.PI) / 4;
    const r = apothem / Math.cos(Math.PI / 8);
    return [Math.cos(a) * r, Math.sin(a) * r];
  });

function drawBlade(ctx, row, number, name, suffix) {
  ctx.fillStyle = GREEN;
  ctx.fillRect(0, row, TW, BH);
  // The white border, inset from the edge and rounded like the blade.
  const inset = 0.008;
  const band = 0.011;
  const mid = inset + band / 2;
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = band * KB;
  ctx.beginPath();
  ctx.roundRect(mid * KB, row + mid * KB, (BLADE.long - 2 * mid) * KB, (BLADE.tall - 2 * mid) * KB, (BLADE.corner - mid) * KB);
  ctx.stroke();

  // Block number small at the left; the name in capitals, the suffix smaller on the
  // same foot line, centred in what is left.
  const left = (inset + band + 0.014) * KB;
  const right = (BLADE.long - inset - band - 0.014) * KB;
  const capName = 0.09 * KB;
  const capSuffix = 0.066 * KB;
  const capNumber = 0.034 * KB;
  const numberWidth = measure(number, capNumber);
  const nameWidth = measure(name, capName);
  const suffixWidth = measure(suffix, capSuffix);
  const gapNumber = 0.022 * KB;
  const space = 0.032 * KB;
  const room = right - left - numberWidth - gapNumber;
  const squeeze = Math.min(1, room / (nameWidth + space + suffixWidth));
  const blockWidth = (nameWidth + space + suffixWidth) * squeeze;
  const base = row + (BLADE.tall / 2 + 0.045) * KB;
  letter(ctx, number, left, row + (BLADE.tall / 2 + capNumber / KB / 2) * KB, capNumber, { color: WHITE, weight: 0.16 });
  const start = left + numberWidth + gapNumber + (room - blockWidth) / 2;
  letter(ctx, name, start, base, capName, { color: WHITE, squeeze });
  letter(ctx, suffix, start + (nameWidth + space) * squeeze, base, capSuffix, { color: WHITE, squeeze });
}

function drawStop(ctx) {
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, STOP_TOP, STOP_PX, STOP_PX);
  const cx = STOP_PX / 2;
  const cy = STOP_TOP + STOP_PX / 2;
  // Red field inside a 3/4 inch white border at the very edge.
  ctx.fillStyle = RED;
  ctx.beginPath();
  for (const [x, y] of octagon(STOP_ACROSS / 2 - 0.019)) ctx.lineTo(cx + x * KS, cy - y * KS);
  ctx.closePath();
  ctx.fill();
  // 10 inch capitals.
  const cap = 0.254 * KS;
  const opts = { color: WHITE, weight: 0.155, gap: 0.16 };
  const width = measure('STOP', cap, opts);
  const squeeze = Math.min(1, (0.6 * KS) / width);
  letter(ctx, 'STOP', cx - (width * squeeze) / 2, cy + cap / 2, cap, { ...opts, squeeze });
}

const PRINT = canvasTexture(TW, TW, (ctx) => {
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, TW, TW);
  drawBlade(ctx, STRIP.low, '1200', 'SAGEBRUSH', 'LN');
  drawBlade(ctx, STRIP.high, '400', 'MESA VISTA', 'RD');
  drawStop(ctx);
});

const PAINT = kind('paintedSteel', { map: PRINT, roughness: 0.42, metalness: 0 });
const STEEL = kind('steel', { color: '#b9bcb8', roughness: 0.42, metalness: 0.5 });

// ---------------------------------------------------------------- geometry helpers

// Join parts: those printed first (material 0), then the bare steel (material 1).
function combine(painted, steel) {
  const flat = (list) =>
    mergeGeometries(
      list.map((g) => {
        const out = g.index ? g.toNonIndexed() : g;
        for (const name of Object.keys(out.attributes)) if (!['position', 'normal', 'uv'].includes(name)) out.deleteAttribute(name);
        return out;
      }),
    );
  if (!painted.length) return flat(steel);
  return mergeGeometries([flat(painted), flat(steel)], true);
}

const at = (geo, x, y, z) => geo.translate(x, y, z);
const cylinder = (r, from, to, sides = 12, open = false) => at(new THREE.CylinderGeometry(r, r, to - from, sides, 1, open), 0, (from + to) / 2, 0);
const plate = (w, h, d, x, y, z) => at(new THREE.BoxGeometry(w, h, d), x, y, z);

// A blade, its length along x, faces to ±z, printed from strip `row`. Both faces
// read the right way round: the back face's u runs the other way.
function bladeGeometry(row) {
  const { long, tall, thick, corner } = BLADE;
  const hx = long / 2 - corner;
  const hy = tall / 2 - corner;
  const shape = new THREE.Shape();
  shape.absarc(hx, -hy, corner, -Math.PI / 2, 0);
  shape.absarc(hx, hy, corner, 0, Math.PI / 2);
  shape.absarc(-hx, hy, corner, Math.PI / 2, Math.PI);
  shape.absarc(-hx, -hy, corner, Math.PI, Math.PI * 1.5);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 3 });
  geo.translate(0, 0, -thick / 2);
  geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const facing = nor.getZ(i);
    if (Math.abs(facing) < 0.5) {
      uv.setXY(i, ...PLAIN);
      continue;
    }
    const across = facing > 0 ? x + long / 2 : long / 2 - x;
    uv.setXY(i, (across * KB) / TW, 1 - (row + (tall / 2 - y) * KB) / TW);
  }
  geo.clearGroups();
  return geo;
}

// The two slot plates a cast bracket grips a blade's edge with, either side of it.
const slot = (y, alongX) =>
  [-1, 1].map((side) =>
    alongX ? plate(0.13, 0.026, 0.005, 0, y, side * 0.0045) : plate(0.005, 0.026, 0.13, side * 0.0045, y, 0),
  );

// The stop sign: an octagon of 2 mm sheet, middle at the origin, back face on z = 0,
// face toward +z. Built as rings so the dents can be pressed in.
function stopGeometry() {
  const thick = 0.002;
  const corners = octagon(STOP_ACROSS / 2);
  const PER_SIDE = 4;
  const RINGS = 5;
  const rim = [];
  for (let k = 0; k < 8; k++) {
    const [ax, ay] = corners[k];
    const [bx, by] = corners[(k + 1) % 8];
    for (let j = 0; j < PER_SIDE; j++) rim.push([ax + ((bx - ax) * j) / PER_SIDE, ay + ((by - ay) * j) / PER_SIDE]);
  }
  const n = rim.length;
  // Two dents, pressed in from the front: one above the legend, left of the bolt; a
  // smaller one low on the right.
  const dents = [
    { x: -0.17, y: 0.19, r: 0.13, depth: 0.016 },
    { x: 0.22, y: -0.2, r: 0.1, depth: 0.011 },
  ];
  const sink = (x, y) =>
    dents.reduce((z, d) => {
      const t = Math.hypot(x - d.x, y - d.y) / d.r;
      return t < 1 ? z - (d.depth * (1 + Math.cos(Math.PI * t))) / 2 : z;
    }, 0);

  const face = (z, front) => {
    const position = [0, 0, z + sink(0, 0)];
    const uv = [STOP_PX / 2 / TW, 1 - (STOP_TOP + STOP_PX / 2) / TW];
    for (let ring = 1; ring <= RINGS; ring++) {
      for (const [rx, ry] of rim) {
        const x = (rx * ring) / RINGS;
        const y = (ry * ring) / RINGS;
        position.push(x, y, z + sink(x, y));
        uv.push((STOP_PX / 2 + x * KS) / TW, 1 - (STOP_TOP + STOP_PX / 2 - y * KS) / TW);
      }
    }
    const index = [];
    const tri = (a, b, c) => (front ? index.push(a, b, c) : index.push(a, c, b));
    for (let j = 0; j < n; j++) tri(0, 1 + j, 1 + ((j + 1) % n));
    for (let ring = 1; ring < RINGS; ring++) {
      const inner = 1 + (ring - 1) * n;
      const outer = 1 + ring * n;
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n;
        tri(inner + j, outer + j, outer + k);
        tri(inner + j, outer + k, inner + k);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(front ? uv : uv.map(() => 0), 2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return geo;
  };

  // The cut edge all round.
  const edge = [];
  for (let j = 0; j < n; j++) {
    const [ax, ay] = rim[j];
    const [bx, by] = rim[(j + 1) % n];
    const a0 = [ax, ay, sink(ax, ay)];
    const b0 = [bx, by, sink(bx, by)];
    const a1 = [ax, ay, a0[2] + thick];
    const b1 = [bx, by, b0[2] + thick];
    edge.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1);
  }
  const rimGeo = new THREE.BufferGeometry();
  rimGeo.setAttribute('position', new THREE.Float32BufferAttribute(edge, 3));
  rimGeo.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((edge.length / 3) * 2).fill(0), 2));
  rimGeo.computeVertexNormals();

  // Bolt heads on the face, on the bolt line.
  const bolts = [-1, 1].map((side) => {
    const head = new THREE.CylinderGeometry(0.009, 0.012, 0.005, 8);
    head.rotateX(Math.PI / 2);
    return at(head, 0, side * BOLT_Y, thick + 0.0025);
  });
  return combine([face(thick, true)], [face(0, false), rimGeo, ...bolts]);
}

// ---------------------------------------------------------------- built once

// The lower blade, along x, with the cap bracket on the post top that holds its foot
// and the slot of the cross piece that holds its top edge.
const LOW_GEO = combine(
  [at(bladeGeometry(STRIP.low), 0, LOW_Y, 0)],
  [
    cylinder(0.037, POST_TOP - 0.09, LOW_Y - BLADE.tall / 2 + 0.01),
    ...slot(LOW_Y - BLADE.tall / 2 + 0.012, true),
    ...slot(LOW_Y + BLADE.tall / 2 - 0.012, true),
  ],
);

// The upper blade, along z, with the cross piece's hub under it and the cap on top.
const HIGH_GEO = (() => {
  const blade = bladeGeometry(STRIP.high).rotateY(Math.PI / 2);
  const dome = new THREE.SphereGeometry(0.03, 12, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1);
  const top = HIGH_Y + BLADE.tall / 2;
  return combine(
    [at(blade, 0, HIGH_Y, 0)],
    [
      cylinder(0.034, LOW_Y + BLADE.tall / 2 - 0.015, HIGH_Y - BLADE.tall / 2 + 0.015),
      ...slot(HIGH_Y - BLADE.tall / 2 + 0.012, false),
      ...slot(top - 0.01, false),
      cylinder(0.03, top - 0.01, top + 0.01),
      at(dome, 0, top + 0.01, 0),
    ],
  );
})();

const STOP_GEO = stopGeometry();

// The post, and the stop sign's bracket: two bands round the post at the bolts, a
// block out from each, and a flat strip the sign's back sits on.
const POST_GEO = combine(
  [],
  [
    cylinder(POST_R, -0.03, POST_TOP, 12, true),
    ...[-1, 1].flatMap((side) => [
      cylinder(0.034, STOP_Y + side * BOLT_Y - 0.02, STOP_Y + side * BOLT_Y + 0.02),
      plate(0.045, 0.04, 0.018, 0, STOP_Y + side * BOLT_Y, POST_R + 0.007),
    ]),
    plate(0.05, 0.68, 0.006, 0, STOP_Y, STOP_BACK_Z - 0.004),
  ],
);

export default function makeStreetSign() {
  const obj = new THREE.Group();
  // The post leans about 2.4 degrees, toward +x and a little toward -z. Everything
  // hangs in this frame, so the parts turn about the post's own axis.
  const post = new THREE.Group();
  post.rotation.set(-0.016, 0, -0.038);
  obj.add(post);
  post.add(new THREE.Mesh(POST_GEO, STEEL));

  // blades[0], the upper blade: turns about y (the post's axis). Rest: 0.
  const high = new THREE.Mesh(HIGH_GEO, [PAINT, STEEL]);
  // blades[1], the lower blade: turns about y (the post's axis). Rest: twisted
  // 0.08 rad (about 4.5 degrees) on its bracket; 0 would square it to the upper one.
  const low = new THREE.Mesh(LOW_GEO, [PAINT, STEEL]);
  low.rotation.y = 0.08;
  // stop: origin on its bolt line, at the back of the sign. Turns about y (the
  // vertical bolt line); positive turns its right edge back toward the post.
  const stop = new THREE.Mesh(STOP_GEO, [PAINT, STEEL]);
  stop.position.set(0, STOP_Y, STOP_BACK_Z);
  post.add(high, low, stop);

  obj.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  return { obj, groundY: 0, parts: { blades: [high, low], stop } };
}
