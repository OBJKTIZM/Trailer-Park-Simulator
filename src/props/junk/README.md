# Dumped junk

Large things people have driven out to the yard to get rid of. They drop from the
sky now and then, lie where they land, gather dust, and can be clicked away.

Four are already in the scene and live in `../junk.js`: the television, the tyre,
the shopping trolley and the mattress. Read that file first: it is the standard
new pieces are held to.

New pieces go in this folder, **one file each**. Building a piece and putting it
in the yard are separate jobs. A file here is picked up by the preview bench
straight away and by `index.js` once it is marked ready; where it goes in the yard
is decided afterwards in `src/main.js` (the `JUNK` list) and is not part of
building a piece.

## The file

`src/props/junk/<name>.js`, lower case with hyphens (`oil-drum.js`).

```js
import * as THREE from 'three';
import { bar, finish, grille } from './kit.js';

export const meta = {
  name: 'oil drum',        // unique, lower case, as it would be said
  ready: false,            // true only once it has been checked on the bench
  size: [0.9, 0.6, 0.6],   // metres as it rests, after posing: across (x), up (y), front to back (z)
  leanDepth: 0,            // for pieces that rest against the fence: metres from the origin back to the fence. 0 otherwise
  notes: '',               // what whoever places it should know: best side, what it should sit near
};

export default function makeOilDrum() {
  const obj = new THREE.Group();
  // ... build, pose inside a child group, add to obj ...
  return finish(obj, { sinkDepth: 0.6, footprint: 0.5 });
}
```

`finish` (in `kit.js`) turns shadows on and fills in the rest of what the scene
needs. `sinkDepth` is how far the sand must rise to swallow the piece, about its
resting height. `footprint` is the radius of the circle of ground it covers.

## Rules

Space and pose

- Metres, real sizes. Check against the 1.75 m figure and the 0.92 m fence post on
  the bench. `y` is up.
- The origin is on the ground under the middle of the piece as it rests.
- The side worth looking at faces `+z` (toward the camera). A piece that leans on
  the fence leans back toward `-z`.
- The group that is returned is never rotated or moved: the scene turns it about
  the vertical and puts it down. The pose (tipped over, leaning, 2 to 5 cm into
  the sand) is baked into a child group, as in `../junk.js`.
- It is junk. Nothing stands neatly: something is broken, missing, bent or open.
  A little randomness in pose or damage per copy is welcome.

Materials and textures

- `MeshStandardMaterial` only. The ageing shader patches standard materials and
  clones them per copy; anything else breaks it.
- No transparent or alpha-tested materials. Thin things (wire, spokes, mesh) are
  built from geometry with `bar` and `grille`: a pale see-through texture vanishes
  against the sand.
- No `onBeforeCompile`, no emissive glow, no lights, no sprites, nothing that
  needs updating every frame.
- Textures are drawn in code with `canvasTexture(w, h, draw)` from `src/util.js`,
  512 px at most. `src/props/wear.js` has `woodTexture`, `weatheredMaterial` (a
  metal surface) and `madeOf`. No image files, nothing fetched.
- Damage goes in the shape: dents, tears, holes, bent and missing parts. The print
  is clean: no rust, stains, dirt, dust, chipped paint or sun-bleaching, in the
  texture or in vertex colours. The shared weathering layer (`src/weather-layer.js`)
  adds all of that as the piece ages, starting about half gone (drag the Age slider
  on the bench). Where the briefs below speak of rust or faded paint, that is the
  layer's job.
- Every material says what it is made of: `{ ...madeOf('paintedSteel'), ... }`. The
  names are `KINDS` in `src/weather-layer.js`. Parts made of different things get
  different materials.
- The older pieces still paint wear for `?weather=old`, through `wear.js` and
  `PAINT_WEAR`. Do not copy that.

Cost

- Geometry is built once at the top of the file and shared by every copy. Build
  per copy only what is randomised, and keep that small.
- Merge parts that share a material (`mergeGeometries`): four meshes at most per
  piece, about 4,000 triangles at most.
- Materials are shared at the top of the file too, except a texture that differs
  per copy (the television's smashed screen is the example).

Boundaries

- Add files to this folder only. `kit.js` may gain helpers; do not change the
  ones it has. Nothing else in the project is edited: not `main.js`, not
  `../junk.js`, not the scenery.

## Checking a piece

The bench is `/junk-preview.html` on the dev server (`npm run dev`, port 5183,
strict: if it is already running, use it rather than starting another). It stands
every file in this folder on the sand under the yard's sun, beside the four that
exist, with a ring showing each footprint. A file that fails to load is named on
the page instead of breaking it.

From the console:

```js
preview.lookAt('oil drum'); // frame one piece; no argument frames them all
preview.setAge(1);          // fully aged; 0 is as dumped
preview.build();            // fresh copies, to see the randomness
preview.draw();             // force a frame (a hidden pane draws about once a second)
```

A piece is ready when it reads at a glance from across the yard (the standing
camera is about 10 m away) as well as close up, its scale is right against the
yardsticks, it sits in the sand rather than on it, it still looks right fully
aged, the page shows no errors, and `npx vite build` passes (delete `dist`
afterwards). Then set `meta.ready` to `true` and fill in its row below.

## Pieces

| Piece | File | Status |
| --- | --- | --- |
| television | `../junk.js` | in the yard |
| tyre | `../junk.js` | in the yard |
| shopping trolley | `../junk.js` | in the yard |
| mattress | `../junk.js` | in the yard |
| sofa | `sofa.js` | in the yard |
| oil drum | `oil-drum.js` | in the yard |
| toilet | `toilet.js` | in the yard |
| bicycle | `bicycle.js` | in the yard |
| cooker | `cooker.js` | in the yard |
| filing cabinet | `filing-cabinet.js` | in the yard |
| office chair | `office-chair.js` | in the yard |
| rolled carpet | `rolled-carpet.js` | in the yard |
| garden chair | `garden-chair.js` | in the yard |
| wheelbarrow | `wheelbarrow.js` | in the yard |
| bathtub | `bathtub.js` | in the yard |
| gas bottle | `gas-bottle.js` | in the yard |
| upright piano | `upright-piano.js` | to build |
| chest of drawers | `chest-of-drawers.js` | to build |
| car door | `car-door.js` | to build |
| engine block | `engine-block.js` | to build |
| cast-iron radiator | `radiator.js` | to build |
| kettle barbecue | `barbecue.js` | to build |
| cable drum | `cable-drum.js` | to build |
| treadmill | `treadmill.js` | to build |
| pram | `pram.js` | to build |
| window air conditioner | `air-conditioner.js` | to build |
| pallets | `pallets.js` | to build |
| lawn mower | `lawn-mower.js` | to build |

What each should be:

- **sofa**: two-seater, about 1.6 m wide. Sagging, one seat cushion gone and the
  springs or webbing showing, an arm torn open. Faded fabric.
- **oil drum**: 200-litre steel drum, 0.58 m across and 0.88 m tall. Dented,
  rusted through near the bottom, a faded band of paint. On its side or leaning.
- **toilet**: white porcelain pan and cistern, lid missing, a crack down the
  cistern, tipped over or sunk at an angle.
- **bicycle**: adult frame on its side. Front wheel buckled, no saddle, chain
  hanging, flat tyres. Spokes are real geometry.
- **cooker**: freestanding gas cooker, 0.6 m wide and 0.9 m tall. Oven door
  hanging open on one hinge, knobs missing, burnt enamel.
- **filing cabinet**: four-drawer steel cabinet on its back or side, a drawer or
  two slid half out, one missing.
- **office chair**: swivel chair with a five-star base, tipped over. Torn seat,
  a castor gone, the gas strut bare.
- **rolled carpet**: a 2.5 m roll, bent in the middle, one end unrolling. Made to
  lean on the fence (`leanDepth`) or lie flat.
- **garden chair**: white one-piece plastic chair, sun-yellowed, a leg snapped,
  on its side.
- **wheelbarrow**: steel tray rusted through, flat tyre, tipped forward onto its
  nose or over on its side.
- **bathtub**: enamelled steel tub, 1.5 m long, upside down or on its side,
  chipped, rust bleeding from the chips and the plug hole.
- **gas bottle**: 13 kg propane cylinder, about 0.3 m across and 0.6 m tall,
  faded orange or blue, rust at the foot ring, lying or leaning.
- **upright piano**: about 1.45 m wide, 1.2 m tall and 0.55 m deep. Lid up, keys
  missing like gaps in teeth, the front panel gone so the strings show (`bar`).
  Veneer split and sun-bleached, tilted with one castor sunk.
- **chest of drawers**: chipboard, 0.8 m wide and 0.9 m tall. Veneer peeling,
  corners swollen, one drawer gone and another hanging half out. On its face or
  side.
- **car door**: about 1.1 m long. Empty window frame, dented panel, a patch of
  primer in a different colour. Made to lean on the fence (`leanDepth`).
- **engine block**: cast iron, about 0.6 by 0.5 by 0.45 m. Open cylinder bores,
  oily black going to rust, sunk deep because it is heavy.
- **cast-iron radiator**: column radiator about 1.0 m wide and 0.6 m tall. Cream
  paint chipped with rust showing through. Lying flat or leaning on the fence.
- **kettle barbecue**: round bowl about 0.55 m across on three legs. One leg
  folded so it tips over, the lid off and lying beside it, the grate askew, ash
  inside.
- **cable drum**: wooden reel 1.0 m across, standing on its rim or lying flat.
  Split planks, a few turns of black cable left on it.
- **treadmill**: about 1.7 m long. Belt slack and torn, the console upright bent
  over, on its side or flat.
- **pram**: old big-wheeled pram, about 1.0 m long. Torn hood, a wheel missing,
  on its side. Spokes are real geometry.
- **window air conditioner**: about 0.6 by 0.4 by 0.55 m, beige casing. The
  front grille gone, the fins bent, rust streaks running down from the vents.
- **pallets**: two or three 1.2 by 1.0 m wooden pallets slewed on top of each
  other. Broken slats, the wood grey and weathered.
- **lawn mower**: push mower. Rusted deck, bent handle, a wheel missing, the
  pull cord hanging loose.
