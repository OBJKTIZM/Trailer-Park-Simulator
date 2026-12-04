# Small trash

Loose rubbish: what gets tossed at the can, blows about the yard, and lies in
the sand going mouldy. The 24 kinds that exist are in `../trash.js` and
`../trashExtra.js`. Read the ones nearest to what you are building before you
start, for shape and scale.

**A piece is a worn shape with clean print.** Dirt, rust, stains, dust and fading
are not part of it: one shared weathering layer adds them to every piece, by its
age, where it lies and what each material is. The older pieces have code that painted
their own wear into their textures, now switched off. Do not copy that from them. `aerosol-can.js` and
`egg-carton.js` in this folder are built the new way.

New pieces go in this folder, **one file each**. The asset library
(`/library.html`) shows every file here under Trash as soon as it is saved.
Joining the mix that is thrown at the can is a separate job, done by hand once a
piece is marked ready: it is not part of building one.

## The file

`src/props/trash/<name>.js`, lower case with hyphens (`aerosol-can.js`).

```js
import * as THREE from 'three';
import { canvasTexture, pick, rand, TAU } from '../../util.js';
import { crumple, group } from '../common.js';

export const meta = {
  name: 'aerosol can',   // unique, lower case, as it would be said
  ready: false,          // true only once it has been checked
  size: [0.2, 0.065, 0.065], // metres as it rests: across (x), up (y), front to back (z)
  lie: 'side',           // how it usually comes to rest (see below)
  notes: '',             // anything whoever adds it to the mix should know
};

// Geometry, textures and materials: built here, once, shared by every copy.
// Every material says what it is made of (see Kinds):
const NOZZLE = new THREE.MeshStandardMaterial({ color: '#34312e', roughness: 0.55 });
NOZZLE.userData.weather = 'plastic';

export default function makeAerosolCan() {
  // Per copy: pick from what was built above, randomise a little, build little.
  return { obj, groundY: 0.0325, lie: meta.lie };
}
```

## Rules

Space and pose

- Metres, real sizes. A drinks can is 0.066 m across and 0.118 m tall, a paper
  ball about 0.13 m across. `y` is up.
- The origin is at the middle of the piece.
- `lie` is how it comes to rest:
  - `flat`: as built, only turned about the vertical. Boxes, lids, flat things.
  - `side`: tipped over, its `y` axis turned to lie along the ground. Cans,
    bottles, tubes: build them standing up, the scene lays them down.
  - `any`: lands any way up. Balls and crumpled things.

  A copy may give a different `lie` from `meta.lie` when it is built
  differently: an uncrushed drinks can rolls on its side, a crushed one lands any
  way (`makeCan`).
- `groundY` is how high the origin sits when the piece rests: half its height if
  it lies `flat`, its radius if it lies on its `side`, about its average radius
  if `any`. The scene then sinks it a little into the sand.
- The object returned is never rotated or moved by its own code beyond what
  `lie` implies: the scene turns it and puts it down.

Look

- It is rubbish, and the **shape** says so: crushed, torn, bitten, half-empty, bent,
  a lid hanging, a corner gone. Every piece has been thrown away.
- The **surface is clean**: no dirt, dust, rust, stains, mould, scratches, chips,
  scuffs, fading, bleaching or painted shading, in the texture, in vertex colours or
  in the roughness and metalness. The layer adds all of that, so anything painted
  would be there twice. What the thing is made of is not wear: flecks in pulp, the
  weave of cloth, brown flesh on an apple, dregs in a pot.
- Colours are as printed, when new: the layer fades them. Muted inks, nothing neon.
- The shape does the work. A box or cylinder with a picture on it is not enough:
  the features that name the thing (a nozzle, a ring pull, the cups of an egg
  box) are geometry.
- Put the geometry where it shows. From where the viewer stands, about 10 m off,
  a drinks can is some 17 pixels long. What reads there is the outline, the one
  feature that names the thing, and a few large blocks of colour. Leave out dents
  and creases too small to change the shape; do not draw them on. Crimped ridges
  and seams that are printed or pressed in when it is made may be drawn.
- Anything printed gets proper print, because pieces are also seen close up: a
  made-up brand, what is in it, a picture, a band of colour.
  One flat colour with one word on it looks unfinished. No real brands.
- Copies differ: a colour from a short list, how crushed it is, whether a lid is
  on. Pick from a few prepared shapes rather than building new ones per copy.

Materials and textures

- `MeshStandardMaterial` only. The ageing shader patches standard materials and
  clones them per copy; anything else breaks it.
- Nothing transparent or alpha-tested, no emissive, no `onBeforeCompile`, no
  lights, lines, points or sprites. Glass is an opaque colour with low roughness
  (`makeGlassBottle`).
- Textures are drawn in code with `canvasTexture(w, h, draw)` from
  `../../util.js`, 256 at most each way. No image files, nothing fetched.
- Not `grimy`, `stains`, `weathered`, `weatheredMaterial` or `grimeTexture`: those
  paint wear. Use a plain material, with the roughness and metalness of the thing
  when new.
- Worn edges are found from the shape: folds sharper than about 30 degrees. Give
  rims, corners and torn edges real edges, and keep smooth things smooth.

Kinds

Every material names what it is made of, in `material.userData.weather`. One kind
to a material: a steel can with a plastic nozzle is two materials.

| Kind | For |
| --- | --- |
| `paintedSteel` | Painted or printed steel |
| `steel` | Bare or galvanised steel |
| `tinplate` | Food tins, can ends |
| `aluminium` | Drinks cans, trays |
| `foil` | Foil and foil-lined packets |
| `plastic` | Moulded plastic |
| `bag` | Thin plastic film and bags; anything the same colour all through (foam, thin wire) |
| `card` | Cardboard and cartons |
| `pulp` | Moulded pulp |
| `paper` | Paper, labels, receipts |
| `glass` | Glass |
| `ceramic` | China and pottery |
| `enamel` | Enamelled iron |
| `fabric` | Cloth |
| `rubber` | Rubber |
| `wood` | Wood |
| `food` | Food, peel, bones |

These are the names in `KINDS` in `src/weather-layer.js`. What each does with age
is there.

Cost

There are a couple of hundred of these in the yard at once, each drawn twice a
frame (once for its shadow). What a piece costs is mostly how many draws it
takes, and less how many triangles.

- At most three meshes and four draws a copy. A mesh is one draw for each
  material it uses: `makeCan` is one mesh but three draws (the side and the two
  ends). A box given an array of six materials is six draws even if some are the
  same; `regroup` (`../../util.js`) merges the faces that share one.
- Triangles: the older pieces use 50 to 400; a hand-sized piece with a feature that
  names it (a handle, a cap, fingers) has needed 400 to 700. Spend more only where it
  changes the outline from 3 m away, and never more than 1,500 (the paper ball, at
  1,280, is the most there is).
- Geometry, textures and materials are built once at the top of the file and
  shared. Build per copy only what is randomised, and keep that small.
- **One texture per piece.** Every texture costs graphics memory (a 512 px one about
  1.4 MB), so draw all of a piece's print, every brand and colour of it, on one canvas
  of 512 px at most, each skin in its own part of it. A material shows its part
  through `texture.clone()` with its own `offset` and `repeat`: clones share the
  image, which is sent to the graphics card once. Or give each prepared shape UVs
  that point at its part. A colour that is only a tint can be the material's
  `color` over a light print. Twelve pieces each drawn once per skin added 45 MB.

Boundaries

- Add your one file to this folder. Do not edit anything else: not `trash.js`,
  not `common.js`, not the library.

## Where to look for what

For shape, scale and how parts are built. The older pieces' dirt and rust are not
to be copied.

| Building | Read |
| --- | --- |
| Something turned on a lathe (bottles, pots, bulbs) | `makeBottle`, `makeGlassBottle` |
| A printed band round a cylinder | `makeCan`, the label of `makeGlassBottle` |
| A printed box | `makeMilkCarton`, `makePizzaBox` |
| Crumpled or crushed | `makePaperBall`, the crushed `makeCan` |
| Clean print, kinds, two materials on one mesh | `aerosol-can.js` here |
| Clean material, worn shape | `egg-carton.js` here |
| Food, bones, peel | `makeBananaPeel`, `makeMelonRind`, `makeBone`, `makeRottenFruit` |
| Thin and flat | `makeNewspaper`, `makeDisc`, `makeEggShells` |
| A moulded jug with a handle hole and a printed body in one draw | `detergent-jug.js`, `motor-oil-jug.js` here |
| A hinged lid, a squeeze | `squeeze-bottle.js` here |
| Left and right hands or feet | `flip-flop.js`, `work-glove.js` here |
| Caving in a thin shell | `baseball-cap.js`, `milk-jug.js` here |
| Several skins on one texture | `jerry-can.js`, `traffic-cone.js` here |
| Holes cut through a thin shell | `hubcap.js` here |
| Folding a thin sheet cheaply | `licence-plate.js` here |
| A tangle that rests on itself | `christmas-lights.js` here |
| A rest pose found by weight | `frying-pan.js` here |

## Pieces

| Piece | File | Status |
| --- | --- | --- |
| aerosol can | `aerosol-can.js` | in the mix |
| baseball cap | `baseball-cap.js` | in the mix |
| beer box | `beer-box.js` | in the mix |
| broken mug | `broken-mug.js` | in the mix |
| carrier bag | `carrier-bag.js` | in the mix |
| cereal box | `cereal-box.js` | in the mix |
| christmas lights | `christmas-lights.js` | in the mix |
| cigarette packet | `cigarette-packet.js` | in the mix |
| claw hammer | `claw-hammer.js` | in the mix |
| detergent jug | `detergent-jug.js` | in the mix |
| dog food bag | `dog-food-bag.js` | in the mix |
| egg carton | `egg-carton.js` | in the mix |
| enamel plate | `enamel-plate.js` | in the mix |
| flat football | `flat-football.js` | in the mix |
| flip-flop | `flip-flop.js` | in the mix |
| foam cooler | `foam-cooler.js` | in the mix |
| foil tray | `foil-tray.js` | in the mix |
| frying pan | `frying-pan.js` | in the mix |
| gas canister | `gas-canister.js` | in the mix |
| hubcap | `hubcap.js` | in the mix |
| jam jar | `jam-jar.js` | in the mix |
| jerry can | `jerry-can.js` | in the mix |
| juice box | `juice-box.js` | in the mix |
| licence plate | `licence-plate.js` | in the mix |
| milk jug | `milk-jug.js` | in the mix |
| motor oil jug | `motor-oil-jug.js` | in the mix |
| noodle cup | `noodle-cup.js` | in the mix |
| old shoe | `old-shoe.js` | in the mix |
| paint tin | `paint-tin.js` | in the mix |
| paintbrush | `paintbrush.js` | in the mix |
| paperback book | `paperback-book.js` | in the mix |
| pill bottle | `pill-bottle.js` | in the mix |
| spray bottle | `spray-bottle.js` | in the mix |
| squeeze bottle | `squeeze-bottle.js` | in the mix |
| teddy bear | `teddy-bear.js` | in the mix |
| toy dinosaur | `toy-dinosaur.js` | in the mix |
| traffic cone | `traffic-cone.js` | in the mix |
| tv remote | `tv-remote.js` | in the mix |
| video cassette | `video-cassette.js` | in the mix |
| whiskey flask | `whiskey-flask.js` | in the mix |
| work glove | `work-glove.js` | in the mix |
| yoghurt pot | `yoghurt-pot.js` | in the mix |
