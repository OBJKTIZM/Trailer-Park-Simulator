import * as THREE from 'three';
import { rand } from '../../util.js';
import { madeOf, PAINT_WEAR, weathered } from '../wear.js';
import { bar, corrode, dent, finish, fitUV, lining, merge, overpaint, settle, surfaceMaterial, tint, warp } from './kit.js';

export const meta = {
  name: 'gas bottle',
  ready: true,
  size: [0.64, 0.29, 0.53],
  leanDepth: 0,
  notes:
    'A 13 kg propane cylinder lying on its side, the collar and valve toward +z and to the right, the rusted foot ring to the left and dug in. Small: it reads from across the yard by its orange, so keep it off anything red or rusty.',
};

// Built standing, y up the axis; then laid over with the valve toward +x.
const R = 0.15;
const TOP = 0.6;

// --- paint: orange, sun-faded, rusting upward from the foot. The canvas is the
// bottle unrolled, its foot at the bottom.

const ORANGE = [216, 126, 64];
const SKIN = weathered({
  w: 512,
  h: 512,
  base: ORANGE,
  rough: 0.48,
  metal: 0.25,
  density: 1.8,
  size: 1,
  weight: (u, v) => 0.08 + 0.92 * v ** 3,
  streaks: 0.15,
  scratches: 60,
});
overpaint(SKIN, { base: ORANGE, rough: 0.48 }, (ctx, w, h) => {
  // The sun has taken the colour out of it in patches.
  for (let i = 0; i < (PAINT_WEAR ? 26 : 0); i++) {
    ctx.fillStyle = `rgba(238, 190, 150, ${rand(0.08, 0.22)})`;
    ctx.beginPath();
    ctx.ellipse(Math.random() * w, rand(0, 0.8) * h, rand(30, 120), rand(20, 60), rand(-0.4, 0.4), 0, Math.PI * 2);
    ctx.fill();
  }
  // A label on each side: what is in it, and a warning diamond.
  for (const u of [0.25, 0.75]) {
    const x = u * w;
    const y = h * 0.33;
    ctx.fillStyle = 'rgb(232, 226, 208)';
    ctx.fillRect(x - 62, y, 124, 78);
    ctx.fillStyle = 'rgb(176, 44, 34)';
    ctx.beginPath();
    ctx.moveTo(x - 44, y + 39);
    ctx.lineTo(x - 20, y + 11);
    ctx.lineTo(x + 4, y + 39);
    ctx.lineTo(x - 20, y + 67);
    ctx.fill();
    ctx.fillStyle = 'rgb(40, 38, 36)';
    ctx.save();
    ctx.translate(x - 6, y + 36);
    ctx.scale(1, 1.3);
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('PROPANE', 0, 0);
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('13 kg', 18, 16);
    ctx.restore();
  }
  // Scuffed back to the paint in places.
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < (PAINT_WEAR ? 160 : 0); i++) {
    ctx.globalAlpha = rand(0.3, 0.9);
    ctx.beginPath();
    ctx.ellipse(Math.random() * w, Math.random() * h, rand(2, 16), rand(1, 5), rand(-0.6, 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
});
corrode(SKIN, [[0.1, 0.03, 0.09], [0.36, 0.05, 0.07], [0.6, 0.02, 0.1], [0.85, 0.06, 0.07], [0.48, 0.2, 0.03]]);
const PAINT = surfaceMaterial(SKIN, madeOf('paintedSteel'));
const FITTINGS = new THREE.MeshStandardMaterial({ ...madeOf('steel'), roughness: 0.45, metalness: 0.5, vertexColors: true });

const BOTTLE = (() => {
  // The body turned on a lathe: dished bottom, the welded seam round the middle,
  // the shoulder, the neck.
  const profile = [
    [0.001, 0.035],
    [0.08, 0.04],
    [0.13, 0.06],
    [R, 0.1],
    [R, 0.17],
    [R, 0.232],
    [R + 0.0035, 0.238],
    [R + 0.0035, 0.246],
    [R, 0.252],
    [R, 0.32],
    [R, 0.39],
    [0.143, 0.43],
    [0.118, 0.468],
    [0.075, 0.495],
    [0.034, 0.508],
    [0.03, 0.53],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.LatheGeometry(profile, 26);
  // Spread the paint evenly up the profile, however unevenly its points are spaced.
  const run = [0];
  for (let j = 1; j < profile.length; j++) run.push(run[j - 1] + profile[j].distanceTo(profile[j - 1]));
  const uv = body.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, run[Math.round(uv.getY(i) * (profile.length - 1))] / run[run.length - 1]);
  // It has been dropped on its shoulder, and something has caught it lower down.
  warp(body, dent([0.14, 0.45, 0.06], 0.12, [-0.03, -0.012, -0.012]));
  warp(body, dent([-0.07, 0.2, 0.135], 0.1, [0.01, 0, -0.022]));

  // The ring it stands on: all rust. The collar round the valve, with two gaps
  // to get a hand in.
  const rusty = (geo) => fitUV(geo, 0, 0.005, 1, 0.05);
  const foot = new THREE.CylinderGeometry(0.134, 0.134, 0.055, 26, 1, true).translate(0, 0.0275, 0);
  const footRim = new THREE.TorusGeometry(0.134, 0.006, 4, 26).rotateX(Math.PI / 2).translate(0, 0.004, 0);
  const guard = [0.35, 0.35 + Math.PI].flatMap((from) => {
    const arc = new THREE.CylinderGeometry(0.104, 0.108, 0.13, 10, 1, true, from, Math.PI * 0.78).translate(0, TOP - 0.065, 0);
    const lip = new THREE.TorusGeometry(0.104, 0.006, 4, 10, Math.PI * 0.78).rotateX(Math.PI / 2).rotateY(Math.PI / 2 - from).translate(0, TOP, 0);
    return [arc, lining(arc, 0.004), lip].map((g) => fitUV(g, 0, 0.86, 1, 0.99));
  });
  const paint = merge(body, rusty(foot), rusty(lining(foot, 0.004)), rusty(footRim), guard);

  // The valve: brass, a side outlet, and a red handwheel.
  const fittings = merge(
    tint(new THREE.CylinderGeometry(0.017, 0.02, 0.05, 8).translate(0, 0.552, 0), '#a88a42'),
    tint(bar([0, 0.556, 0], [0.046, 0.556, 0], 0.011, 8), '#a88a42'),
    tint(bar([0, 0.574, 0], [0, 0.586, 0], 0.007), '#6b6a66'),
    tint(new THREE.CylinderGeometry(0.031, 0.031, 0.012, 10).translate(0, 0.59, 0), '#8a2a20'),
  );

  for (const geo of [paint, fittings]) geo.rotateZ(-Math.PI / 2).translate(-TOP / 2, 0, 0);
  return { paint, fittings };
})();

export default function makeGasBottle() {
  const obj = new THREE.Group();
  const lie = new THREE.Group();
  const roll = new THREE.Group();
  roll.add(new THREE.Mesh(BOTTLE.paint, PAINT), new THREE.Mesh(BOTTLE.fittings, FITTINGS));
  roll.rotation.x = rand(-0.4, 0.4);
  lie.add(roll);
  // Valve end toward the front and up a little, the foot ring in the sand.
  lie.rotation.set(0, -rand(0.4, 0.75), rand(0.05, 0.1));
  obj.add(settle(lie, 0.035));
  return finish(obj, { sinkDepth: 0.3, footprint: 0.42 });
}
