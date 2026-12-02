import * as THREE from 'three';
import { piece } from './kit.js';

export const meta = {
  name: 'paper scrap',
  ready: true,
  size: [0.075, 0.008, 0.05],
  made: 'paper',
  age: 0.6,
  share: 0.53,
  lasts: 'paperSeconds',
  lift: 0.004, // its creases are 4 mm either side of its middle
  sheet: true, // a metre square until scaled to its own size
  litter: 0.35,
  colours: ['#e9e4d4', '#d9d0b8', '#cdbb95', '#dfe6ea', '#e6c9c2', '#c9c2b0'],
  worn: '#b5a684', // bleached and dirtied
  notes: 'A torn, creased scrap. It bleaches, shrinks and tears away; wet, it turns to pulp in days.',
};

// A small sheet, creased so it is not a perfect rectangle of light. Made a metre square
// across and scaled down to its own size where it lies, but not in height, so the creases
// are made their real depth: a few millimetres. (They were once 6 cm, and every scrap
// stood up like a little tent.)
export function shape() {
  const geo = new THREE.PlaneGeometry(1, 1, 2, 2).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, (Math.random() - 0.5) * 0.008);
  geo.computeVertexNormals();
  return geo;
}

// Its own size, across and front to back.
export const scale = () => new THREE.Vector3(0.03 + Math.random() * 0.045, 1, 0.02 + Math.random() * 0.03);

export default () => piece(meta, shape(), scale());
