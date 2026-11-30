import * as THREE from 'three';
import { JUNK_ASSETS } from './props/junk/index.js';

// Where the yard's fixed things stand. The positions themselves are in layout.json,
// which the layout map (/layout.html) edits; this is what both the yard and the map
// need to know to read them. Positions are metres on the ground (x right, z toward
// the camera); `rot` is a turn about the vertical, in degrees.

export const deg = THREE.MathUtils.degToRad;

export const GATE_WIDTH = 1.0;
// How far back the fence can go and still have live sand under it (see world.js).
export const FENCE_RANGE = [-4.4, -0.6];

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

// Junk that leans on the fence stands this far in front of it, wherever it goes.
const dumped = (name) => JUNK_ASSETS.find((asset) => asset.meta.name === name);
export const LEAN_DEPTH = {
  mattress: 0.46,
  'rolled carpet': dumped('rolled carpet')?.meta.leanDepth ?? 0.82,
};

// Where a piece of junk goes: { x, z, turn } with turn in radians, or null if the
// layout has no place for it.
export function junkSpot(layout, name) {
  const spot = layout.junk[name];
  if (!spot) return null;
  const z = spot.leans ? layout.fence.z + (LEAN_DEPTH[name] ?? 0.4) : spot.z;
  return { x: spot.x, z, turn: deg(spot.rot ?? 0) };
}

// A point given in the frame of a placed thing ({ x, z, rot }), in the yard. Matches
// an Object3D at that position turned by rotation.y.
export function toYard(spot, lx, lz) {
  const a = deg(spot.rot ?? 0);
  return { x: spot.x + lx * Math.cos(a) + lz * Math.sin(a), z: spot.z - lx * Math.sin(a) + lz * Math.cos(a) };
}
