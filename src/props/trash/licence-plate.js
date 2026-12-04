import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';

// A car number plate off a scrapped car, bent: a corner folded up, creased across
// the middle, or one end rolled up. Pressed aluminium with a raised rim and four
// slotted bolt holes, printed on the front only; the back is bare metal. Clean
// print: the weathering layer ages it.

export const meta = {
  name: 'licence plate',
  ready: true,
  size: [0.281, 0.068, 0.153],
  lie: 'flat',
  notes:
    'Car plate of the made-up state of Arroyo (LAND OF DRY HEAT), three numbers, mesa and sun picture strip, year sticker top right. ' +
    'Three bends: a bottom corner folded up through its bolt hole, creased across, the right end rolled up toward the front; it settles on the ground as it would fall. ' +
    'Four real slotted holes, a pressed rim rising to the edge. Lies print up. One mesh, two draws (printed face; bare back and cut edges), 330 to 400 triangles; one 512 px texture.',
};

// ---------------------------------------------------------------- sizes, mm
// Built in millimetres (the crease finder welds points within 0.01 of a unit) and
// scaled to metres at the end. Flat, the plate lies in x (across) and y (up the
// plate), its printed face toward +z.

const HW = 152.5; // half of 12 in
const HH = 76; // half of 6 in
const SHEET = 1.2;
const RIM = 4.5; // the pressed rim's band, in from the edge; also the corners' radius
const BEAD = 2; // how high the rim stands at the edge
const IN_X = HW - RIM;
const IN_Y = HH - RIM;
const CORNER_STEPS = 4;
// The four slots: centres 7 in apart across, 116 mm up and down; 14 x 7 mm with
// pointed ends.
const SLOT = { x: 89, y: 58, a: 7, b: 3.5, p: 1.75 };

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

// ---------------------------------------------------------------- the flat plate

const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// Convex polygons covering the plate, anticlockwise seen from the front. The rim is
// one band of strips rising to the edge, round at the corners; inside, a few large
// panels round the slots.
function panels() {
  const list = [];
  const { x: sx, y: sy, a, b, p } = SLOT;
  list.push(rect(-IN_X, IN_Y, IN_X, HH), rect(-IN_X, -HH, IN_X, -IN_Y));
  list.push(rect(IN_X, -IN_Y, HW, IN_Y), rect(-HW, -IN_Y, -IN_X, IN_Y));
  // The corners: a fan from the inner corner round a quarter circle.
  for (const [gx, gy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const from = Math.atan2(gy, gx) - Math.PI / 4;
    const poly = [[gx * IN_X, gy * IN_Y]];
    for (let k = 0; k <= CORNER_STEPS; k++) {
      const t = from + (k / CORNER_STEPS) * (Math.PI / 2);
      poly.push([gx * IN_X + Math.cos(t) * RIM, gy * IN_Y + Math.sin(t) * RIM]);
    }
    list.push(poly);
  }
  // Inside the rim, in columns: wide plain ones, and one down through each pair of
  // slots. A fold across the plate's height then cuts few panels.
  const c0 = sx - a - p;
  const c1 = sx + a + p;
  list.push(rect(-c0, -IN_Y, c0, IN_Y), rect(-IN_X, -IN_Y, -c1, IN_Y), rect(c1, -IN_Y, IN_X, IN_Y));
  for (const gx of [-1, 1]) {
    const [x0, x1] = gx < 0 ? [-c1, -c0] : [c0, c1];
    list.push(rect(x0, -IN_Y, x1, -sy - b), rect(x0, -sy + b, x1, sy - b), rect(x0, sy + b, x1, IN_Y));
    const cx = gx * sx;
    for (const cy of [-sy, sy]) {
      const at = (u, v) => [cx + u, cy + v];
      list.push(
        [at(-a - p, -b), at(-a, -b), at(-a - p, 0)],
        [at(-a - p, 0), at(-a, b), at(-a - p, b)],
        [at(a, -b), at(a + p, -b), at(a + p, 0)],
        [at(a + p, 0), at(a + p, b), at(a, b)],
      );
    }
  }
  return list;
}

const key = (x, y) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;

// How high the rim lifts a point: a slope from its inner foot up to the edge.
function rimHeight(x, y) {
  const px = Math.abs(x) - IN_X;
  const py = Math.abs(y) - IN_Y;
  const out = px > 0 && py > 0 ? Math.hypot(px, py) : Math.max(px, py);
  return out <= 0 ? 0 : (BEAD * Math.min(out, RIM)) / RIM;
}

// Polygons of vertices {x, y, h}, every corner of a neighbour that lies on an edge
// put into it, so the mesh has no T-junctions.
function flatPlate() {
  const raw = panels();
  const points = new Map();
  for (const poly of raw) for (const [x, y] of poly) points.set(key(x, y), [x, y]);
  const all = [...points.values()];
  return raw.map((poly) => {
    const out = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      out.push(a);
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len2 = dx * dx + dy * dy;
      const between = all
        .map((q) => {
          const t = ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / len2;
          const off = Math.abs((q[0] - a[0]) * dy - (q[1] - a[1]) * dx) / Math.sqrt(len2);
          return { q, t, off };
        })
        .filter(({ t, off }) => off < 1e-6 && t > 1e-6 && t < 1 - 1e-6)
        .sort((m, n) => m.t - n.t);
      for (const { q } of between) out.push(q);
    });
    return out.map(([x, y]) => ({ x, y, h: rimHeight(x, y) }));
  });
}

// Cut every polygon along a line (through p, toward q). New points are worked out
// from the edge's ends in one fixed order, so both polygons sharing it agree.
function slice(polys, [p, q]) {
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const len = Math.hypot(dx, dy);
  const side = (v) => (-(v.x - p[0]) * dy + (v.y - p[1]) * dx) / len;
  const out = [];
  for (const poly of polys) {
    const s = poly.map(side);
    if (s.every((v) => v > -1e-6) || s.every((v) => v < 1e-6)) {
      out.push(poly);
      continue;
    }
    const left = [];
    const right = [];
    poly.forEach((a, i) => {
      const j = (i + 1) % poly.length;
      const b = poly[j];
      if (s[i] >= -1e-6) left.push(a);
      if (s[i] <= 1e-6) right.push(a);
      if ((s[i] > 1e-6 && s[j] < -1e-6) || (s[i] < -1e-6 && s[j] > 1e-6)) {
        const [u, v, su, sv] = key(a.x, a.y) < key(b.x, b.y) ? [a, b, s[i], s[j]] : [b, a, s[j], s[i]];
        const t = su / (su - sv);
        const c = { x: u.x + (v.x - u.x) * t, y: u.y + (v.y - u.y) * t, h: u.h + (v.h - u.h) * t };
        left.push(c);
        right.push(c);
      }
    });
    out.push(left, right);
  }
  return out;
}

// Ear clipping for a convex polygon that may have points along its edges: only
// ears with area are cut, and none whose cut runs past a point, so every point stays
// a corner of its triangles.
function triangulate(poly) {
  const ring = [...poly];
  const tris = [];
  const area = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  while (ring.length > 3) {
    let best = -1;
    let score = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[(i + ring.length - 1) % ring.length];
      const b = ring[i];
      const c = ring[(i + 1) % ring.length];
      const ar = area(a, b, c);
      if (ar <= 1e-6) continue;
      // Not if the cut would run along an edge past one of its points.
      if (ring.some((v) => v !== a && v !== c && Math.abs(area(a, c, v)) < 1e-6 && (v.x - a.x) * (v.x - c.x) + (v.y - a.y) * (v.y - c.y) < 0)) continue;
      const per = Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(c.x - b.x, c.y - b.y) + Math.hypot(a.x - c.x, a.y - c.y);
      const quality = ar / (per * per);
      if (quality > score) {
        score = quality;
        best = i;
      }
    }
    if (best < 0) break;
    const n = ring.length;
    tris.push([ring[(best + n - 1) % n], ring[best], ring[(best + 1) % n]]);
    ring.splice(best, 1);
  }
  if (ring.length === 3 && area(...ring) > 1e-6) tris.push(ring);
  return tris;
}

// ---------------------------------------------------------------- bending

// A fold turns everything left of the line p -> q (seen from the front) by `angle`
// degrees about it; positive lifts it toward the front. Folds are listed from the
// part that stays put outward, and applied the other way round.
function folder(folds) {
  const prepared = folds.map(({ line: [p, q], angle }) => {
    const dir = new THREE.Vector3(q[0] - p[0], q[1] - p[1], 0).normalize();
    return { p, dir, q: new THREE.Quaternion().setFromAxisAngle(dir, THREE.MathUtils.degToRad(angle)) };
  });
  return (x, y, z) => {
    const v = new THREE.Vector3(x, y, z);
    for (let i = prepared.length - 1; i >= 0; i--) {
      const { p, dir, q } = prepared[i];
      const side = -(x - p[0]) * dir.y + (y - p[1]) * dir.x;
      if (side <= 1e-6) continue;
      v.x -= p[0];
      v.y -= p[1];
      v.applyQuaternion(q);
      v.x += p[0];
      v.y += p[1];
    }
    return v;
  };
}

// ---------------------------------------------------------------- print layout

// One canvas, 256 x 256 (512 px drawn): three plates of the state stacked, each
// drawn squeezed into a third of the height; the UVs stretch it back.
const TW = 256;
const ROW = TW / 3;
const uvOf = (x, y) => [(x + HW) / (2 * HW), 1 - (HH - y) / (2 * HH)];

// ---------------------------------------------------------------- one bent plate

function plateGeometry({ folds }) {
  let polys = flatPlate();
  for (const { line } of folds) polys = slice(polys, line);
  const tris = polys.flatMap(triangulate);
  const bend = folder(folds);

  // Each point placed once, front and back, so the sheet stays whole.
  const placed = new Map();
  const place = (v) => {
    const k = key(v.x, v.y);
    if (!placed.has(k)) {
      const f = bend(v.x, v.y, v.h + SHEET / 2);
      const b = bend(v.x, v.y, v.h - SHEET / 2);
      // Plate to world: its face up (+y), its top edge away (-z).
      placed.set(k, { front: [f.x, f.z, -f.y], back: [b.x, b.z, -b.y], uv: uvOf(v.x, v.y) });
    }
    return placed.get(k);
  };

  const face = [];
  const faceUv = [];
  const bare = [];
  const edges = new Map();
  for (const [a, b, c] of tris) {
    const pa = place(a);
    const pb = place(b);
    const pc = place(c);
    face.push(...pa.front, ...pb.front, ...pc.front);
    faceUv.push(...pa.uv, ...pb.uv, ...pc.uv);
    bare.push(...pa.back, ...pc.back, ...pb.back);
    for (const [u, v] of [[a, b], [b, c], [c, a]]) edges.set(`${key(u.x, u.y)}|${key(v.x, v.y)}`, [u, v]);
  }
  // The cut edges: round the outline and the slots, where an edge has no partner.
  for (const [k, [u, v]] of edges) {
    const [ku, kv] = k.split('|');
    if (edges.has(`${kv}|${ku}`)) continue;
    const pu = place(u);
    const pv = place(v);
    bare.push(...pu.front, ...pu.back, ...pv.back, ...pu.front, ...pv.back, ...pv.front);
  }

  const positions = [...face, ...bare];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([...faceUv, ...new Array((bare.length / 3) * 2).fill(0.5)], 2));
  geo.addGroup(0, face.length / 3, 0);
  geo.addGroup(face.length / 3, bare.length / 3, 1);

  // Come to rest: turn it until its middle is as low as it can get over its lowest
  // point, as a bent sheet dropped on the ground settles.
  const pts = [];
  for (const { front, back } of placed.values()) pts.push(new THREE.Vector3(...front), new THREE.Vector3(...back));
  const centre = new THREE.Vector3();
  let total = 0;
  for (let i = 0; i < face.length; i += 9) {
    const a = new THREE.Vector3(face[i], face[i + 1], face[i + 2]);
    const b = new THREE.Vector3(face[i + 3], face[i + 4], face[i + 5]);
    const c = new THREE.Vector3(face[i + 6], face[i + 7], face[i + 8]);
    const ar = b.clone().sub(a).cross(c.clone().sub(a)).length();
    centre.addScaledVector(a.add(b).add(c), ar / 3);
    total += ar;
  }
  centre.divideScalar(total);
  const height = (rx, rz) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz));
    let low = Infinity;
    const v = new THREE.Vector3();
    for (const p of pts) low = Math.min(low, v.copy(p).applyQuaternion(q).y);
    return v.copy(centre).applyQuaternion(q).y - low;
  };
  let best = [0, 0];
  let lowest = height(0, 0);
  const search = (span, step, around) => {
    for (let rx = around[0] - span; rx <= around[0] + span + 1e-9; rx += step) {
      for (let rz = around[1] - span; rz <= around[1] + span + 1e-9; rz += step) {
        const hgt = height(rx, rz);
        if (hgt < lowest - 1e-9) {
          lowest = hgt;
          best = [rx, rz];
        }
      }
    }
  };
  search(0.8, 0.05, [0, 0]);
  search(0.06, 0.005, best);
  geo.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(best[0], 0, best[1])));

  const out = toCreasedNormals(geo, THREE.MathUtils.degToRad(22));
  out.computeBoundingBox();
  const mid = out.boundingBox.getCenter(new THREE.Vector3());
  out.translate(-mid.x, -mid.y, -mid.z).scale(0.001, 0.001, 0.001);
  out.computeBoundingBox();
  return { geo: out, groundY: out.boundingBox.max.y };
}

// Three ways it came off: a bottom corner folded up across the bolt hole, with a
// slight bow; creased across, twice; the right end rolled up toward the front.
const curl = (from, step, count, angle, lean = 0) =>
  Array.from({ length: count }, (_, i) => {
    const x = from + i * step;
    return { line: [[x + lean, HH + 10], [x - lean, -HH - 10]], angle };
  });

const SHAPES = [
  {
    folds: [
      { line: [[18, HH + 10], [30, -HH - 10]], angle: 9 },
      { line: [[-61, -HH - 10], [-153, 6]], angle: 112 },
    ],
  },
  {
    folds: [
      { line: [[-34, -HH - 10], [-22, HH + 10]], angle: 34 },
      { line: [[66, HH + 10], [54, -HH - 10]], angle: 16 },
    ],
  },
  {
    folds: curl(54, 17.5, 5, 19, 4),
  },
].map(plateGeometry);

// ---------------------------------------------------------------- the lettering

// A stroke font, one even stroke with round ends, like the dies plates are pressed
// with. Each glyph is [width, strokes] on a skeleton one unit tall (y down); a stroke
// is a list of points and arcs {a: [cx, cy, rx, ry, from, to, anticlockwise]} in
// degrees.
const arc = (cx, cy, rx, ry, from, to, back = false) => ({ a: [cx, cy, rx, ry, from, to, back] });
const GLYPHS = {
  ' ': [0.3, []],
  A: [0.62, [[[0, 1], [0.31, 0], [0.62, 1]], [[0.11, 0.66], [0.51, 0.66]]]],
  B: [0.54, [[[0, 0.48], [0, 0], [0.27, 0], arc(0.27, 0.24, 0.24, 0.24, -90, 90), [0, 0.48]], [[0, 0.48], [0.29, 0.48], arc(0.29, 0.74, 0.25, 0.26, -90, 90), [0, 1], [0, 0.48]]]],
  C: [0.56, [[arc(0.31, 0.5, 0.31, 0.5, -42, 42, true)]]],
  D: [0.56, [[[0, 0], [0.26, 0], arc(0.26, 0.3, 0.3, 0.3, -90, 0), [0.56, 0.7], arc(0.26, 0.7, 0.3, 0.3, 0, 90), [0, 1], [0, 0]]]],
  E: [0.48, [[[0.48, 0], [0, 0], [0, 1], [0.48, 1]], [[0, 0.49], [0.4, 0.49]]]],
  F: [0.48, [[[0.48, 0], [0, 0], [0, 1]], [[0, 0.49], [0.4, 0.49]]]],
  H: [0.56, [[[0, 0], [0, 1]], [[0.56, 0], [0.56, 1]], [[0, 0.5], [0.56, 0.5]]]],
  J: [0.46, [[[0.46, 0], [0.46, 0.72], arc(0.23, 0.72, 0.23, 0.28, 0, 180)]]],
  L: [0.46, [[[0, 0], [0, 1], [0.46, 1]]]],
  M: [0.7, [[[0, 1], [0, 0], [0.35, 0.72], [0.7, 0], [0.7, 1]]]],
  N: [0.58, [[[0, 1], [0, 0], [0.58, 1], [0.58, 0]]]],
  O: [0.58, [[arc(0.29, 0.3, 0.29, 0.3, 180, 360), [0.58, 0.7], arc(0.29, 0.7, 0.29, 0.3, 0, 180), [0, 0.3]]]],
  R: [0.56, [[[0, 1], [0, 0], [0.3, 0], arc(0.3, 0.26, 0.26, 0.26, -90, 90), [0, 0.52]], [[0.28, 0.52], [0.56, 1]]]],
  T: [0.56, [[[0, 0], [0.56, 0]], [[0.28, 0], [0.28, 1]]]],
  V: [0.6, [[[0, 0], [0.3, 1], [0.6, 0]]]],
  X: [0.58, [[[0, 0], [0.58, 1]], [[0.58, 0], [0, 1]]]],
  Y: [0.6, [[[0, 0], [0.3, 0.5], [0.6, 0]], [[0.3, 0.5], [0.3, 1]]]],
  0: [0.54, [[arc(0.27, 0.27, 0.27, 0.27, 180, 360), [0.54, 0.73], arc(0.27, 0.73, 0.27, 0.27, 0, 180), [0, 0.27]]]],
  1: [0.3, [[[0, 0.18], [0.3, 0], [0.3, 1]]]],
  2: [0.54, [[arc(0.27, 0.27, 0.27, 0.27, 198, 382), [0, 1], [0.54, 1]]]],
  3: [0.54, [[[0.02, 0], [0.52, 0], [0.2, 0.4], arc(0.25, 0.69, 0.29, 0.31, -100, 150)]]],
  4: [0.58, [[[0.42, 1], [0.42, 0], [0, 0.68], [0.58, 0.68]]]],
  5: [0.54, [[[0.5, 0], [0.05, 0], [0.02, 0.44], arc(0.26, 0.69, 0.28, 0.31, -122, 150)]]],
  6: [0.56, [[arc(0.28, 0.7, 0.28, 0.3, 0, 360)], [[0, 0.7], [0, 0.32], arc(0.28, 0.32, 0.28, 0.32, 180, 305)]]],
  7: [0.52, [[[0, 0], [0.52, 0], [0.16, 1]]]],
  8: [0.56, [[arc(0.28, 0.245, 0.24, 0.245, 0, 360)], [arc(0.28, 0.725, 0.28, 0.275, 0, 360)]]],
  9: [0.56, [[arc(0.28, 0.3, 0.28, 0.3, 0, 360)], [[0.56, 0.3], [0.56, 0.68], arc(0.28, 0.68, 0.28, 0.32, 0, 125)]]],
};

// Width of `words` set `cap` tall, before squeezing.
function measure(words, cap, { weight = 0.16, gap = 0.2 } = {}) {
  const s = cap * (1 - weight);
  const stroke = cap * weight;
  let width = stroke;
  [...words].forEach((ch, i) => {
    width += GLYPHS[ch][0] * s + (i ? stroke + gap * s : 0);
  });
  return width;
}

// Letter `words` with the left edge of the ink at x and the foot on `base`.
function letter(ctx, words, x, base, cap, { weight = 0.16, gap = 0.2, squeeze = 1, color }) {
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

// Centred on x, squeezed to fit `room` if need be.
function centred(ctx, words, x, base, cap, opts) {
  const width = measure(words, cap, opts) * (opts.squeeze ?? 1);
  const squeeze = (opts.squeeze ?? 1) * Math.min(1, (opts.room ?? Infinity) / width);
  const w = measure(words, cap, opts) * squeeze;
  letter(ctx, words, x - w / 2, base, cap, { ...opts, squeeze });
}

// ---------------------------------------------------------------- the print

const CREAM = '#eee8da';
const INDIGO = '#2f2d4e';
const MAROON = '#8a3a2d';
const SUN = '#e4b062';
const SKY = '#d5e1e3';
const RAYS = '#ece2c2';
const FAR = '#ddb898';
const MESA = '#c58466';
const FLOOR = '#b47258';

const PLATES = [
  { number: ['4TR', '582'], year: '26', month: 'DEC', sticker: '#4d7a68' },
  { number: ['JDX', '117'], year: '25', month: 'MAY', sticker: '#a9553f' },
  { number: ['8MV', '309'], year: '27', month: 'FEB', sticker: '#3f5d86' },
];

function shape(ctx, fill, points) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.closePath();
  ctx.fill();
}

// One plate, in millimetres from its top left corner (x across, y down).
function drawPlate(ctx, { number, year, month, sticker }) {
  const W = 2 * HW;
  const H = 2 * HH;
  ctx.fillStyle = CREAM;
  ctx.fillRect(-2, -2, W + 4, H + 4);
  // A pale sky down to the mesas.
  ctx.fillStyle = SKY;
  ctx.fillRect(-2, -2, W + 4, 100);

  // The picture strip: a sun coming up behind the mesas, behind the characters.
  const sx = W / 2 + 18;
  const sy = 96;
  for (let i = 0; i < 16; i++) {
    const a = Math.PI + (i / 15) * Math.PI;
    const w = 0.07;
    shape(ctx, RAYS, [
      [sx + Math.cos(a - w) * 40, sy + Math.sin(a - w) * 40],
      [sx + Math.cos(a) * 66, sy + Math.sin(a) * 62],
      [sx + Math.cos(a + w) * 40, sy + Math.sin(a + w) * 40],
    ]);
  }
  ctx.fillStyle = SUN;
  ctx.beginPath();
  ctx.arc(sx, sy, 34, 0, TAU);
  ctx.fill();
  shape(ctx, FAR, [[6, 112], [6, 100], [30, 99], [36, 94], [70, 93], [76, 100], [130, 102], [150, 97], [176, 98], [184, 104], [250, 103], [258, 96], [286, 95], [292, 101], [299, 101], [299, 112]]);
  shape(ctx, MESA, [
    [6, 120], [6, 92], [14, 90], [20, 82], [64, 81], [70, 88], [78, 90], [86, 104], [110, 108],
    [196, 108], [204, 98], [210, 86], [236, 85], [242, 96], [250, 99], [258, 108], [299, 109], [299, 120],
  ]);
  ctx.fillStyle = FLOOR;
  ctx.fillRect(6, 116, W - 12, 6);

  // The rim, pressed up and inked.
  ctx.strokeStyle = INDIGO;
  ctx.lineWidth = RIM + 2;
  ctx.beginPath();
  ctx.roundRect(RIM / 2 - 1, RIM / 2 - 1, W - RIM + 2, H - RIM + 2, RIM / 2);
  ctx.stroke();

  // The state, the number, the slogan.
  centred(ctx, 'ARROYO', W / 2, 28, 16, { color: MAROON, weight: 0.18, gap: 0.4, room: 150 });
  const cap = 60;
  const opts = { color: INDIGO, weight: 0.17, gap: 0.16, squeeze: 0.82 };
  const gapMid = 26;
  const left = measure(number[0], cap, opts) * opts.squeeze;
  const right = measure(number[1], cap, opts) * opts.squeeze;
  const x0 = W / 2 - (left + gapMid + right) / 2;
  letter(ctx, number[0], x0, 102, cap, opts);
  letter(ctx, number[1], x0 + left + gapMid, 102, cap, opts);
  // A little sun between the two halves, as the state stamps it.
  const mx = x0 + left + gapMid / 2;
  const my = 72;
  ctx.fillStyle = MAROON;
  ctx.beginPath();
  ctx.arc(mx, my, 4.2, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = MAROON;
  ctx.lineWidth = 1.3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    ctx.beginPath();
    ctx.moveTo(mx + Math.cos(a) * 6, my + Math.sin(a) * 6);
    ctx.lineTo(mx + Math.cos(a) * 8.6, my + Math.sin(a) * 8.6);
    ctx.stroke();
  }
  centred(ctx, 'LAND OF DRY HEAT', W / 2, 141, 8.5, { color: MAROON, weight: 0.18, gap: 0.3, room: 150 });

  // The year sticker, top right.
  ctx.fillStyle = sticker;
  ctx.beginPath();
  ctx.roundRect(255, 10, 34, 21, 1.5);
  ctx.fill();
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 0.7;
  ctx.strokeRect(257, 12, 30, 17);
  centred(ctx, month, 272, 18.5, 4.4, { color: CREAM, weight: 0.2, gap: 0.3 });
  centred(ctx, year, 272, 28, 8, { color: CREAM, weight: 0.2, gap: 0.25 });
}

const PRINT = canvasTexture(TW, TW, (ctx) => {
  PLATES.forEach((plate, i) => {
    ctx.save();
    ctx.translate(0, i * ROW);
    ctx.beginPath();
    ctx.rect(0, 0, TW, ROW);
    ctx.clip();
    ctx.scale(TW / (2 * HW), ROW / (2 * HH));
    drawPlate(ctx, plate);
    ctx.restore();
  });
});

const FACES = PLATES.map((_, i) => {
  const map = PRINT.clone();
  map.repeat.set(1, 1 / PLATES.length);
  map.offset.set(0, 1 - (i + 1) / PLATES.length);
  return kind('aluminium', { map, roughness: 0.48, metalness: 0.15 });
});
const BARE = kind('aluminium', { color: '#bcbfc0', roughness: 0.36, metalness: 0.75 });

// ---------------------------------------------------------------- a copy

export default function makeLicencePlate() {
  const face = pick(FACES);
  const { geo, groundY } = pick(SHAPES);
  const obj = new THREE.Mesh(geo, [face, BARE]);
  return { obj, groundY, lie: meta.lie };
}
