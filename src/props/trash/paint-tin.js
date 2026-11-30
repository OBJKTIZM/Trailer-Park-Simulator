import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';

// A one-litre paint tin, built standing up: mouth at +y. Lying as the scene lays
// it, +x is up. Clean print only: the lid hanging off, the flopped handle and the
// dried paint (runs and all) are the piece; the shared weathering layer does the rest.

export const meta = {
  name: 'paint tin',
  ready: true,
  size: [0.13, 0.11, 0.11],
  lie: 'side',
  notes: 'Opened one-litre tin, lid bent and hanging by dried paint, wire handle flopped, paint runs down the outside. One mesh, three draws: paper, tinplate, paint (plastic).',
};

// Everything is built in millimetres (the crease finder rounds to 0.01 of a
// unit) and scaled to metres at the end.

const SEGMENTS = 18;
const WALL = 54; // radius of the printed wall
const LABEL = 52; // the label runs this far above and below the middle

// Up the outside from the middle of the base, over the mouth and down the
// inside, as [radius, height].
const PROFILE = [
  [0, -61], [51, -65], [55.2, -65], [55.2, -61], [WALL, -60], // base and bottom seam
  [WALL, -LABEL], [WALL, -26], [WALL, 0], [WALL, 26], [WALL, LABEL], // printed side
  [WALL, 60], [55.2, 61], [55.2, 65], // top seam
  [51.4, 65], [50.4, 62], [48.2, 62], [47.2, 64.8], [45, 64.8], // the ring: rim, lid groove, lip
  [45, 60.5], [53, 57], [53, 26], [53, 0], [53, -26], [53, -58], [0, -58], // inside
];
const PRINTED = [5, 9]; // bands from the first point up to the second

// ---------------------------------------------------------------- building

// Triangle soup with a uv at each corner. Corners are {p, uv}.
function soup() {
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
  const quad = (a, b, c, d) => {
    tri(a, b, c);
    tri(a, c, d);
  };
  // A ready-made solid, taken as it is.
  const add = (source) => {
    const geo = source.index ? source.toNonIndexed() : source;
    positions.push(...geo.attributes.position.array);
    for (let i = 0; i < geo.attributes.position.count; i++) uvs.push(0, 0);
  };
  const done = () => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return toCreasedNormals(geo, THREE.MathUtils.degToRad(36));
  };
  return { tri, quad, add, done };
}

const deg = THREE.MathUtils.degToRad;
const plain = (p) => ({ p, uv: [0, 0] });
// A point at radius r, height y and bearing a (0 is +z, a quarter turn is +x).
const polar = (r, y, a) => new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);

// A dent is a shallow dish pressed into the side. The seams are stiff and stay round.
function dented(p, dent) {
  const r = Math.hypot(p.x, p.z);
  if (r === 0) return p;
  const a = Math.atan2(p.x, p.z);
  const around = Math.atan2(Math.sin(a - dent.at), Math.cos(a - dent.at)) * WALL;
  const off = Math.hypot(around / dent.wide, (p.y - dent.y) / dent.tall);
  const stiff = THREE.MathUtils.clamp((58 - Math.abs(p.y)) / 8, 0, 1);
  const s = 1 - (dent.depth * Math.max(0, 1 - off * off) * stiff) / WALL;
  p.x *= s;
  p.z *= s;
  return p;
}

function tinBody(label, tin, dent) {
  for (let i = 0; i < PROFILE.length - 1; i++) {
    const printed = i >= PRINTED[0] && i < PRINTED[1];
    for (let j = 0; j < SEGMENTS; j++) {
      const corner = (k, jj) => {
        const [r, y] = PROFILE[k];
        return {
          p: dented(polar(r, y, (jj / SEGMENTS) * TAU), dent),
          uv: [jj / SEGMENTS, (y + LABEL) / (LABEL * 2)],
        };
      };
      (printed ? label : tin).quad(corner(i, j), corner(i, j + 1), corner(i + 1, j + 1), corner(i + 1, j));
    }
  }
}

// ---------------------------------------------------------------- dried paint

// A thick tongue of paint. Each station is [radius, height, half width, how
// proud it stands, which way it stands out (radial, up), drift sideways].
function tongue(paint, bearing, stations, dent) {
  const rows = stations.map(([r, y, half, lift, nr, ny, drift = 0]) =>
    [-1, 0, 1].map((side) => {
      const a = bearing + (drift + side * half) / WALL;
      const proud = side === 0 ? lift : 0;
      const p = polar(r + nr * proud, y + ny * proud, a);
      return plain(dent ? dented(p, dent) : p);
    }),
  );
  for (let i = 0; i < rows.length - 1; i++) {
    for (let c = 0; c < 2; c++) {
      paint.quad(rows[i + 1][c], rows[i + 1][c + 1], rows[i][c + 1], rows[i][c]);
    }
  }
}

// A run from over the lip down the outside, `length` mm, ending in a fat bead.
function run(paint, { at, length, wide }, dent) {
  const end = 65 - length;
  const on = WALL + 0.5;
  const down = (t) => 57 + (end - 57) * t;
  tongue(paint, at, [
    [49.8, 65.3, wide * 0.8, 1.2, 0, 1],
    [55.4, 65.3, wide * 0.9, 2.4, 0.7, 0.7],
    [55.6, 61, wide * 0.6, 2.2, 1, 0],
    [on, down(0), wide * 0.4, 2, 1, 0],
    [on, down(0.4), wide * 0.26, 1.6, 1, 0, 0.9],
    [on, down(0.72), wide * 0.25, 1.8, 1, 0, 0.3],
    [on, end + 7, wide * 0.35, 2.8, 1, 0, 0.5],
    [on, end + 2.5, wide * 0.4, 3.6, 1, 0, 0.6],
    [on, end - 1, wide * 0.29, 2.4, 1, 0, 0.6],
    [on, end - 2.6, 0, 0.8, 1, 0, 0.6],
  ], dent);
}

// The crust round part of the mouth where paint was poured. Tapers off at both ends.
function crust(paint, from, to) {
  // [radius, height] bare, then as thick as it gets.
  const SECTION = [
    [[55.4, 62], [55.5, 60.5]],
    [[55.4, 65.2], [57.2, 66.2]],
    [[53.4, 65.2], [53.4, 68]],
    [[51, 65.1], [50.6, 65.4]],
  ];
  const STEPS = 8;
  const ring = (k) => {
    const t = k / STEPS;
    const thick = Math.sin(t * Math.PI) ** 0.5 * (0.8 + 0.2 * Math.sin(k * 2.4));
    return SECTION.map(([bare, full]) =>
      plain(polar(
        THREE.MathUtils.lerp(bare[0], full[0], thick),
        THREE.MathUtils.lerp(bare[1], full[1], thick),
        from + (to - from) * t,
      )),
    );
  };
  for (let k = 0; k < STEPS; k++) {
    const a = ring(k);
    const b = ring(k + 1);
    for (let i = 0; i < SECTION.length - 1; i++) paint.quad(a[i], b[i], b[i + 1], a[i + 1]);
  }
}

// What dried in the bottom, higher up one side, and the skin left up the wall
// where it was poured out.
function pool(paint, pour, dent) {
  const ring = (r, height) =>
    Array.from({ length: SEGMENTS }, (_, j) => {
      const a = (j / SEGMENTS) * TAU;
      return plain(dented(polar(r, height(a, j), a), dent));
    });
  const edge = ring(52.9, (a) => -30 + 12 * Math.cos(a - pour) + 1.5 * Math.sin(3 * a));
  const middle = plain(new THREE.Vector3(5, -36, -4));
  for (let j = 0; j < SEGMENTS; j++) paint.tri(middle, edge[j], edge[(j + 1) % SEGMENTS]);
  // Facing inward, from the pool up to the ring: [height, half width in radians].
  const skin = [[-22, 0.62], [0, 0.36], [26, 0.3], [57, 0.5]];
  const across = (y, half) => [-1, -0.33, 0.33, 1].map((s) => plain(dented(polar(51.8, y, pour + s * half), dent)));
  for (let i = 0; i < skin.length - 1; i++) {
    const low = across(...skin[i]);
    const high = across(...skin[i + 1]);
    for (let c = 0; c < 3; c++) paint.quad(low[c + 1], low[c], high[c], high[c + 1]);
  }
  // And over the lip.
  tongue(paint, pour, [
    [53, 57, 19, 0, -1, 0],
    [44.6, 60.5, 13, 0.4, -1, 0],
    [44.6, 65, 12, 0.8, -0.6, 0.8],
    [48, 65.3, 14, 0.8, 0, 1],
    [51.4, 65.4, 15, 0.8, 0, 1],
  ]);
}

// ---------------------------------------------------------------- lid

const LID_R = 51;
const LID_TOP = 63; // height of its upper edge as it hangs
const LID_SEGMENTS = 16; // a multiple of four, so the crease is a row of corners

// The lid as [radius, height]: its top (now against the tin), the edge, then the
// underside with the plug that went into the groove and the paint skin inside it.
const LID_PROFILE = [
  [0, -1.6], [LID_R, -1.6], [LID_R, 0.4], [48.6, 0.4], [47.8, 3.4], [45, 3.4], [43.6, 0.6], [0, 2.2],
];
const LID_PAINT = 6; // bands from here on are painted

// Hung outside the tin below the lip, underside out, folded across the middle,
// with the side the lever went under (`pry`, clockwise from its foot) bent back.
function lidFrame({ at, twist, kick, pry }) {
  const out = polar(1, 0, at);
  const side = new THREE.Vector3(-Math.cos(at), 0, Math.sin(at));
  // `a` across the lid, `v` up it, `h` out of its underside.
  return (a, v, h) => {
    const x = a * Math.cos(twist) - v * Math.sin(twist);
    const y = a * Math.sin(twist) + v * Math.cos(twist);
    const down = THREE.MathUtils.clamp((LID_R - y) / LID_R, 0, 2);
    const fold = down <= 1 ? down * kick : kick - (down - 1) * kick * 0.9;
    // The can curves away behind the lid, so there is room to bend inward.
    const bent = Math.max(0, x * Math.sin(pry) - y * Math.cos(pry) - 17) * 0.5;
    const p = out.clone().multiplyScalar(56.6 + fold + h - bent).addScaledVector(side, x);
    p.y = LID_TOP - LID_R + y;
    return p;
  };
}

function lid(tin, paint, shape) {
  const place = lidFrame(shape);
  for (let i = 0; i < LID_PROFILE.length - 1; i++) {
    for (let j = 0; j < LID_SEGMENTS; j++) {
      const corner = (k, jj) => {
        const [r, h] = LID_PROFILE[k];
        const a = (jj / LID_SEGMENTS) * TAU;
        return plain(place(Math.sin(a) * r, Math.cos(a) * r, h));
      };
      (i >= LID_PAINT ? paint : tin).quad(corner(i, j), corner(i, j + 1), corner(i + 1, j + 1), corner(i + 1, j));
    }
  }
}

// ---------------------------------------------------------------- handle

const EAR_Y = 40;
const REACH = 58.4; // clears the seams

// A wire loop between two ears, swung down round the lower side and `lean` mm
// toward the mouth or the base.
function handle(tin, { ear, hang, lean }) {
  const a = polar(1, 0, ear);
  const p = polar(1, 0, hang);
  const points = [a.clone().multiplyScalar(53).setY(EAR_Y)];
  for (let i = 0; i <= 10; i++) {
    const t = (i / 10) * Math.PI;
    points.push(
      a.clone().multiplyScalar(Math.cos(t) * REACH)
        .addScaledVector(p, Math.sin(t) * REACH)
        .setY(EAR_Y + Math.sin(t) * lean),
    );
  }
  points.push(a.clone().multiplyScalar(-53).setY(EAR_Y));
  tin.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, 'centripetal'), 16, 1.5, 4));
  for (const bearing of [ear, ear + Math.PI]) {
    tin.add(
      new THREE.CylinderGeometry(5, 6, 3, 6)
        .rotateX(Math.PI / 2)
        .translate(0, EAR_Y, WALL + 1)
        .rotateY(bearing),
    );
  }
}

// ---------------------------------------------------------------- shared shapes

// Bearings in degrees: 90 is up as it lies. `ear` and `hang` place the handle:
// hang is a quarter turn from ear, round the underside. The lid keeps to 0, 90
// or 180, where it stays within the tin's size.
const SHAPES = [
  {
    lid: { at: 90, twist: 12, kick: 3.2, pry: 67 },
    handle: { ear: 40, hang: -50, lean: -42 },
    runs: [{ at: 36, length: 82, wide: 11 }, { at: 12, length: 48, wide: 8 }, { at: 152, length: 104, wide: 12 }, { at: 180, length: 40, wide: 7 }],
    pour: 24,
    dent: { at: 200, y: -8, depth: 8, wide: 30, tall: 40 },
  },
  {
    lid: { at: 180, twist: -16, kick: 5, pry: -67 },
    handle: { ear: 42, hang: -48, lean: 30 },
    runs: [{ at: 94, length: 100, wide: 13 }, { at: 70, length: 56, wide: 8 }, { at: 118, length: 36, wide: 7 }, { at: 8, length: 74, wide: 10 }],
    pour: 94,
    dent: { at: 20, y: -14, depth: 7, wide: 26, tall: 34 },
  },
  {
    lid: { at: 0, twist: 18, kick: 5, pry: 67 },
    handle: { ear: 140, hang: 230, lean: -36 },
    runs: [{ at: 92, length: 70, wide: 11 }, { at: 114, length: 108, wide: 12 }, { at: 70, length: 38, wide: 7 }, { at: 176, length: 86, wide: 10 }],
    pour: 105,
    dent: { at: 160, y: 4, depth: 6, wide: 28, tall: 36 },
  },
  {
    lid: { at: 90, twist: -14, kick: 2.6, pry: -67 },
    handle: { ear: 136, hang: 226, lean: 28 },
    runs: [{ at: 160, length: 96, wide: 12 }, { at: 182, length: 58, wide: 9 }, { at: 26, length: 112, wide: 11 }, { at: 3, length: 44, wide: 7 }],
    pour: 160,
    dent: { at: -10, y: -18, depth: 8, wide: 30, tall: 34 },
  },
].map(({ lid: hung, handle: loop, runs, pour, dent }) => {
  const label = soup();
  const tin = soup();
  const paint = soup();
  const bent = { ...dent, at: deg(dent.at) };
  const lidShape = { ...hung, at: deg(hung.at), twist: deg(hung.twist), pry: deg(hung.pry) };

  tinBody(label, tin, bent);
  for (const r of runs) run(paint, { ...r, at: deg(r.at) }, bent);
  pool(paint, deg(pour), bent);
  // Thick round the mouth between the pour and the furthest run near it.
  crust(paint, deg(pour - 48), deg(pour + 48));

  lid(tin, paint, lidShape);
  // The skin of paint it still hangs by.
  const lidOut = 56.6 + 3.4;
  tongue(paint, lidShape.at, [
    [50, 65.3, 15, 1, 0, 1],
    [56, 65.6, 13, 1.6, 0.6, 0.8],
    [lidOut - 1.5, 62, 7, 1.4, 1, 0],
    [lidOut, 52, 5, 1.2, 1, 0],
    [lidOut + 0.5, 43, 7, 1.8, 1, 0],
    [lidOut + 0.4, 36, 0, 0, 1, 0],
  ]);

  handle(tin, { ear: deg(loop.ear), hang: deg(loop.hang), lean: loop.lean });

  const parts = [label, tin, paint].map((part) => part.done());
  const geo = mergeGeometries(parts);
  // One group each: 0 the label, 1 the tin, 2 the paint.
  let start = 0;
  parts.forEach((part, slot) => {
    const { count } = part.attributes.position;
    geo.addGroup(start, count, slot);
    start += count;
  });
  return geo.scale(0.001, 0.001, 0.001);
});

// ---------------------------------------------------------------- print

const ROUND = 339; // mm round the tin
const TALL = LABEL * 2; // mm of label
const CREAM = '#e6dfca';
const INK = '#33302d';
const GOLD = '#b59a58';

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

// A loaded brush laid across a broad stroke of the paint, about (0, 0).
function picture(ctx, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-33, -4);
  ctx.bezierCurveTo(-18, -17, 6, -19, 34, -14);
  for (const [x, y] of [[27, -10], [36, -6], [28, -2], [33, 3]]) ctx.lineTo(x, y);
  ctx.bezierCurveTo(10, 0, -8, 8, -24, 17);
  for (const [x, y] of [[-26, 11], [-35, 13], [-30, 6], [-37, 3]]) ctx.lineTo(x, y);
  ctx.fill();
  ctx.save();
  ctx.translate(4, 5);
  ctx.rotate(-0.55);
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 3.5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-29, 0);
  for (const [x, y] of [[-23, -9.5], [-1, -9.5], [-1, -5.5], [26, -5.5], [31, 0], [26, 5.5], [-1, 5.5], [-1, 9.5], [-23, 9.5]]) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.stroke();
  // Bristles, wet to the tips with the colour.
  ctx.fillStyle = '#5a4634';
  ctx.fillRect(-23, -8, 11, 16);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-17, -8);
  ctx.quadraticCurveTo(-32, -7, -29, 0);
  ctx.quadraticCurveTo(-32, 7, -17, 8);
  ctx.fill();
  // Ferrule and handle.
  ctx.fillStyle = '#b9bab4';
  ctx.fillRect(-12, -8.6, 10, 17.2);
  ctx.fillStyle = INK;
  ctx.fillRect(-10, -8.6, 1, 17.2);
  ctx.fillRect(-5, -8.6, 1, 17.2);
  ctx.fillStyle = '#c29a62';
  ctx.beginPath();
  ctx.moveTo(-2, -5);
  ctx.lineTo(10, -3);
  ctx.lineTo(25, -4.5);
  ctx.quadraticCurveTo(33, 0, 25, 4.5);
  ctx.lineTo(10, 3);
  ctx.lineTo(-2, 5);
  ctx.fill();
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.arc(25, 0, 1.8, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function labelTexture({ name, code, colour }) {
  const map = canvasTexture(256, 128, (ctx, w, h) => {
    ctx.scale(w / ROUND, h / TALL); // from here on, millimetres on the tin
    ctx.textAlign = 'center';
    const text = (words, x, y, size, fill, max, face = 'sans-serif') => {
      ctx.font = `bold ${size}px ${face}`;
      ctx.fillStyle = fill;
      ctx.fillText(words, x, y, max);
    };
    const band = (y, tall, fill) => {
      ctx.fillStyle = fill;
      ctx.fillRect(0, y, ROUND, tall);
    };
    band(0, TALL, CREAM);
    band(0, 25, INK);
    band(25, 2.5, GOLD);
    band(86, 2, GOLD);
    band(88, TALL - 88, colour);

    // The front three times, so that one shows however it lies. The last
    // wraps round to the start.
    for (const x of [0.25, 0.25 + 1 / 3, 0.25 + 2 / 3, 0.25 - 1 / 3].map((u) => u * ROUND)) {
      text('DAUBNEY', x, 16, 15, CREAM, 62, 'serif');
      text('PAINTS & VARNISHES', x, 22.5, 5, GOLD, 60);
      ctx.save();
      ctx.translate(x, 48);
      picture(ctx, colour);
      ctx.restore();
      text(name, x, 76, 10, INK, 60);
      text('SATIN · WOOD & METAL', x, 83.5, 5, INK, 60);
      text('1 LITRE', x, 99, 9, CREAM, 50);
    }

    // Between the fronts: the colour chip, how to use it, and the bar code.
    const [chip, uses, bars] = [1 / 12, 1 / 12 + 1 / 3, 1 / 12 + 2 / 3].map((u) => u * ROUND);
    ctx.fillStyle = '#f4efe0';
    ctx.fillRect(chip - 13, 34, 26, 42);
    ctx.fillStyle = colour;
    ctx.fillRect(chip - 11, 36, 22, 28);
    text('No. ' + code, chip, 70, 5, INK, 22);
    text('COLOUR', chip, 74.5, 3.6, INK, 22);

    text('STIR WELL', uses, 37, 5, INK, 30);
    ctx.fillStyle = INK;
    for (let k = 0; k < 8; k++) ctx.fillRect(uses - 14, 42 + k * 3.4, k % 3 === 2 ? 19 : 28, 1);
    text('DRY IN 4 HRS', uses, 76, 4.6, INK, 30);

    ctx.fillStyle = '#f4efe0';
    ctx.fillRect(bars - 13, 34, 26, 19);
    ctx.fillStyle = INK;
    for (let k = 0, x = bars - 11; x < bars + 10; k++) {
      const wide = [0.6, 1.5, 0.6, 1][k % 4];
      ctx.fillRect(x, 36, wide, 12);
      x += wide + [0.8, 0.6, 1.2][k % 3];
    }
    text('5 018237', bars, 51.8, 3.4, INK, 22);
    // A warning diamond.
    ctx.save();
    ctx.translate(bars, 68);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = '#a8443a';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(-7, -7, 14, 14);
    ctx.restore();
    text('!', bars, 72, 11, INK, 10);
  });
  map.wrapS = THREE.RepeatWrapping;
  return map;
}

const TINPLATE = kind('tinplate', { color: '#a9aaa4', roughness: 0.38, metalness: 0.75 });

const SKINS = [
  { name: 'BARN RED', code: '14', colour: '#9e4234' },
  { name: 'DUCK EGG', code: '32', colour: '#7fa8a2' },
  { name: 'MUSTARD', code: '07', colour: '#c29236' },
  { name: 'HARBOUR BLUE', code: '45', colour: '#3f5d80' },
  { name: 'SAGE GREEN', code: '26', colour: '#7f9066' },
].map((skin) => [
  kind('paper', { map: labelTexture(skin), roughness: 0.6 }),
  TINPLATE,
  kind('plastic', { color: skin.colour, roughness: 0.3 }),
]);

export default function makePaintTin() {
  const obj = new THREE.Mesh(pick(SHAPES), pick(SKINS));
  return { obj, groundY: 0.056, lie: meta.lie };
}
