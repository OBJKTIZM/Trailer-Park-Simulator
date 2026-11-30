import * as THREE from 'three';
import { rand } from '../../util.js';
import { madeOf, PAINT_WEAR, weathered, weatheredMaterial } from '../wear.js';
import { corrode, dent, finish, fitUV, lining, loft, merge, overpaint, punch, settle, surfaceMaterial, warp } from './kit.js';

export const meta = {
  name: 'oil drum',
  ready: true,
  size: [1.05, 0.6, 1.0],
  leanDepth: 0,
  notes:
    'On its side, the rusted-out bottom end turned toward +z and to the left, so the holes and the dark inside show from the front. Do not stack anything on it.',
};

// Built standing, y up the axis, then laid over so the top points along +x.
const R = 0.29;
const H = 0.88;
const N = 32;
const HOOPS = [0.293, 0.587];

// --- paint

// Blue with a cream band between the hoops and a stencil above it, rusting from
// the bottom up. The canvas is the drum unrolled: across is round, up is up.
const BLUE = [88, 122, 150];
const ROT = [
  // [u, v, radius]: where it has gone right through. The holes below match these.
  [0.64, 0.07, 0.085],
  [0.53, 0.17, 0.035],
  [0.78, 0.05, 0.04],
  [0.4, 0.04, 0.04],
];
const SKIN = weathered({
  w: 512,
  h: 256,
  base: BLUE,
  rough: 0.5,
  metal: 0.25,
  density: 2.6,
  size: 1.2,
  lo: 0.4,
  weight: (u, v) => 0.1 + 0.9 * v ** 2.5,
  streaks: 0.25,
  scratches: 40,
});
overpaint(SKIN, { base: BLUE, rough: 0.5 }, (ctx, w, h) => {
  ctx.fillStyle = 'rgb(210, 198, 158)';
  ctx.fillRect(0, h * 0.36, w, h * 0.28);
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgb(206, 204, 190)';
  ctx.fillText('SAE 40', w * 0.63, h * 0.26);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('MOTOR OIL  200 L', w * 0.63, h * 0.33);
  ctx.fillStyle = 'rgb(60, 62, 70)';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('PETROLUX', w * 0.63, h * 0.54);
  // The paint has worn thin in patches and flaked along scrapes.
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < (PAINT_WEAR ? 260 : 0); i++) {
    ctx.globalAlpha = rand(0.2, 0.8);
    ctx.beginPath();
    ctx.ellipse(Math.random() * w, Math.random() * h, rand(2, 22), rand(1, 7), rand(-0.3, 0.3), 0, Math.PI * 2);
    ctx.fill();
  }
});
corrode(SKIN, ROT);
const PAINT = surfaceMaterial(SKIN, madeOf('paintedSteel'));
const INSIDE = weatheredMaterial({ w: 128, h: 128, base: [74, 50, 38], rough: 0.85, metal: 0.1, density: 5, size: 1.6, scratches: 0 }, madeOf('steel'));

// --- steel

const DRUM = (() => {
  // Rings run so that u reads left to right from outside. The low rows are shaken
  // out of line, so that what rusts away leaves a ragged edge and not a grid.
  const hash = (i, j) => (Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1;
  const ring = (y, r, shake = 0, j = 0) =>
    Array.from({ length: N }, (_, i) => {
      const a = -((i + shake * hash(i, j)) / N) * Math.PI * 2;
      return [Math.cos(a) * r, y + shake * 0.022 * hash(j, i + 5), Math.sin(a) * r];
    });
  const low = [0, 0.032, 0.064, 0.096, 0.128, 0.16, 0.195, 0.23];
  const high = [0.23, 0.268, 0.293, 0.318, 0.38, 0.44, 0.5, 0.562, 0.587, 0.612, 0.7, 0.79, 0.88];
  const wallLow = fitUV(loft(low.map((y, j) => ring(y, R, j && j < low.length - 1 ? 0.45 : 0, j)), { flip: true }), 0, 0, 1, 0.23 / H);
  const wallHigh = fitUV(loft(high.map((y) => ring(y, R + (HOOPS.includes(y) ? 0.013 : 0))), { flip: true }), 0, 0.23 / H, 1, 1);
  // The ends sit a little inside the rims: the base painted from the rusty foot of
  // the canvas, the lid from the clean top of it.
  const radii = [0.03, 0.09, 0.15, 0.2, 0.245, R - 0.006];
  const base = fitUV(loft(radii.map((r, j) => ring(0.016, r, j && j < radii.length - 1 ? 0.4 : 0, j + 9)), { capStart: true, flip: true }), 0, 0.3, 1, 0.02);
  const lid = fitUV(loft([0.03, 0.15, R - 0.006].map((r) => ring(H - 0.016, r)), { capStart: true }), 0, 0.8, 1, 0.98);

  // Rusted through: ragged holes low in the wall, and a bite out of the base
  // where the worst of them meets it.
  const ragged = (p) => 1 + 0.45 * Math.sin(p.x * 97 + p.y * 131) * Math.cos(p.z * 83 - p.y * 67);
  punch(wallLow, (p) =>
    ROT.some(([u, v, radius]) => {
      let across = -Math.atan2(p.z, p.x) / (Math.PI * 2) - u;
      across -= Math.round(across);
      return Math.hypot(across, (p.y / H - v) * 0.48) < radius * 0.6 * ragged(p);
    }),
  );
  const worst = -ROT[0][0] * Math.PI * 2;
  const bite = new THREE.Vector3(Math.cos(worst) * 0.27, 0.016, Math.sin(worst) * 0.27);
  punch(base, (p) => p.distanceTo(bite) < 0.125 * ragged(p));

  // The rolled rims, two bungs in the lid.
  const rims = [0.008, H - 0.008].map((y) => new THREE.TorusGeometry(R + 0.001, 0.011, 4, N).rotateX(Math.PI / 2).translate(0, y, 0));
  const bungs = [new THREE.CylinderGeometry(0.034, 0.036, 0.016, 10).translate(0.19, H - 0.01, 0), new THREE.CylinderGeometry(0.019, 0.02, 0.014, 8).translate(-0.19, H - 0.011, 0.02)];
  const outside = merge(wallLow.clone(), wallHigh, base.clone(), lid, rims, bungs);
  // The inside: the true back of the rotten end, and a plainer sleeve beyond it.
  const sleeve = loft([0.23, 0.4, 0.56, 0.72, H - 0.02].map((y) => ring(y, R - 0.004)), { capEnd: true });
  const inside = merge(lining(merge(wallLow, base), 0.004), sleeve);

  // Knocked about: a deep crease below the top hoop, the top rim stove in, a
  // smaller knock low down. Then over onto its side.
  const knock = (a, y, radius, depth) => dent([Math.cos(a) * R, y, Math.sin(a) * R], radius, [-Math.cos(a) * depth, 0, -Math.sin(a) * depth]);
  const knocks = [knock(-3.5, 0.5, 0.21, 0.055), knock(-4.8, 0.84, 0.17, 0.05), knock(-2.8, 0.26, 0.13, 0.03), knock(-4.3, 0.72, 0.1, 0.02)];
  for (const geo of [outside, inside]) {
    for (const k of knocks) warp(geo, k);
    geo.rotateZ(-Math.PI / 2).translate(-H / 2, 0, 0);
  }
  return { outside, inside };
})();

export default function makeOilDrum() {
  const obj = new THREE.Group();
  const lie = new THREE.Group();
  const roll = new THREE.Group();
  roll.add(new THREE.Mesh(DRUM.outside, PAINT), new THREE.Mesh(DRUM.inside, INSIDE));
  // Rolled to a stop and left: the bottom end toward the front, and dug in.
  roll.rotation.x = rand(-0.25, 0.3);
  lie.add(roll);
  lie.rotation.set(0, rand(0.5, 0.75), rand(0.03, 0.07));
  obj.add(settle(lie, 0.05));
  return finish(obj, { sinkDepth: 0.55, footprint: 0.72 });
}
