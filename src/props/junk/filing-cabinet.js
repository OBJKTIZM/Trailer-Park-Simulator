import * as THREE from 'three';
import { rand } from '../../util.js';
import { madeOf, weatheredMaterial } from '../wear.js';
import { bar, box, boxUV, dent, finish, merge, settle, shade, tint, warp } from './kit.js';

export const meta = {
  name: 'filing cabinet',
  ready: true,
  size: [1.38, 0.47, 1.3],
  leanDepth: 0,
  notes:
    'Four-drawer cabinet on its side, its top to the left and the drawer fronts toward +z. One drawer is half out and another ajar, toward +z, with files spilt on the sand in front; one drawer is missing. The cabinet itself is 0.62 m front to back and sits over the back half of the footprint; keep the sand in front of it clear.',
};

// Built standing, drawer fronts toward +z, then tipped over onto its left side.
const W = 0.47;
const H = 1.32;
const D = 0.62;
const SKIN = 0.012;
const FOOT = 0.06; // the plinth under the bottom drawer
const BED = 0.05; // the side it lies on is built thick, so its inner face stays above the sand
const PITCH = 0.31; // one drawer and the gap above it
const FRONT = D / 2;

const PAINT = weatheredMaterial({ w: 256, h: 256, base: [116, 128, 110], rough: 0.5, metal: 0.3, density: 1.8, size: 1.1, streaks: 0.15, scratches: 60 }, madeOf('paintedSteel'));
const CHROME = weatheredMaterial({ w: 64, h: 64, base: [176, 178, 178], rough: 0.35, metal: 0.85, density: 3, size: 1.2, scratches: 6 }, madeOf('steel'));
const PAPER = new THREE.MeshStandardMaterial({ ...madeOf('paper'), roughness: 0.9, vertexColors: true });

// How far each drawer is out, bottom to top, and how crooked. null: gone.
const DRAWERS = [
  { out: 0.09, skew: 0.07 },
  null,
  { out: 0.33, skew: -0.03 },
  { out: 0, skew: 0 },
];

const CABINET = (() => {
  const steel = [];
  const chrome = [];
  const paper = [];

  // The carcass. The right side, which ends up on top, has taken some knocks.
  const lid = new THREE.BoxGeometry(SKIN, H, D, 1, 12, 6).translate(W / 2 - SKIN / 2, H / 2, 0);
  warp(lid, dent([W / 2, 0.86, 0.02], 0.26, [-0.035, 0, 0]));
  warp(lid, dent([W / 2, 0.3, -0.14], 0.17, [-0.022, 0, 0]));
  warp(lid, dent([W / 2, 1.2, 0.2], 0.12, [-0.018, 0, 0]));
  steel.push(
    lid,
    box(BED, H, D, [-(W / 2 - BED / 2), H / 2, 0]),
    box(W, SKIN, D, [0, H - SKIN / 2, 0]),
    box(W, SKIN, D, [0, FOOT - SKIN / 2, 0]),
    box(W, H, SKIN, [0, H / 2, -(D / 2 - SKIN / 2)]),
    box(W, FOOT, SKIN, [0, FOOT / 2, FRONT - SKIN / 2]),
    // Rails between the drawers.
    ...[1, 2, 3].map((k) => box(W, 0.012, 0.03, [0, FOOT + k * PITCH - 0.006, FRONT - 0.015])),
  );

  DRAWERS.forEach((state, k) => {
    const y = FOOT + k * PITCH; // the floor of this drawer's opening
    const runners = [box(0.012, 0.03, D - 0.06, [W / 2 - SKIN - 0.006, y + 0.13, 0]), box(0.012, 0.03, D - 0.06, [-W / 2 + BED + 0.006, y + 0.13, 0])];
    if (!state) {
      // Nothing left but the runners it slid on.
      chrome.push(...runners);
      return;
    }
    const tray = [];
    const bright = [];
    const files = [];
    const w = W - BED - SKIN - 0.016;
    const cx = (BED - SKIN) / 2;
    const h = PITCH - 0.02;
    const depth = D - 0.07;
    tray.push(
      box(W - 0.012, h, 0.02, [0, h / 2, FRONT + 0.01]), // the front
      box(w, 0.008, depth, [cx, 0.03, FRONT - depth / 2]),
      box(0.008, 0.2, depth, [cx - w / 2, 0.13, FRONT - depth / 2]),
      box(0.008, 0.2, depth, [cx + w / 2, 0.13, FRONT - depth / 2]),
      box(w, 0.2, 0.008, [cx, 0.13, FRONT - depth]),
    );
    // A handle, and above it the holder for a label.
    const hy = h * 0.42;
    bright.push(
      bar([-0.065, hy, FRONT + 0.02], [-0.065, hy, FRONT + 0.045], 0.006),
      bar([0.065, hy, FRONT + 0.02], [0.065, hy, FRONT + 0.045], 0.006),
      bar([-0.075, hy, FRONT + 0.045], [0.075, hy, FRONT + 0.045], 0.008, 8),
      box(0.1, 0.04, 0.004, [0, h * 0.72, FRONT + 0.022]),
    );
    if (k === 3) bright.push(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 10).rotateX(Math.PI / 2).translate(W / 2 - 0.06, h * 0.82, FRONT + 0.022));
    files.push(tint(box(0.086, 0.028, 0.004, [0, h * 0.72, FRONT + 0.024]), '#ded6ba')); // the label
    // What was filed in the open ones has slid to the low side.
    if (state.out > 0.2) {
      for (let i = 0; i < 7; i++) {
        const tone = ['#c9ae76', '#bfa56e', '#d8d2c0', '#a9b08a'][i % 4];
        const z = FRONT - 0.07 - i * 0.045 - rand(0, 0.02);
        files.push(tint(box(0.3, 0.22, rand(0.004, 0.014), [cx - 0.03 - rand(0, 0.012), 0.15, z], [rand(-0.25, 0.25), rand(-0.12, 0.12), rand(-0.05, 0.05)]), tone));
      }
    }
    const slide = new THREE.Matrix4().makeTranslation(0, y + 0.004, state.out).multiply(new THREE.Matrix4().makeRotationY(state.skew));
    steel.push(...tray.map((g) => g.applyMatrix4(slide)));
    chrome.push(...bright.map((g) => g.applyMatrix4(slide)), ...runners);
    paper.push(...files.map((g) => g.applyMatrix4(slide)));
  });

  // Files that got out, lying on what is now the ground: the plane of the left side.
  const ground = -W / 2 + 0.038;
  for (let i = 0; i < 6; i++) {
    const tone = ['#c9ae76', '#d8d2c0', '#bfa56e', '#dcd8cc'][i % 4];
    paper.push(tint(box(0.006, rand(0.22, 0.3), rand(0.2, 0.3), [ground + i * 0.004, FOOT + 2.3 * PITCH + rand(-0.32, 0.3), FRONT + 0.22 + rand(0, 0.24)], [rand(0, 3), 0, 0]), tone));
  }

  // Over onto its left side, top to the left.
  const lay = new THREE.Matrix4().makeTranslation(H / 2, W / 2, 0).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2));
  const geos = { steel: merge(steel), chrome: merge(chrome), paper: merge(paper) };
  for (const geo of Object.values(geos)) geo.applyMatrix4(lay);
  boxUV(geos.steel, 1.1);
  shade(geos.paper, (p, n) => 0.8 + 0.2 * Math.max(0, n.y));
  return geos;
})();

export default function makeFilingCabinet() {
  const obj = new THREE.Group();
  const pose = new THREE.Group();
  pose.add(new THREE.Mesh(CABINET.steel, PAINT), new THREE.Mesh(CABINET.chrome, CHROME), new THREE.Mesh(CABINET.paper, PAPER));
  // Dropped flat and bedded in.
  pose.rotation.set(rand(-0.01, 0.01), rand(-0.12, 0.12), rand(0.006, 0.014));
  obj.add(settle(pose, 0.035));
  return finish(obj, { sinkDepth: 0.48, footprint: 0.95, hoverScale: 1.02 });
}
