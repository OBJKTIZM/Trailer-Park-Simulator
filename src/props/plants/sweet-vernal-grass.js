import { grass } from './grass.js';

export const meta = {
  name: 'sweet vernal-grass',
  latin: 'Anthoxanthum odoratum',
  ready: true,
  size: [0.35, 0.5, 0.35],
  grows: 'dry ground that is left alone, where grass has always grown',
  notes: 'A short, upright tuft. A narrow, packed head that turns yellow-brown after flowering.',
};

export default function make(random) {
  return grass(random, {
    leaves: [12, 18],
    leafLength: [0.1, 0.22],
    leafWidth: 0.0022,
    lean: [0.15, 0.6],
    curl: [0.3, 0.8],
    spread: 0.025,
    leaf: ['#617850', '#a0a879'],
    yellowed: 0.2,
    stems: [2, 4],
    height: [0.32, 0.5],
    stem: '#86906a',
    head: '#ad9a62',
    kind: 'narrow',
    headLength: 0.22,
  });
}
