import { grass } from './grass.js';

export const meta = {
  name: 'red fescue',
  latin: 'Festuca rubra',
  ready: true,
  size: [0.35, 0.6, 0.35],
  grows: 'dry ground that is left alone, where grass has always grown',
  notes: 'Fine, rolled leaves crowd the base. Flowering stems bear narrow, reddish heads.',
};

export default function make(random) {
  return grass(random, {
    leaves: [28, 40],
    leafLength: [0.12, 0.26],
    leafWidth: 0.0012,
    lean: [0.15, 0.7],
    curl: [0.3, 0.9],
    spread: 0.025,
    leaf: ['#5c6f4f', '#8f9c78'],
    yellowed: 0.2,
    stems: [3, 5],
    height: [0.42, 0.62],
    stem: '#7d8a66',
    head: '#8e6a58',
    kind: 'narrow',
    headLength: 0.3,
  });
}
