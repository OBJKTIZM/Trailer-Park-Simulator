import * as THREE from 'three';
import { rand } from '../../util.js';
import { madeOf, PAINT_WEAR, weathered, weatheredMaterial } from '../wear.js';
import { bar, corrode, finish, fitUV, lining, loft, merge, overpaint, place, settle, surfaceMaterial, tint } from './kit.js';

export const meta = {
  name: 'bathtub',
  ready: true,
  size: [1.5, 0.67, 0.73],
  leanDepth: 0,
  notes:
    'Steel bath on its side, the inside toward +z and tipped a little to the sky, tap end to the left. White and 1.5 m long: the biggest pale shape in the set. The rough underside faces -z, so it can back onto the fence or a heap.',
};

// Built the right way up: tap end toward -x, y up.
const L = 1.5;
const W = 0.7;
const H = 0.5;
const N = 40;

// --- enamel. The canvas is the inside unrolled: across is round the bath from
// the foot end (the tap end is in the middle), up is from the rim down to the floor.

const WHITE = [236, 234, 225];
// [u, v, radius]: half of them along the rim, where it took the knocks, the rest on the walls.
const CHIPS = Array.from({ length: 14 }, (_, i) => [rand(0.02, 0.98), i < 7 ? rand(0.01, 0.15) : rand(0.2, 0.6), rand(0.006, 0.016)]);
const ENAMEL_SKIN = weathered({ w: 512, h: 256, base: WHITE, rough: 0.16, metal: 0.02, density: 0.3, size: 0.6, streaks: 0.9, scratches: 70, weight: (u, v) => (v > 0.3 ? 1 : 0.05) });
// All of this is wear: the shared layer does it instead when it is on.
if (PAINT_WEAR) overpaint(ENAMEL_SKIN, { base: WHITE, rough: 0.16 }, (ctx, w, h) => {
  const y = (v) => (1 - v) * h;
  // The line the water stood at, and the grey bloom of scale below it.
  ctx.fillStyle = 'rgba(150, 130, 96, 0.3)';
  for (let x = 0; x < w; x += 4) ctx.fillRect(x, y(0.36) + Math.sin(x * 0.05) * 2 + rand(-1, 1), 4, rand(2, 5));
  const scale = ctx.createLinearGradient(0, y(0.36), 0, y(1));
  scale.addColorStop(0, 'rgba(186, 176, 150, 0.05)');
  scale.addColorStop(1, 'rgba(170, 158, 130, 0.22)');
  ctx.fillStyle = scale;
  ctx.fillRect(0, y(1), w, y(0.36) - y(1));
  // Where the taps dripped for years: a brown trail from the rim to the plug hole.
  const trail = (u, v0, v1, width, strength) => {
    const g = ctx.createLinearGradient(0, y(v0), 0, y(v1));
    g.addColorStop(0, `rgba(132, 78, 34, ${strength * 0.5})`);
    g.addColorStop(0.7, `rgba(120, 66, 28, ${strength})`);
    g.addColorStop(1, `rgba(96, 50, 22, ${strength})`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(u * w - width / 2, y(v0));
    ctx.lineTo(u * w + width / 2, y(v0));
    ctx.lineTo(u * w + width * 0.9, y(v1));
    ctx.lineTo(u * w - width * 0.9, y(v1));
    ctx.fill();
  };
  trail(0.489, 0.1, 0.9, 5, 0.6);
  trail(0.511, 0.1, 0.9, 4, 0.45);
  trail(0.5, 0.33, 0.9, 7, 0.4); // and from the overflow
  const plug = ctx.createRadialGradient(0.5 * w, y(0.9), 0, 0.5 * w, y(0.9), 16);
  plug.addColorStop(0, 'rgba(84, 44, 20, 0.95)');
  plug.addColorStop(0.5, 'rgba(120, 66, 28, 0.6)');
  plug.addColorStop(1, 'rgba(140, 90, 40, 0)');
  ctx.fillStyle = plug;
  ctx.fillRect(0.5 * w - 16, y(0.9) - 16, 32, 32);
  // Rust weeping down the wall from every chip.
  for (const [u, v, r] of CHIPS) trail(u, v, Math.min(0.7, v + rand(0.08, 0.3)), r * w * 0.8, 0.5);
});
corrode(ENAMEL_SKIN, CHIPS);
const ENAMEL = surfaceMaterial(ENAMEL_SKIN, madeOf('enamel'));
// The outside was never meant to be seen: a thin grey coat, most of it rust now.
const UNDERSIDE = weatheredMaterial({ w: 256, h: 256, base: [158, 154, 144], rough: 0.55, metal: 0.15, density: 3.4, size: 1.5, lo: 0.4, streaks: 0.4, scratches: 30 }, madeOf('paintedSteel'));
const FITTINGS = new THREE.MeshStandardMaterial({ ...madeOf('steel'), roughness: 0.4, metalness: 0.6, vertexColors: true });

const BATH = (() => {
  // One level of the bath seen from above: [middle x, half length, half width, height].
  const level = ([cx, hx, hz, y]) =>
    Array.from({ length: N }, (_, i) => {
      const t = (i / N) * Math.PI * 2;
      const c = Math.cos(t);
      const s = Math.sin(t);
      return [cx + hx * Math.sign(c) * Math.abs(c) ** 0.42, y, hz * Math.sign(s) * Math.abs(s) ** 0.42];
    });
  // Flat rim, steep at the tap end, sloped at the other to lie back against.
  const levels = [
    [0, L / 2, W / 2, H],
    [0, L / 2 - 0.05, W / 2 - 0.05, H],
    [-0.004, L / 2 - 0.068, W / 2 - 0.066, H - 0.025],
    [-0.02, 0.655, 0.272, 0.38],
    [-0.045, 0.61, 0.255, 0.24],
    [-0.07, 0.565, 0.235, 0.13],
    [-0.085, 0.52, 0.205, 0.085],
    [-0.09, 0.4, 0.12, 0.075],
    [-0.09, 0.2, 0.04, 0.075],
  ];
  const inside = loft(levels.map(level), { flip: true, capEnd: true });
  // The paint repeats: keep the floor off the very top of it, where the rim would bleed in.
  const uv = inside.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, Math.min(0.97, uv.getY(i)));
  // The rim turns down in a lip all round.
  const lip = fitUV(loft([level(levels[0]), level([0, L / 2, W / 2, H - 0.035])], { flip: true }), 0, 0.01, 1, 0.03);
  const under = merge(lining(inside, 0.005), lining(lip, 0.004));

  const CHROME = '#b9bcc0';
  const DARK = '#15120f';
  const disc = (r, at, rot, color) => tint(place(new THREE.CircleGeometry(r, 12), at, rot), color);
  const flat = [-Math.PI / 2, 0, 0];
  const fittings = [
    // The waste, its grating gone; the overflow; two holes for the taps.
    disc(0.034, [-0.46, 0.0775, 0], flat, CHROME),
    disc(0.022, [-0.46, 0.0785, 0], flat, DARK),
    disc(0.03, [-0.668, 0.37, 0], [0, Math.PI / 2, 0.14], CHROME),
    disc(0.018, [-0.667, 0.37, 0], [0, Math.PI / 2, 0.14], DARK),
    disc(0.019, [-0.722, H + 0.001, 0.09], flat, DARK),
    disc(0.019, [-0.722, H + 0.001, -0.09], flat, DARK),
  ];
  // Two cradles underneath, a foot at each end of them.
  for (const x of [-0.42, 0.36]) {
    fittings.push(tint(bar([x, 0.06, -0.22], [x, 0.06, 0.22], 0.012), '#6b5a4c'));
    for (const z of [-0.2, 0.2]) fittings.push(tint(bar([x, 0.07, z], [x, -0.03, z], 0.009), '#6b5a4c'), tint(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 8).translate(x, -0.03, z), '#3a302a'));
  }
  return { enamel: merge(inside, lip), under, fittings: merge(fittings) };
})();

export default function makeBathtub() {
  const obj = new THREE.Group();
  const pose = new THREE.Group();
  pose.add(new THREE.Mesh(BATH.enamel, ENAMEL), new THREE.Mesh(BATH.under, UNDERSIDE), new THREE.Mesh(BATH.fittings, FITTINGS));
  // Heaved over onto its side and left, bedded on the edge of its rim.
  pose.rotation.order = 'YXZ';
  pose.rotation.set(rand(1.3, 1.4), rand(-0.12, 0.12), rand(-0.05, 0.05));
  obj.add(settle(pose, 0.025));
  return finish(obj, { sinkDepth: 0.7, footprint: 0.85, hoverScale: 1.02 });
}
