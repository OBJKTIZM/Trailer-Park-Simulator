import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, shadows } from '../../util.js';
import { roundedBox } from '../junk/kit.js';

// A blue 4 cubic yard front-load dumpster, the kind a truck lifts over its cab by
// the fork pockets on its sides. Steel box with a sloped front, two black plastic
// lids hinged along the top back edge, ribs, corner posts, fork pockets and two
// bare steel skids. A few years old: a dent at the left front corner and two along
// the bottom edge of the front, the right lid not quite flat, the left lid flipped
// all the way over and hanging down the back with its end on the sand. Clean print
// only: the shared weathering layer does the rest.

export const meta = {
  name: 'dumpster',
  ready: true,
  size: [1.83, 1.5, 2.47],
  notes:
    'The body is 1.83 wide (fork pockets) by 1.63 front to back (z -0.83 to +0.83) and 1.50 tall at the back; size is larger front to back because the left lid, flipped over, hangs down behind it to z -1.64 with its end on the sand: keep that clear, and the front (+z) clear for the truck. parts.lids is [left, right], each an Object3D on its hinge pin: turn about x, 0 shut, negative opens (the front edge rises and swings back over the pin); LID_ANGLES.open (about -4.37 rad) is all the way over. The left lid starts there, the right at -0.012 (shut but not quite flat). parts.mouth is the opening inside the walls; parts.floor (0.13) the floor inside. Three meshes, four draws, one 1024 px texture.',
};

// ------------------------------------------------------------------ the body
// Seen from the side (z forward, y up) the body is a five-sided profile: the back
// wall, the floor, the lower front leaning out as it rises, a short upper front
// band that leans out a little more, and the top falling toward the front.
const W = 0.815; // half the width of the body walls (the fork pockets stand out beyond)
const T = 0.03; // from the outside skin to the inside one
const ZB = -0.76; // the back wall
const Y0 = 0.1; // the underside of the floor (the skids are below it)
const ZF0 = 0.28; // the front's bottom edge, set back under the body
const ZK = 0.745; // the knee: where the sloped front meets the upper band
const YK = 0.78;
const ZF = 0.77; // the top front edge
const YB = 1.43; // the top of the back wall
const SLOPE = 0.145; // the top falls this much for every metre toward the front
const yTop = (z) => YB - SLOPE * (z - ZB);
const ySlope = (z) => Y0 + ((YK - Y0) * (z - ZF0)) / (ZK - ZF0);
const FLOOR = Y0 + T;

const RAIL_UP = 0.012; // the top rail stands this far above the rim: the lids sit on it
const POCKET = { y0: 1.0, y1: 1.14, out: 0.1, z0: -0.72, z1: 0.76, t: 0.008 };

// The outside profile, anticlockwise with z to the right and y up.
const OUTER = [
  [ZB, Y0], // back bottom
  [ZF0, Y0], // front bottom
  [ZK, YK], // knee
  [ZF, yTop(ZF)], // front top
  [ZB, YB], // back top
];

// The inside profile: every edge moved in by T but the top, which is the opening.
const INNER = (() => {
  const shift = [T, T, T, 0, T];
  const lines = OUTER.map((p, i) => {
    const q = OUTER[(i + 1) % OUTER.length];
    const d = [q[0] - p[0], q[1] - p[1]];
    const len = Math.hypot(...d);
    const n = [-d[1] / len, d[0] / len]; // the inward side of an anticlockwise loop
    return { p: [p[0] + n[0] * shift[i], p[1] + n[1] * shift[i]], d };
  });
  return lines.map((b, i) => {
    const a = lines[(i + lines.length - 1) % lines.length];
    const den = a.d[0] * b.d[1] - a.d[1] * b.d[0];
    const t = ((b.p[0] - a.p[0]) * b.d[1] - (b.p[1] - a.p[1]) * b.d[0]) / den;
    return [a.p[0] + a.d[0] * t, a.p[1] + a.d[1] * t];
  });
})();

// ------------------------------------------------------------------ the print
// One 1024 px sheet. Top band: the upper front. Under it: the sloped front. Bottom
// left: the warning panel on the right-hand side. Bottom right: plain paint, where
// every unprinted face samples. Rects are [u0, v0, u1, v1].
const PX = 512; // the sheet is drawn at twice this
const BAND = [0, 0.8, 1, 1];
const FRONT = [0, 0.42, 1, 0.8];
const DECAL = { z0: -0.5, z1: -0.08, y0: 0.4, y1: 0.92 };
const PANEL = [0, 0, ((DECAL.z1 - DECAL.z0) / (DECAL.y1 - DECAL.y0)) * 0.4, 0.4];
const PLAIN = [0.78, 0.18];

const BLUE = '#3a6b9c'; // a muted mid blue, as painted
const INK = '#ecebe3'; // white stencil paint
const STENCIL = 'Impact, "Arial Narrow", "DIN Condensed", sans-serif';

// Where a stencil letter has its bridges: a gap cut at this fraction of its width.
const BRIDGE = { O: 0.5, Q: 0.5, 0: 0.5, 6: 0.5, 8: 0.5, 9: 0.5, C: 0.5, G: 0.5, S: 0.5, U: 0.5, D: 0.4, B: 0.4, P: 0.4, R: 0.4 };

function drawSheet(ctx) {
  ctx.fillStyle = BLUE;
  ctx.fillRect(0, 0, PX, PX);

  // Draw into one rect in centimetres of the real surface, so the print keeps
  // its proportions however the rect is stretched.
  const inRect = ([u0, v0, u1, v1], wCm, hCm, draw) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(u0 * PX, (1 - v1) * PX, (u1 - u0) * PX, (v1 - v0) * PX);
    ctx.clip();
    ctx.translate(u0 * PX, (1 - v1) * PX);
    ctx.scale(((u1 - u0) * PX) / wCm, ((v1 - v0) * PX) / hCm);
    draw();
    ctx.restore();
  };

  // Stencil capitals, centred on x, sitting on `base`, `cap` cm tall, squeezed
  // to fit `maxW` if they would not.
  const stencil = (text, x, base, cap, maxW, { spacing = 0.08 } = {}) => {
    const size = cap / 0.79; // Impact's capitals are about 0.79 of its size
    ctx.font = `${size}px ${STENCIL}`;
    const widths = [...text].map((ch) => ctx.measureText(ch).width);
    const gap = size * spacing;
    const total = widths.reduce((a, b) => a + b, 0) + gap * (text.length - 1);
    const squeeze = Math.min(1, maxW / total);
    ctx.save();
    ctx.translate(x - (total * squeeze) / 2, base);
    ctx.scale(squeeze, 1);
    let at = 0;
    [...text].forEach((ch, i) => {
      ctx.fillStyle = INK;
      ctx.fillText(ch, at, 0);
      if (BRIDGE[ch] !== undefined) {
        ctx.fillStyle = BLUE;
        const cut = Math.max(0.35, cap * 0.07);
        ctx.fillRect(at + widths[i] * BRIDGE[ch] - cut / 2, -cap * 1.1, cut, cap * 1.2);
      }
      at += widths[i] + gap;
    });
    ctx.restore();
  };

  // The upper front band: the hauler's name.
  const bandW = 2 * W * 100;
  const bandH = Math.hypot(ZF - ZK, yTop(ZF) - YK) * 100;
  inRect(BAND, bandW, bandH, () => {
    stencil('SUNDOWN DISPOSAL', bandW / 2, 27, 17, 128);
    ctx.fillStyle = INK;
    ctx.fillRect(18, 32.5, bandW - 36, 1.6);
    stencil('ROLL-OFF  ·  FRONT LOAD  ·  SINCE 1987', bandW / 2, 39.5, 4.2, 110, { spacing: 0.12 });
  });

  // The sloped front: a setting sun, the phone number and the size.
  const frontW = 2 * W * 100;
  const frontH = Math.hypot(ZK - ZF0, YK - Y0) * 100;
  inRect(FRONT, frontW, frontH, () => {
    // The sun: half a disc on a line, with rays.
    const sx = 30;
    const sy = 38;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(sx, sy, 11, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    for (let k = 0; k < 7; k++) {
      const a = Math.PI + (Math.PI * (k + 0.5)) / 7;
      ctx.save();
      ctx.translate(sx + Math.cos(a) * 14.5, sy + Math.sin(a) * 14.5);
      ctx.rotate(a + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(-1.6, 0);
      ctx.lineTo(1.6, 0);
      ctx.lineTo(0, -6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.fillRect(sx - 18, sy + 2, 36, 2.2);
    ctx.fillRect(sx - 13, sy + 6.2, 26, 1.6);
    ctx.fillRect(sx - 8, sy + 9.6, 16, 1.2);

    stencil('CALL FOR SERVICE', 80, 30, 5, 50, { spacing: 0.1 });
    stencil('555-0147', 80, 46, 12, 52);
    stencil('4 YD', 136, 46, 19, 30);
    stencil('No 4417', 136, 58, 4.5, 22, { spacing: 0.1 });
  });

  // The warning panel on the right-hand side, between two ribs.
  const panelW = (DECAL.z1 - DECAL.z0) * 100;
  const panelH = (DECAL.y1 - DECAL.y0) * 100;
  inRect(PANEL, panelW, panelH, () => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.roundRect(2, 2, panelW - 4, panelH - 4, 2);
    ctx.stroke();
    stencil('WARNING', panelW / 2, 10.5, 5, 30);
    ctx.fillStyle = INK;
    ctx.fillRect(5, 13, panelW - 10, 0.7);
    stencil('DO NOT PUSH', panelW / 2, 21, 4.6, 34);
    stencil('NO HOT ASHES', panelW / 2, 29, 4.6, 34);
    stencil('KEEP LIDS CLOSED', panelW / 2, 36, 3.2, 34);
    stencil('NO PAINT · NO TIRES', panelW / 2, 41.5, 3.2, 34);
    ctx.fillRect(5, 44, panelW - 10, 0.7);
    stencil('UNIT No 4417', panelW / 2, 49.5, 3.6, 30);
  });
}

const SHEET = canvasTexture(PX, PX, drawSheet);

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};
const PAINT = kind('paintedSteel', { map: SHEET, roughness: 0.55, metalness: 0.2 });
const STEEL = kind('steel', { color: '#80817d', roughness: 0.45, metalness: 0.75 });
const PLASTIC = kind('plastic', { color: '#232425', roughness: 0.62, metalness: 0 });

// ------------------------------------------------------------------ geometry

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const at = (x, [z, y]) => V(x, y, z);
const lerp = (a, b, t) => a + (b - a) * t;

// A flat four-cornered patch, a→b across and a→d up, cut into a grid so it can be
// dented; `out` says which way it faces, `uvOf(s, t, p)` gives its print.
function patch(a, b, c, d, nu, nv, out, uvOf = () => PLAIN) {
  const position = [];
  const uv = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const s = i / nu;
      const t = j / nv;
      const p = a.clone().lerp(b, s).lerp(d.clone().lerp(c, s), t);
      position.push(p.x, p.y, p.z);
      uv.push(...uvOf(s, t, p));
    }
  }
  const facing = b.clone().sub(a).cross(d.clone().sub(a)).dot(out) > 0;
  const index = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const k = j * (nu + 1) + i;
      const [p, q, r, s] = [k, k + 1, k + nu + 2, k + nu + 1];
      if (facing) index.push(p, q, r, p, r, s);
      else index.push(p, r, q, p, s, r);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  return geo;
}

const inRect = ([u0, v0, u1, v1]) => (s, t) => [lerp(u0, u1, s), lerp(v0, v1, t)];

// A square-section beam from a to b: `w` along `across` (kept square to the
// beam), `h` the third way. `segs` cuts it along its length, for dents.
function beam(a, b, w, h, across = V(1, 0, 0), segs = 1) {
  const along = b.clone().sub(a);
  const len = along.length();
  const Z = along.normalize();
  const X = across.clone().addScaledVector(Z, -across.dot(Z)).normalize();
  const Y = Z.clone().cross(X);
  const geo = new THREE.BoxGeometry(w, h, len, 1, 1, segs);
  geo.applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, Z));
  const mid = a.clone().add(b).multiplyScalar(0.5);
  return geo.translate(mid.x, mid.y, mid.z);
}

// An axis-aligned box from corner to corner.
const block = ([x0, y0, z0], [x1, y1, z1], segs = [1, 1, 1]) =>
  new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0, ...segs).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

const plain = (geo) => {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ...PLAIN);
  return geo;
};

// The knocks, as a field every painted point is moved through: the left front
// corner at the knee, pushed in and back, and two along the bottom of the front.
const SLOPE_IN = new THREE.Vector3(0, ZK - ZF0, -(YK - Y0)).normalize(); // into the sloped front
const DENTS = [
  { at: V(-W - 0.01, YK + 0.03, ZK + 0.01), r: 0.24, push: V(0.045, -0.012, -0.035) },
  { at: V(0.3, Y0 + 0.05, ZF0 + 0.03), r: 0.17, push: SLOPE_IN.clone().multiplyScalar(0.032) },
  { at: V(-0.36, Y0 + 0.03, ZF0 + 0.01), r: 0.12, push: SLOPE_IN.clone().multiplyScalar(0.02).add(V(0, 0.008, 0)) },
];
function knock(geo) {
  const pos = geo.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const q = p.clone();
    for (const { at: c, r, push } of DENTS) {
      const d = p.distanceTo(c) / r;
      if (d < 1) q.addScaledVector(push, (1 + Math.cos(Math.PI * d)) / 2);
    }
    pos.setXYZ(i, q.x, q.y, q.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Everything painted, in one list.
function paintedParts() {
  const parts = [];
  const [bB, fB, K, fT, bT] = OUTER;
  const [ibB, ifB, iK, ifT, ibT] = INNER;
  const kB = [ZB, YK]; // the back edge at the knee's height
  const ikB = [ibB[0], YK];

  // The outside skin.
  for (const sx of [-1, 1]) {
    const x = sx * W;
    const out = V(sx, 0, 0);
    const [nu, nl, nh] = sx < 0 ? [10, 8, 4] : [2, 2, 1]; // only the left side is dented
    parts.push(patch(at(x, bB), at(x, fB), at(x, K), at(x, kB), nu, nl, out));
    parts.push(patch(at(x, kB), at(x, K), at(x, fT), at(x, bT), nu, nh, out));
  }
  const slopeOut = SLOPE_IN.clone().negate();
  parts.push(patch(at(-W, fB), at(W, fB), at(W, K), at(-W, K), 16, 8, slopeOut, inRect(FRONT)));
  parts.push(patch(at(-W, K), at(W, K), at(W, fT), at(-W, fT), 16, 4, V(0, 0, 1), inRect(BAND)));
  parts.push(patch(at(W, bB), at(-W, bB), at(-W, bT), at(W, bT), 4, 4, V(0, 0, -1)));
  parts.push(patch(at(-W, bB), at(W, bB), at(W, fB), at(-W, fB), 16, 2, V(0, -1, 0)));

  // The inside skin, facing in.
  const w = W - T;
  for (const sx of [-1, 1]) {
    const x = sx * w;
    const out = V(-sx, 0, 0);
    const [nu, nl, nh] = sx < 0 ? [10, 8, 4] : [2, 2, 1];
    parts.push(patch(at(x, ibB), at(x, ifB), at(x, iK), at(x, ikB), nu, nl, out));
    parts.push(patch(at(x, ikB), at(x, iK), at(x, ifT), at(x, ibT), nu, nh, out));
  }
  parts.push(patch(at(-w, ifB), at(w, ifB), at(w, iK), at(-w, iK), 16, 8, SLOPE_IN));
  parts.push(patch(at(-w, iK), at(w, iK), at(w, ifT), at(-w, ifT), 16, 4, V(0, 0, -1)));
  parts.push(patch(at(w, ibB), at(-w, ibB), at(-w, ibT), at(w, ibT), 4, 4, V(0, 0, 1)));
  parts.push(patch(at(-w, ibB), at(w, ibB), at(w, ifB), at(-w, ifB), 16, 2, V(0, 1, 0)));

  // The rim between the skins, on the sloping top.
  const up = V(0, 1, SLOPE);
  parts.push(patch(at(-W, bT), at(W, bT), at(w, ibT), at(-w, ibT), 4, 1, up));
  parts.push(patch(at(-W, fT), at(W, fT), at(w, ifT), at(-w, ifT), 16, 1, up));
  for (const sx of [-1, 1]) parts.push(patch(at(sx * W, bT), at(sx * W, fT), at(sx * w, ifT), at(sx * w, ibT), 10, 1, up));

  // The top rail round the outside, which the lids sit on.
  const RH = 0.06;
  const railY = (z) => yTop(z) + RAIL_UP - RH / 2;
  const topDir = V(0, -SLOPE, 1).normalize();
  for (const sx of [-1, 1]) {
    const x = sx * (W + 0.0025);
    parts.push(beam(V(x, railY(ZB - 0.02), ZB - 0.02), V(x, railY(ZF + 0.02), ZF + 0.02), 0.035, RH, V(1, 0, 0), 4));
  }
  parts.push(beam(V(-W - 0.02, railY(ZB), ZB - 0.0025), V(W + 0.02, railY(ZB), ZB - 0.0025), 0.035, RH, topDir, 2));
  parts.push(beam(V(-W - 0.02, railY(ZF), ZF + 0.0025), V(W + 0.02, railY(ZF), ZF + 0.0025), 0.035, RH, topDir, 8));

  // Corner posts, square tubes on the four upright corners.
  const P = 0.06;
  for (const sx of [-1, 1]) {
    const x = sx * W;
    parts.push(block([x - P / 2, Y0 - 0.03, ZB - P / 2], [x + P / 2, YB - 0.02, ZB + P / 2], [1, 4, 1]));
    parts.push(beam(at(x, [fB[0], fB[1] - 0.03]), at(x, K), P, P, V(1, 0, 0), 8));
    parts.push(beam(at(x, K), at(x, [fT[0], fT[1] - 0.02]), P, P, V(1, 0, 0), 3));
  }

  // Ribs: hat channels standing out from the sides (broken by the fork pocket)
  // and the back.
  const RIB = { w: 0.08, out: 0.03, inset: 0.015 };
  for (const sx of [-1, 1]) {
    const x0 = sx > 0 ? W - RIB.inset : -W - RIB.out;
    const x1 = sx > 0 ? W + RIB.out : -W + RIB.inset;
    for (const z of [-0.56, -0.02, 0.42]) {
      const front = z + RIB.w / 2;
      const low = front > ZF0 ? ySlope(front) + 0.01 : Y0 + 0.01;
      parts.push(block([x0, low, z - RIB.w / 2], [x1, POCKET.y0, z + RIB.w / 2], [1, 4, 1]));
      parts.push(block([x0, POCKET.y1, z - RIB.w / 2], [x1, yTop(front) - 0.05, z + RIB.w / 2]));
    }
  }
  for (const x of [-0.41, 0, 0.41]) {
    parts.push(block([x - RIB.w / 2, Y0 + 0.01, ZB - RIB.out], [x + RIB.w / 2, YB - 0.05, ZB + RIB.inset], [1, 4, 1]));
  }

  // The fork pockets: square channels along both sides, open at their ends.
  const { y0, y1, out, z0, z1, t } = POCKET;
  for (const sx of [-1, 1]) {
    const xi = sx * (W - 0.005);
    const xo = sx * (W + out);
    const [lo, hi] = sx > 0 ? [xi, xo] : [xo, xi];
    parts.push(block([lo, y1 - t, z0], [hi, y1, z1]));
    parts.push(block([lo, y0, z0], [hi, y0 + t, z1]));
    parts.push(block([Math.min(xo, xo - sx * t), y0, z0], [Math.max(xo, xo - sx * t), y1, z1]));
  }

  // The hinge brackets on the back rail, either side of each lid's knuckles.
  for (const lx of LID_X) {
    for (const kx of KNUCKLES) {
      for (const side of [-1, 1]) {
        const x = lx + kx + side * (KNUCKLE_LEN / 2 + 0.008);
        parts.push(block([x - 0.006, yTop(ZB) - 0.06, HINGE.z - 0.022], [x + 0.006, HINGE.y + 0.022, ZB - 0.01]));
      }
    }
  }

  for (const g of parts) if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
  parts.forEach((g) => {
    if (g.parameters) plain(g); // the boxes and beams
    knock(g);
  });

  // The warning panel's print: a skin of paint a hair off the right-hand side.
  const { z0: dz0, z1: dz1, y0: dy0, y1: dy1 } = DECAL;
  const x = W + 0.0012;
  const decal = patch(V(x, dy0, dz1), V(x, dy0, dz0), V(x, dy1, dz0), V(x, dy1, dz1), 1, 1, V(1, 0, 0), inRect(PANEL));
  decal.computeVertexNormals();
  parts.push(decal);
  return parts;
}

// ------------------------------------------------------------------ the lids
// Each lid is built in its hinge's frame: the pin along x through the origin, the
// lid reaching forward (+z) and down the slope of the top.
const ALPHA = Math.atan(SLOPE);
const HINGE = { z: -0.81 };
HINGE.y = yTop(HINGE.z) + RAIL_UP + 0.02; // the pin is level with the middle of the lid
const LID_W = 0.85;
const LID_X = [-0.43, 0.43]; // left, right (left as seen from the front)
const KNUCKLES = [-0.26, 0.26];
const KNUCKLE_LEN = 0.1;
const LID_T = 0.04;
const LID_Z0 = 0.02;
const LID_FRONT = (ZF + 0.025 - HINGE.z) / Math.cos(ALPHA); // just past the front rail, along the slope

function lidGeometry() {
  const parts = [];
  const len = LID_FRONT - LID_Z0;
  parts.push(roundedBox(LID_W, LID_T, len, 0.012, 2).translate(0, 0, LID_Z0 + len / 2));
  // The lip turned down over the front rail, and the shallow skirts along the sides.
  parts.push(roundedBox(LID_W, 0.095, 0.025, 0.008, 1).translate(0, -0.028, LID_FRONT + 0.0125));
  for (const sx of [-1, 1]) parts.push(new THREE.BoxGeometry(0.02, 0.05, len - 0.06).translate(sx * (LID_W / 2 - 0.01), -0.02, LID_Z0 + len / 2 + 0.02));
  // Moulded ribs on top, running front to back, and one across near the front.
  for (const x of [-0.27, -0.09, 0.09, 0.27]) parts.push(roundedBox(0.05, 0.032, len - 0.26, 0.01, 1).translate(x, LID_T / 2 + 0.008, LID_Z0 + len / 2 - 0.02));
  parts.push(new THREE.BoxGeometry(LID_W - 0.1, 0.03, 0.06).translate(0, LID_T / 2 + 0.007, LID_FRONT - 0.12));
  // Two stiffening ribs moulded under it, clear of the rim when it is shut.
  for (const x of [-0.2, 0.2]) parts.push(new THREE.BoxGeometry(0.04, 0.03, LID_FRONT - 0.24).translate(x, -LID_T / 2 - 0.01, 0.12 + (LID_FRONT - 0.24) / 2));
  // The knuckles round the pin, and the arms that carry them.
  for (const kx of KNUCKLES) {
    parts.push(new THREE.CylinderGeometry(0.026, 0.026, KNUCKLE_LEN, 12).rotateZ(Math.PI / 2).translate(kx, 0, 0));
    parts.push(new THREE.BoxGeometry(KNUCKLE_LEN, 0.03, 0.06).translate(kx, 0, 0.03));
  }
  // Built flat; the mesh is tipped down the slope of the top inside its pivot, so
  // the lid's own bounding box stays tight however the pivot is turned.
  const geo = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
  geo.computeBoundingBox();
  return geo;
}
const LID = lidGeometry();

// How far the left lid turns to lie flipped over the back, its end on the sand:
// the angle about x at which the lowest corner of its box comes 1 cm under the
// surface (the lid's own lowest point, a little inside that corner, then touches).
const LID_OPEN = (() => {
  const { min, max } = LID.boundingBox;
  const corners = [];
  for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) corners.push([y, z]);
  const lowest = (a) => Math.min(...corners.map(([y, z]) => HINGE.y + y * Math.cos(a + ALPHA) - z * Math.sin(a + ALPHA)));
  let hi = -Math.PI; // not yet down
  let lo = -1.5 * Math.PI; // through the ground
  for (let k = 0; k < 40; k++) {
    const mid = (hi + lo) / 2;
    if (lowest(mid) > -0.01) hi = mid;
    else lo = mid;
  }
  return hi;
})();
export const LID_ANGLES = { shut: 0, open: LID_OPEN };

// ------------------------------------------------------------------ steel

function steelParts() {
  const parts = [];
  // Two skids under the floor, front to back, sunk 2 cm.
  for (const sx of [-1, 1]) parts.push(block([sx * 0.55 - 0.045, -0.02, ZB + 0.03], [sx * 0.55 + 0.045, Y0, ZF0 - 0.03]));
  // The hinge pins.
  for (const lx of LID_X) {
    for (const kx of KNUCKLES) {
      parts.push(new THREE.CylinderGeometry(0.011, 0.011, KNUCKLE_LEN + 0.05, 8).rotateZ(Math.PI / 2).translate(lx + kx, HINGE.y, HINGE.z));
    }
  }
  return parts;
}

const flat = (g) => (g.index ? g.toNonIndexed() : g);
const keep = (g) => {
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
  return g;
};
const BODY = mergeGeometries(
  [mergeGeometries(paintedParts().map(flat).map(keep)), mergeGeometries(steelParts().map(flat).map(keep))],
  true,
);
BODY.computeBoundingSphere();

const MOUTH = new THREE.Box3(V(-(W - T), yTop(INNER[3][0]), INNER[4][0]), V(W - T, yTop(INNER[4][0]), INNER[3][0]));

export default function makeDumpster() {
  const obj = new THREE.Group();
  obj.add(new THREE.Mesh(BODY, [PAINT, STEEL]));

  // lids[0] is the left lid, lids[1] the right, each an Object3D on its hinge pin.
  // Both turn about x: 0 is shut, and a negative angle opens (the front edge
  // rises, swings back over the pin and down the back). LID_ANGLES.open, about
  // -1.53π, is all the way over with the end on the sand.
  const lids = LID_X.map((x) => {
    const pivot = new THREE.Object3D();
    pivot.position.set(x, HINGE.y, HINGE.z);
    const lid = new THREE.Mesh(LID, PLASTIC);
    lid.rotation.x = ALPHA; // down the slope of the top
    pivot.add(lid);
    obj.add(pivot);
    return pivot;
  });
  lids[0].rotation.x = LID_OPEN; // flipped over onto the back
  lids[1].rotation.x = -0.012; // shut, but not sitting quite flat

  shadows(obj);
  return {
    obj,
    groundY: 0,
    parts: {
      lids,
      mouth: MOUTH.clone(),
      floor: FLOOR,
    },
  };
}
