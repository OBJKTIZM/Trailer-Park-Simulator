import * as THREE from 'three';
import { grimeTexture } from './wear.js';
import { pick } from '../util.js';

// Helpers shared by the rubbish factories.

const GRIME = [grimeTexture(0.7), grimeTexture(1.1), grimeTexture(1.5)];

// Plain-coloured material with dirt multiplied on top.
export const grimy = (color, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, map: pick(GRIME), roughness: 0.85, ...extra });

// Push vertices in and out along their radius. Vertices sharing a position move together.
export function crumple(geo, amount) {
  const pos = geo.attributes.position;
  const seen = new Map();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`;
    let s = seen.get(key);
    if (s === undefined) {
      s = 1 + (Math.random() - 0.5) * amount;
      seen.set(key, s);
    }
    pos.setXYZ(i, v.x * s, v.y * s, v.z * s);
  }
  geo.computeVertexNormals();
  return geo;
}

export const group = (...meshes) => new THREE.Group().add(...meshes);
