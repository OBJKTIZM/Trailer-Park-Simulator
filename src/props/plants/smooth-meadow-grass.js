import { grass } from './grass.js';

export const meta = {
  name: 'smooth meadow-grass',
  latin: 'Poa pratensis',
  ready: true,
  size: [0.4, 0.45, 0.4],
  grows: 'trodden ground at the edges of the path',
  notes: 'Leaves with boat-shaped tips. Lower branches of the head spread out in a triangle.',
};

export default function make(random) {
  return grass(random, {
    leaves: [16, 24],
    leafLength: [0.1, 0.2],
    leafWidth: 0.0022,
    lean: [0.25, 0.9],
    curl: [0.4, 1.0],
    spread: 0.03,
    leaf: ['#577350', '#8ea177'],
    yellowed: 0.1,
    stems: [2, 4],
    height: [0.3, 0.45],
    stem: '#7a8865',
    head: '#8d9378',
    kind: 'open',
    headLength: 0.35,
  });
}
