# Batch 4: specs

Dec 4, 2026. Four large pieces the next systems need, and twelve pieces of small trash.
Each spec says what the piece is, not how to build it.

All brands, companies, streets and places are made up. Phone numbers use 555-01xx.

Before starting, read the **Known failures** at the bottom of
`research_notes/Asset Database/trash-batch-specs-2026-12-03.md`: about 40 pitfalls
from the last batch, most of which apply to large pieces as well.

---

# Part 1: large pieces for the lot

These go in `src/props/structures/`, one file each. They are things that stand on the
lot, placed on the map (`/map.html`). They are not trash and not junk.

## The file

```js
import * as THREE from 'three';

export const meta = {
  name: 'dumpster',          // unique, lower case, as it would be said
  ready: false,              // true only once it has been checked
  size: [1.83, 1.5, 1.63],   // metres as it stands: across (x), up (y), front to back (z)
  notes: '',                 // what whoever places it, or writes its system, should know
};

export default function makeDumpster() {
  const obj = new THREE.Group();
  // ... build it ...
  return { obj, groundY: 0, parts: { /* see below */ } };
}
```

## Rules for large pieces

Everything in `src/props/trash/README.md` under **Look** and **Materials and textures**
holds here too: real sizes, `MeshStandardMaterial` only, nothing transparent, a clean
surface with no painted wear, every material named by its kind in
`userData.weather`, textures drawn in code. The differences:

- **Pose.** The origin is on the ground under the middle of the piece. The front, the
  side someone walks up to, faces `+z`. It stands as installed: upright and in place,
  not tipped over. It may sit 1 to 3 cm into the sand. The returned `obj` is not moved
  or turned: the yard places it from the map.
- **Condition.** It is a few years old and in working order: a dent or two, a bent
  corner, a lid that doesn't sit quite flat. It does **not** come broken. Leaking,
  sparking, failing and overflowing are what its system will do to it later.
- **No randomness.** One fixed design, the same every time it is made. Do not call
  `Math.random`: the yard is repeatable from a seed, and a structure that draws random
  numbers would shift everything after it.
- **Moving parts are handles.** Anything a system will need to move (a lid, a door, a
  needle, a dial) is its own `Object3D`, a child of `obj`, with its origin on the
  hinge or axle so that turning it about one axis does the right thing. Return those,
  and points of interest, in `parts`, as the spec lists. Build them in their resting
  state (lids shut, unless the spec says otherwise). Name each in a comment: which axis
  it turns about, and which way is open.
- **Points** in `parts` are `THREE.Vector3`s in the piece's own space: where water would
  come out, where sparks would fly, where trash goes in.
- **Cost.** It stands once or twice in the yard, so it can afford more than trash: at
  most 8 meshes and 10 draws (one per material on each mesh), about 1,500 to 5,000
  triangles, 8,000 at most. Merge everything that shares a material and does not move.
  **One texture per piece**, 1,024 px at most each way.
- **It reads from 10 m**, where the standing camera is. The outline and two or three
  blocks of colour do that; the print is for close up.

## Checking a large piece

The dev server is running on port 5183; do not start another.

```bash
node scripts/check-large.mjs structures/dumpster --run batch-4
```

It prints JSON: `problems` (empty when it passes), `measured` (meshes, draws,
triangles, texture size, size and how it compares with `meta.size`, the kinds) and the
names in `parts`. It saves a contact sheet to `shots/batch-4/dumpster.png`, drawn by the
small-trash sheet: ignore its gate verdict in the top right and its drinks can. Open
the PNG and **look** at it every time. The sheet's six copies will all be the same,
because there is no randomness: that is right.

Its last rows are for small things. To see the piece from 10 m and from the sides
that matter, render your own views from a scratch script in
`/private/tmp/claude-501/s/690913648238/scratchpad/<piece>/` (see the Known failures
for how).

---

## dumpster — `dumpster.js`

- **What:** a blue front-load commercial dumpster, 4 cubic yards, the kind a truck
  lifts over its cab by the fork pockets on the sides. It will be the yard's big trash
  container later (an upgrade from the can).
- **Size:** 1.83 m wide × 1.63 m front to back × 1.50 m tall at the back.
- **Shape:**
  - A steel box whose front slopes: the bottom of the front is set back and the front
    face leans out as it rises. The top slopes down a little toward the front.
  - Two black plastic lids side by side, each half the width, hinged along the top
    back edge.
  - Vertical stiffening ribs on the sides and back. Square steel channels along both
    sides at about 1.1 m: the fork pockets, open at their ends. Corner posts, and
    short skids or feet under it.
- **Kinds:** `paintedSteel` (the body, blue), `plastic` (the lids), `steel` (anything
  bare: the hinge pins, the skids if bare).
- **Print:** a muted mid blue. White stencil on the front: a made-up hauler (`DESERT
  HAUL`, `SUNDOWN DISPOSAL`), a phone number, `4 YD`. Smaller white warnings on a side:
  `DO NOT PUSH`, `NO HOT ASHES`. A small unit number. Moulded ribs on the lids are shape.
- **Condition:** dented at one front corner and along the bottom edge of the front.
  The right lid shut; the left lid open, flipped all the way over onto the back.
- **Parts:**
  - `lids`: an array, `[left, right]`, each pivoted on its hinge line. Say which way
    about `x` opens it.
  - `mouth`: a `THREE.Box3`, the opening at the top, inside the walls.
  - `floor`: a number, the height of the floor inside, for a trash system to fill
    from.
- **Budget:** about 2,000 to 5,000 triangles.

## street sign — `street-sign.js`

- **What:** the sign on a street corner: two street-name blades crossed at the top of
  a pole, with a stop sign under them.
- **Size:** a galvanised steel post 0.06 m across, 3.0 m tall. Blades about 0.9 m
  long and 0.15 m tall, the top one turned 90° to the one under it. Stop sign 0.76 m
  across, its centre about 2.1 m up.
- **Shape:**
  - The round post with a cap.
  - A cross-shaped bracket at the top, holding both blades.
  - The stop sign: a flat octagon on a bracket with two bolts, its back bare.
- **Kinds:** `steel` (post, brackets, the backs of the signs), `paintedSteel` (the
  sign faces).
- **Print:** blades green with a white border and white capitals, the same on both
  faces. The names are `SAGEBRUSH LN` and `MESA VISTA RD`, each with a small block
  number (`1200`, `400`). The stop sign is red with a white border and `STOP`. Both
  signs need proper sign lettering, not thin text.
- **Condition:** the post leans 2 or 3 degrees. The lower blade is twisted a little
  on its bracket. There are one or two dents in the stop sign.
- **Parts:**
  - `blades`: `[top, bottom]`. Each turns about `y` on the post.
  - `stop`: the stop sign. It turns about its bolt line, for a bent sign later.
- **Budget:** about 500 to 1,500 triangles.

## propane tank — `propane-tank.js`

- **What:** a household propane tank, the white horizontal "pill" every trailer has:
  250 gallons, filled by truck. One of the yard's utilities, like the water main: it
  will age, leak and maybe catch fire.
- **Size:** 0.76 m across, 2.2 m long with its domed ends. It sits on two welded steel
  saddle feet on two concrete blocks, so its underside is about 0.25 m up.
- **Shape:**
  - The cylinder with hemispherical ends, and the two saddle feet.
  - Lifting lugs on the top.
  - On top in the middle, a steel dome cover (the hood), hinged at one side.
  - Under the hood: the fill valve, the service valve with a hand wheel, a round float
    gauge with a needle, and the relief valve. Its stem pokes up through a hole in the
    hood.
  - At one end, a bell-shaped grey regulator. A line runs from it down the end of the
    tank and into the ground, toward the house (along `-x`).
- **Kinds:** `paintedSteel` (tank, hood, feet), `steel` (valves, line, lugs),
  `concrete` (blocks).
- **Print:** off-white or pale silver-grey paint, as these are. On the side:
  - a made-up supplier's sticker (`SUNDOWN PROPANE`, a phone number)
  - a red diamond `FLAMMABLE GAS 2`
  - a `NO SMOKING` sticker
  - a small data plate near one end.
  The gauge face shows 0 to 100 with a red band at the low end.
- **Condition:** a dent near one end and paint scuffed off one foot. That's shape
  only: the weathering does the rest. The hood is shut.
- **Parts:**
  - `hood`: pivoted on its hinge. Say the axis and which way is open.
  - `needle`: the gauge needle, turning about the gauge's face axis. Say the angle for
    0% and for 100%.
  - `wheel`: the service valve's hand wheel, turning about its stem.
  - `leak`: a point at the service valve joint.
  - `vent`: a point at the relief valve's mouth.
  - `lineEnd`: a point where the line goes into the ground.
- **Budget:** about 2,000 to 5,000 triangles.

## power box — `power-box.js`

- **What:** the power supply for the lot, by the utility pole: an electric meter and a
  disconnect box mounted on a post stand. One of the utilities: it will age, fail and
  spark, and put out the lights.
- **Size:** about 0.7 m wide, 1.8 m tall, 0.25 m front to back.
- **Shape:**
  - Two square wooden posts (0.09 m) set in the ground with a backboard of planks
    between them, about 0.6 m wide, 0.5 to 1.5 m up.
  - On the backboard, at about 1.3 m: a grey steel meter base. In it, a round meter
    with a domed glass cover and a ring round the dome. The glass is opaque: a pale
    grey-blue, low roughness.
  - Below it, a grey steel disconnect box with a hinged door and a lever handle on
    the side.
  - A small weatherproof outlet box with a flip lid.
  - Grey steel conduit running down from the meter base and from the disconnect box
    into the ground.
- **Kinds:** `wood` (posts, backboard), `paintedSteel` (the boxes), `glass` (the meter
  dome), `steel` (conduit, ring), `plastic` (the outlet lid).
- **Print:**
  - The meter's face, seen through the dome: four or five little clock dials, `kWh`,
    a made-up utility (`MESA ELECTRIC CO-OP`), a meter number.
  - On the disconnect box: `MAIN 100 A` and a small `DANGER` label.
  - On the backboard: a lot number plate (`LOT 14`).
- **Condition:** the backboard planks weathered apart a little at the joins (shape
  only), and the disconnect door not quite shut.
- **Parts:**
  - `door`: the disconnect door, pivoted on its hinge.
  - `handle`: the lever. On and off are two angles: say which.
  - `disc`: a thin disc in the meter that spins when power flows, behind the dome
    (visible through the face print as a slot).
  - `spark`: a point at the meter's base.
  - `feed`: a point where the conduit goes into the ground.
- **Budget:** about 1,500 to 4,000 triangles.

---

# Part 2: small trash

Rules, checking and file as in `src/props/trash/README.md` and `CHECKING.md`, checked
with:

```bash
node scripts/check-trash.mjs <file> --run batch-4
```

**New this batch: one texture per piece** (README, Cost). Every skin, brand and
colour of a piece goes on one canvas.

## jerry can — `jerry-can.js`

- **What:** a plastic 5-gallon fuel can, empty, thrown out cracked.
- **Size:** 0.43 long × 0.23 wide × 0.38 tall standing; it lies on its side.
- **Lie:** `flat`, built lying on one broad face.
- **Kinds:** `plastic` (body), `plastic` (spout, another colour).
- **Must-haves:** the handle moulded into the top, with a real hole; the spout on a
  front corner, a flexible nozzle or a capped neck; moulded side panels.
- **Print:** `GASOLINE` (red can), `DIESEL` (yellow) or `KEROSENE` (blue), with a
  warning block and a made-up maker.
- **Copies:** mostly red, some yellow or blue; nozzle on, capped, or gone.
- **Damage:** a side caved, a split at a bottom corner.
- **Budget:** 400 to 800.

## traffic cone, knocked over — `traffic-cone.js`

- **What:** a 28-inch road cone that ended up in the yard.
- **Size:** 0.71 tall, base 0.36 square with cut corners.
- **Lie:** `flat`, built in its fallen pose: on its side, propped on the base's edge.
- **Kinds:** `plastic` (orange cone), `rubber` (black base).
- **Must-haves:** the cone; the square base with its cut corners; the two wide
  reflective bands (white, print).
- **Copies:** one shape; the tip squashed or cut off, the base corner torn.
- **Budget:** 300 to 700.

## frying pan — `frying-pan.js`

- **What:** an old non-stick frying pan, thrown out.
- **Size:** 0.26 across, 0.05 deep, handle 0.18 long.
- **Lie:** `flat`, face up or face down (build both).
- **Kinds:** `aluminium` (outside and base), `paintedSteel` (the dark non-stick
  inside, so the layer chips it), `plastic` (the handle).
- **Must-haves:** the shallow flared pan; the long handle with its rivets.
- **Copies:** handle on, bent, or snapped off at a stub; the base warped so it rocks.
- **Budget:** 300 to 700.

## claw hammer — `claw-hammer.js`

- **What:** a wooden-handled claw hammer, left out.
- **Size:** 0.33 long, head 0.13 across.
- **Lie:** `flat`, on its side.
- **Kinds:** `wood` (handle), `steel` (head).
- **Must-haves:** the head with its round face, neck and curved split claw; the
  handle swelling toward the end.
- **Print:** wood grain on the handle, a small burnt-in brand mark.
- **Copies:** whole, the handle split, or snapped short with a splintered end; the
  head sometimes loose and askew.
- **Budget:** 200 to 500.

## hubcap — `hubcap.js`

- **What:** a 15-inch wheel cover off a car.
- **Size:** 0.38 across, 0.05 deep.
- **Lie:** `flat`, face up or face down (dished).
- **Kinds:** `plastic` (silver-painted plastic covers) or `steel` (chrome ones): one
  material, a different kind on different copies.
- **Must-haves:** the dish; the spokes or vents as real cut slots; a centre badge (a
  made-up maker's emblem).
- **Copies:** two or three spoke designs; a segment of rim snapped out, a bent edge.
- **Budget:** 400 to 900.

## licence plate — `licence-plate.js`

- **What:** a car number plate, bent.
- **Size:** 0.305 × 0.152 × 0.002 (plus the bend).
- **Lie:** `flat`.
- **Kinds:** `aluminium`.
- **Must-haves:** the four slotted bolt holes as real holes; the raised rim; bent:
  folded at a corner, creased across, or curled.
- **Print:** a proper plate: a made-up state (not a real one) at the top, a slogan at
  the bottom (`LAND OF DRY HEAT`), large characters, a small year sticker in a corner,
  and a picture strip behind the characters (a mesa, a sun).
- **Copies:** three plates of the state, different numbers; three bends.
- **Budget:** 100 to 400.

## whiskey flask — `whiskey-flask.js`

- **What:** a pint (375 ml) flask bottle of cheap whiskey, empty.
- **Size:** 0.17 tall × 0.10 wide × 0.04 deep, flat and curved to fit a hip pocket.
- **Lie:** `flat`, on a broad face.
- **Kinds:** `glass` (opaque amber-brown or clear-grey), `paper` (label), `aluminium`
  (screw cap).
- **Must-haves:** the flat curved body; the short neck and cap; the label.
- **Print:** a made-up whiskey (`OLD RATTLER`, `MESA GOLD`): a label with a picture
  (a snake, a horse, a mesa), `40% ALC/VOL`, `375 mL`.
- **Copies:** cap on or gone; the label whole or half torn; two glass colours.
- **Budget:** 250 to 500.

## camping gas canister — `gas-canister.js`

- **What:** a one-pound propane cylinder for a camp stove or a torch.
- **Size:** 0.10 across × 0.29 tall with its valve.
- **Lie:** `side`.
- **Kinds:** `paintedSteel` (body), `steel` (valve, brass-coloured).
- **Must-haves:** the cylinder with a domed top and a foot ring; the threaded valve on
  a short neck.
- **Print:** green or blue, a made-up brand, `PROPANE 16.4 OZ`, warnings.
- **Copies:** green or blue; dented or not.
- **Budget:** 200 to 400.

## foam cooler — `foam-cooler.js`

- **What:** a cheap white polystyrene cooler, broken.
- **Size:** 0.50 long × 0.30 wide × 0.33 tall, walls 0.03 thick.
- **Lie:** `flat`, upright or on its side, with the lid lying beside it (one group).
- **Kinds:** `plastic`.
- **Must-haves:** the thick walls, seen at the rim; the moulded hand grips; the lid
  apart from the box.
- **Print:** foam beads are what it is made of (a fine texture, allowed); a small
  made-up logo moulded or printed in blue.
- **Copies:** a corner broken out in a chunky break; the lid snapped in two.
- **Budget:** 300 to 700.

## toy dinosaur — `toy-dinosaur.js`

- **What:** a hollow plastic toy dinosaur.
- **Size:** about 0.22 long, 0.12 tall standing.
- **Lie:** `flat`, on its side.
- **Kinds:** `plastic`.
- **Must-haves:** a dinosaur outline that reads at once. Two shapes: a big two-legged
  meat-eater (big head, small arms, tail) and a long-necked four-legged one. Neither
  copies a film's design.
- **Copies:** green, brown, orange; a leg or the tail chewed off.
- **Budget:** 400 to 900.

## string of Christmas lights — `christmas-lights.js`

- **What:** a tangled string of big old bulbs, thrown out after the holidays.
- **Size:** a loose tangle about 0.30 × 0.25 × 0.08.
- **Lie:** `flat`.
- **Kinds:** `plastic` (green wire and sockets), `glass` (bulbs, opaque colours).
- **Must-haves:** 20 to 30 cone-shaped bulbs in sockets, in red, green, blue, yellow
  and orange; the wire looping between them in a tangle; a plug at one end.
- **Notes:** the wire as a cheap ribbon (see the noodle cup in the Known failures).
  Bulb colours from one palette texture, each bulb's UVs on its colour.
- **Copies:** three tangles; a few bulbs broken off their sockets.
- **Budget:** 800 to 1,500.

## dog food bag — `dog-food-bag.js`

- **What:** an empty multi-wall paper sack of dog food, folded over and torn open.
- **Size:** 0.60 tall × 0.40 wide × 0.12 gusset when full; empty and flattened it is
  lower.
- **Lie:** `flat`.
- **Kinds:** `paper`.
- **Must-haves:** the sack's outline with its gussets; the top torn open in a ragged
  edge; folded or crumpled across the middle.
- **Print:** a made-up brand (`BIG BARN`, `RANCH HAND`), a big photo-like painting of a
  dog, `CHUNKY BEEF`, `40 LB`, a flavour colour band.
- **Copies:** two brands; folded once, crumpled, or rolled at the top.
- **Budget:** 300 to 700.

---

## Known failures, batch 4

Added as the batch goes.

- On a lathe, the band between the last printed outside ring and the inside ring
  blends their UVs and smears the print over the rim. Repeat the last outside ring with
  the plain patch's UV: the band between has no area and the sliver check drops it.
  (traffic cone)
- One print per half turn of a lathe: build it as two half-lathes (0 to π, π to 2π) so
  the UV runs 0 to 1 within each half, and a `texture.clone()` with repeat 0.5 never
  runs into the other skin. (traffic cone)
- A piece resting on two parts: bisect the tip angle until the lowest point of each is
  level, then centre the box. Redo it per prepared shape. (traffic cone)
- The yard and the library light with `scene.environment` (a RoomEnvironment). A
  scratch view without one shows metal (metalness 0.5 or more) nearly black. Add one.
  (street sign)
- Print on both faces of a thin sheet: set u from each vertex's normal (back face
  u = L/2 − x). One strip reads right from both sides with no second layer to z-fight.
  (street sign)
- Parts that turn about a leaning axis: put the lean on an inner group, so the parts'
  rotation turns about the lean and `obj` stays unturned. (street sign)
- System fonts differ between machines. Sign lettering drawn as a small stroke font on
  the canvas looks the same everywhere. (street sign)
- To show something behind opaque glass (a meter's disc), cut a hole in the face with a
  ShapeGeometry and put a dark box behind it: no transparency needed. (power box)
- Plain parts sharing the one CanvasTexture: put their UVs at the middle of a solid
  patch of the sheet, so filtering never pulls in the print next to it. (power box)
- Open a flip lid to about 155°, not 180°: laid flat, it reads as part of the wall.
  (power box)
- With a RoomEnvironment in a scratch scene, lower the lights (hemisphere about 0.5, sun
  about 1.8), or everything comes out washed out. (power box, propane tank)
- `Box3.setFromObject` turns each geometry's own bounding box, so a tilted geometry in
  a turned pivot gives too big a box (it read −78 mm under the ground). Build the moving
  part flat and put a fixed tilt on the child mesh's rotation. (dumpster)
- A hinged lid longer than its hinge is high lands on the sand when flipped open, and
  that adds to the depth: put it in `meta.size`, or the 15% size check fails. (dumpster)
- For small, dense print on one panel of a big wall, add a quad 1.2 mm off the wall with
  its own area of the sheet, rather than mapping the whole wall at low detail. (dumpster)
- Stencil lettering: draw each capital, then paint a thin stripe of the background
  through it at a set fraction of its width (O, D, B, P, R, S, 0, 6, 8, 9). (dumpster)
- The weathering treats a raised weld bead as an edge and rusts it into hard rings by
  age 0.4. Leave raised seams out unless you want them rusted. (propane tank)
- Print on a lathe in one draw: give each triangle its own UVs and put the panel's edges
  on the lathe's own segment lines (`phiStart = π/2` puts the seam underneath). (propane tank)
- A hood with a stem through it opens cleanly if the hole is at least 2 cm wider than
  the cap and the cap stands no more than about 2 cm proud. A swing test over the hood's
  corners proves it faster than renders. (propane tank)
- A crease helper that scales to millimetres must not also get a profile already in
  millimetres (the first run measured 414 m across). (propane tank)
- A body swept from sections and closed with two end-cap fans: the caps need opposite
  winding, or one end is see-through (the signed-volume flip can't fix it). (jerry can)
- A big flat end capped by one fan from the edge ring gets an X of shading from the
  rounded edge normals. Add a narrow inner ring (about 0.8 scale) before the fan. (jerry can)
- A face pressed in and then caved reads in clay as an open tub. A raised panel keeps a
  dent reading as a dent. (jerry can)
- One texture with several skins: give every skin's cell the same layout (label, plain
  patch, dark patch in the same spots), so one set of UVs per shape works for every skin
  through `clone()` with offset and repeat. (jerry can)
- `applyMatrix4` on vertices shared between soup triangles moves them once per triangle.
  Clone each vertex before moving it. (jerry can)
- A dent whose falloff is narrower than the spacing between sections shows only as a
  crease at the nearest section. Add a section at its centre. (jerry can)
- A coating over a non-rusting metal (non-stick on an aluminium pan) takes the kind of
  the metal underneath (`aluminium`), not `paintedSteel`, or it rusts brown where it
  chips. (frying pan)
- A flared outside wall faces partly down, so in clay it shows only the dark ground
  light and looks like flipped normals. Check the winding before "fixing" it. (frying pan)
- A `flat` piece that can lie several ways: grid-search the tilt that puts its centre of
  mass lowest (weight the parts: pan 0.82, handle 0.18). That finds the rock on a domed
  base and the tip onto a handle with no per-shape tuning. (frying pan)
- A snapped end with large alternating raggedness (±5 mm every other corner) looks like a
  crown of petals. Let the offsets rise and fall over a few corners (−3 to +6 mm). (frying pan)
- Bend away from the sheet's three-quarter camera (−z) so a kink shows side-on in the
  first panel. (frying pan)
- A sweep helper that flips each triangle to face away from the middle of its two rings
  removes winding mistakes in a hand-built triangle list. To mirror a part afterwards,
  negate the axis and swap two corners of every triangle. (claw hammer)
- A part with no print that should face the sheet's three-quarter camera (+z) can be
  mirrored at build time for free. (claw hammer)
- A part whose root is buried in a block: keep its outer faces about 0.3 mm inside the
  block's faces, or the coplanar faces flicker. (claw hammer)
- To split a turned handle, sweep two half-rings, each closed by a flat inner face mapped
  to a fresh-wood patch, and push them apart with the gap growing as t^1.6: the split
  starts with no gap and needs no joint geometry. (claw hammer)
- Check a spec's size against what the thing holds: 16.4 oz of propane fits a 0.20 m
  cylinder, so the spec's 0.29 was a different product (the torch cylinder). (gas canister)
- A `side` piece built top-up shows its base end in the sheet's three-quarter and clay
  views. Check the top's features in "seed 2, from behind" or your own renders. (gas canister)
- Two wrap-around skins pack better stacked (256×128 cells) than side by side: clone
  repeat (1, 0.5), offset.y = 1 − (i+1)/2, as the canvas's top half is v 0.5–1. (gas canister)
- When counting textures in a scratch script, flatten `mesh.material`: an array has no
  `.map`. (gas canister)
- A torn label reads as torn, not cut, if a 1.8 mm strip along the tear maps to the bare
  paper colour. Make bare paper the canvas background so every clone's offset lands on
  it. (whiskey flask)
- Tear a label from the foot up, so the brand name survives on every copy. (whiskey flask)
- Bending a flat section (`z += c·(1 − s² − k)`) gives a hip-flask curve and a hollow
  back to rest on; the `−k` keeps the neck centred so it meets the round neck rings with
  no step. (whiskey flask)
- A bent section turns its convex faces more than even spacing suggests: a crease angle
  of 34° drew a hard line down the middle, 42° fixed it. (whiskey flask)
- A triangle whose three corners share one UV samples at full detail, so plain patches
  on a shared sheet never pick up neighbouring print at a distance; only triangles whose
  UVs vary across them do. (hubcap)
- Holes cut through a thin shell: build it as a grid of cells (ring band × column). Each
  present cell gets a face quad and a back quad, and a wall goes wherever it meets an
  empty cell. Slots, a snapped-off bite and all their walls come from one
  `present(b, j)` test. (hubcap)
- Give each quad a hint direction (back-to-face for skins, cell-centre-to-edge for walls)
  and flip any triangle that faces against it: no hand-worked corner order, even round
  ragged holes. (hubcap)
- When the material kind changes per copy (plastic or chrome), a side that should differ
  by kind (an unpainted plastic back) is its own prepared shape with its own UV patch,
  picked only with that finish. (hubcap)
- Print mapped as a circle into a square cell reaches about 0.85 of the cell along its
  diagonals: corner patches must start beyond that. (hubcap)
- Foam (and anything the same colour all through) takes the `bag` kind, not `plastic`:
  `plastic` chips through to a tan layer underneath, which reads as peeling paint on
  white polystyrene. (foam cooler)
- Pick the UV source per triangle, not per corner: a triangle with corners in a print
  panel and in plain foam stretches the whole sheet across it (a mirrored ghost logo).
  (foam cooler)
- `geo.translate()` and `geo.scale()` update an existing `geo.boundingBox` in place, so a
  reference taken before reads the new box. Clone it first. (foam cooler)
- A broken rim can be a top height per station on a ring of wall columns (outside, rim,
  inside): the break face and wall thickness come free, and stations a few mm apart make
  near-vertical steps. (foam cooler)
- A loose broken-off piece reads as "the corner came off" only if it keeps the outline of
  where it came from (an L round the corner); a plain slab reads as a stone. (foam cooler)
- `THREE.ShapeUtils.triangulateShape` drops points on a straight edge and leaves
  T-junctions (stray seams in clay, hidden walls from boundary-edge finding). For panels
  with points along their edges, use ear clipping that skips zero-area ears and ears
  whose diagonal runs past another point. (licence plate)
- To bend a thin sheet cheaply, lay it out as a few large convex panels sharing their
  edge points, cut along each fold line and turn the far side rigidly (about 4 triangles
  per panel a fold crosses). Lay the panels out so folds cross few of them: 644 → 396
  triangles. (licence plate)
- With creased normals on a sheet with a sloped rim and a curl: rim slope steeper than
  the crease angle, crease angle steeper than each curl step. The curl shades smoothly
  and the rim stays sharp. (licence plate)
- A creature lying on its side: map every vertex's UV straight from the side (u from x,
  v from y as it stands) onto a painted side view drawn from the same spine numbers.
  Stripes, eyes and teeth line up on every part, both flanks match. It can't put detail
  on the front of a round limb (toenails become a band): keep it to side-on features.
  (toy dinosaur)
- A tube end buried inside another part needs no cap (about 100 triangles saved).
  (toy dinosaur)
- For a piece lying on its side, limbs pointing toward the sheet's camera (+z) read far
  better in the six-copies strip than limbs pointing away. (toy dinosaur)
- A thin open ribbon (wire, string) weathered as `plastic` is all rim: its free edge
  counts as a sharp edge and chips pale by age 0.4. Use `bag` or `rubber` for thin
  coloured-through parts. (christmas lights)
- To build a tangle, lay its pieces in order onto a height map (3 mm cells): each rests
  on what came before, so crossings stack and nothing floats or sinks. Give the wire a
  copy that takes things a few steps late, so it doesn't climb onto the socket it just
  left. (christmas lights)
- To turn colours per copy through clones, set `wrapS = RepeatWrapping` before cloning
  (every clone keeps it and shares one upload); lay colours along u and offset by k/n.
  (christmas lights)
- A one-sided ribbon facing down vanishes in the clay view (its own front-side material).
  Wind it facing up. (christmas lights)
- A top folded forward over a printed face covers the face just below the crease. Print
  the back with the face picture the other way up and shifted along (here 0.3 of its
  length), so the flipped flap shows it upright. (dog food bag)
- A sack modelled as a tube with the back as the bend's inside sinks into the front when
  its mouth opens on a folded flap. Open it by lifting the back, not raising the front.
  (dog food bag)
- A fold's crease radius clears only if the doubled part is pressed flat (no dome) where
  it lies on itself; otherwise it looks like a thick book spine. (dog food bag)
- A ridge made of independent random vertex heights shows as needle spikes side-on. Give
  it a shared height along the ridge, with about 20% per-vertex variation. (dog food bag)
- With a default RoomEnvironment, a scratch view may also need `scene.environmentIntensity`
  about 0.35 on top of the lower lights. (dog food bag)
