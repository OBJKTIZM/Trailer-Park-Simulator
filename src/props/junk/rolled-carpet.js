import * as THREE from 'three';
import { canvasTexture, smoothstep } from '../../util.js';
import { madeOf, PAINT_WEAR, stains } from '../wear.js';
import { finish, fitUV, lining, loft, merge } from './kit.js';

// Built where it rests: the lower half along the ground, the upper half propped
// against the fence behind it. Everything below is in metres from a point on the
// ground near the fold; `CARPET` is shifted afterwards so the origin is under
// the middle.
const SPINE = [
  [-0.95, 0.122, 0.45],
  [-0.3, 0.122, 0.165],
  [0.22, 0.135, -0.06],
  [0.37, 0.3, -0.19], // folded here once, to get it in the car
  [0.5, 0.65, -0.36],
  [0.62, 1.0, -0.52],
];
const R = 0.122;
const PLY = 0.013; // one thickness of carpet
const SEAM = 0.55; // where the loose edge lies, round from the top toward the front
const FOLD = 0.6; // how far along the spine the fold is
const LOOSE = 0.44; // the outer wrap has come away up to here

// --- one painted sheet: the pile on the top half, the jute backing along the
// bottom, between them the end of the roll and a scrap of twine

const PILE = [0, 0.5, 1, 1];
const BACKING = [0, 0, 1, 0.3];
const END = [0, 0.32, 0.18, 0.5];
const TWINE = [0.22, 0.38, 0.25, 0.41];
const SHEET = new THREE.MeshStandardMaterial({ ...madeOf('fabric'), // the backing repeats along the roll
  roughness: 0.97,
  map: canvasTexture(512, 512, (ctx, w, h) => {
    const diamond = (x, y, rx, ry, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - rx, y);
      ctx.lineTo(x, y - ry);
      ctx.lineTo(x + rx, y);
      ctx.lineTo(x, y + ry);
      ctx.fill();
    };
    // The pile: a red field of medallions, a dark border along the far edge.
    ctx.fillStyle = '#8f4038';
    ctx.fillRect(0, 0, w, h / 2);
    for (let row = 0; row < 7; row++) {
      for (let col = -1; col < 9; col++) {
        const x = col * 64 + (row % 2 ? 32 : 0);
        const y = 44 + row * 34;
        diamond(x, y, 24, 14, '#d6c7a0');
        diamond(x, y, 16, 9, '#2f3a55');
        diamond(x, y, 6, 3.5, '#c79245');
        diamond(x + 32, y, 4, 2.5, '#d6c7a0');
      }
    }
    ctx.fillStyle = '#2f3a55';
    ctx.fillRect(0, 0, w, 22);
    ctx.fillStyle = '#d6c7a0';
    ctx.fillRect(0, 22, w, 3);
    ctx.fillRect(0, 7, w, 2);
    // The tufts, row on row; then sun, damp and dirt.
    for (let y = 0; y < h / 2; y += 2) {
      ctx.fillStyle = `rgba(20, 10, 8, ${0.05 + 0.08 * Math.random()})`;
      ctx.fillRect(0, y, w, 1);
    }
    ctx.fillStyle = 'rgba(214, 196, 160, 0.3)';
    if (PAINT_WEAR) ctx.fillRect(0, 0, w, h / 2);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h / 2);
    ctx.clip();
    stains(ctx, w, h / 2, { count: 10, size: 50, color: [60, 44, 30], alpha: 0.4 });
    stains(ctx, w, h / 2, { count: 8, size: 60, color: [222, 206, 170], alpha: 0.35 });
    ctx.restore();

    // The backing: coarse jute, the glue showing through it, grey with dust.
    const top = h * 0.7;
    ctx.fillStyle = '#a89270';
    ctx.fillRect(0, top, w, h - top);
    ctx.fillStyle = 'rgba(70, 54, 36, 0.3)';
    for (let x = 0; x < w; x += 3) ctx.fillRect(x, top, 1, h - top);
    for (let y = top; y < h; y += 3) ctx.fillRect(0, y, w, 1);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top, w, h - top);
    ctx.clip();
    ctx.translate(0, top);
    stains(ctx, w, h - top, { count: 12, size: 40, color: [78, 60, 40], alpha: 0.4 });
    stains(ctx, w, h - top, { count: 10, size: 46, color: [200, 186, 156], alpha: 0.4 });
    ctx.restore();

    // The end of the roll: backing and pile wound together.
    const cx = (END[0] + END[2]) / 2 * w;
    const cy = (1 - (END[1] + END[3]) / 2) * h;
    const reach = ((END[2] - END[0]) / 2) * w;
    ctx.fillStyle = '#6e2e29';
    ctx.fillRect(END[0] * w, (1 - END[3]) * h, reach * 2, reach * 2);
    ctx.strokeStyle = '#b39c78';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    const turns = 8;
    for (let a = 0; a < turns * Math.PI * 2; a += 0.15) {
      const r = 5 + (a / (turns * Math.PI * 2)) * (reach - 6);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.stroke();
    ctx.fillStyle = '#1c1512';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Blue polypropylene twine.
    ctx.fillStyle = '#3f6fae';
    ctx.fillRect(TWINE[0] * w - 4, (1 - TWINE[3]) * h - 4, (TWINE[2] - TWINE[0]) * w + 8, (TWINE[3] - TWINE[1]) * h + 8);
  }),
});

const CARPET = (() => {
  const spine = new THREE.CatmullRomCurve3(SPINE.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
  const up = new THREE.Vector3(0, 1, 0);
  // At a point along the spine: where it is, and the two directions across it
  // (toward the sky, and level toward the front).
  const frame = (t) => {
    const at = spine.getPointAt(t);
    const along = spine.getTangentAt(t);
    const lift = up.clone().addScaledVector(along, -up.dot(along)).normalize();
    const out = along.clone().cross(lift).normalize();
    return { at, along, lift, out };
  };
  // Squashed where it folds, and a little where it lies on the ground.
  const squash = (t) => 1 - 0.38 * Math.exp(-(((t - FOLD) / 0.07) ** 2)) - 0.06 * (1 - smoothstep(0.45, 0.6, t));
  const N = 16;
  const M = 30;
  const section = (t) => {
    const { at, lift, out } = frame(t);
    const flat = squash(t);
    return Array.from({ length: N }, (_, i) => {
      // One turn of a spiral: the loose edge stands proud by a thickness of carpet.
      const turn = i / (N - 1);
      const a = SEAM + turn * Math.PI * 2;
      const r = R + PLY * (1 - turn);
      return at.clone().addScaledVector(lift, Math.cos(a) * r * flat).addScaledVector(out, Math.sin(a) * r * (2 - flat) ** 0.6).toArray();
    });
  };
  const rings = Array.from({ length: M + 1 }, (_, j) => section(j / M));
  const roll = loft(rings);
  // The backing runs along the roll: turn the UVs a quarter.
  const uv = roll.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 2.5, BACKING[1] + 0.01 + uv.getX(i) * (BACKING[3] - BACKING[1] - 0.02));

  // The two ends, wound.
  const end = (ring, t, outward) => {
    const { at } = frame(t);
    const position = [...at.toArray()];
    const uvs = [(END[0] + END[2]) / 2, (END[1] + END[3]) / 2];
    const index = [];
    ring.forEach((p, i) => {
      position.push(...p);
      const a = (i / (N - 1)) * Math.PI * 2;
      uvs.push((END[0] + END[2]) / 2 + (Math.cos(a) * (END[2] - END[0])) / 2, (END[1] + END[3]) / 2 + (Math.sin(a) * (END[3] - END[1])) / 2);
      if (i < N - 1) index.push(0, outward ? i + 2 : i + 1, outward ? i + 1 : i + 2);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return geo;
  };

  // The outer wrap, come loose from the bottom end: over the front of the roll,
  // down onto the sand and out across it, pile side up.
  const J = 13;
  const NEAR = [0, 0.022, 0.045, 0.07, 0.1, 0.14, 0.2]; // close-set where it bends over the roll
  const K = NEAR.length + 3;
  const SPREAD = 0.62;
  const rows = [];
  const pileUV = [];
  for (let j = 0; j <= J; j++) {
    const t = (j / J) * LOOSE;
    const { at, out } = frame(t);
    const level = out.clone().setY(0).normalize();
    const r = R + PLY;
    const start = Math.sin(SEAM) * r;
    const reach = SPREAD * (1 - (t / LOOSE) ** 1.6) + 0.015;
    const row = [];
    for (let k = 0; k <= K; k++) {
      const d = k < NEAR.length ? Math.min(NEAR[k], reach * (k / K)) : NEAR[NEAR.length - 1] + (reach - NEAR[NEAR.length - 1]) * ((k - NEAR.length + 1) / (K - NEAR.length + 1));
      const across = start + d;
      let y;
      if (across < r * 0.97) y = at.y + Math.sqrt(r * r - across * across) * 0.94 + 0.008;
      else {
        const drop = smoothstep(r * 0.97, r + 0.16, across);
        y = (at.y + 0.045) * (1 - drop) + 0.014 * drop;
        y += 0.02 * smoothstep(r + 0.1, r + 0.35, across) * (0.5 + 0.5 * Math.sin(across * 13 + j * 0.9)) * Math.sin(j * 1.7 + k);
      }
      // The far corner has flipped up and back on itself a little.
      const corner = smoothstep(0.4, SPREAD, d) * (1 - smoothstep(0, 0.25, t / LOOSE));
      y += 0.09 * corner;
      row.push([at.x + level.x * (across - 0.1 * corner), Math.max(0.012, y), at.z + level.z * (across - 0.1 * corner)]);
      // The border runs along the free edge, wherever that edge is.
      pileUV.push(PILE[0] + (j / J) * 0.92, PILE[3] - 0.004 - (Math.max(0, reach - d) / SPREAD) * (PILE[3] - PILE[1] - 0.04));
    }
    rows.push(row);
  }
  const flap = loft(rows, { open: true, flip: true });
  flap.setAttribute('uv', new THREE.Float32BufferAttribute(pileUV, 2));
  const under = fitUV(lining(flap, 0.006), 0, BACKING[1], 0.5, BACKING[3]);

  // Twine still tied round the half that has held together.
  const ties = [0.72, 0.9].map((t) => {
    const { at, along } = frame(t);
    const tie = new THREE.TorusGeometry(R + PLY * 0.6, 0.005, 4, 14);
    tie.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), along));
    return fitUV(tie.translate(at.x, at.y, at.z), ...TWINE);
  });

  const geo = merge(roll, end(rings[0], 0, false), end(rings[M], 1, true), flap, under, ties);
  // Origin under the middle; note how far back the fence must be.
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  const centre = [(box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2];
  geo.translate(-centre[0], 0, -centre[1]);
  return { geo, back: (box.max.z - box.min.z) / 2 };
})();

SHEET.map.wrapS = THREE.RepeatWrapping;

export const meta = {
  name: 'rolled carpet',
  ready: true,
  size: [1.75, 1.06, 1.64],
  leanDepth: Math.round(CARPET.back * 100) / 100,
  notes:
    'Leans on the fence: the upper end, 0.78 m to the right of the origin, rests against it between 0.9 and 1.06 m up, so stand it with the fence `leanDepth` (0.82 m) behind the origin and do not turn it. The lower half lies on the sand running forward and to the left, with the loose end spread out pile-up in front. It cannot be used away from the fence.',
};

export default function makeRolledCarpet() {
  const obj = new THREE.Group();
  obj.add(new THREE.Mesh(CARPET.geo, SHEET));
  return finish(obj, { sinkDepth: 1.0, footprint: 1.2, hoverScale: 1.02 });
}
