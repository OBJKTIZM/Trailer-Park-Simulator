import * as THREE from 'three';
import { piece } from './kit.js';

export const meta = {
  name: 'paper scrap',
  ready: true,
  size: [0.075, 0.004, 0.05],
  made: 'paper',
  age: 0.6,
  share: 0.53,
  lasts: 'paperSeconds',
  lift: 0.002,
  sheet: true, // a metre square until scaled to its own size
  litter: 0.35,
  colours: ['#e9e4d4', '#d9d0b8', '#cdbb95', '#dfe6ea', '#e6c9c2', '#c9c2b0'],
  worn: '#b5a684', // bleached and dirtied
  notes: 'A torn, creased scrap. It bleaches, shrinks and tears away; wet, it turns to pulp in days.',
};

// A small sheet, creased so it is not a perfect rectangle of light. Made a metre square:
// each scrap is scaled to its own size where it lies.
export function shape() {
  const geo = new THREE.PlaneGeometry(1, 1, 2, 2).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, (Math.random() - 0.5) * 0.12);
  geo.computeVertexNormals();
  return geo;
}

// Its own size, across and front to back.
export const scale = () => new THREE.Vector3(0.03 + Math.random() * 0.045, 1, 0.02 + Math.random() * 0.03);

export default () => piece(meta, shape(), scale());
