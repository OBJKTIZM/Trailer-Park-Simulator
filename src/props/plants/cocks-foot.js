import { grass } from './grass.js';

export const meta = {
  name: 'cock\'s-foot',
  latin: 'Dactylis glomerata',
  ready: true,
  size: [0.5, 0.72, 0.5],
  grows: 'rich ground fed by what leaks from the trash',
  notes: 'A coarse tuft of broad, folded, grey-green leaves. The head has dense clusters at the ends of stiff branches.',
};

export default function make(random) {
  return grass(random, {
    leaves: [14, 20],
    leafLength: [0.18, 0.32],
    leafWidth: 0.0035,
    lean: [0.3, 1.0],
    curl: [0.5, 1.1],
    spread: 0.035,
    leaf: ['#536d4d', '#899c7a'],
    yellowed: 0.15,
    stems: [2, 4],
    height: [0.55, 0.72],
    stem: '#7a8766',
    head: '#878c6c',
    kind: 'clusters',
    headLength: 0.35,
  });
}
