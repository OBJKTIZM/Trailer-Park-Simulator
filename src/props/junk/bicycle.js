import * as THREE from 'three';
import { rand } from '../../util.js';
import { grimeTexture, madeOf, weatheredMaterial } from '../wear.js';
import { bar, finish, merge, settle, tint, tube, warp, wire } from './kit.js';

export const meta = {
  name: 'bicycle',
  ready: true,
  size: [1.68, 0.53, 0.98],
  leanDepth: 0,
  notes:
    'Lying on its left side, chain side up, the wheels toward +z and the handlebars away. Long and low: it reads best seen from above and in front, with clear sand round it. The front wheel is to the right.',
};

// Built upright and facing +x, y up, the chain on the +z side; then laid over.
const REAR = [-0.5, 0.345];
const FRONT = [0.53, 0.345];
const BB = [-0.07, 0.28]; // the bottom bracket, where the cranks turn
const SEAT = [-0.228, 0.796]; // top of the seat tube
const HEAD_TOP = [0.355, 0.855];
const HEAD_BOTTOM = [0.398, 0.72];
const CHAIN_Z = 0.05;

const PAINT = weatheredMaterial({ w: 128, h: 128, base: [158, 62, 50], rough: 0.45, metal: 0.3, density: 3.4, size: 0.9, lo: 0.42, streaks: 0.1, scratches: 30 }, madeOf('paintedSteel'));
const STEEL = weatheredMaterial({ w: 128, h: 128, base: [150, 152, 152], rough: 0.4, metal: 0.85, density: 5, size: 0.7, lo: 0.38, hi: 0.62, streaks: 0, scratches: 10 }, { ...madeOf('steel'), vertexColors: true });
const RUBBER = new THREE.MeshStandardMaterial({ ...madeOf('rubber'), color: '#27262a', roughness: 0.92, map: grimeTexture(1.4, 64) });

// A wheel about the z axis: [steel, rubber]. `buckle` folds it like a crisp;
// `peel` (an angle) is where the flat tyre has come off the rim.
function wheel(buckle = 0, peel = null) {
  const spokes = [];
  for (let k = 0; k < 24; k++) {
    const at = (k / 24) * Math.PI * 2;
    const from = at + (k % 4 < 2 ? 0.85 : -0.85);
    const side = k % 2 ? 0.03 : -0.03;
    spokes.push(wire([[Math.cos(from) * 0.02, Math.sin(from) * 0.02, side], [Math.cos(at) * 0.292, Math.sin(at) * 0.292, 0]], 0.0022, 3));
  }
  const steel = merge(new THREE.TorusGeometry(0.3, 0.011, 4, 32), new THREE.CylinderGeometry(0.018, 0.018, 0.1, 8).rotateX(Math.PI / 2), spokes);
  // No air in it: the tyre has gone slack round the rim.
  const rubber = warp(new THREE.TorusGeometry(0.322, 0.02, 6, 32), (v) => {
    const r = Math.hypot(v.x, v.y);
    const flat = (0.314 + (r - 0.322) * 0.6) / r;
    v.set(v.x * flat, v.y * flat, v.z * 1.3);
    if (peel !== null) {
      let off = Math.atan2(v.y, v.x) - peel;
      off -= Math.round(off / (Math.PI * 2)) * Math.PI * 2;
      const k = Math.max(0, 1 - (off / 0.8) ** 2) ** 2;
      v.set(v.x * (1 + 0.07 * k), v.y * (1 + 0.07 * k), v.z + 0.04 * k);
    }
    return v;
  });
  if (buckle) {
    const fold = (v) => {
      const r = Math.hypot(v.x, v.y) / 0.32;
      const at = Math.atan2(v.y, v.x);
      v.z += buckle * r * r * (Math.sin(at * 2 + 0.6) + 0.5 * Math.max(0, Math.cos(at - 2.2)) ** 6);
      return v;
    };
    warp(steel, fold);
    warp(rubber, fold);
  }
  return [steel, rubber];
}

const BIKE = (() => {
  const xy = ([x, y], z = 0) => [x, y, z];
  const toward = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

  // --- the back half, which stays put

  const paint = [
    bar(xy(SEAT), xy([0.36, 0.84]), 0.015, 8), // top tube
    bar(xy(BB), xy([0.392, 0.742]), 0.018, 8), // down tube
    bar(xy(BB), xy(toward(BB, SEAT, 1.04)), 0.016, 8), // seat tube
    bar(xy(toward(HEAD_TOP, HEAD_BOTTOM, 1.1)), xy(toward(HEAD_BOTTOM, HEAD_TOP, 1.1)), 0.021, 8), // head tube
    new THREE.CylinderGeometry(0.024, 0.024, 0.076, 10).rotateX(Math.PI / 2).translate(BB[0], BB[1], 0),
    ...[-1, 1].flatMap((s) => [
      bar([SEAT[0], SEAT[1] - 0.02, s * 0.018], xy(REAR, s * 0.062), 0.008), // seat stays
      bar([BB[0] - 0.01, BB[1], s * 0.034], xy(REAR, s * 0.062), 0.01), // chain stays
    ]),
  ];
  const [rearSteel, rearRubber] = wheel(0, 2.4).map((g) => g.translate(REAR[0], REAR[1], 0));
  // The seat post, with no saddle on it. Cranks, one pedal, the chainring and the sprocket.
  const crank = [0.147, -0.085];
  const steel = [
    rearSteel,
    bar(xy(toward(BB, SEAT, 0.96)), xy(toward(BB, SEAT, 1.3)), 0.011, 8),
    bar(xy(BB, -0.07), xy(BB, 0.07), 0.009),
    bar(xy(BB, 0.066), [BB[0] + crank[0], BB[1] + crank[1], 0.078], 0.01),
    bar(xy(BB, -0.066), [BB[0] - crank[0], BB[1] - crank[1], -0.078], 0.01),
    bar([BB[0] + crank[0], BB[1] + crank[1], 0.07], [BB[0] + crank[0], BB[1] + crank[1], 0.18], 0.006),
    bar([BB[0] - crank[0], BB[1] - crank[1], -0.07], [BB[0] - crank[0], BB[1] - crank[1], -0.1], 0.006),
    new THREE.TorusGeometry(0.092, 0.006, 4, 20).translate(BB[0], BB[1], CHAIN_Z),
    ...[0.4, 1.97, 3.54, 5.11].map((a) => bar(xy(BB, CHAIN_Z), [BB[0] + Math.cos(a) * 0.09, BB[1] + Math.sin(a) * 0.09, CHAIN_Z], 0.006, 4)),
    new THREE.CylinderGeometry(0.036, 0.036, 0.014, 12).rotateX(Math.PI / 2).translate(REAR[0], REAR[1], CHAIN_Z),
  ];
  const rubber = [rearRubber, new THREE.BoxGeometry(0.095, 0.024, 0.075).translate(BB[0] + crank[0], BB[1] + crank[1], 0.135)];

  // --- the front end, turned in the head tube: fork, wheel, stem and bars

  const blade = (s) => tube([[0.403, 0.705, s * 0.05], [0.452, 0.53, s * 0.052], [0.495, 0.42, s * 0.052], xy(FRONT, s * 0.052)], 0.011, { sides: 6, steps: 8 });
  const frontPaint = [blade(-1), blade(1), bar([0.403, 0.705, -0.056], [0.403, 0.705, 0.056], 0.014)];
  const [frontSteel, frontRubber] = wheel(0.05).map((g) => g.translate(FRONT[0], FRONT[1], 0));
  const up = toward(HEAD_BOTTOM, HEAD_TOP, 1.55); // top of the stem
  const clamp = [up[0] + 0.075, up[1] + 0.012];
  const bars = [[clamp[0] - 0.05, clamp[1] + 0.03, -0.29], [clamp[0], clamp[1], -0.11], [clamp[0], clamp[1], 0.11], [clamp[0] - 0.05, clamp[1] + 0.03, 0.29]];
  const frontMetal = [frontSteel, bar(xy(HEAD_TOP), xy(up), 0.012, 8), bar(xy(up), xy(clamp), 0.012, 8), tube(bars, 0.011, { sides: 6, steps: 10 })];
  // One grip left.
  const frontRubberParts = [frontRubber, bar([clamp[0] - 0.03, clamp[1] + 0.018, 0.2], bars[3], 0.016, 8)];

  const axis = new THREE.Vector3(HEAD_TOP[0] - HEAD_BOTTOM[0], HEAD_TOP[1] - HEAD_BOTTOM[1], 0).normalize();
  const steer = new THREE.Matrix4()
    .makeTranslation(HEAD_BOTTOM[0], HEAD_BOTTOM[1], 0)
    .multiply(new THREE.Matrix4().makeRotationAxis(axis, 0.32))
    .multiply(new THREE.Matrix4().makeTranslation(-HEAD_BOTTOM[0], -HEAD_BOTTOM[1], 0));
  for (const geo of [...frontPaint, ...frontMetal, ...frontRubberParts]) geo.applyMatrix4(steer);

  // --- over onto its side, propped a little off the sand by a bar end and a crank

  const lay = new THREE.Matrix4().makeRotationX(-Math.PI / 2 + 0.2);
  const geos = {
    paint: merge(paint, frontPaint).applyMatrix4(lay),
    steel: merge(steel, frontMetal).applyMatrix4(lay),
    rubber: merge(rubber, frontRubberParts).applyMatrix4(lay),
  };
  let ground = Infinity;
  for (const geo of Object.values(geos)) {
    geo.computeBoundingBox();
    ground = Math.min(ground, geo.boundingBox.min.y);
  }
  ground += 0.024;

  // The chain: still hooked over the front of the chainring, both ends on the ground.
  const onRing = (a) => new THREE.Vector3(BB[0] + Math.cos(a) * 0.098, BB[1] + Math.sin(a) * 0.098, CHAIN_Z).applyMatrix4(lay);
  const hooked = [1.9, 1.3, 0.65, 0, -0.65, -1.3, -1.9].map(onRing);
  const first = hooked[0];
  const last = hooked[hooked.length - 1];
  const chain = [
    [first.x - 0.62, ground, first.z + 0.04],
    [first.x - 0.5, ground, first.z + 0.1],
    [first.x - 0.4, ground, first.z + 0.02],
    [first.x - 0.29, ground, first.z + 0.09],
    [first.x - 0.18, ground, first.z + 0.03],
    [first.x - 0.07, ground, first.z + 0.045],
    [first.x - 0.015, (ground + first.y) / 2, first.z + 0.01],
    ...hooked.map((p) => p.toArray()),
    [last.x - 0.012, (ground + last.y) / 2, last.z + 0.02],
    [last.x + 0.02, ground, last.z + 0.06],
    [last.x + 0.1, ground, last.z + 0.1],
    [last.x + 0.16, ground, last.z + 0.05],
    [last.x + 0.25, ground, last.z + 0.09],
  ];
  // Rusted solid, and darker than anything else on it.
  geos.steel = merge(geos.steel, tint(tube(chain, 0.005, { sides: 4, steps: 52, tension: 0.35 }), '#5a3826'));
  return geos;
})();

export default function makeBicycle() {
  const obj = new THREE.Group();
  const bike = new THREE.Group();
  bike.add(new THREE.Mesh(BIKE.paint, PAINT), new THREE.Mesh(BIKE.steel, STEEL), new THREE.Mesh(BIKE.rubber, RUBBER));
  bike.rotation.y = rand(-0.2, 0.2);
  obj.add(settle(bike, 0.024));
  return finish(obj, { sinkDepth: 0.4, footprint: 0.98, hoverScale: 1.02 });
}
