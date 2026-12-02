import { grass } from './grass.js';

export const meta = {
  name: 'common bent',
  latin: 'Agrostis capillaris',
  ready: true,
  size: [0.4, 0.6, 0.4],
  grows: 'dry or slightly damp ground, where grass has always grown',
  notes: 'A loose tuft of narrow leaves. The open head spreads on fine branches, each ending in a tiny spikelet.',
};

export default function make(random) {
  return grass(random, {
    leaves: [18, 26],
    leafLength: [0.1, 0.22],
    leafWidth: 0.0018,
    lean: [0.2, 0.8],
    curl: [0.3, 0.8],
    spread: 0.03,
    leaf: ['#5e7356', '#97a580'],
    yellowed: 0.15,
    stems: [3, 5],
    height: [0.42, 0.6],
    stem: '#7f8a68',
    head: '#857565',
    kind: 'open',
    headLength: 0.4,
  });
}
