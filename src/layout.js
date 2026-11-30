import * as THREE from 'three';
import { JUNK_ASSETS } from './props/junk/index.js';

// Where everything stands. The positions themselves are in layout.json, which the
// map (/map.html) edits; this is what both the yard and the map need to know to read
// them. Everything is in metres on the ground (x right, z toward the camera), and
// `rot` is a turn about the vertical in degrees, the same way as rotation.y.
//
//   lot     the fenced ground: `left` and `right` are where its front corners are
//           along x, `depth` how far it goes back from the front fence, and `height`
//           how high the side and back fence stands
//   fence   the front fence: its z, and where along it the gate is
//   mailbox, boxes, can, waterMain, lampPost
//           the fixed things, one of each
//   things  everything else, as many of each as wanted: { id, asset, x, z, rot },
//           with `leans` for what rests on the fence and `size` ([w, h, d]) for a
//           stand-in, or for what its real model was meant to be (see assets.js)

export const VERSION = 2;
export const deg = THREE.MathUtils.degToRad;

export const GATE_WIDTH = 1.0;
export const FRONT_FENCE = 0.92; // how high the front fence stands
// How far the fence can go and still have live sand under it.
export const FENCE_RANGE = [-4.4, -0.6];
// The front fence needs this much either side of the gate's middle: room for the
// gate, the cut beside it and the bay that sags.
export const MIN_SIDE = 2.2;

// Directions around the trash can, as atan2(z, x): 0 = right, 90 deg = toward the camera.
export const LID_ANGLE = deg(170); // lid leans on the left
export const SPILL_ARC = [deg(72), deg(150)]; // loose trash lands in front
export const BAG_ARC = [deg(-60), deg(52)]; // bags heap up on the right, short of the fence behind
// The bag heap keeps clear of the fence. (x, z) are offsets from the can.
export const bagAllowed = (layout) => (x, z) => layout.can.z + z - 0.4 > layout.fence.z;

// Spots in the box pile's own frame (its anchor is where the first column goes, and
// it grows along -x): the middle of the pile as it usually stands, where the water
// pools, and the ground in front of it where litter gathers.
export const BOX_CENTRE = [-0.563, -0.197];
export const BOX_LITTER = [-0.855, 0.917];

// What the yard's camera takes in to begin with (see main.js), and how far it can go.
export const VIEW_Z = 0.2;
export const YARD_VIEW = { left: -4.65, right: 3.35, front: 0 };
export const CAMERA_REACH = 20;

// Junk that leans on the fence stands this far in front of it, wherever it goes, and
// needs this much fence either side of it.
const dumped = (name) => JUNK_ASSETS.find((asset) => asset.meta.name === name);
export const LEAN_DEPTH = {
  mattress: 0.46,
  'rolled carpet': dumped('rolled carpet')?.meta.leanDepth ?? 0.82,
};
const leanReach = (name) => (dumped(name)?.meta.size[0] ?? 1.8) / 2;

// Where a thing goes: { x, z, turn } with turn in radians. What leans always has
// fence behind it, however narrow the lot is made.
export function spotOf(layout, thing) {
  const turn = deg(thing.rot ?? 0);
  if (!thing.leans) return { x: thing.x, z: thing.z, turn };
  const { left, right } = layout.lot;
  const reach = Math.min(leanReach(thing.asset), (right - left) / 2);
  return { x: THREE.MathUtils.clamp(thing.x, left + reach, right - reach), z: layout.fence.z + (LEAN_DEPTH[thing.asset] ?? 0.4), turn };
}

// A point given in the frame of a placed thing ({ x, z, rot }), in the yard. Matches
// an Object3D at that position turned by rotation.y.
export function toYard(spot, lx, lz) {
  const a = deg(spot.rot ?? 0);
  return { x: spot.x + lx * Math.cos(a) + lz * Math.sin(a), z: spot.z - lx * Math.sin(a) + lz * Math.cos(a) };
}

// The ground that can change shape (see terrain.js): the yard, and wherever else
// things have been put down in front of the fence, within reason.
const SAND_LEAST = { x0: -7, x1: 6, z0: -5, z1: 5 };
const SAND_MOST = { x0: -10, x1: 11, z1: 8 };
const SAND_PAST = 1.6; // how far past a thing it goes
export function liveSand(layout) {
  let { x0, x1, z0, z1 } = SAND_LEAST;
  for (const thing of layout.things) {
    const { x, z } = spotOf(layout, thing);
    if (z < layout.fence.z) continue; // in the lot, where nothing drifts
    x0 = Math.min(x0, x - SAND_PAST);
    x1 = Math.max(x1, x + SAND_PAST);
    z1 = Math.max(z1, z + SAND_PAST);
  }
  const whole = (v) => Math.ceil(v / 0.3) * 0.3; // a whole number of its grid cells
  x0 = Math.max(x0, SAND_MOST.x0);
  x1 = x0 + whole(Math.min(x1, SAND_MOST.x1) - x0);
  z1 = z0 + whole(Math.min(z1, SAND_MOST.z1) - z0);
  return { x0, x1, z0, z1 };
}

// The ground the sun casts shadows over: the yard and the whole of the lot.
export function shadowGround(layout) {
  const { left, right, depth } = layout.lot;
  const sand = liveSand(layout);
  return { x0: Math.min(left - 1, sand.x0), x1: Math.max(right + 1, sand.x1), z0: layout.fence.z - depth - 1, z1: Math.max(5, sand.z1) };
}

// What createWorld needs to know about the layout.
export const worldOptions = (layout) => ({
  gate: { x: layout.fence.gateX, z: layout.fence.z, width: GATE_WIDTH },
  fenceEnds: [layout.lot.left, layout.lot.right],
  sand: liveSand(layout),
  shadows: shadowGround(layout),
});

// ...and createFence: the front, and the fence round the rest of the lot.
export const fenceOptions = ({ fence, lot }) => ({
  z: fence.z,
  gateCenter: fence.gateX,
  gateWidth: GATE_WIDTH,
  height: FRONT_FENCE,
  from: lot.left,
  to: lot.right,
  round: { depth: lot.depth, height: lot.height },
});
