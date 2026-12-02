import { grass } from './grass.js';

export const meta = {
  name: 'glaucous sedge',
  latin: 'Carex flacca',
  ready: true,
  size: [0.45, 0.6, 0.45],
  grows: 'wet, waterlogged ground, even at the edge of standing water',
  notes: 'Folded, blue-green leaves, stiffer than a grass. Dark spikes: a slim one at the top, longer ones hanging to the side.',
};

export default function make(random) {
  return grass(random, {
    leaves: [16, 24],
    leafLength: [0.18, 0.34],
    leafWidth: 0.0024,
    lean: [0.1, 0.7],
    curl: [0.2, 0.7],
    spread: 0.03,
    leaf: ['#4c6b67', '#87a49c'],
    yellowed: 0.1,
    stems: [2, 4],
    height: [0.42, 0.6],
    stem: '#6f8780',
    head: '#4b3d2e',
    kind: 'sedge',
    headLength: 0.35,
  });
}
