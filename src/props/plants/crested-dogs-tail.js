import { grass } from './grass.js';

export const meta = {
  name: 'crested dog\'s-tail',
  latin: 'Cynosurus cristatus',
  ready: true,
  size: [0.35, 0.58, 0.35],
  grows: 'trodden ground at the edges of the path',
  notes: 'A low tuft with tall, wiry stems, each ending in a slender spike lined on one side.',
};

export default function make(random) {
  return grass(random, {
    leaves: [14, 20],
    leafLength: [0.08, 0.18],
    leafWidth: 0.0018,
    lean: [0.2, 0.8],
    curl: [0.4, 1.0],
    spread: 0.025,
    leaf: ['#5c7350', '#96a479'],
    yellowed: 0.15,
    stems: [2, 4],
    height: [0.42, 0.58],
    stem: '#8a906a',
    head: '#a6a479',
    kind: 'spike',
    headLength: 0.25,
  });
}
