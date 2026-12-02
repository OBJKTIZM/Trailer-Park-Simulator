import { grass } from './grass.js';

export const meta = {
  name: 'Yorkshire-fog',
  latin: 'Holcus lanatus',
  ready: true,
  size: [0.45, 0.55, 0.45],
  grows: 'damp ground that has grown over, but is not waterlogged',
  notes: 'Soft, pale grey-green leaves. A pink-tinged open head.',
};

export default function make(random) {
  return grass(random, {
    leaves: [14, 20],
    leafLength: [0.12, 0.24],
    leafWidth: 0.003,
    lean: [0.25, 0.9],
    curl: [0.4, 1.0],
    spread: 0.03,
    leaf: ['#6a785f', '#a0a98f'],
    yellowed: 0.1,
    stems: [2, 4],
    height: [0.42, 0.55],
    stem: '#98a08a',
    head: '#b29797',
    kind: 'open',
    headLength: 0.35,
  });
}
