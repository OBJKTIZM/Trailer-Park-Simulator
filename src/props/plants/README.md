# Plants

What grows on the ground. For now these are nine grasses, each true to a real
species: a low tuft of fine leaves, and bare flowering stems rising above it with
the head that tells one grass from another. Trees, bushes, vines and flowering
plants are for later.

One file each, made in code like every other piece: no models or image textures.
A plant is drawn hundreds of times at once, so it is **one geometry** with its
colours in it, not a group of meshes. Each is made twice, as two specimens.

A grass is a list of traits passed to `grass()` in `grass.js`: how many leaves and
how long, wide and arched; how many flowering stems and how tall; the colours; and
the kind of head (`open`, `narrow`, `hanging`, `clusters`, `spike` or `sedge`).
Something that is not a grass can be built from the parts in `kit.js`: `strip` for
leaves and stems, `fan` for flower heads and leaflets, `ball` for seed puffs.

```js
import { grass } from './grass.js';

export const meta = {
  name: 'common bent',        // unique, lower case, as it would be said
  latin: 'Agrostis capillaris',
  ready: true,                // only ready pieces are used (index.js)
  size: [0.4, 0.6, 0.4],      // metres: across, up, front to back
  grows: 'dry or slightly damp ground', // where it belongs
  notes: '',
};

// `random` gives numbers 0..1. Use it, not Math.random, so the same plant is
// made every time.
export default function make(random) {
  return grass(random, { leaves: [18, 26], kind: 'open', /* ... */ });
}
```

Every vertex says how far the wind moves it (`bend`, 0 at the root, 1 at the tip)
and which part it is (the plant, or its flowering stems), so the stems can come up
once the plant has settled in. Keep a plant to under a thousand triangles.

Where each grass grows, and how it comes up, browns and dies back, is decided in
`src/plants.js` from what each spot of ground remembers, with the numbers in the
Plants group of `src/ground.json`.
