import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';

// A trucker cap, lost or dumped. Clean print: the caved crown and the bent brim
// are shape; the patch, the mesh weave and the stitching are print. Nothing is
// worn on.

export const meta = {
  name: 'baseball cap',
  ready: true,
  size: [0.257, 0.151, 0.21],
  lie: 'flat',
  notes: 'A trucker cap (foam front with a patch, mesh back, snap strap) crown up or upside down, crown caved in on one side or not, brim bent up or down. Brim toward +x, turned a little toward +z. One mesh, two draws (front and brim, mesh and strap; both fabric).',
};

// ---------------------------------------------------------------- measurements
// Built in millimetres: x forward (the brim), y up from the crown's lower edge,
// z across. Shrunk to metres at the end.

const DEG = Math.PI / 180;
const RX = 100; // the crown's lower edge, half its length
const RZ = 86; // and half its width
const HIGH = 112; // crown height to the button
const SHEAR = 0.14; // the top sits forward: the front stands up, the back slopes
const SHELL = 3; // from the outside of the crown to the inside
const EXP = 0.77; // how square the dome is (1 a plain ellipse)
const FRONT = 60; // the foam front runs this far round each way, in degrees
const GAP = { half: 25, high: 40 }; // the strap opening at the back

// Round the crown, in degrees from the front. Closer where the strap opening arches.
const THETAS = [-60, -45, -30, -15, 0, 15, 30, 45, 60, 80, 100, 120, 140, 155, 160, 168, 180, 192, 200, 205, 220, 240, 260, 280];
const OUT_ROWS = [0, 0.2, 0.4, 0.58, 0.74, 0.88]; // up the outside, then a fan to the button
const IN_ROWS = [0, 0.3, 0.6, 0.85];

// How high the lower edge is at `deg`: the arch of the strap opening.
function edgeHeight(deg) {
  const d = Math.abs((((deg % 360) + 360) % 360) - 180);
  return d < GAP.half ? GAP.high * Math.sqrt(1 - (d / GAP.half) ** 2) : 0;
}

// A point on the crown, `t` from the lower edge (0) to the button (1).
function crownPoint(deg, t, inset = 0) {
  const a = t * Math.PI / 2;
  const r = Math.pow(Math.max(0, Math.cos(a)), EXP);
  const u = Math.pow(Math.sin(a), EXP);
  const b = edgeHeight(deg);
  const y = b + (HIGH - inset - b) * u;
  const th = deg * DEG;
  return new THREE.Vector3((RX - inset) * r * Math.cos(th) + SHEAR * y, y, (RZ - inset) * r * Math.sin(th));
}

// How far up the front each t is, 0..1 by distance: the print's rows.
const ALONG = (() => {
  const n = 96;
  const d = [0];
  for (let i = 1; i <= n; i++) d.push(d[i - 1] + crownPoint(0, i / n).distanceTo(crownPoint(0, (i - 1) / n)));
  return { n, d, total: d[n] };
})();
const along = (t) => {
  const f = t * ALONG.n;
  const i = Math.min(ALONG.n - 1, Math.floor(f));
  return (ALONG.d[i] + (ALONG.d[i + 1] - ALONG.d[i]) * (f - i)) / ALONG.total;
};

// The brim: `w` across (-1..1, the ends meeting the crown at +-BRIM_TO degrees),
// `s` out from the crown (0..1).
const BRIM_TO = 78;
const BRIM_LEN = 80; // out from the crown at the middle
const BRIM_TUCK = 8; // how far its inner edge sits inside the crown
const BRIM_THICK = 3;
const PITCH = 0.08; // the brim slopes down a little...
const CURVE = 0.62; // ...and much more toward its sides
const BRIM_W = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
const BRIM_S = [0, 0.4, 0.7, 1];
const FOLD = 0.4; // where a bent brim is creased

function brimPoint(w, s, top) {
  const th = w * BRIM_TO * DEG;
  const c = Math.cos(th);
  const sn = Math.sin(th);
  const n = new THREE.Vector2(c / RX, sn / RZ).normalize(); // out from the crown's edge
  const dir = n.lerp(new THREE.Vector2(1, 0), 0.55).normalize();
  const reach = (BRIM_LEN + BRIM_TUCK) * Math.sqrt(Math.max(0, 1 - Math.abs(w) ** 2.2));
  const x = (RX - BRIM_TUCK) * c + dir.x * reach * s;
  const z = (RZ - BRIM_TUCK) * sn + dir.y * reach * s;
  const y = (top ? BRIM_THICK : 0) - s * reach * (PITCH + CURVE * w * w);
  const p = new THREE.Vector3(x, y, z);
  Object.assign(p, { part: 'brim', w, s, reach, dir });
  return p;
}

// ---------------------------------------------------------------- where the print is

// The front sheet, 256 square: the foam front (rows 0-140), the brim's top
// (140-200) and underside (202-236), and plain swatches along the bottom.
const FW = 256;
const FH = 140;
const uvF = (col, row) => [col / 256, 1 - row / 256];
const PLAIN = uvF(32, 247);
const LINING = uvF(96, 247);
// The mesh sheet, 256 by 128: the weave (rows 0-112), the strap and the binding.
const MH = 112;
const uvM = (col, row) => [col / 256, 1 - row / 128];
const STRAP = uvM(64, 121);
const BINDING = uvM(192, 121);

const isFront = (deg) => deg >= -FRONT - 1e-6 && deg <= FRONT + 1e-6;
// Reads left to right seen from in front: +z is the viewer's left.
const frontUv = (deg, t) => uvF(((FRONT - deg) / (2 * FRONT)) * FW, FH * (1 - along(t)));
const meshUv = (deg, t) => uvM((((deg < FRONT ? deg + 360 : deg) - FRONT) / (360 - 2 * FRONT)) * 256, MH * (1 - along(t)));

// ---------------------------------------------------------------- shape

// Triangle soup in two runs: 0 the front and brim, 1 the mesh and strap. Each
// triangle is turned to face `want`, worked out on the shape before it was damaged.
function soup() {
  const runs = [[], []];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const tri = (mat, want, p, q, r) => {
    a.subVectors(q.p, p.p);
    b.subVectors(r.p, p.p);
    a.cross(b);
    if (a.lengthSq() < 1e-4) return;
    if (a.dot(want) < 0) runs[mat].push(p, r, q);
    else runs[mat].push(p, q, r);
  };
  const quad = (mat, want, p, q, r, s) => {
    tri(mat, want, p, q, r);
    tri(mat, want, p, r, s);
  };
  return { runs, tri, quad };
}
const corner = (p, uv) => ({ p, uv });
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);

function crown(s3) {
  const n = THETAS.length;
  const apexOut = crownPoint(0, 1);
  const apexIn = crownPoint(0, 1, SHELL);
  const grid = (rows, inset) => rows.map((t) => THETAS.map((deg) => crownPoint(deg, t, inset)));
  const outer = grid(OUT_ROWS, 0);
  const inner = grid(IN_ROWS, SHELL);
  apexIn.part = 'inner';
  for (const row of inner) for (const p of row) p.part = 'inner';
  // Out from the crown: away from a point low on its axis.
  const outward = (p) => p.clone().sub(new THREE.Vector3(SHEAR * p.y, -30, 0));
  for (const [rows, pts, apex, side] of [[OUT_ROWS, outer, apexOut, 1], [IN_ROWS, inner, apexIn, -1]]) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const d0 = THETAS[i];
      const d1 = j === 0 ? THETAS[0] + 360 : THETAS[j];
      const front = isFront(d0) && isFront(d1);
      const mat = front ? 0 : 1;
      const uv = (deg, t) => (side < 0 && front ? LINING : front ? frontUv(deg, t) : meshUv(deg, t));
      for (let r = 0; r < rows.length; r++) {
        const t0 = rows[r];
        const t1 = r + 1 < rows.length ? rows[r + 1] : 1;
        const a = corner(pts[r][i], uv(d0, t0));
        const b = corner(pts[r][j], uv(d1, t0));
        const want = outward(pts[r][i].clone().add(pts[r][j]).multiplyScalar(0.5)).multiplyScalar(side);
        if (r + 1 < rows.length) {
          s3.quad(mat, want, a, b, corner(pts[r + 1][j], uv(d1, t1)), corner(pts[r + 1][i], uv(d0, t1)));
        } else {
          s3.tri(mat, side > 0 ? UP : DOWN, a, b, corner(apex, uv((d0 + d1) / 2, 1)));
        }
      }
    }
  }
  // The lower edge, outside to inside: the sweatband in front, binding behind.
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const front = isFront(THETAS[i]) && isFront(j === 0 ? 360 : THETAS[j]);
    const swatch = front ? LINING : BINDING;
    const want = outer[0][i].clone().sub(outer[1][i]);
    s3.quad(front ? 0 : 1, want, corner(outer[0][i], swatch), corner(outer[0][j], swatch), corner(inner[0][j], swatch), corner(inner[0][i], swatch));
  }
  // The button on top.
  const ring = (r, dy) => Array.from({ length: 8 }, (_, k) => {
    const a = (k / 8) * TAU;
    return apexOut.clone().add(new THREE.Vector3(Math.cos(a) * r, dy, Math.sin(a) * r));
  });
  const base = ring(9, -1.5);
  const mid = ring(6.5, 2.5);
  const top = apexOut.clone().add(new THREE.Vector3(0, 4.5, 0));
  for (let k = 0; k < 8; k++) {
    const l = (k + 1) % 8;
    const out = base[k].clone().add(base[l]).sub(apexOut).sub(apexOut);
    s3.quad(0, out, corner(base[k], PLAIN), corner(base[l], PLAIN), corner(mid[l], PLAIN), corner(mid[k], PLAIN));
    s3.tri(0, UP, corner(mid[k], PLAIN), corner(mid[l], PLAIN), corner(top, PLAIN));
  }
}

// The snap strap across the bottom of the opening, just inside the crown.
function strap(s3) {
  const degs = [150, 160, 168, 180, 192, 200, 210];
  const at = (deg, y, inset) => {
    const th = deg * DEG;
    return new THREE.Vector3((RX - inset) * Math.cos(th) + SHEAR * y, y, (RZ - inset) * Math.sin(th));
  };
  const rows = degs.map((deg) => [at(deg, 16, 0.6), at(deg, 3, 0.6), at(deg, 3, 2.6), at(deg, 16, 2.6)]);
  for (let i = 0; i < degs.length - 1; i++) {
    const A = rows[i];
    const B = rows[i + 1];
    const out = A[0].clone().setY(0);
    const faces = [[0, 1, out], [1, 2, DOWN], [2, 3, out.clone().negate()], [3, 0, UP]];
    for (const [p, q, want] of faces) {
      s3.quad(1, want, corner(A[p], STRAP), corner(B[p], STRAP), corner(B[q], STRAP), corner(A[q], STRAP));
    }
  }
}

function brim(s3) {
  const topUv = (w, s) => uvF(((1 - w) / 2) * 256, 140 + s * 60);
  const underUv = (w, s) => uvF(((1 - w) / 2) * 256, 202 + s * 34);
  const top = BRIM_S.map((s) => BRIM_W.map((w) => brimPoint(w, s, true)));
  const bottom = BRIM_S.map((s) => BRIM_W.map((w) => brimPoint(w, s, false)));
  for (let r = 0; r < BRIM_S.length - 1; r++) {
    for (let i = 0; i < BRIM_W.length - 1; i++) {
      const [w0, w1] = [BRIM_W[i], BRIM_W[i + 1]];
      const [s0, s1] = [BRIM_S[r], BRIM_S[r + 1]];
      s3.quad(0, UP, corner(top[r][i], topUv(w0, s0)), corner(top[r][i + 1], topUv(w1, s0)), corner(top[r + 1][i + 1], topUv(w1, s1)), corner(top[r + 1][i], topUv(w0, s1)));
      s3.quad(0, DOWN, corner(bottom[r][i], underUv(w0, s0)), corner(bottom[r][i + 1], underUv(w1, s0)), corner(bottom[r + 1][i + 1], underUv(w1, s1)), corner(bottom[r + 1][i], underUv(w0, s1)));
    }
  }
  // Round the edge, and the inner edge tucked inside the crown.
  const last = BRIM_S.length - 1;
  for (let i = 0; i < BRIM_W.length - 1; i++) {
    const out = top[last][i].dir.clone();
    const want = new THREE.Vector3(out.x, 0, out.y);
    s3.quad(0, want, corner(top[last][i], PLAIN), corner(top[last][i + 1], PLAIN), corner(bottom[last][i + 1], PLAIN), corner(bottom[last][i], PLAIN));
    s3.quad(0, want.clone().negate(), corner(top[0][i], PLAIN), corner(top[0][i + 1], PLAIN), corner(bottom[0][i + 1], PLAIN), corner(bottom[0][i], PLAIN));
  }
}

// ---------------------------------------------------------------- damage and rest

// A crown caved in round `at` degrees, `up` of the way to the button: the part of
// the shell beyond a cut `deep` below its surface is pushed through to the inside,
// as a thin dome buckles, leaving a fold round the edge. `press` 2 turns it fully
// inside out, less leaves it part flattened.
const FOLD_ROUND = 10;
function caveIn(p, cave) {
  if (!cave || p.part === 'brim') return;
  const centre = crownPoint(cave.at, cave.up);
  const e = 0.01;
  const across = crownPoint(cave.at + e, cave.up).sub(crownPoint(cave.at - e, cave.up));
  const upward = crownPoint(cave.at, cave.up + e).sub(crownPoint(cave.at, cave.up - e));
  const normal = across.cross(upward).normalize();
  if (normal.dot(centre.clone().setY(centre.y + 30)) < 0) normal.negate();
  // The inside skin folds about a cut one shell further in, so it stays inside.
  const cut = cave.deep + (p.part === 'inner' ? SHELL : 0);
  const h = p.clone().sub(centre).dot(normal) + cut;
  // A rounded fold rather than a sharp one: the grid is too coarse to follow a crease.
  const k = FOLD_ROUND;
  const soft = h >= k ? h : h <= -k ? 0 : (h + k) ** 2 / (4 * k);
  p.addScaledVector(normal, -cave.press * soft);
}

// A brim bent up (+) or down (-) along a crease, more toward one corner.
function bendBrim(p, bend) {
  if (!bend || p.part !== 'brim' || p.s <= FOLD) return;
  const a = bend.angle * (1 + bend.lean * p.w);
  const out = (p.s - FOLD) * p.reach;
  p.y += out * Math.sin(a);
  p.x -= p.dir.x * out * (1 - Math.cos(a));
  p.z -= p.dir.y * out * (1 - Math.cos(a));
}

// Turned about z until it rests on both the crown and the brim, unless the brim
// is clear of the ground anyway.
function rest(points, upsideDown) {
  const gap = (a) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    let brimLow = Infinity;
    let crownLow = Infinity;
    for (const p of points) {
      const y = p.x * s + p.y * c;
      if (p.part === 'brim') brimLow = Math.min(brimLow, y);
      else crownLow = Math.min(crownLow, y);
    }
    return brimLow - crownLow;
  };
  if (!upsideDown && gap(0) >= 0) return 0;
  let lo = upsideDown ? -0.9 : 0;
  let hi = 0.9;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (gap(m) < 0) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

const FACING = -25 * DEG; // the brim turned this far toward +z

function capGeometry(spec) {
  const s3 = soup();
  crown(s3);
  strap(s3);
  brim(s3);

  const corners = s3.runs.flat();
  const seen = new Map();
  for (const c of corners) {
    if (seen.has(c.p)) continue;
    const p = c.p.clone();
    p.part = c.p.part;
    caveIn(p, spec.cave);
    Object.assign(p, { w: c.p.w, s: c.p.s, reach: c.p.reach, dir: c.p.dir });
    bendBrim(p, spec.bend);
    if (spec.down) p.set(p.x, -p.y, -p.z);
    seen.set(c.p, p);
  }
  const points = [...seen.values()];
  const tilt = rest(points, spec.down);
  const turn = new THREE.Euler(0, FACING, tilt, 'YXZ');
  for (const p of points) p.applyEuler(turn);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap((c) => seen.get(c.p).toArray()), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(corners.flatMap((c) => c.uv), 2));
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  const centre = box.getCenter(new THREE.Vector3());
  const halfHeight = (box.max.y - box.min.y) / 2;
  geo.translate(-centre.x, -centre.y, -centre.z);
  // Smoothed while still in millimetres: the helper rounds corners to 0.01 units.
  const smooth = toCreasedNormals(geo, 38 * DEG).scale(0.001, 0.001, 0.001);
  smooth.clearGroups();
  smooth.addGroup(0, s3.runs[0].length, 0);
  smooth.addGroup(s3.runs[0].length, s3.runs[1].length, 1);
  smooth.userData.groundY = halfHeight * 0.001;
  return smooth;
}

const SHAPES = [
  { cave: { at: 125, up: 0.75, deep: 20, press: 1.8 }, bend: { angle: 0.8, lean: 0.9 } },
  { cave: { at: -150, up: 0.65, deep: 22, press: 2 }, bend: { angle: -0.6, lean: -0.4 } },
  { down: true, cave: { at: -100, up: 0.5, deep: 22, press: 1.7 } },
  { cave: { at: 95, up: 0.5, deep: 30, press: 1.9 }, bend: { angle: 0.85, lean: 0.5 } },
  { down: true, bend: { angle: -0.75, lean: 0.5 } },
  { cave: { at: 50, up: 0.7, deep: 18, press: 2 }, bend: { angle: -0.45, lean: -0.7 } },
];
const GEOS = SHAPES.map(capGeometry);

// ---------------------------------------------------------------- the print

// The foam front, drawn in millimetres about the patch's middle: x to the
// viewer's right, y down.
const PATCH_UP = 52; // the patch's middle, up the front from the lower edge
function frontFrame(ctx) {
  const t = (() => {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 30; i++) {
      const m = (lo + hi) / 2;
      if (along(m) * ALONG.total < PATCH_UP) lo = m;
      else hi = m;
    }
    return lo;
  })();
  // Width of the front at that height, round the crown.
  let wide = 0;
  for (let d = -FRONT; d < FRONT; d += 2) wide += crownPoint(d, t).distanceTo(crownPoint(d + 2, t));
  ctx.translate(FW / 2, FH * (1 - PATCH_UP / ALONG.total));
  ctx.scale(FW / wide, FH / ALONG.total);
}

const roundRect = (ctx, x, y, w, h, r) => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
};
function words(ctx, text, x, y, size, fill, max) {
  ctx.font = `bold ${size}px sans-serif`;
  ctx.fillStyle = fill;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y, max);
}

const PATCHES = {
  // A feed store: an oval patch, a sheaf of wheat and the name.
  feed(ctx) {
    ctx.fillStyle = '#6d4c30';
    ctx.beginPath();
    ctx.ellipse(0, 0, 44, 27, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#e4d9bb';
    ctx.beginPath();
    ctx.ellipse(0, 0, 41.5, 24.5, 0, 0, TAU);
    ctx.fill();
    // The wheat.
    ctx.save();
    ctx.translate(-27, 3);
    ctx.strokeStyle = '#8a6a32';
    ctx.lineWidth = 1.1;
    for (const lean of [-0.28, 0, 0.28]) {
      ctx.save();
      ctx.rotate(lean);
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.lineTo(0, -6);
      ctx.stroke();
      ctx.fillStyle = '#b88d3e';
      for (let k = 0; k < 4; k++) {
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(side * 1.6, -6 - k * 3.2, 1.4, 2.4, side * 0.4, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    ctx.fillStyle = '#6d4c30';
    ctx.fillRect(-3.5, 6, 7, 2.2);
    ctx.restore();
    words(ctx, "DUSTY'S", 8, -6, 14, '#6d4c30', 54);
    words(ctx, 'FEED & SEED', 8, 7, 7.5, '#4f6b3d', 54);
    words(ctx, 'EST. 1961', 8, 15.5, 4.5, '#6d4c30', 40);
  },
  // A tyre shop: a mustard patch, a tyre and the name.
  tire(ctx) {
    ctx.fillStyle = '#3d3a36';
    roundRect(ctx, -45, -26, 90, 52, 7);
    ctx.fill();
    ctx.fillStyle = '#c79f4c';
    roundRect(ctx, -42.5, -23.5, 85, 47, 5);
    ctx.fill();
    // A flat-topped mesa along the top.
    ctx.fillStyle = '#b0563d';
    ctx.beginPath();
    ctx.moveTo(-5, -9);
    ctx.lineTo(3, -19);
    ctx.lineTo(26, -19);
    ctx.lineTo(31, -13);
    ctx.lineTo(38, -13);
    ctx.lineTo(41, -9);
    ctx.fill();
    ctx.save();
    ctx.translate(-24, 1);
    ctx.fillStyle = '#4a4846';
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#c79f4c';
    for (let k = 0; k < 16; k++) {
      ctx.save();
      ctx.rotate((k / 16) * TAU);
      ctx.fillRect(-1, -17.5, 2, 3);
      ctx.restore();
    }
    ctx.fillStyle = '#9d9a92';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#4a4846';
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 4.6, Math.sin(a) * 4.6, 1.1, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    words(ctx, 'MESA', 17, 3, 17, '#3d3a36', 50);
    words(ctx, 'TIRE & LUBE', 17, 16, 6.5, '#3d3a36', 50);
  },
  // A bait shop: a sky-blue patch, a fish and the name.
  bait(ctx) {
    ctx.fillStyle = '#3c4a5a';
    roundRect(ctx, -45, -26, 90, 52, 12);
    ctx.fill();
    ctx.fillStyle = '#a9bcc2';
    roundRect(ctx, -42.5, -23.5, 85, 47, 10);
    ctx.fill();
    words(ctx, 'BIG SKY', 0, -14, 12, '#3c4a5a', 72);
    ctx.save();
    ctx.translate(-2, 2);
    ctx.fillStyle = '#6b7a45';
    ctx.beginPath();
    ctx.ellipse(0, 0, 21, 7.5, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(29, -7);
    ctx.lineTo(27, 0);
    ctx.lineTo(29, 7);
    ctx.fill();
    ctx.fillStyle = '#c9b27a';
    ctx.beginPath();
    ctx.ellipse(-2, 2.5, 15, 3, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#e8e2cf';
    ctx.beginPath();
    ctx.arc(-14, -1.5, 1.8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#2e3236';
    ctx.beginPath();
    ctx.arc(-14, -1.5, 0.9, 0, TAU);
    ctx.fill();
    ctx.restore();
    words(ctx, 'BAIT & TACKLE', 0, 16.5, 7, '#3c4a5a', 72);
  },
};

const CAMO = ['#7a7752', '#5a5d3d', '#8f7f58', '#3e3a2c'];
// Seeded, so the camouflage is the same every time.
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}
function camo(ctx, x, y, w, h) {
  const rnd = seeded(7);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = CAMO[0];
  ctx.fillRect(x, y, w, h);
  for (const colour of CAMO.slice(1)) {
    ctx.fillStyle = colour;
    for (let k = 0; k < 16; k++) {
      ctx.beginPath();
      const cx = x + rnd() * w;
      const cy = y + rnd() * h;
      for (let a = 0; a < 7; a++) {
        const r = 6 + rnd() * 9;
        const ang = (a / 7) * TAU;
        ctx.lineTo(cx + Math.cos(ang) * r * 1.5, cy + Math.sin(ang) * r);
      }
      ctx.fill();
    }
  }
  ctx.restore();
}

function stitches(ctx, colour, path) {
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 0.8;
  ctx.setLineDash([2, 1.4]);
  ctx.beginPath();
  path();
  ctx.stroke();
  ctx.restore();
}

function frontSheet({ front, under, thread, patch }) {
  return canvasTexture(256, 256, (ctx) => {
    const fill = (x, y, w, h) => {
      if (front === 'camo') camo(ctx, x, y, w, h);
      else {
        ctx.fillStyle = front;
        ctx.fillRect(x, y, w, h);
      }
    };
    fill(0, 0, 256, 202);
    // Stitching down the edges of the front, where it meets the mesh.
    stitches(ctx, thread, () => {
      for (const x of [3, 253]) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, FH);
      }
    });
    ctx.save();
    frontFrame(ctx);
    PATCHES[patch](ctx);
    ctx.restore();
    // Rows of stitching round the brim.
    stitches(ctx, thread, () => {
      for (const s of [0.6, 0.68, 0.76, 0.84, 0.92]) {
        ctx.moveTo(0, 140 + s * 60);
        ctx.lineTo(256, 140 + s * 60);
      }
    });
    ctx.fillStyle = under;
    ctx.fillRect(0, 202, 256, 34);
    ctx.fillStyle = front === 'camo' ? CAMO[0] : front;
    ctx.fillRect(0, 236, 64, 20);
    ctx.fillStyle = '#d8d2c2';
    ctx.fillRect(64, 236, 192, 20);
  });
}

// Darker: the inside of the cap showing through the holes of the mesh.
function shade(hex, by) {
  const c = new THREE.Color(hex);
  return `#${c.lerp(new THREE.Color('#1e1d1b'), by).getHexString()}`;
}

function meshSheet({ mesh }) {
  return canvasTexture(256, 128, (ctx) => {
    ctx.fillStyle = mesh;
    ctx.fillRect(0, 0, 256, 128);
    // A dense square weave.
    ctx.fillStyle = shade(mesh, 0.5);
    for (let y = 0; y < MH; y += 3) {
      for (let x = (y / 3) % 2 ? 1.5 : 0; x < 256; x += 3) ctx.fillRect(x + 0.6, y + 0.6, 1.8, 1.8);
    }
    // Seam tape where the panels meet, and binding round the lower edge.
    ctx.fillStyle = mesh;
    for (const x of [0, 64, 192, 253]) ctx.fillRect(x, 0, 3, MH);
    ctx.fillRect(0, MH - 3, 256, 3);
    stitches(ctx, shade(mesh, 0.35), () => {
      for (const x of [1.5, 65.5, 193.5, 254.5]) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, MH);
      }
    });
    ctx.fillStyle = '#3b3a37';
    ctx.fillRect(0, MH, 128, 16);
  });
}

const SKINS = [
  { front: '#b8a27a', mesh: '#5b4a37', under: '#b8a27a', thread: '#8e7a56', patch: 'feed' },
  { front: '#a5413a', mesh: '#ddd7c8', under: '#a5413a', thread: '#7f2f2a', patch: 'tire' },
  { front: '#2f3c58', mesh: '#d9d3c4', under: '#5d6b55', thread: '#4a5878', patch: 'bait' },
  { front: '#e2ddcf', mesh: '#34425e', under: '#5d6b55', thread: '#b9b2a0', patch: 'feed' },
  { front: 'camo', mesh: '#56603f', under: '#56603f', thread: '#6a6a48', patch: 'bait' },
  { front: '#e2ddcf', mesh: '#a5413a', under: '#a5413a', thread: '#b9b2a0', patch: 'tire' },
  { front: '#a5413a', mesh: '#2f3c58', under: '#5d6b55', thread: '#7f2f2a', patch: 'bait' },
];

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

const MATERIALS = SKINS.map((skin) => [
  kind('fabric', { map: frontSheet(skin), roughness: 0.92 }),
  kind('fabric', { map: meshSheet(skin), roughness: 0.95 }),
]);

export default function makeBaseballCap() {
  const geo = pick(GEOS);
  const materials = pick(MATERIALS);
  const obj = new THREE.Mesh(geo, materials);
  return { obj, groundY: geo.userData.groundY, lie: meta.lie };
}
