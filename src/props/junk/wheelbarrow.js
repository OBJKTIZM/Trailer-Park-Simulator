import * as THREE from 'three';
import { rand } from '../../util.js';
import { grimeTexture, madeOf, weathered, weatheredMaterial } from '../wear.js';
import { bar, corrode, finish, lining, loft, merge, punch, settle, surfaceMaterial, tube, warp } from './kit.js';

export const meta = {
  name: 'wheelbarrow',
  ready: true,
  size: [1.7, 0.62, 0.8],
  leanDepth: 0,
  notes:
    'Over on its side with the inside of the tray toward +z, so the rust holes in its floor show daylight; wheel to the right, handles to the left. Best with open sand behind it rather than hard against the fence.',
};

// Built standing on its wheel and legs: the wheel toward +x, handles toward -x.
const AXLE = [0.6, 0.2];

// --- the tray's paint: green, rusting from the floor up. The canvas runs round
// the tray across and from the rim (bottom) to the middle of the floor (top).

const GREEN = [92, 126, 96];
const ROT = [
  // [u, v, radius in metres]: rusted right through. u runs round from the nose, v
  // from the rim (0) down the wall to the middle of the floor (1).
  [0.3, 0.78, 0.05],
  [0.74, 0.74, 0.034],
  [0.03, 0.56, 0.042],
  [0.9, 0.7, 0.024],
];
const SKIN = weathered({
  w: 256,
  h: 256,
  base: GREEN,
  rough: 0.5,
  metal: 0.25,
  density: 4,
  size: 1.2,
  lo: 0.4,
  weight: (u, v) => 0.22 + 0.78 * (1 - v) ** 1.3,
  streaks: 0.1,
  scratches: 60,
});
corrode(SKIN, ROT.map(([u, v, r]) => [u, v, r * 2]));
const PAINT = surfaceMaterial(SKIN, madeOf('paintedSteel'));
const STEEL = weatheredMaterial({ w: 128, h: 128, base: [112, 108, 100], rough: 0.5, metal: 0.6, density: 5, size: 1, lo: 0.38, scratches: 10 }, madeOf('steel'));
const RUBBER = new THREE.MeshStandardMaterial({ ...madeOf('rubber'), color: '#28272a', roughness: 0.92, map: grimeTexture(1.4, 64) });

const BARROW = (() => {
  // The tray from above is a squared-off oval, wider at the nose. Each ring is one
  // level of it: [middle x, half length, half width at the back, at the nose, height
  // at the back, at the nose].
  const N = 32;
  const hash = (i, j) => (Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1;
  const level = ([cx, hx, back, nose, y0, y1], j, shake) =>
    Array.from({ length: N }, (_, i) => {
      const t = ((i + shake * hash(i, j)) / N) * Math.PI * 2;
      const c = Math.cos(t);
      const s = Math.sin(t);
      const k = (Math.sign(c) * Math.abs(c) ** 0.5 + 1) / 2; // 0 at the back, 1 at the nose
      return [cx + hx * (k * 2 - 1), y0 + (y1 - y0) * k, (back + (nose - back) * k) * Math.sign(s) * Math.abs(s) ** 0.5];
    });
  const levels = [
    [0.02, 0.4, 0.25, 0.31, 0.585, 0.635],
    [0.018, 0.39, 0.242, 0.3, 0.565, 0.61],
    [0.008, 0.36, 0.23, 0.28, 0.51, 0.54],
    [-0.006, 0.325, 0.212, 0.252, 0.455, 0.475],
    [-0.02, 0.29, 0.196, 0.226, 0.41, 0.42],
    [-0.034, 0.258, 0.18, 0.2, 0.375, 0.38],
    [-0.04, 0.235, 0.166, 0.182, 0.362, 0.364],
    [-0.04, 0.17, 0.12, 0.13, 0.36, 0.36],
    [-0.04, 0.1, 0.07, 0.076, 0.36, 0.36],
    [-0.04, 0.035, 0.025, 0.027, 0.36, 0.36],
  ];
  const inside = loft(levels.map((l, j) => level(l, j, j > 1 && j < levels.length - 1 ? 0.42 : 0)), { flip: true, capEnd: true });
  // Rusted through the floor and low in the walls.
  // How far it is round the tray at depth v, as a share of the way round the rim.
  const girth = (v) => (v < 0.667 ? 1 - 0.6 * (v / 0.667) : Math.max(0.08, 0.6 - 1.53 * (v - 0.667)));
  punch(inside, (p, uv) =>
    ROT.some(([u, v, radius]) => {
      let across = uv.x - u;
      across -= Math.round(across);
      const ragged = 1 + 0.3 * Math.sin(p.x * 131 + p.z * 97) * Math.cos(p.z * 113 - p.y * 71);
      return Math.hypot(across * 2.3 * girth(uv.y), (uv.y - v) * 0.5) < radius * ragged;
    }),
  );
  const rim = tube(level(levels[0], 0, 0), 0.009, { sides: 5, steps: 40, closed: true });
  // The rolled rim takes the colour of the top of the wall.
  const rimUV = rim.attributes.uv;
  for (let i = 0; i < rimUV.count; i++) rimUV.setXY(i, rimUV.getX(i), 0.02);
  const tray = merge(inside, lining(inside, 0.004), rim);

  // The frame: one tube from handle to handle by way of the nose, in front of the wheel.
  const side = (s) => [
    [-0.8, 0.57, 0.29 * s],
    [-0.45, 0.47, 0.27 * s],
    [-0.2, 0.375, 0.22 * s],
    [0.25, 0.3, 0.14 * s],
    [0.58, 0.215, 0.085 * s],
    [0.76, 0.2, 0.07 * s],
  ];
  const steel = [
    tube([...side(-1), [0.83, 0.215, 0], ...side(1).reverse()], 0.015, { sides: 6, steps: 46, tension: 0.4 }),
    bar([AXLE[0], AXLE[1], -0.092], [AXLE[0], AXLE[1], 0.092], 0.009),
    new THREE.CylinderGeometry(0.092, 0.092, 0.07, 14).rotateX(Math.PI / 2).translate(AXLE[0], AXLE[1], 0),
    new THREE.CylinderGeometry(0.03, 0.03, 0.13, 8).rotateX(Math.PI / 2).translate(AXLE[0], AXLE[1], 0),
  ];
  for (const s of [-1, 1]) {
    steel.push(
      // A leg each side, and the struts that hold the nose of the tray up.
      bar([-0.42, 0.46, 0.265 * s], [-0.37, 0.0, 0.275 * s], 0.011),
      bar([-0.37, 0.0, 0.275 * s], [-0.27, 0.0, 0.275 * s], 0.011),
      bar([-0.27, 0.0, 0.275 * s], [-0.1, 0.345, 0.2 * s], 0.011),
      bar([0.3, 0.29, 0.13 * s], [0.34, 0.45, 0.16 * s], 0.009),
    );
  }
  steel.push(bar([-0.32, 0.03, -0.275], [-0.32, 0.03, 0.275], 0.008));

  // The tyre: no air in it for years, slumped round the rim and split.
  const tyre = warp(new THREE.TorusGeometry(0.135, 0.056, 8, 22), (v) => {
    const r = Math.hypot(v.x, v.y);
    const at = Math.atan2(v.y, v.x);
    const slump = Math.max(0, Math.cos(at + 1.2)) ** 3;
    const flat = (0.118 + (r - 0.135) * (0.62 - 0.3 * slump)) / r;
    v.set(v.x * flat, v.y * flat, v.z * (1.12 + 0.3 * slump));
    return v;
  }).translate(AXLE[0], AXLE[1], 0);
  // One handle still has its grip.
  const rubber = [tyre, bar([-0.81, 0.573, 0.291], [-0.69, 0.539, 0.284], 0.021, 8)];

  return { tray, steel: merge(steel), rubber: merge(rubber) };
})();

export default function makeWheelbarrow() {
  const obj = new THREE.Group();
  const pose = new THREE.Group();
  pose.add(new THREE.Mesh(BARROW.tray, PAINT), new THREE.Mesh(BARROW.steel, STEEL), new THREE.Mesh(BARROW.rubber, RUBBER));
  // Tipped over onto one handle and one leg, the tray gaping at whoever passes.
  pose.rotation.order = 'YXZ';
  pose.rotation.set(rand(1.38, 1.5), rand(-0.25, 0.2), 0);
  obj.add(settle(pose, 0.03));
  return finish(obj, { sinkDepth: 0.6, footprint: 0.95, hoverScale: 1.02 });
}
