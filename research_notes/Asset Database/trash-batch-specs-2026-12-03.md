# Small trash, batch of 12: specs

Dec 3, 2026. One spec per piece, written to be handed to whoever builds it. The rules
every piece follows are in `src/props/trash/README.md`; how it is checked is in
`src/props/trash/CHECKING.md`. These say what each piece is, not how to build it.

Sizes are the real object's, before damage. `meta.size` is the piece **as it rests**,
damage included: work it out from the shape you build. `lie` is a suggestion: pick
what the object really does when dropped.

All brands are made up. Inks are muted. Every piece has been thrown away, and the
shape shows how.

Checked with `node scripts/check-trash.mjs <file> --run batch-3` (dev server running).

---

## motor oil jug — `motor-oil-jug.js`

- **What:** a one-quart (946 ml) motor oil bottle, empty, tossed after an oil change.
- **Size:** 0.24 tall × 0.10 wide × 0.065 deep. Flat-sided, rounded edges.
- **Lie:** `flat`, on one broad face (build it lying down).
- **Kinds:** `plastic` (body), `plastic` (cap, a second material in another colour).
- **Must-haves:** the offset neck at one top corner, angled out; the hollow handle at
  the other top corner, a real hole through it; flat broad faces; the screw cap or the
  bare threaded neck.
- **Geometry, not print:** neck and cap, handle hole, the shoulder slope from neck to
  handle.
- **Print:** wrap-around label on both broad faces: brand, grade (`10W-30`, `5W-20`,
  `SAE 30`), `1 QUART / 946 mL`, a stripe or chevron in the brand colour. A narrow
  light vertical strip on the side for the level window (print, opaque).
- **Copies:** body in black, dark blue, mustard yellow or olive green; cap on, or gone
  (bare neck). Brand from two or three.
- **Damage:** one face caved in; or the body twisted a little; or the neck bent.
- **Budget:** about 200–400 triangles.

## gallon milk jug, crushed — `milk-jug.js`

- **What:** a one-gallon plastic milk jug, stepped on.
- **Size:** uncrushed 0.25 tall × 0.15 × 0.15, a squared jug with a handle moulded
  into one corner, a short neck on top. Crushed it is much lower.
- **Lie:** `flat`, built in its crushed pose, mostly on its side.
- **Kinds:** `plastic` (body: milky off-white, opaque, satin), `plastic` (cap), and
  `paper` if the label is a separate material (it is a paper sticker).
- **Must-haves:** the hollow corner handle; the coloured cap (red, blue, green, the
  dairy colour code) or the open neck; the squared body with moulded panel ridges;
  visibly crushed: one side folded in, the top pushed down.
- **Print:** a square sticker label on one face: dairy name, `WHOLE MILK` / `2%
  REDUCED FAT` / `SKIM`, `1 GAL (3.78 L)`, a cow or a barn in two colours, a coloured
  band that matches the cap.
- **Copies:** cap colour and label to match; three crush shapes.
- **Damage:** that is the piece: crushed. Could be light enough for the wind.
- **Budget:** about 300–700 triangles.

## beer box, torn open — `beer-box.js`

- **What:** a 12-can "fridge pack": a long cardboard box, two layers of six cans lying
  down, a dispenser flap at one end. Empty.
- **Size:** 0.40 long × 0.135 wide × 0.13 tall.
- **Lie:** `flat`.
- **Kinds:** `card`.
- **Must-haves:** the long box; the torn-out dispenser end (the perforated flap
  hanging open, an open hole you can see into); a crushed corner or a sagging top.
- **Geometry, not print:** the open end and its flap; the sag; the inside showing
  through the hole (plain unprinted card inside).
- **Print:** proper beer box print on all faces: a made-up lager (`HOLLER LAGER`,
  `DRY GULCH`, `RED MESA LIGHT`), a big can or a mountain, `12 CANS · 12 FL OZ`, a
  coloured band. Muted: dark red, navy, gold, white.
- **Copies:** three brands; the flap at either end; how crushed.
- **Damage:** torn open, top caved, a corner flattened.
- **Budget:** about 150–500 triangles.

## flip-flop — `flip-flop.js`

- **What:** one cheap rubber flip-flop.
- **Size:** 0.26 long × 0.10 wide × 0.015 sole, strap standing 0.04 above it.
- **Lie:** `flat`.
- **Kinds:** `rubber` (sole), `rubber` or `plastic` (strap, another colour).
- **Must-haves:** the foot-shaped sole (wide at the ball, narrow at the arch, round
  heel); the Y strap with its toe post between the first and second toes; two-tone
  sole edge (a lighter or darker top layer) so it reads as a sole, not a plank.
- **Print:** a tread pattern on the bottom is texture; a small made-up logo on the
  strap or the heel.
- **Copies:** sole colours (navy, black, faded red, teal, yellow), strap colours; left
  or right; one side of the strap pulled out of its plug and flopped over; the sole
  bent up at the toe or twisted.
- **Budget:** about 150–400 triangles.

## TV remote — `tv-remote.js`

- **What:** a 1990s TV remote, dropped and given up on.
- **Size:** 0.20 long × 0.05 wide × 0.022 thick, tapering thinner at the top end.
- **Lie:** `flat`, face up or face down (build both).
- **Kinds:** `plastic` (case), `rubber` (button mat), and if the batteries show,
  `paintedSteel` for them.
- **Must-haves:** the long slab with a rounded, tapering head; raised buttons as
  geometry: a red power button, a rocker or ring of arrows, a grid of number buttons
  (merged into one mesh); the battery bay on the back.
- **Print:** button labels and a made-up brand (`VISTRON`, `KOMAX`) printed on the face;
  the battery diagram in the bay.
- **Copies:** case black, dark grey, putty; battery cover on, or gone with two AA
  batteries showing (printed bands), or gone and empty.
- **Damage:** cover gone, a crack across (a step in the shape), a corner chipped off.
- **Budget:** about 200–600 triangles.

## paperback book — `paperback-book.js`

- **What:** a pulp paperback, left out in the rain and dried in the sun.
- **Size:** 0.18 tall × 0.11 wide × 0.025 thick shut; swollen and splayed it is wider
  and thicker.
- **Lie:** `flat`, cover up, or splayed open face down, spine up.
- **Kinds:** `card` (cover), `paper` (the block of pages).
- **Must-haves:** cover and back curling up away from the pages; the page block swollen
  into a wedge or a wavy fan, its edges a different colour from the cover; the spine.
- **Print:** a proper pulp cover: a made-up western, romance or thriller, title, author,
  a simple painting (a rider on a ridge, a woman in a doorway), a price `$4.99`. The
  spine has the title. The back has a block of blurb lines (bars, not real words).
- **Copies:** three covers; shut and curled, or splayed open face down.
- **Damage:** swollen, curled, cover creased across, a corner of the cover torn off.
- **Budget:** about 200–600 triangles.

---

## detergent jug — `detergent-jug.js`

- **What:** a big laundry detergent jug, about 3 L, empty.
- **Size:** 0.30 tall × 0.18 wide × 0.11 deep.
- **Lie:** `flat`, on its broad face (it falls over).
- **Kinds:** `plastic` (body), `plastic` (cap, another colour).
- **Must-haves:** the big moulded handle at the top back with a real hole through it;
  the large measuring cap on the spout at the top front, or the bare spout without it;
  a recessed label panel on the front.
- **Print:** a made-up detergent (`SUDSA`, `BRISKO`): a swoosh, burst or wave, `ULTRA`,
  `64 LOADS`, `2.95 L`, a small washing symbol. Back: a few lines of bars.
- **Copies:** body in muted orange, teal, purple-blue, white with a coloured cap; cap
  on, or gone.
- **Damage:** a corner squashed, a face dented in, the handle bent.
- **Budget:** about 250–600 triangles.

## instant noodle cup — `noodle-cup.js`

- **What:** a polystyrene cup of instant noodles, eaten, lid peeled back.
- **Size:** 0.095 across at the rim, 0.065 at the base, 0.105 tall.
- **Lie:** `side` (it rolls), or `any` if crushed.
- **Kinds:** `plastic` (cup), `foil` (the lid), `food` (dried noodles left inside).
- **Must-haves:** the taper; the rolled rim; the lid half peeled, standing up or bent
  back over the side as a flap; a few curls of dried noodles stuck inside, seen through
  the open top.
- **Print:** a printed band: a made-up brand (`OODLE`, `NOOD NOOD`), a flavour
  (`CHICKEN`, `BEEF`, `SHRIMP`) with its colour, a steaming bowl picture. Print on the
  lid too: brand, `PEEL TO HERE`, an arrow.
- **Copies:** flavour colours; lid flap in three positions; one copy crushed oval.
- **Damage:** lid half off, cup squeezed oval or a split down the side.
- **Budget:** about 250–600 triangles.

## ketchup bottle — `squeeze-bottle.js`

- **What:** a squeezy plastic condiment bottle: ketchup or mustard, empty.
- **Size:** 0.20 tall × 0.075 × 0.05, an oval in plan, narrowing to the shoulder.
- **Lie:** `side`.
- **Kinds:** `plastic` (body), `plastic` (cap).
- **Must-haves:** the oval squeezy body with a waist; the flip-top cap, lid open (a
  hinged flap standing up); the body squeezed in where a hand crushed it.
- **Print:** a made-up brand label (`RED RANCH` ketchup, `GOLD STAR` mustard), a
  tomato or a mustard seed picture, `20 OZ`, a band of colour.
- **Copies:** ketchup (red body, white or red cap) or mustard (yellow body, yellow
  cap); cap shut or open; three squeezes.
- **Damage:** squeezed flat in the middle, a kink.
- **Budget:** about 200–500 triangles.

## pill bottle — `pill-bottle.js`

- **What:** an amber prescription pill bottle, cap off.
- **Size:** 0.045 across × 0.075 tall (the cap 0.05 across, 0.018 tall).
- **Lie:** `side`.
- **Kinds:** `plastic` (bottle, opaque amber-orange, glossy), `plastic` (white cap),
  `paper` (the label).
- **Must-haves:** the amber colour; the white child-proof cap, ridged round its edge,
  lying beside the bottle in the same group or pushed half on; a white paper label
  wrapped round most of the bottle with a gap.
- **Print:** a pharmacy label: a made-up pharmacy name, `Rx #`, patient name, `TAKE 1
  TABLET BY MOUTH…`, bars for small text, a coloured warning sticker.
- **Copies:** cap beside it, half on, or gone; label corner peeling (a flap) or not;
  two sizes.
- **Damage:** cap off, label peeling.
- **Notes:** it is small. The amber and the white cap are what read.
- **Budget:** about 150–400 triangles.

## baseball cap — `baseball-cap.js`

- **What:** a trucker cap: foam front panel, mesh back, curved brim. Lost or dumped.
- **Size:** 0.27 long (brim tip to back) × 0.20 wide × 0.12 tall.
- **Lie:** `flat`, crown up, or crown down (upside down), built both ways.
- **Kinds:** `fabric` (front and brim), `fabric` (mesh back, another colour).
- **Must-haves:** the domed crown of panels with the button on top; the curved brim;
  the mesh back (a dense square weave, opaque, as print); the snap strap gap at the
  back.
- **Print:** a made-up patch or print on the front panel (`DUSTY'S FEED & SEED`,
  `MESA TIRE`, `BIG SKY BAIT`): a small picture and a word.
- **Copies:** front colours (white, red, navy, tan, camo), mesh colour, crown dented in
  or not, brim bent up or down.
- **Damage:** crown caved in on one side, brim bent.
- **Budget:** about 300–700 triangles.

## work glove — `work-glove.js`

- **What:** one leather-palm work glove, dried stiff in a half-curled shape.
- **Size:** 0.26 long × 0.12 wide, 0.04 thick lying flat, more when curled.
- **Lie:** `flat`.
- **Kinds:** `fabric` (the canvas back and cuff), `fabric` (the tan leather palm and
  fingers, another material).
- **Must-haves:** four fingers and a thumb, each its own shape, half curled, one or two
  bent more; a cuff; the two-tone of leather and canvas.
- **Print:** the striped band at the cuff, a small woven tag. The seams can be drawn,
  as they are made in.
- **Copies:** left or right; leather colour (tan, yellow-tan, grey), canvas colour
  (white, cream, blue); how curled.
- **Damage:** a fingertip worn through (a hole), fingers stiffened in a grip.
- **Budget:** about 300–800 triangles.

---

## Known failures

Added as the batch goes, so the next pieces avoid them.

- `toCreasedNormals` (and `mergeVertices`) weld points closer than 0.01 of a unit: in
  metres that is 1 cm, which collapses small parts. Build in millimetres and scale the
  geometry at the end, or pass a smaller tolerance. (beer box)
- The size gate compares the average of the 20 copies, so prepared shapes with
  different outlines (a flap up, a flap down) are fine if the average fits. (beer box)
- The sheet's big panels show one copy; the six-copies strip is small. To see every
  prepared shape close up, render them from a throwaway page script in the scratchpad.
  (beer box)
- Keep the main logo off a face that has a hole torn in it. (beer box)
- On a `flat` piece, "either end" or "left or right" by turning is not a copy of its
  own: the scene turns it about the vertical anyway. Mirroring also mirrors the
  print. Left and right only differ if the shape is not symmetric (a shoe, a glove).
  (beer box)
- Set `meta.size` from `measured.size` after a run: it is the average of 20 copies, so
  copies of quite different shapes (shut and open) pass if it is the average.
  (paperback)
- A variant can be missing from the sheet entirely. To see one, limit the shapes or
  materials for a run, then restore the file and run again so the saved sheet is of
  the real file. (paperback)
- A layer lying exactly on another (a cover on pages, a label on a body) flickers.
  Keep about 0.8 mm between them, and close the seam with an edge. (paperback)
- Pulling grid points onto a tear line leaves zero-area triangles, and their normals
  can come out NaN. Drop slivers when building the triangles. (paperback)
- A hollow shape open at the ends leaves see-through notches that the clay views show.
  Close it, or make it solid down to the ground. (paperback)
- Very dark print loses its picture once aged. Keep a mid-tone in the main picture.
  (paperback)
- The scratchpad is shared by every builder. Put scratch files in a subfolder named
  after your piece, or another builder's file will overwrite yours. (flip-flop)
- Saving any file in `src/props/trash/` reloads the library page, so a check can fail
  with "trash is not defined". `check-trash.mjs` now tries again by itself. (flip-flop)
- With `lie: 'flat'`, a part that hangs off the edge (a strap on the ground) must not go
  below y = 0, or the box, `groundY` and the origin all shift. (flip-flop)
- To render every prepared shape: a scratch script with `openChrome` from
  `scripts/chrome.mjs` opens `library.html`, then `import('/@id/three')` and
  `import('/src/props/trash/<file>.js?t=' + Date.now())` (the `?t=` avoids a cached
  copy). (flip-flop)
- The order of `pick()` calls changes which copies the seeded sheet shows. Picking the
  colour first gave a better mix than picking the shape first. (motor oil jug)
- A dent pressed into the face that lies upward barely shows from above or in clay.
  Pushing a narrow side in changes the outline and reads at once. (motor oil jug)
- Check that print reads the right way round: a label whose u runs the wrong way prints
  mirrored, and no gate catches it. Upside down is not the same thing and can be right
  (the milk jug's label tops face the neck, as on a real jug). Zoom in on the words.
  (milk jug)
- Corners split into 45° steps need a crease angle above 45° (50° works) or they
  render as hard facets. (milk jug)
- Several `ctx.ellipse` calls in one `beginPath` draw joining lines between them:
  start a new path for each shape. (milk jug)
- The sheet's three-quarter and clay views look from one fixed side. If the defining
  feature faces away, the sheet hides it: turn the piece so it faces the viewer by
  default, or check it from four sides yourself. (milk jug)
- Squashing through a neck or cap stretches them into ovals. Keep a small zone around
  the neck axis rigid, set by distance from the axis, not by height alone. (milk jug)
- The sheet's main copy is fixed by seed, so a rare pose can be the one shown. Put the
  damage that says "thrown away" in every build, not only some. (TV remote)
- The sheet's panels are about 350 px: too small to judge print or small damage. Render
  your own close-ups. (TV remote)
- `new THREE.Mesh` calls `Math.random` for its id, so values queued to force a pick
  in a scratch render get used up. Set the pose on the returned object instead.
  (detergent jug)
- The sheet's main copy is seed 1 of the library's mulberry32 `seeded()` in
  `src/library.js`. Replay it to see which prepared shape that is, and put the
  strongest damage there. (detergent jug)
- One texture laid out as front label, back label and a plain body-colour patch,
  with per-triangle UVs, gives a printed moulded body in one draw. The step faces
  around a recessed panel must map to the plain patch, or they smear the label edge.
  (detergent jug)
- A hinged lid facing straight down goes into the sand; hinged on a narrow side it is
  edge-on to the cameras. Turn the hinge part way round so the lid stays up and shows.
  (squeeze bottle)
- To kink a body, turn the part about the inside edge of the bend, not the axis, or the
  inner wall passes through the rings below. (squeeze bottle)
- A straight-sided dent between widely spaced rings looks like a cut notch. Add a ring
  halfway into it and ease the depth (`f = s * (2 - s)`) to read as squeezed plastic.
  (squeeze bottle)
- A part that sticks out past the side it lies on (a laid-back lid) lifts the piece.
  Work `groundY` out from the lowest point over all the shape's meshes. (noodle cup)
- A thin strip lying flat on a floor vanishes in clay: let it rise and lean so it
  catches the light. Strings, laces and noodles can be a one-sided zigzag ribbon with a
  double-sided material, about 2 triangles a crimp. (noodle cup)
- Detail inside an opening (noodles in a cup) only shows when the mouth faces the
  viewer. Check that it pays for its triangles before keeping it. (noodle cup)
- A part wider than the body it sits on (a cap pushed half on) holds the body off the
  ground. Tip the whole piece about `z` to rest on both, and work out `groundY` after
  the tip. (pill bottle)
- `Math.random() < p` flipped to `> 1 - p` keeps the odds but changes which copy the
  seeded sheet shows. (pill bottle)
- Joining rings with different numbers of corners lets a cap have many ridges outside
  and few segments on its plain inside. (pill bottle)
- To cave in a dome or thin shell, push everything beyond a cutting plane back through
  it. Fold the inner skin about a plane one shell-thickness deeper, or it pokes out
  through the outer skin. (baseball cap)
- To soften such a fold on a coarse grid, use a ramp that is exactly zero beyond its
  width, `(h + k)² / 4k` for h between −k and k. A ramp that never reaches zero moves
  the whole shape and opens gaps to parts that weren't deformed. (baseball cap)
- A colour close to sand (tan, khaki) fails the 3 m panel if it lands on the seeded
  main copy. Reorder the list so a legible copy takes that slot. (baseball cap)
- The weathering layer treats folds sharper than about 32° as worn edges, so an
  8-sided tube is all edge. Round parts want 12 sides; space the points of a flattened
  oval so each face turns by the same angle. (work glove)
- On a `flat` piece, a small search that turns it until its centre is as low as it can
  go finds a believable rest pose. (work glove)
- A fat buried root of one part can poke through another part's thin face. Check the
  clay closely where parts overlap. (work glove)
