import * as THREE from 'three';
import { piece } from './kit.js';

export const meta = {
  name: 'bottle cap',
  ready: true,
  size: [0.028, 0.006, 0.028],
  made: 'tinplate', // what the shared weathering treats it as
  age: 0.42, // how weathered it looks from the start
  share: 0.22, // of the debris, how much is this
  lasts: 'capSeconds', // the number in ground.json (debris) for how long one lasts
  lift: 0.003, // how far its middle sits off the ground
  flat: true, // lies flat, barely tilted
  litter: 0.1, // how much one adds to the spot's litter
  colours: ['#c0392b', '#2c5f8a', '#e9e6dc', '#d9a62e', '#2f8a4c', '#1c1c1e', '#b9bec3'],
  worn: '#6b3b22', // what it goes toward as it wears: rust
  notes: 'Lasts longest of the small stuff: it rusts, is pressed into the sand and slowly buried.',
};

export const shape = () => new THREE.CylinderGeometry(0.014, 0.014, 0.006, 10);

export default () => piece(meta, shape());
