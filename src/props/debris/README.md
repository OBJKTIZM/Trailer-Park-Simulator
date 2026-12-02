# Debris

The smallest litter: bottle caps, paper scraps, cigarette ends. None of it can be
picked up. It is left by what happens in the yard (bags splitting, trash spilling,
boxes toppling, litter blowing about), lies wherever the ground puts it, and goes
again in its own time: paper bleaches and tears away (fast when wet), cigarette
ends brown and work into the sand, caps rust and are slowly buried. How that runs
is in `src/debris.js`, with the numbers in the Debris group of `src/ground.json`.

One file each, made in code. A piece is drawn hundreds of times at once, so it
gives its shape (`shape()`, one geometry) and its colours in `meta`; the yard
colours and places each copy. Its default export makes one copy on its own, for
the Library.

```js
import * as THREE from 'three';
import { piece } from './kit.js';

export const meta = {
  name: 'bottle cap',
  ready: true,
  size: [0.028, 0.006, 0.028],  // metres
  made: 'tinplate',             // what the shared weathering treats it as
  age: 0.42,                    // how weathered it looks from the start
  share: 0.36,                  // of the debris, how much is this
  lasts: 'capSeconds',          // its lifetime number in ground.json (debris)
  lift: 0.003,                  // how far its middle sits off the ground
  litter: 0.1,                  // how much one adds to the spot's litter
  colours: ['#c0392b', '#2c5f8a'],
  worn: '#6b3b22',              // what it goes toward as it wears
  notes: '',
};

export const shape = () => new THREE.CylinderGeometry(0.014, 0.014, 0.006, 10);
export default () => piece(meta, shape());
```
