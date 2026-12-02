import * as THREE from 'three';
import { piece } from './kit.js';

export const meta = {
  name: 'cigarette end',
  ready: true,
  size: [0.028, 0.008, 0.008],
  made: 'paper',
  age: 0.6,
  share: 0.25,
  lasts: 'buttSeconds',
  lift: 0.004,
  litter: 0.15,
  colours: ['#e9e4d6', '#d9b98a', '#e2dccb'],
  worn: '#5e4a34', // browned
  notes: 'Browns, flattens and works its way into the sand.',
};

export const shape = () => new THREE.CylinderGeometry(0.004, 0.004, 0.028, 6).rotateZ(Math.PI / 2);

export default () => piece(meta, shape());
