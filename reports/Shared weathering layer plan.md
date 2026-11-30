# Shared weathering layer plan

Agreed 2026-11-29. Weathering becomes one shared layer on top of every object's
shape and its clean printed texture. It is computed in the shader, grows with age
and depends on where the object lies. Nothing in the game changes until the test
page (step 1) has been looked at and approved.

The aim: every object looks weathered, dirty and rusty, and the method holds up at
about 1,000 pieces. Looks come before strict corrosion realism.

## What was measured

All 49 library pieces, on this Mac, in the built-in browser, one run.

| Measurement | Result | What it means |
| --- | --- | --- |
| Finding edges, all 49 | 27 ms in total, 3 ms at worst | Can run at load |
| Estimating hollows (coarse 32-cube grid, 16 directions), all 49 | 44 ms in total, 8 ms at worst | The earlier 1 to 10+ s guess was far too high |
| Size of the library | 41,085 triangles, 45,056 vertices | Extra per-vertex data is small |
| Shapes used over 7 copies of each piece | 137 | Most copies share geometry, so most work is done once |
| Pieces that make new shapes per copy | Rubbish bag, television, parcel, mattress | These need the fast path, or masks made once per prepared shape |
| Corner points on the pizza box, newspaper | 8 each | Vertex values alone cannot show edge wear on these |

At the same rate 1,000 pieces would be about 1.5 s of mask work if all were built
at load. Masks should be made the first time a piece is used instead. The hollow
estimate's speed was measured, but its quality has not been looked at. Frame rate
has not been measured.

## The three parts of a piece

1. **Shape**: the mesh, with dents, tears and holes built in.
2. **Clean print**: base colour only. No dirt, rust, dust, stains or fading.
3. **Weathering**: shared, decided by masks, material kind, age and place.

### Masks (where), made automatically from the mesh

| Mask | How it is stored | Used for |
| --- | --- | --- |
| Distance to the nearest sharp edge, in metres | Per triangle, so a box of 12 triangles gets crisp edges | Chips, scuffs, first rust |
| Edge strength | Per vertex | Softer wear on rounded shapes |
| Hollow | Per vertex | Trapped dirt, soot, damp |
| Hint | Per vertex, optional, set by hand | Seams, bolts, leaks: things a script cannot guess |
| Facing up, height above ground | Not stored, worked out live | Dust, droppings, mud splash, tide line |

Edge distance needs each triangle to own its corners, which raises the 45,000
vertices to about 123,000. Where an edge lies just beyond a triangle the distance
is cut off, so wide wear on dense meshes uses edge strength instead.

### Weathering materials (what)

About eight tiling textures, painted once in code by the noise already in
`src/weathering-noise.js` and packed into one texture array: rust, flaked paint,
mud, dust, water stain, grease and soot, mould, sun chalk. Each has colour and
height. They are laid on by position, so overlapping UVs do not matter. At 512 px
the arrays would take about 22 MB of graphics memory, at 256 px about 6 MB.
Start with 256. This replaces the textures my trash can prototype painted per
object.

### Material kinds

The kind is set per **material**, not per object, because a gas bottle is steel
and rubber at once: `material.userData.weather = 'steel'`.

| Kind | What age does to it |
| --- | --- |
| Painted steel | Chips at edges, rusts outward from chips, runs below |
| Bare or galvanised steel, tinplate | Dulls, spots, then rusts at rims and seams |
| Aluminium | Dulls, dirties, stains; less rust, but never clean |
| Card and paper | Water stains, yellowing, softening, mould in hollows |
| Plastic | Fades, chalks, collects dirt in creases |
| Glass and ceramic | Dusty film, dirt in hollows, stains at chips |
| Fabric and rubber | Fades, mud, cracking |
| Wood | Greys, splits, damp at the bottom |
| Food | What `rot` does now |

### Age and place

- Age runs 0 to 1 and only rises, as now. Pieces **arrive** at about 0.3 to 0.5,
  so clean textures never mean clean objects.
- Wet, sun and buried are three more numbers per piece, set from where it lies.

## Two traps to avoid

- **Dirt sliding on tumbling pieces.** Now that pieces arrive already aged, a
  live "which way is up" would make dirt crawl over them as they fall or blow
  about. Each piece stores its resting up-direction when it lands and the shader
  uses that, easing to a new one if it is moved.
- **Double dirt.** `weatheredMaterial`, `grimy` and `stains` paint wear straight
  into textures, in over 60 places. One switch in those shared helpers should
  turn the painted wear off. It must not be 60 separate edits. Pieces that paint wear by hand
  (the oil drum, bathtub and cooker for example) need checking one by one.

## Steps

1. **Test page.** New files only: `src/weather-layer.js` (masks, textures, shader)
   and `weather-bench.html`. Sliders for age, wet, sun and buried. Four pieces:
   tin can (metal), crisp packet (printed plastic), pizza box (8 corner points,
   the hardest case for edges) and oil drum (large painted steel). The egg carton
   and spray can exist only on the Sonnet test branches, so they join once merged.
2. **Look and decide.** Now against new, at 0.5 m, 3 m and 10 m. Frame time with
   200 small pieces, now against new.
3. **Change the rules.** In both READMEs, "moderate wear" becomes "clean print,
   worn shape, name the material kind". Only when the other sessions have finished,
   because it changes what they are judged on.
4. **Into the game**, behind one switch: `aging.js` uses the new layer, and the
   old one stays until the new one is approved. The trash can in the yard comes
   here, keeping its play-time grime.
5. **Roll out** by section: trash, junk, deliveries and mail, then the scenery.
   Fence rust can share the same textures.

## Pass marks for step 2

- Each piece is recognisable and clearly weathered at 10 m, and holds up at 0.5 m.
- The pizza box has crisp worn edges, with no smear across its faces.
- Nothing slides when a piece tumbles.
- Age 0 is clean. Moving the slider never makes a spot cleaner.
- Draw calls unchanged. Frame time no more than 15% up with 200 pieces.
- Masks at most 10 ms for any one piece.
- You prefer it to what is there now.

If frame time fails, drop to a cheaper texture lookup for small or distant pieces.
If hollows look poor, spend more time per piece, which the numbers above allow.

## Not settled

- Run-off that starts at one particular bolt needs a hint on that piece.
- How fast each kind should age, and the arrival range, are for looking at on the page.
- Rust eating holes is left out of the first version.

## Step 1 results (2026-11-29)

Built in new files: `weather-bench.html`, `src/weather-bench.js`,
`src/weather-layer.js`, `src/weather-masks.js`, `src/weather-textures.js`.
Open http://localhost:5183/weather-bench.html. Five shared textures at 256 px,
not eight: chalk, chips and water stains turned out to need no texture.

| Pass mark | Result |
| --- | --- |
| Crisp edges on the pizza box | Pass |
| Nothing slides when a piece moves | Pass: marks are tied to the piece, and the drum was checked turned over |
| Age 0 is clean | Pass: the layer is switched off there |
| Never gets cleaner | By design (every threshold only falls); checked by eye at five ages, not per pixel. Turning up wet does thin the dust |
| Draw calls unchanged | Pass: 721 and 721 for 200 pieces |
| Frame time, 200 pieces | About 6 to 13% up (3.5 to 3.7 ms, 3.9 to 4.4 ms) on an M4 Max at 2800 by 1600. Earlier runs, before the lookups were trimmed, were noisy and ran up to 50% up |
| Frame time, one drum filling the view | About 25 to 30% up at the middle (1.9 to 2.5 ms). Slower machines not tested |
| Masks under 10 ms each | Small trash passes (4.7 ms at worst). Three of 12 big junk pieces fail: bicycle 23, sofa 15, wheelbarrow 12 ms. 124 ms for all 36 tried |
| Looks better than now | For the user to say |

The earlier mask estimate (about 70 ms for 49 pieces) left out the edge distances,
which are the dearer half.

### Two clean-print pieces added

The Sonnet test session built `aerosol-can.js` and `egg-carton.js` clean, naming a
kind on each material (`paintedSteel`, `tinplate`, `plastic`, `card`). Both worked
on the test page with no changes to their files. The carton's cups, which had gone
flat without their painted shading, read again from 3 m. The bench draws the carton
as a new kind, `pulp`: as `card` its worn edges came out cardboard-brown.

Corrections from that session, to the plan above:

- **One switch will not clean everything.** It cleaned the four old pieces on the
  bench, but that also meant skipping their scraped paint and sun wash by special
  rules. Sonnet pieces that paint wear by hand have to be converted one by one.
- **`ageable()` drops `userData.weather`** when it copies a material. Step 4 must keep it.
- **Some pieces share one material between steel and plastic** to save draws. They
  need splitting, or a kind per vertex.

### Look approved, and the rest of step 1 (2026-11-29)

The user said "Yes, carry on" to the look. Since then:

- **Masks**: 6.6 ms at worst (bicycle), 2.6 ms at worst for trash, 50 ms for all 36
  (was 124). The paper ball took 10.1 ms the very first time; the rest pass cold too.
- **Dirtier middles**: spots and splashes on open faces, small rust spots, stronger runs.
- **Frame time, 200 pieces**: level to 6% up (40 alternating runs). **One drum filling
  the view**: 14 to 47% up, 0.2 to 0.9 ms. Noisy; still the weak point, M4 Max only.
- **Shape**: the layer now does the dents, curl, slump, damp line and splaying that
  `aging.js` does, so it can replace it. Dents and slump (parcel, rubbish bag) and the
  damp line were looked at; curl and splaying were not.
- **Kinds**: `paintedSteel`, `steel`, `tinplate`, `aluminium`, `foil`, `plastic`, `bag`,
  `card`, `pulp`. Still to add: glass and ceramic, fabric, rubber, wood, food, paper.

## Step 4: in the game behind a switch (2026-11-30)

The yard at http://localhost:5183/?weather=new uses the layer. Without that it is as
before. The choice is made as the page loads (`src/weather-mode.js`).

- **What feeds it**: `aging.js` hands `ageable()` to the layer; `sim.js` tells it when a
  thing has come to rest. `main.js` was not touched. Things arrive part worn: mail 0.2 to
  0.45, parcels and bags 0.15 to 0.4, crates 0.25 to 0.4, trash 0.3 to 0.6, junk 0.5 to 0.65.
- **Clean print**: pieces take their wear painters from `src/props/wear.js`, which turns
  them off when the layer is on. Wear painted by hand asks `PAINT_WEAR`. Left in on
  purpose: cooker soot, the toilet's bowl, the sofa's faded dye, the weathered timber.
- **Kinds**: every material of every piece names one. Added `enamel`, `ceramic`, `glass`,
  `fabric`, `rubber`, `wood`, `food`, `paper`.
- **Trash can**: on the layer at age 0.6, rising to 0.9 as it gets filthy, with the
  play-time muck still running over the top.
- **Marks stay put in flight**: the piece's place is read as each mesh is drawn.

Measured (M4 Max, built-in browser, 1400 by 800, about 450 things, three loads each way):

| View | Old | New |
| --- | --- | --- |
| Whole yard | 12.7, 15.0 and 15.4 ms | 14.2, 14.5 and 17.3 ms |
| Boxes close up | 8.4, 9.5 and 9.6 ms | 9.0, 9.0 and 9.7 ms |
| Can and bags close up | 9.5, 10.1 and 10.3 ms | 10.3, 10.8 and 12.1 ms |
| One simulation step | 0.84, 0.85 and 1.12 ms | 1.13, 1.15 and 1.16 ms |

(Each old load listed with whatever it held; the 15.4, 9.6 and 10.3 one had 602 things.)
Leaving that load out, averages are up 11% for the yard, 3% for the boxes and 13% for
the can: inside the 15% mark, but noisy, and one new load was above it. A simulation step
is up about 0.3 ms, of which the layer's own work is 0.07; the rest was not explained.
Slowest arrival: sofa 9.1 ms, trolley 5.9, bag 5.2; the average of 414 was 0.24 ms.
The shared textures took 82 ms on the test page.

Not done: the yard's wet, sun and buried values are the same for everything (0.3, 0.6, 0);
the scenery (fence, mailbox, water main, posters, paper scraps on the sand) is still the
old look; `library.html?weather=new` shows the clean print without the layer.

### Now the normal look (2026-11-30)

The user said "Yes, make it normal". The layer is on by default; `?weather=old` gives the
old look. The layout map and the two benches keep the old look by name in
`src/weather-mode.js`. The library's Textured look and thumbnails are weathered as a
piece turns up in the yard; a Clean look shows the print alone. The junk README now asks
for clean print and a kind on every material. The old painters stay until this is settled.

### The scenery (2026-11-30)

The user said "Yes, scenery". On the layer now: the fence (posts, rails, gate, mesh, signs,
pinned scraps), the mailbox and its flag, the water main and its pad, the poles, the lamp
fitting, the pole's notices, and the caps, scraps and cigarette ends on the sand. Old
painters and the fence's own rust shader run only with `?weather=old`.

- **Ages**: the fence goes 0.3 to 0.58 as it decays; the water main 0.45 to 0.6 as it
  leaks, and wetter (0.35 to 0.7); the mailbox stays at 0.62, the poles at 0.42.
- **New in the layer**: the kind `concrete`; `span`, for long things made of thin parts;
  instanced meshes, each copy marked by where it lies; `wxRest` for shapes whose corners
  are moved about (the sagging bay, the cut flap), so the marks stay put.
- **New in the masks**: `masked` (a part, before it is merged) and `unmasked` (flat mesh).
- **Cost**: layer on against off, swapped every second frame in one page, 150 frames each
  way: yard 16.9 to 17.1 ms, fence 9.6 to 10.0, mailbox 11.3 to 11.6, water main 10.6 to
  10.8, pole 7.0 to 7.1. The old fence rust is not in the "off" figure.
- **Left as they were**: the Christmas lights, the mailbox's inside, the wires.
