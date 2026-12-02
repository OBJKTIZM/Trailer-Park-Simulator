# Directions

Loose goals and ideas for where this project goes. First draft, 2026-12-01, from a
brain dump, then reviewed topic by topic the same day. Only what is marked decided is settled.

| Mark | Meaning |
| --- | --- |
| **Decided** | Talked through and settled |
| **Want** | Asked for |
| **Explore** | Wanted in some form, needs thinking or research first |
| **Later** | Not this phase |
| **Suggested** | Came up in discussion, not asked for |

## What this is

- **Want:** a living demo and catalogue. The assets are put in one scene that shows what time and weathering do to each.
- **Want:** as many assets as possible, with no set number. Find which areas, systems and families are thin, and fill them out.
- **Want:** it keeps running well in a browser, and the repo stays small and simple.
- **Later:** possibly upgrades and managing the lot. No gameplay is planned now.
- Models will probably be shared with **Pixel Trash**, a separate project for the asset gallery. See Sharing models.
- **Decided:** the place is one full lot, with no neighbouring lots. (2026-12-01)

## The core object

Much of the yard (not all of it) works one way: an object at the centre decays, makes
things collect around it, and affects its surroundings. **Suggested:** describe each one
by the same list.

| Question | Example: water main |
| --- | --- |
| What goes wrong with it, in what stages? | Drips, runs, pours |
| What does it shed or produce? | Water |
| What collects around it? | Nothing yet |
| What does it do to the ground? | Puddles, a channel, sagging, greening |
| What does it set off in others? | Boxes and mail soak and sink, grass comes up |
| What sets it off? | Only time, so far |
| Does it recover, or get replaced? | No |
| What pieces does it need? | Pad, pipes, meter, valve, tap |

## How systems affect each other

**Decided** (2026-12-01): systems do not know about each other. They meet in three ways.

| Way | What it carries | Examples |
| --- | --- | --- |
| The spot | Damp, dryness, stain, growth, heat, things to burn | A leak feeds vines; dry leaves let fire spread |
| The whole lot | Rain, drought, wind, sun, power on or off | Rain wets everything; a failed meter puts out the lights |
| Touch | What leans on, hangs from or sits on what | Vines climb the fence; a bag crushes the box under it |

- **Decided:** move the water main, trash and mail to this, with no visible change, before adding a new system (see Build order).
- **Suggested:** keep hand-placed moments where the look matters, like the channel the leak wears.
- **Suggested, not yet answered:** conditions decide whether and where a disaster happens, and a staged sequence decides how it plays out.

## Systems

### Already there, to be taken further

| System | There now | Direction |
| --- | --- | --- |
| Trash and bags | The can fills and overflows. Bags pile up, split and spill 5 to 10 pieces, then sink whole. | **Explore:** some bags burst fully, the bag falls apart and goes, and a pile of loose trash is left to sink. |
| Mail and boxes | Mail piles up. Boxes stack, topple, soak and dent. | **Want:** better layouts, and boxes that crush and break down in more detail. |
| Water main | One leak, on a timer. It drives the puddles, boxes, mail and grass. | **Want:** stays a core system. Could cause floods. |
| Fence and gate | All round the lot. The front rusts, sags and gets cut. Signs, a string of lights, litter caught on it. | **Want:** its own system. More collects on it, and more is put on it and decays: solar lights, address sign, decorations, barbed wire, vines. |
| Ground | Live only in front of the fence. Drifts, hollows, damp, stains, mud, greening, drying. | **Want, important:** refine the sand, path, levels, sinking, edges and textures, and how they develop, fade and rebuild. It must be easy to tweak until it looks right. |
| Weathering | One shared layer: rust, chips, fading, stains, mould, dust, mud. 18 kinds of material. | **Want, a core system:** see below. |
| Wind and light | Gusts, blown litter, day and night. | Grows into weather, below. |

### New

| System | Direction |
| --- | --- |
| Power meter and lines | **Want:** ages and fails, with electrical effects. May start fires. |
| Gas or propane | **Want:** ages, leaks, may start a fire. |
| Fire | **Explore:** could spread across the whole lot in some circumstances. |
| Weather | **Explore:** rain and dry spells acting on the whole property. Floods and fires may come from it or from other systems. |
| Plants | **Explore:** a tree first (growth, leaf drop, roots), then bushes and vines, most of all along the fence and where it is overwatered. |
| Clothesline | **Want:** clothes hang, fall and pile up. |
| Small objects | **Want:** birdhouse, flagpole, lamp, solar lights. Simple decay. |
| Internet, cable, TV | **Explore:** effect unknown. |
| Animals and pests | **Later:** birds, cats, rats, insects, drawn in when other systems get out of control. |
| Upgrades | **Later:** a bigger can or dumpster, another mailbox, power system or water main. |

### The rest of the lot

- **Homes:** foundation, house, trailer, container house and other kinds.
- **Structures:** shed, car, garage, porch, deck, barbecue area, play structure, art pieces.
- **To brainstorm:** other lived-in parts of the lot.

Stand-ins exist for a house, trailer home, porch, shed, carport, car, tree, water tank and clothesline.

### Decay and damage

All of it has to be cheap to run.

| Kind | State |
| --- | --- |
| Rust, dirt, grime, fading, mould | There, to refine |
| Water damage | Started: stains, soaked boxes, waterlogged ground |
| Changes of shape | Started: dents, curling, slumping. **Want:** lost parts, breaking into smaller pieces |
| Sinking | There |
| Paint damage | Started: chipping and chalking |
| Electrical, fire and burning | **Want** |
| Graffiti | **Explore** |

### Multiples and piles

- **Explore:** some objects draw more of their own kind. Each needs its own way of sitting together: tires stack, mattresses bend over each other. Not every object.
- **Explore:** leaves pile up and lead to burn piles, or bring rakes and other signs of people.
- **Explore:** pile assets: one light piece standing in for many, such as cans or cigarette ends.

## Decay and recovery

- **Decided** (2026-12-01): the simulator runs forever. Some areas reach a stable point: the trash fills up, then keeps cycling at that level.
- **Want:** the ground recovers to a clean state, but only where trash stops piling up.
- **Want:** burning is a system of its own. Some things burn away completely. Some turn black and later disappear. Blackened things that remain fade back to normal in the end, and the ground may stay charred or keep a small difference for a long time. Major flooding, if made, follows the same rule.
- **Explore, with caution:** patching. Only the fence comes to mind, and it must not end up covered in patches. Few things would be patched.
- **Later, parked** (2026-12-01): cleaning and fixing. Not to be built yet. Getting a new one (a new mailbox) may be the cleaning, rather than a click that makes it clean. Clicking trash picks it up, and one click must not solve the whole problem. Needs thought on the controls and on moving about (clicking the mailbox, can or water main already moves the camera in). It may be the beginning of the interactive side.
- **Later:** look again at how clean things are at the start. Clean enough for now.
- **Later, parked** (2026-12-01): an inhabitant. A full house with the power on may mean someone lives there. How it works is not defined and it could get complex quickly, so nothing is built around it now. An inhabitant would not mean a clean lot: some are messy, and some things degrade regardless. An abandoned lot might mean something different for the mail.
- **Want:** while building, every system runs to its fullest, whoever does or does not live there.
- **Suggested:** tell two things apart. *Age* (rust, rot, sagging) only gets worse by itself. *Marks* (soot, damp, mud) fade by themselves once the cause stops. Fixing can undo either.

## The ground

**Decided** (2026-12-01):

| Subject | Decision |
| --- | --- |
| Tuner | A fourth page, **Ground**, beside Yard, Map and Library. Development only. Saves to `src/ground.json`. |
| What each spot keeps now | Height, damp (dirty), stain, waterlogging (clean), growth. |
| Added | How much lies here lately: recovery waits for it to drop. Packed (walked on): for the path. |
| Named, left empty until leaves and fire | Leaf and paper litter, heat, char. Litter is now set by the small debris (2026-12-02); heat and char are still empty. |
| Worked out, not stored | Dryness (no damp or water, plus any drought on the lot). Things to burn (what lies there, litter, growth). |
| Path | Changes with time: wears, gets buried, comes back. |
| Loose things | Follow the sand. Done in step 2, as it changes the look. |
| Grass and small debris | Grass follows each spot's growth. Debris slowly goes. Done in step 2, as they change the look. |
| Water level | One for the whole yard for now. Leave room for a level in each place, to be built with floods. |
| The leak's side | May stay wet for good, since nothing stops the leak. For now. |
| Sand normals | The faster ones (report's item 1), done in step 2. Kept after seeing before and after (2026-12-01). |

Order: numbers into `src/ground.json` with nothing changed to see, faster normals, the tuner,
what each spot keeps and a way to read it, then refinements one at a time with before and after.

Where it stands (2026-12-02): step 2 is done. All of the above is built and every refinement
below was kept after seeing it. A spot is read with `terrain.at(x, z)`; the list is at the top
of `src/terrain.js`. Recovery waits for what lies there to go (`recovery.loadHolds` 1). Packed
is the path as it is walked now. Litter is set by the small debris. Heat and char are still 0,
for fire. The tuner is checked by `node scripts/check-ground.mjs` (17 checks, all passing), and
`scripts/same-seed.mjs` compares a yard before and after a change, fingerprint and pictures,
for step 3. Timings on mains are below.

Refinements, one at a time, each shown before and after on seed 1:

- **Decided** (2026-12-01): **the stain** as below is kept. Asked for next: darker and grosser where trash is piled, other kinds of leak near the bags, and a dark imprint with drying rings where the goo stood.
  What was done: a stain only gets as deep as the ground was
  wet, so it thins out toward its edge instead of stopping in steps along the grid. It fades
  fastest while deep and lingers faintly, breaking into blotches as it goes: after the yard is
  cleared it pales from the start and is gone in about 11 days, where before it held full
  colour for 5 days and then went. Its colours are quieter greyish browns. New numbers:
  `wetness.stainSoft`, `edges.stainBreakup`, `edges.stainBreakupScale`. Nothing else in the
  yard changes on the same seed.
- **Decided** (2026-12-01): **gross ground by the trash, and where goo stood**, as below, are kept. Two more
  things are kept for the look only, not as part of a spot: how much trash has piled close by
  lately (it adds up, so a heap counts for more than one can), and how deep goo has stood.
  Stained ground by piled trash is darker, with greasy shining blotches, yellow leachate, mould
  colonies and crumbs. Where goo stood and has gone, a dark imprint stays, with a dried crust at
  its outline and drying lines crowding toward it; it lasts longer than a stain (about 3 weeks)
  and its outline draws in as it fades. The tuner shows both (views Nearby and Goo), with new
  numbers under Textures, Wetness and Recovery. Same yard on the same seed apart from the look.
  A reshape costs about 0.3 ms more (3.9 against 3.6 ms, on battery).
- **Decided** (2026-12-01): **loose trash and the sand**, as below, is kept. Loose trash used to lie as if
  the ground were flat, so in the pool by the bag heap it hung up to 14 cm above the ground. It now
  lands on the sand, drops with it where the ground sinks (and anything on it follows), stays put
  and is buried where sand banks up, and is taken by the sand once buried nearly to the top
  (`sinking.litterTaken`). Also fixed: whenever a piece of trash was taken, every half-buried piece
  jumped back up to the surface. Because of that fix the same seed no longer gives the same mix of
  trash (the wind picks other pieces), though about as much: 265 pieces at day 12 against 293.
  Mail and small debris already ride the sand and are unchanged. Cost: under 0.1 ms a reshape.
- **Decided** (2026-12-01): **recovery waits for the trash**, as below, is kept. Turned fully on
  (`recovery.loadHolds` 1), and "lately" lengthened from about 2 to about 4 days
  (`recovery.loadOffSeconds` 192). Ground under something that keeps lying there does not dry,
  fade or drain; once it is gone, recovery picks up over the next few days. After a clear-out the
  ground where the boxes stood stays damp in their shape for some 4 days while open sand dries;
  by 8 days that is gone too. Little changes in the running yard. Since loose trash follows the
  sand, any change to how the ground behaves also changes the trash mix on the same seed; changes
  to the look alone do not. No cost: it was already worked out, only multiplied by 0.
- **Decided** (2026-12-02): **the nine grasses**, as below, are kept. Plants follow the ground (2026-12-01; redone 2026-12-02). The first five
  plants (bunch and lush grass, a weed, seed stalks, clover) were not liked, nor their placement.
  Direction from you (2026-12-02): plants like the Valley plant catalogue
  (valley.kogus.dev/catalog), starting with its grasses only, no flowering plants. Made our own
  in code from each species' description, not from their models: red fescue, common bent, smooth
  meadow-grass, sweet vernal-grass, crested dog's-tail, quaking-grass, cock's-foot,
  Yorkshire-fog and glaucous sedge, two specimens each, one file each in `src/props/plants/`.
  Each grows where its kind would: the dry ones in the old grass rings, the trodden ones along
  the path's edges, Yorkshire-fog on damp ground that has grown over, the sedge on wet ground,
  cock's-foot on ground fed by the trash. They come up, put up flowering stems, brown, slump and
  go with the ground; nothing grows under what lies there. Their flowering stems can be turned
  off with one number (`plants.heads`). The thin dry grass from before was taken out (2026-12-02), leaving the nine; the dry grasses now show from the first frame. Same yard on the
  same seed with and without them. Cost: 18 more draws and about 70,000 more triangles a frame
  (about 8%), no shadows; the update is too quick to measure. Still to decide: placement by
  each species' needs as the catalogue's scene does it, more of the catalogue's plants, and the
  Library page (`src/library.js` has another session's edits in the main checkout).
- **Decided** (2026-12-02): **the grass sparkle fix**, as below, is kept. Two causes, measured on seed 1 by
  counting pixels that flick bright-dark-bright from frame to frame:
  1. The sway: tips moved faster than a blade is wide. The sway is calmer (`plants.sway`, 0.35,
     shared with the old thin grass, little of the fast wobble left), the flowering stems nod at
     a third of that, and no blade is drawn thinner than about a pixel.
  2. Close up, mostly the shading in crevices (GTAO): it works from depth at half resolution,
     and thin moving stems came out speckled with dark dashes. Grass now marks its pixels
     (alpha 0) and that shading skips them and the sand within two pixels of them; the grass
     is darkened toward its roots instead. This reaches into three's GTAOPass blend (post.js).
  Close to the grass, sparkle fell from 566 pixels a frame to 135 (111 with that shading off
  altogether); in a wider view from 763 to 534. Seen at a Retina pixel ratio.
- **Decided** (2026-12-02): **the path**, as below (wider away from the gate, 7 cm deep, water and all), is kept. It now changes with the ground. Nobody
  walks it yet, so it is taken as walked wherever it is clear. Under something heavy (a bag, a
  box, the mail heap; loose litter is only kicked aside) or under sand banked over it, it fades
  over about 4 days (`path.fadeSeconds`), paler and its dip filling in; once clear it is walked
  back in over about 4 days (`path.wearSeconds`). It is drawn from each spot's `packed`, so what
  the ground remembers and what shows always agree. On seed 1 it fades where the boxes topple
  onto it and where the mail heap spreads over its edge, and after a clear-out it is whole
  again within 10 days. Not done: a path that bends round what blocks it, which needs walkers.
  Asked for (2026-12-02): a little wider, but as narrow as before at the gate. It now widens
  from the gate over its first 1.6 m by 14 cm each side (`path.widen`, `path.widenOver`), and
  the old grass along its edges sits out with it.
  Asked for (2026-12-02): deeper, then deeper still. It is now sunk 7 cm (was 2), with firm sides
  that reach full depth within about 20 cm (`path.steep`) and a 1.8 cm lip of pushed-aside sand
  along each edge (`path.berm`). It shows plainly from low down and from the side, more quietly
  from above under the high sun. Being lower than the yard's one water level, it collects the
  leak's water: by day 12 a muddy strip 2 to 5 cm deep runs down it between the tap and the can
  (32 of 69 points along its middle, against 4 at 2 cm).
- **Decided** (2026-12-02): **debris slowly goes**, as below, is kept. Before: 320 caps, scraps and
  cigarette ends arrived over the first 5½ days in fixed places, then stayed for good, riding on
  sand and water. Now each is left by something happening, near where it happened: a bag
  splitting, trash spilling from the can or a bag, boxes toppling, a stray letter, litter blown
  along. Each wears at its own pace (paper about 15 days, cigarette ends 25, caps 30), faster
  where it is wet (paper four times) and on the path (twice); paper bleaches, shrinks and goes,
  the rest discolour and sink into the sand. A busy yard settles at about 330 pieces on seed 1;
  after a clear-out the paper is gone within 4 weeks and the last caps within 8. Each spot's
  `litter` now holds how much lies there. The three pieces are files of their own in
  `src/props/debris/`; they have their own random numbers, so leaving debris moves nothing
  else. Numbers in the Debris group of the tuner. The debris and the nine grasses are in the
  Library, in sections of their own (2026-12-02). Paper scraps had creases 6 cm deep, from before
  step 2, so each stood up like a small tent; they are now a few millimetres, and scraps lie flat.
- **Timings on mains** (2026-12-02), `npm run measure`, dev against dev, two runs each
  (`reports/performance/step2-mains.json`, `step2-mains-again.json`, against step 1's `mains`
  pair). Still no late frames at 60 Hz at any age. A frame flat out at day 30 went from 8.2 and
  9.3 ms to 9.2 and 9.8; at day 1 from 4.2 to 5.2 and 5.4; days 0 and 4 about the same. A
  reshape got cheaper (day 30: 5.9 and 6.1 ms to 5.5 and 4.6) despite plants, debris and trash
  following the sand: the faster normals more than pay for them. Day 30 has 79 more draws
  (2,764) and 75,000 more triangles (909,000). The measuring page timed a reshape up to the old
  grass's growth call, which went with the new grasses; it now times up to the debris update.
- **Decided** (2026-12-02): **the report's small fixes now**, before step 3. Done the same day:
  item 2, one shadow draw for each thing with several materials (a plain copy only the shadow
  cameras see); item 8, shadows redrawn every other frame, and at once after a jump; item 6, the
  sun's shadow map 2048 instead of 4096 (cannot be told apart side by side) and no smoothing on
  the canvas itself (the passes already smooth; with them off, as in the tuner's data views,
  edges were a little rough; the tuner's data views now keep the passes and switch off only
  the effects). Item 7, done after the merge: the shader programs are built in the background
  before the first frame (day 4's first frame 150 ms, from 376 and 396).
- **Decided** (2026-12-02): **cap the frames.** The live site woke the fans. The yard drew as many
  frames as the screen offered (120 a second on a ProMotion screen, twice what was measured) and
  never rested. Now at most 60 a second, and 20 while paused with nobody moving the camera or
  the pointer for 2 seconds. Same yard on the same seed. The biggest load left is the trash:
  each piece drawn on its own with its own weathered materials, about 6 ms of the processor's
  7.6 ms a frame at day 30; the report's items 3 and 4 are the cure, to bring up before step 4. Same yard and same pictures on seed 1, apart from shadow edges a shade
  softer. On mains (`reports/performance/fixes-mains.json`, `fixes-mains-again.json`, against
  the step 2 pair): shadow draws at day 30 from 1,117 to 724, all draws in a frame that redraws
  shadows from 2,764 to 2,371 (and 1,647 in one that does not); a frame flat out at day 30 from
  9.2 and 9.8 ms to 8.6 and 8.7, at day 4 from 7.4 and 7.6 to 6.9 and 7.0; graphics memory drawn
  to from 446 MB to 346 MB. Still no late frames. The measuring page now counts a frame that
  redraws shadows.

## Sharing models with Pixel Trash

- **Decided** (2026-12-01): code is the original. GLB files are exported from it when needed.
- What follows: it only goes one way, each GLB is one version of a piece, and the live weathering is not in it. The GLBs need not be kept in this repo.
- **Suggested, not yet answered:** each piece has one home and is edited only there. Pieces here stay here for now. Pixel Trash takes new ones once it starts building, in the same one-file form. Pixel Trash holds the catalogue, specs and review; this project holds the scene and what happens to the pieces.
- To check here: faults Pixel Trash noted in its copies. Mirrored text on the tire and the back of the cereal box, the television's back feet hanging, a leg off the garden chair, a wheel missing from the trolley. Some may be the export, or meant.

## Performance and size

- **Want:** manage frame rate as assets and structures grow, and keep checking it.
- **Want:** track triangles, textures and size. Spend no detail where nobody looks: backs, undersides. Reuse textures, colours and effects.
- The research into methods is done and ranked in the report below. **Decided** (2026-12-02): the small fixes (items 1, 2, 6, 7 and 8) are done; see the ground section above for what they bought. The large change (items 3 and 4, drawing repeated things together) is to be brought up before step 4. Item 7 is done too.

There now: everything is made in code, with no models or image textures loaded. The
build is 1.14 MB of script (344 KB compressed). The library shows what each piece costs.
Every loose piece carries its own materials; only grass, the grasses, debris and the light
string are drawn as instances. The cost of a yard at several ages, and what to do about it, is in
`reports/Performance starting point.md`.

## Tools

| Tool | Mark |
| --- | --- |
| Ground tuner: sand, path, edges, wetness, recovery, plants, debris | Done (2026-12-02): `/ground.html`. Checked by `node scripts/check-ground.mjs` |
| Performance and size tracking for the whole app | Done: `/measure.html`, `npm run measure` |
| Same yard before and after a change | Done (2026-12-02): `BEFORE=<port> node scripts/same-seed.mjs` |
| Coverage view: which systems have the assets they need | **Suggested** |
| Set any system's decay by hand and jump to any day | **Suggested** |
| Timings and arrivals editor, instead of constants in `src/main.js` | **Suggested** |

## Build order

**Decided** (2026-12-01):

1. **Done (2026-12-01). Measure performance**, and make a yard repeatable so before and after can be compared fairly. With it: performance and size tracking, and the research into methods.
2. **Done (2026-12-02). Ground tuner and ground refinement.** It also settles what each spot remembers, which step 3 needs. With it, the report's small performance fixes.
3. **Shared groundwork.** Move the water main, trash and mail to the spot, lot and touch approach, with no visible change. With it: setting any object's decay by hand and jumping to any day.
4. **Bursting bags and pile assets.**
5. **The tree.**

After that, in a looser order (**suggested**):

- Power, propane, clothesline, fence details, better boxes, small objects.
- Then weather, which touches everything.
- Then fire, which needs dry weather, plants, power and gas.
- At any time: new assets, the house and the rest of the lot, filling gaps in the catalogue.

## Where ideas meet or pull apart

1. **Systems setting each other off.** Settled in principle (see above). Today each link is written by hand in `src/main.js`: the leak names the boxes, the mail and the grass one by one. The ground already keeps damp, stain, mud and growth for every spot; dryness, heat and fuel would be new.
2. **Weathering does not know the place.** Each piece can be told how wet, sunny and buried it is, but loose pieces in the yard all use the same fixed values. Connecting those to the ground would give weather and water their effect on everything.
3. **Only worse, or also better.** Largely settled: see Decay and recovery.
4. **As many assets as possible, and fast, and small.** Every asset existing in the catalogue is different from all of them standing in the yard at once. Pile assets and instancing are part of the answer.
5. **Live ground stops at the fence.** The lot behind it, 12 by 30 m, is about 66,000 more cells at today's grain, worked out on the processor. It needs a cheaper method first.
6. **Fire and floods need an end.** Settled: the lot comes back. Chance or staged is still open.
7. **Pixel Trash.** Form is settled (see Sharing models). Which project each piece lives in is open.
8. **Signs of people.** Clothes, rakes, graffiti and the cut fence imply someone. They can be built as assets without deciding who.
9. **No saving.** A yard can be repeated (`?seed=`) but not resumed. Saving has not been discussed.

## Open questions

| Question | Where it stands |
| --- | --- |
| What is it? | A demo and catalogue to watch. Play is left open. |
| How big is the place? | **Decided:** one full lot. Whether the strip in front of the fence and the desert beyond are part of it: assumed the strip is, the desert is only a backdrop. |
| Who lives there? | Parked. Not defined yet. |
| Is the asset library its own goal? | Yes, as Pixel Trash. Code first, GLB exported. Which project each piece lives in is open. |
| Which tools come first? | **Decided:** performance tracking, then the ground tuner (see Build order). |
| Are disasters chance, staged or a mix? | Open. To settle when fire comes up. |
| What decays, and what recovers? | Largely settled. Cleaning and fixing is parked. |
