# Structures

What stands on the lot: the house, the shed, the tree. Until one has a real model it
is a **stand-in**, a plain block of the right size (`stand-ins.js`). Stand-ins are
placed and sized on the map (`/map.html`) and can be looked at in the library, but
the yard leaves them out.

## Replacing a stand-in

Add one file here, `src/props/structures/<name>.js`:

```js
import * as THREE from 'three';

export const meta = {
  name: 'house',           // the stand-in's name, to take over from it
  ready: false,            // true once it is finished: the yard then shows it
  size: [7.32, 2.74, 10.36], // metres: across (x), up (y, to the eaves for a house), front to back (z)
};

export default function makeHouse() {
  const obj = new THREE.Group();
  // ... build it, origin on the ground in the middle, front toward +z ...
  return { obj, groundY: 0 };
}
```

Once it is `ready`, it appears everywhere its stand-in was placed, in the same spot
and facing the same way. A real model is never stretched: the size the stand-in was
given on the map is what it was meant to be, and the map says so if the two differ.

A name with no stand-in is simply a new thing that can be placed.
