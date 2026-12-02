import { grass } from './grass.js';

export const meta = {
  name: 'quaking-grass',
  latin: 'Briza media',
  ready: true,
  size: [0.35, 0.58, 0.35],
  grows: 'dry ground only; it dies out where it gets wet',
  notes: 'A sparse tuft. Flat, heart-shaped spikelets hang from very fine stalks.',
};

export default function make(random) {
  return grass(random, {
    leaves: [8, 12],
    leafLength: [0.08, 0.16],
    leafWidth: 0.0022,
    lean: [0.2, 0.7],
    curl: [0.3, 0.8],
    spread: 0.02,
    leaf: ['#647858', '#9daa84'],
    yellowed: 0.2,
    stems: [2, 3],
    height: [0.45, 0.58],
    stem: '#8a8f70',
    head: '#a68b77',
    kind: 'hanging',
    headLength: 0.35,
  });
}
