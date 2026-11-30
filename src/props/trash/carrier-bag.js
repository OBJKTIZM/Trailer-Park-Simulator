import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, smoothstep, TAU } from '../../util.js';

// A thin shopping bag, balled up and knotted. Clean print: the creases are in the
// shape, nothing is painted on but the shop's one ink.

export const meta = {
  name: 'carrier bag',
  ready: true,
  size: [0.16, 0.12, 0.14],
  lie: 'any',
  notes: 'Knotted, one handle loop and the end of the other sticking out. Opaque thin plastic. One mesh, one draw.',
};

// The same shapes every load, so what was checked is what is thrown.
function seeded(seed) {
  let s = seed;
  const next = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  next();
  next();
  return (a, b) => a + next() * (b - a);
}

const unit = (rnd) => {
  const z = rnd(-1, 1);
  const a = rnd(0, TAU);
  const r = Math.sqrt(1 - z * z);
  return new THREE.Vector3(r * Math.cos(a), z, r * Math.sin(a));
};

// ---------------------------------------------------------------- shape
// Built with the knot at +y, then tipped over so the handle sticks out sideways.

const R = 0.054; // the balled-up body
const COLS = 30; // round the knot's axis
const ROWS = 15; // from the bottom up to the knot
const PLEATS = 6;
const PLAIN_V = 0.97; // the unprinted strip of the texture, for knot and handles

// The body: soft puffs of trapped film, cut across by creases, the bag's two
// bottom corners poking out, and folds gathering up into the knot.
function bodyShape(rnd) {
  const puffs = Array.from({ length: 5 }, () => ({ dir: unit(rnd), freq: rnd(2.2, 3.4), phase: rnd(0, TAU), amp: rnd(0.04, 0.065) }));
  const creases = Array.from({ length: 7 }, () => ({
    across: unit(rnd),
    offset: rnd(-0.5, 0.5),
    near: unit(rnd), // a crease only runs part of the way round
    width: rnd(0.28, 0.4),
    depth: rnd(0.1, 0.18),
  }));
  const turned = rnd(0, TAU);
  const corners = [0, rnd(2.2, 3.6)].map((a) => new THREE.Vector3(Math.cos(turned + a), rnd(-0.9, -0.35), Math.sin(turned + a)).normalize());
  const folds = rnd(0, 1);
  const twist = rnd(0.35, 0.6) * (rnd(0, 1) < 0.5 ? -1 : 1);

  return (n, out) => {
    let r = 1;
    for (const p of puffs) r += p.amp * Math.sin(n.dot(p.dir) * p.freq + p.phase);
    for (const c of creases) {
      const d = Math.abs(n.dot(c.across) - c.offset) / c.width;
      if (d < 1) r -= c.depth * (1 - d) * smoothstep(-0.2, 0.5, n.dot(c.near));
    }
    for (const c of corners) r += 0.24 * Math.max(0, n.dot(c)) ** 14;
    // Gathers: ridges and hollows spiralling up into the neck.
    const step = (Math.atan2(n.x, n.z) / TAU) * PLEATS + folds + n.y * twist;
    const ridge = Math.abs(step - Math.floor(step) - 0.5) * 2;
    const gather = smoothstep(-0.1, 0.65, n.y) * (1 - smoothstep(0.9, 0.99, n.y));
    r += gather * 0.2 * (ridge - 0.6);

    const neck = smoothstep(0.55, 1, n.y);
    out.copy(n).multiplyScalar(R * r);
    out.x *= 1 - 0.32 * neck;
    out.z *= 1 - 0.32 * neck;
    out.y += R * 0.2 * neck * neck;
    return out;
  };
}

// A grid running round and up to the knot, so the gathers fold along its lines.
// Its u, v are where the print lands: once round, and pole to pole.
function body(rnd) {
  const shape = bodyShape(rnd);
  const at = (lon, lat) => new THREE.Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon));
  const grid = [];
  for (let j = 0; j <= ROWS; j++) {
    const row = [];
    const pole = j === 0 || j === ROWS;
    for (let i = 0; i < COLS; i++) {
      // Knocked off their regular places, so the facets are not in ranks.
      const lon = (i / COLS - 0.5) * TAU + (pole ? 0 : rnd(-0.3, 0.3) * (TAU / COLS));
      const lat = (j / ROWS - 0.5) * Math.PI + (pole ? 0 : rnd(-0.28, 0.28) * (Math.PI / ROWS));
      const p = shape(at(pole ? 0 : lon, lat), new THREE.Vector3());
      // Small wrinkles all over, none of them at the pole under the knot.
      if (!pole) p.multiplyScalar(1 + rnd(-0.045, 0.045));
      row.push({ p, u: lon / TAU + 0.5, v: lat / Math.PI + 0.5 });
    }
    row.push({ ...row[0], u: row[0].u + 1 });
    grid.push(row);
  }
  const positions = [];
  const uvs = [];
  const tri = (...corners) => {
    for (const c of corners) {
      positions.push(c.p.x, c.p.y, c.p.z);
      uvs.push(c.u, c.v);
    }
  };
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLS; i++) {
      const [a, b, c, d] = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]];
      // Alternate the diagonals, so folds are not all slanted one way.
      const flip = (i + j) % 2;
      if (j === 0) tri({ ...a, u: (a.u + b.u) / 2 }, c, d);
      else if (j === ROWS - 1) tri(a, b, { ...d, u: (a.u + b.u) / 2 });
      else if (flip) {
        tri(a, b, d);
        tri(b, c, d);
      } else {
        tri(a, b, c);
        tri(a, c, d);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return { geo, shape };
}

// A strip of film drawn along `points`: a flat diamond in section, `width(t)`
// lying in the plane whose normal is `plane`, turning by `twist` along its length.
function strip(points, { plane, width, thick, twist = 0, steps }) {
  const curve = new THREE.CatmullRomCurve3(points);
  const rings = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = curve.getPoint(t);
    const along = curve.getTangent(t);
    const side = new THREE.Vector3().crossVectors(plane, along).normalize();
    side.applyAxisAngle(along, twist * (t - 0.5));
    const face = new THREE.Vector3().crossVectors(along, side);
    const w = width(t) / 2;
    const h = (thick * Math.min(1, w / 0.004)) / 2;
    rings.push([
      p.clone().addScaledVector(side, w),
      p.clone().addScaledVector(face, h),
      p.clone().addScaledVector(side, -w),
      p.clone().addScaledVector(face, -h),
    ]);
  }
  const positions = [];
  const put = (...corners) => corners.forEach((c) => positions.push(c.x, c.y, c.z));
  for (let i = 0; i < steps; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4;
      put(a[k], a[j], b[j]);
      put(a[k], b[j], b[k]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return plain(geo);
}

// Point every corner at the unprinted part of the texture.
function plain(geo) {
  const count = geo.attributes.position.count;
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [0.5, PLAIN_V]).flat(), 2));
  return geo;
}

// The knot: the two handles passed round each other and pulled tight.
function knot(at, turn) {
  const geo = new THREE.TorusKnotGeometry(0.0095, 0.0078, 26, 5, 2, 3).toNonIndexed();
  geo.deleteAttribute('normal');
  geo.scale(1.15, 1, 1).rotateX(Math.PI / 2).rotateY(turn).translate(at.x, at.y, at.z);
  return plain(geo);
}

function bagGeometry(seed) {
  const rnd = seeded(seed);
  const { geo: ball, shape } = body(rnd);

  const top = shape(new THREE.Vector3(0, 1, 0), new THREE.Vector3());
  const tie = new THREE.Vector3(0, top.y + 0.006, 0);
  const p = (x, y, z) => new THREE.Vector3(x, y, z).add(tie);

  // One handle stands out of the knot as a floppy loop, pinched where it leaves
  // the knot, bent over out of true...
  const wide = rnd(0.9, 1.1);
  const tall = rnd(0.92, 1.08);
  const bend = rnd(0.7, 1.4) * (rnd(0, 1) < 0.5 ? -1 : 1);
  const loop = strip(
    [
      [-0.003, -0.004, 0.002],
      [-0.011, 0.014, 0.003],
      [-0.027, 0.033, 0.001],
      [-0.025, 0.054, 0.008],
      [-0.006, 0.06, 0.014],
      [0.013, 0.05, 0.008],
      [0.024, 0.032, -0.001],
      [0.01, 0.017, -0.004],
      [0.002, -0.004, -0.002],
    ].map(([x, y, z], i, all) => p(x * wide, y * tall, z * bend + (i > 0 && i < all.length - 1 ? rnd(-0.004, 0.004) : 0))),
    {
      plane: new THREE.Vector3(0, 0, 1),
      width: (t) => 0.0085 + 0.0075 * Math.sin(Math.PI * t) + 0.0032 * Math.sin(t * 29),
      thick: 0.0036,
      twist: rnd(1.1, 1.7) * (rnd(0, 1) < 0.5 ? -1 : 1),
      steps: 22,
    },
  );
  // ...and of the other only a crumpled end pokes out.
  const spin = rnd(-0.5, 0.5);
  const tail = strip(
    [p(0, 0, 0), p(0.017, 0.006, 0.006), p(0.031, 0.003 + rnd(-0.004, 0.008), 0.012), p(0.044, -0.01, 0.013 + rnd(-0.006, 0.006))].map((v) =>
      v.sub(tie).applyAxisAngle(new THREE.Vector3(0, 1, 0), spin).add(tie),
    ),
    {
      plane: new THREE.Vector3(0.25, 1, 0.5).normalize(),
      width: (t) => (t < 0.7 ? 0.01 + 0.017 * t : 0.022 * (1 - t) / 0.3),
      thick: 0.006,
      twist: 1.1,
      steps: 7,
    },
  );

  const geo = mergeGeometries([ball, knot(tie, rnd(0, TAU)), loop, tail]);
  // Tip the knot over to the side, then make it exactly the size of a bag at rest.
  geo.rotateZ(-0.95).rotateY(rnd(-0.25, 0.25));
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  geo.translate(-centre.x, -centre.y, -centre.z);
  geo.scale(meta.size[0] / size.x, meta.size[1] / size.y, meta.size[2] / size.z);
  // Film folds sharply but billows smoothly in between.
  return toCreasedNormals(geo, THREE.MathUtils.degToRad(34));
}

const GEOS = [11, 29, 47, 83].map(bagGeometry);

// ---------------------------------------------------------------- the shop's printing

// Twice as wide as high: once round the ball, and pole to pole.
const W = 256;
const H = 128;

// Little pictures for the badge, drawn in the ink about (0, 0), some 20 across.
const EMBLEMS = {
  // A basket of shopping.
  basket(ctx) {
    ctx.beginPath();
    ctx.moveTo(-10, -1);
    ctx.lineTo(10, -1);
    ctx.lineTo(7, 9);
    ctx.lineTo(-7, 9);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -1, 7, Math.PI, TAU);
    ctx.stroke();
    for (const [x, r] of [[-4, 3.2], [3.5, 3.8]]) {
      ctx.beginPath();
      ctx.arc(x, -3, r, 0, TAU);
      ctx.fill();
    }
  },
  // A pear and its leaf.
  pear(ctx) {
    ctx.beginPath();
    ctx.arc(0, 3, 7, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -3, 4.2, 0, TAU);
    ctx.fill();
    ctx.fillRect(-0.8, -11, 1.8, 5);
    ctx.beginPath();
    ctx.ellipse(4.5, -8.5, 4.5, 2.2, -0.4, 0, TAU);
    ctx.fill();
  },
  // A house.
  house(ctx) {
    ctx.beginPath();
    ctx.moveTo(-11, -1);
    ctx.lineTo(0, -10);
    ctx.lineTo(11, -1);
    ctx.lineTo(7, -1);
    ctx.lineTo(7, 9);
    ctx.lineTo(2.5, 9);
    ctx.lineTo(2.5, 2);
    ctx.lineTo(-2.5, 2);
    ctx.lineTo(-2.5, 9);
    ctx.lineTo(-7, 9);
    ctx.lineTo(-7, -1);
    ctx.fill();
  },
  // A rising sun.
  sun(ctx) {
    ctx.beginPath();
    ctx.arc(0, 4, 6, Math.PI, TAU);
    ctx.fill();
    ctx.fillRect(-11, 5, 22, 2);
    ctx.fillRect(-7, 8.5, 14, 1.6);
    ctx.lineWidth = 1.8;
    for (let k = 0; k < 5; k++) {
      const a = Math.PI + ((k + 0.5) / 5) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 8, 4 + Math.sin(a) * 8);
      ctx.lineTo(Math.cos(a) * 13, 4 + Math.sin(a) * 13);
      ctx.stroke();
    }
  },
};

const SHOPS = [
  { film: '#dfddd5', ink: '#aa3f36', name: 'PENROW’S', trade: 'CORNER GROCER', motto: 'OPEN ALL WEEK', emblem: 'basket' },
  { film: '#ded9c3', ink: '#3d6a49', name: 'MARDLE', trade: 'FRUIT & VEG', motto: 'PICKED THIS MORNING', emblem: 'pear' },
  { film: '#c3d0d6', ink: '#2c4470', name: 'TOLLEY’S', trade: 'HARDWARE', motto: 'NAILS TO KETTLES', emblem: 'house' },
  { film: '#dfdcd6', ink: '#b0622c', name: 'SUNVALE', trade: 'MINI MARKET', motto: 'ALL YOUR ODDS & ENDS', emblem: 'sun' },
  { film: '#ddd0cb', ink: '#6d3560', name: 'QUILLBY', trade: 'CHEMIST', motto: 'HERE TO HELP', emblem: 'pear' },
];

const MATERIALS = SHOPS.map(({ film, ink, name, trade, motto, emblem }) => {
  const map = canvasTexture(W, H, (ctx, w, h) => {
    ctx.fillStyle = film;
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = (words, x, y, size, fill, max) => {
      ctx.font = `bold ${size}px sans-serif`;
      ctx.fillStyle = fill;
      ctx.fillText(words, x, y, max);
    };

    // Rules and a row of dots right round, above and below.
    ctx.fillStyle = ink;
    ctx.fillRect(0, 14, w, 3.5);
    ctx.fillRect(0, 93, w, 7);
    ctx.fillRect(0, 103, w, 2);
    for (let x = 4; x < w; x += 8) {
      ctx.beginPath();
      ctx.arc(x, 21, 1.7, 0, TAU);
      ctx.fill();
    }

    // The sign, once in the middle: the name reversed out of a block of ink.
    const mid = w / 2;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.roundRect(mid - 42, 48, 84, 27, 6);
    ctx.fill();
    ctx.strokeStyle = film;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(mid - 38, 51.5, 76, 20);
    text(name, mid, 62, 17, film, 71);
    text(trade, mid, 83, 9.5, ink, 86);
    // Badge above it.
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(mid, 37, 12.5, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.translate(mid, 37);
    ctx.scale(0.74, 0.74);
    ctx.fillStyle = film;
    ctx.strokeStyle = film;
    EMBLEMS[emblem](ctx);
    ctx.restore();
    for (const side of [-1, 1]) {
      text(side < 0 ? 'SINCE' : '1962', mid + side * 27, 38, 8, ink, 26);
    }

    // The back, split by the seam of the texture: drawn at both edges.
    for (const x of [0, w]) {
      ctx.save();
      ctx.translate(x, 0);
      ctx.fillStyle = ink;
      ctx.strokeStyle = ink;
      ctx.save();
      ctx.translate(0, 39);
      ctx.scale(1.1, 1.1);
      EMBLEMS[emblem](ctx);
      ctx.restore();
      text('THANK YOU', 0, 60, 15, ink, 84);
      ctx.fillRect(-36, 70, 72, 1.5);
      text(motto, 0, 77, 8, ink, 80);
      text('PLEASE USE ME AGAIN', 0, 86, 6.5, ink, 80);
      ctx.restore();
    }

    // Between the two, a starburst each side.
    for (const x of [w * 0.25, w * 0.75]) {
      ctx.fillStyle = ink;
      ctx.beginPath();
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * TAU;
        const r = k % 2 ? 9 : 13;
        ctx.lineTo(x + Math.cos(a) * r, 47 + Math.sin(a) * r);
      }
      ctx.fill();
      text('FRESH', x, 47, 6.5, film, 17);
      text(name, x, 72, 8.5, ink, 34);
      ctx.fillStyle = ink;
      ctx.fillRect(x - 14, 80, 28, 2);
    }
  });
  map.wrapS = THREE.RepeatWrapping;
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.42 });
  material.userData.weather = 'bag';
  return material;
});

export default function makeCarrierBag() {
  const obj = new THREE.Mesh(pick(GEOS), pick(MATERIALS));
  return { obj, groundY: 0.058, lie: meta.lie };
}
