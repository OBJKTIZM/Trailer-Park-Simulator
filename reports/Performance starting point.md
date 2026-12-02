# Performance starting point

2026-12-01. Nothing has been optimised and the yard looks the same. Times are from two
runs on mains power, `reports/performance/mains.json` and `mains-again.json`. An earlier
pair, on battery in Low Power Mode, is kept as `low-power.json` and `low-power-again.json`.
The app's code was the same in all four.

## In short

1. On this Mac on mains the yard keeps up with 60 frames a second at every age: a frame
   takes 3.9 ms fresh and 8.2 to 9.3 ms at day 30, flat out. In Low Power Mode a quarter to
   a third of the frames came late from day 4.
2. A young yard is held back by the graphics card, mostly by how many pixels and by the
   sand. By day 4 it is held back by the processor, and nearly all of that is asking for
   the loose things to be drawn: 5.2 ms at day 4, 6.5 ms at day 30.
3. At day 30 a frame is 2,685 draws. One draw for each shape and material would cut the
   1,458 spent on things to 669. Sharing textures as well: 305.
4. Reshaping the sand stops everything for 3 to 6 ms, 6.75 times a second. Half or more
   is the normals, which have a simple replacement about 20 times faster. At day 30 a
   reshape and a frame together are 14 to 15 ms: inside 60 a second, far outside 120.
5. Graphics memory is at least 490 MB fresh and 710 MB at day 30. 446 MB of it is the
   same at every age: the shadow map, the smoothed picture and the passes.
6. The first frame once took 9 to 11 seconds, on three runs, and otherwise 0.3 to 1.7 s.
   Not explained (see Not settled).

## How far to trust this

- MacBook Pro, M4 Max (40 graphics cores), 48 GB, macOS 27.2.1. On mains, powermode 2
  (high power), checked before and after. Other programs were running (load 3 to 6).
- Chrome 158 with no window (`--headless=new`), 60 Hz, 2400 × 1350 pixels, seed 1. The
  browser pane and the Chrome window were tried first and given up: the pane was hidden, and
  the window got covered part of the way through, which spoilt the timings.
- **Counts and memory were exactly the same in all four runs** (the script heap aside).
- **On mains, times agreed closely**: frames to 5% at days 0 to 4 and 13 to 19% at
  day 30, playing to 5%, the what-if rows mostly to 0.1 ms. One what-if was plainly off (weathering,
  fresh: 1.29 against 0.01 ms) and is left out.
- **In Low Power Mode they did not**: day 0 was 5.9 and 13.6 ms. Its processor times were
  up to about twice as long. Take it as a hint of a weaker machine, not as a measure of one.
- The graphics card's own timer (`EXT_disjoint_timer_query_webgl2`) gave answers longer
  than the frame it was timing, so it is not used.
- Memory is added up from what is asked for (`src/measure-gl.js`). The canvas's own
  buffers are not in it.

## The yard, repeated

`?seed=1` gives the same yard every time for the same `?skip=`. Checked:

| Check | Result |
| --- | --- |
| Loaded twice at days 0 and 1, compared piece by piece, sand, grass, and every pixel | Same, 0 of 3.24 million pixels differ |
| Both played on 300 steps | Same |
| Its own loop run at 60, at 120 and at random frame times, 300 steps | Same |
| Server restarted; built-in browser, Chrome, Chrome with no window | Same |
| A built site, loaded twice | Same as itself |
| Seeds 1 and 2; no seed twice | All different |

**How frame time matters.** It matters a lot: how long each step is decides when chances
come up and what counts as landed. So a yard with a seed runs in steps of exactly 1/60 s
however long its frames take. Without a seed it runs as before.

**What cannot be made exact, or is not:**

- A built site's yard is not the dev server's yard for the same seed. The counts come out
  the same, but not the details: three.js is cut down in a build, so less chance is used
  up as it loads. Compare dev with dev.
- Pausing, changing speed, picking things up and Start over each make a different yard.
  Reload to get the first one back.
- `?skip=1` and a day watched live are different yards, because skipping takes bigger steps.
- Changing the code can change the yard. Each thing has numbers of its own for being made,
  worn and placed, so a change to one leaves the others' alone, but a piece that loads
  differently (a new file, say) shifts the textures painted after it.
- Steps at 60 a second on a 120 Hz screen move every other frame.
- Other machines may differ in the last digit of sines and cosines. Not tested.

## Numbers

Passes on, unless said. Two figures are the two runs. CPU time is the frame's own asking.
Script memory is from the low-power pair.

| | Fresh | Day 1 | Day 4 | Day 30 |
| --- | --- | --- | --- | --- |
| Things | 15 | 195 | 507 | 633 |
| Draws, all | 148 | 747 | 2,135 | 2,685 |
| of them for shadows | 46 | 299 | 887 | 1,085 |
| with passes off | 127 | 726 | 2,114 | 2,664 |
| Triangles drawn, shadows included | 147,000 | 321,000 | 764,000 | 834,000 |
| Program changes | 43 | 196 | 559 | 724 |
| Values set one at a time (uniforms) | 423 | 4,040 | 12,411 | 15,052 |
| Materials in the scene | 96 | 387 | 1,142 | 1,470 |
| of the things | 38 | 328 | 1,082 | 1,410 |
| of those, different in fact | 36 | 205 | 329 | 352 |
| Shapes in the scene | 91 | 174 | 244 | 262 |
| Textures in the scene | 64 | 189 | 291 | 316 |
| Programs (54 of them with passes on only) | 72 | 80 | 88 | 88 |
| Graphics memory: textures | 41 MB | 146 MB | 225 MB | 241 MB |
| shapes | 7 MB | 14 MB | 21 MB | 23 MB |
| drawn to (shadows, passes) | 446 MB | 446 MB | 446 MB | 446 MB |
| Page's script memory | 65 MB | 102 MB | 197 to 225 MB | 246 to 261 MB |
| **Mains:** frame, flat out, passes on (ms) | 3.9, 3.9 | 4.2, 4.2 | 7.4, 7.1 | 8.2, 9.3 |
| Frame, flat out, passes off (ms) | 2.5, 2.5 | 3.4, 3.5 | 7.1, 6.8 | 7.6, 9.0 |
| CPU to ask for the frame (ms) | 0.8, 0.6 | 1.8, 2.2 | 6.2, 5.9 | 6.9, 7.9 |
| Playing one step, average (ms) | 0.46, 0.46 | 0.51, 0.49 | 0.78, 0.76 | 0.86, 0.89 |
| Playing one step, at worst (ms) | 5.4, 5.2 | 6.0, 5.7 | 8.4, 8.0 | 7.7, 8.1 |
| Reshaping the sand once (ms) | 3.2, 3.3 | 3.7, 3.6 | 5.4, 5.4 | 5.9, 6.1 |
| Real frames at 60 Hz that came late | 0%, 0% | 0%, 0% | 0%, 0% | 0%, 0% |
| Running to that day (seconds) | 0 | 0.2 | 1.0 | 9.0, 9.2 |
| **Low power:** frame, flat out, passes on (ms) | 5.9, 13.6 | 10.6, 5.0 | 14.5, 16.7 | 21.6, 10.5 |
| CPU to ask for the frame (ms) | 0.6, 1.0 | 4.3, 3.4 | 11.0, 11.4 | 10.0, 9.4 |
| Reshaping the sand once (ms) | 4.5, 5.4 | 5.5, 6.3 | 11.6, 9.2 | 8.2, 8.0 |
| Real frames at 60 Hz that came late | 0%, 0% | 0%, 0% | 24%, 34% | 36%, 33% |

Build: 1,107 KB of script, 331 KB compressed, 1,110 KB in all. It matches what was
thought, and `vite build` passes with none of the measuring code in it.

### What takes the time

On mains: what a frame saves when a thing is left out, in ms and as a share of the frame.

| Left out | Fresh | Day 1 | Day 4 | Day 30 |
| --- | --- | --- | --- | --- |
| All things | 0, 1% | 0.2, 4% | 2.4, 33% | 3.7, 44% |
| All things, CPU only (ms) | 0.2 | 1.5 | 5.2 | 6.5 |
| Weathering and own materials | – | 0.3, 6% | 2.5, 34% | 3.5, 42% |
| Weathering and own materials, CPU only (ms) | 0.1 | 1.0 | 3.4 | 4.2 |
| Sand, near and far | 1.9, 48% | 1.4, 32% | 0.3, 4% | 0.2, 3% |
| Three quarters of the pixels | 2.5, 61% | 1.9, 44% | 0.7, 10% | 0.6, 7% |
| Finishing passes, all | 1.2, 31% | 0.6, 15% | 0.2, 3% | 0.1, 1% |
| Contact shadows | 0.6, 13% | 0.5, 12% | 0.2, 3% | 0 |
| Bloom | 0.4, 8% | 0.2, 4% | 0 | 0 |
| Focus, grade, each | 0.1, 3% | 0.1, 3% | 0 to 0.1 | 0.1, 1% |
| Sun shadow, not redrawn | 0.2, 4% | 0.2, 4% | 0.8, 10% | 0.9, 10% |
| Lamp shadow, not redrawn (its light is out by day) | 0 | 0 | 0 | 0 |
| Fence | 0.3, 7% | 0.3, 6% | 0.4, 6% | 0.2 to 0.5, 3 to 5% |
| Fence lights (out by day) | 0.2, 5% | 0.2, 4% | 0.1, 2% | 0 to 0.4 |
| Grass, poles, each | 0, 1% | 0, 1% | 0 to 0.1 | 0 to 0.1 |

Once the processor is the limit, savings on the card do not show. On a machine with a
weaker card the pixel and pass rows would stay large at every age.

- CPU time in drawing at day 4 is spread across three's own bookkeeping for each draw
  (`renderBufferDirect` 10%, `setProgram` 9%, uniform `upload` 7%, the rest in small parts).
  No single function to fix: the number of draws and materials is what counts. (In Low Power
  Mode a quarter or more of it was in `uniform` calls; on mains they are small, so that was
  most likely waiting for the card.) From Chrome's own profiler: `npm run measure -- x profile`.
- Playing: over 70% of CPU time is the sand. Its normals are 36%, piling, digging and
  soaking about 34%. Things moving is 5%.
- A reshape sends 1.2 MB to the card (28,633 points).
- Bags are 114,000 triangles at day 4, 26% of the scene, at 3,450 each. The trash can is
  22,800. A crumpled paper ball is 1,280 (`src/props/trash.js:34`).
- 70 textures are 512 × 512, for 98 MB at day 4.
- Each thing with several materials is drawn once per material, in the shadows as well,
  where one draw would do. That is up to 632 of the 1,085 shadow draws at day 30.

### The leads

| Lead | Found |
| --- | --- |
| Loose pieces clone their materials | True, and the largest cost. 1,410 materials where 352 differ. |
| Only grass, debris and lights are instanced | True. 744 of 917 things' meshes use a shape that is used four times or more. |
| The sand recomputes normals | True, half or more of each reshape. It does not run every frame. |
| Build about 1.1 MB, 330 KB compressed | True. |

### Not settled

- The slow first frame. The likely cause is making 54 programs with nothing stored from
  before. It came and went between new, empty Chrome profiles, and did not happen on mains,
  so something else decides.
- A weaker machine or a phone. Low Power Mode is only a hint.
- A screen at 120 Hz, and real frames in a window. Both pairs were without a window, at 60.
- Night, with the lamp and the string lights on. All of this is by day.

## What to do next

Ranked by what it should gain on what was measured, against work and risk. Expected gains
are worked out from the numbers above. They are not tested, unless it says so.

| # | Do this | Expected gain | Work | Notes |
| --- | --- | --- | --- | --- |
| 1 | **Sand normals by differences across the grid**, in place of `computeVertexNormals` (`src/terrain.js`) | 2.8 ms of each 5.4 to 6.1 ms reshape at days 4 and 30. 3.7 to 0.18 ms in Node at the same size, so a reshape should come to about 3 ms | Small | Shading shifts: 1.4° at worst in the test. Look at it before keeping |
| 2 | **One draw for each thing in shadows**: no split by material when casting | Up to 632 of 1,085 shadow draws at day 30; part of the 0.8 to 0.9 ms the sun's shadow costs from day 4 | Small to medium | No change to see. Cut-out materials must stay apart |
| 3 | **Instance the things that repeat, with their weathering as per-copy values** instead of cloned materials | 1,458 to 669 draws for things; up to 3.4 to 4.2 ms of CPU for weathering and materials, and at most 5.2 to 6.5 ms for the things in all, at days 4 and 30 | Large | The biggest single gain. Values move from uniforms to instance attributes or a data texture. Needs care with picking up, sinking and arrivals |
| 4 | **Texture arrays** for prints of one size, on top of 3 | 669 to about 305 draws; fewer binds | Medium | 33 different sizes in use now. An array's layers share one size, so sizes have to be agreed first. Also cuts memory if 512s become 256s |
| 5 | **Pile pieces standing in for many** (build order step 4) | Each stands in for what it replaces: 20 pieces is about 35 draws, plus shadows | Medium | The only one that also lowers simulation and memory. Wanted anyway |
| 6 | **Put the render targets on a diet**: shadow map 4096 to 2048 where it cannot be told apart, no smoothing on the canvas (the passes already smooth) | Shadow map: about 100 MB. Canvas: perhaps 100 MB, not counted here | Small | Compare pictures with a seed. Two 4096 targets are held for one sun shadow; find out why first |
| 7 | **Warm the programs up** (`renderer.compileAsync`) behind a first picture | The first frame, if programs are the cause | Small | Must match the composer's output, or they are made twice. Fewer material variants help too |
| 8 | **Redraw shadows less often** (each second frame, or only when something moved) | At most about half of the 0.8 to 0.9 ms the sun's shadow costs at days 4 and 30 | Small | Do 2 first |
| 9 | **Detail by distance and size** for bags, the can and paper balls; drop unseen backs | Triangles down perhaps a third; little CPU time | Medium | Not the limit here. It may be on phones. Measure there first |
| 10 | **Sand on the graphics card** | Reshape work and the 1.2 MB upload go | Large, risky | Things lie on the ground by `heightAt`, so the processor needs heights back. Only worth it when the live ground grows to the lot (about 66,000 more cells) |

Order: 1, 2 and 6 are small. Then 3 with 4 designed together, since one layout of
per-copy data serves both. 5 is already planned, and 3 makes it cheaper. 7 and 8 as they
come up. Leave 10 until the ground tuner has settled what each spot remembers.

**Done since** (2026-12-02): 1 (in the ground tuner's step), 2, 6, 7 and 8. On mains at day 30:
shadow draws 1,117 to 724, a frame flat out about 9.5 to 8.7 ms, graphics memory drawn to 446 to
346 MB. See `DIRECTIONS.md` and `reports/performance/fixes-mains*.json`. 7: the first frame at
day 4 from 376 and 396 ms to 150 (`after-fixes.json`).

### On the methods

- **Instancing** suits this yard: 744 of 917 meshes use a shape that is used four times or more.
  It needs one shape and one material per set. `InstancedMesh` draws many copies in one
  call; per-copy values go in attributes or a texture. `InstancedMesh2` (MIT, with culling,
  per-copy uniforms and LOD, including for shadows) is an option instead of writing it.
  Its three.js version and size are not stated on its page, so check both.
- **Batching** (`BatchedMesh`) puts many shapes in one call, with one material. It would
  go furthest here (10 material states for the things) but carries its per-copy data in a
  texture, and has been reported slower than instancing at very large counts (200,000 on
  an M1: 120 against 30 fps, 2024). At 1,000 to 2,000 things that is unlikely to bite, but
  nothing published tests this mix. Try it on one family before choosing.
- **Moving the grid to the card** is well trodden (height textures, normals by differences),
  but no source covers getting heights back for things that lie on it.
- **Shadow maps** can be held still per light with `light.shadow.autoUpdate = false`.
  Reports since r165 say hiding them another way no longer works.

### Sources

- [three.js BatchedMesh docs](https://threejs.org/docs/pages/BatchedMesh.html) · [issue 28776, BatchedMesh slower than InstancedMesh](https://github.com/mrdoob/three.js/issues/28776) (open)
- [Per-copy uniforms for BatchedMesh](https://discourse.threejs.org/t/batchedmesh-uniform-per-instance/81665) · [InstancedMesh2](https://github.com/agargaro/instanced-mesh)
- [Instanced plants, WebGL and WebGPU](https://digitalgarden.si/blog/threejs-webgpu-vs-webgl-instanced-plants/): all paths reached the screen's rate, so it does not rank them
- [Merge, instance or batch](https://paprika3d.com/docs/guides/threejs-too-many-meshes-merge-or-instance): a vendor's page, counts only
- [DataArrayTexture docs](https://threejs.org/docs/pages/DataArrayTexture.html): does not itself state the one-size rule; that is WebGL's
- [MDN, WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) (read in part)
- [First-frame stalls and compileAsync](https://discourse.threejs.org/t/why-a-heavy-three-js-scene-tanks-pagespeed-and-it-is-not-your-javascript/94734): one author's figures
- [Holding shadow maps still](https://discourse.threejs.org/t/when-three-js-version-bigger-than-164-the-shadowmap-cant-be-cache-this-leads-to-a-decrease-in-rendering-performance/67687): a suggestion, not confirmed there

## Taking the numbers again

- `npm run measure -- <name>` with the dev server running. 4 to 10 minutes for the four
  ages. Use mains power. Add ages and a seed: `npm run measure -- quick 1,4 7`.
- Or open `/measure.html` in a browser and keep it in front. It also sets any two kept runs
  side by side, with the change, and checks that a yard repeats.
- Results are kept in `reports/performance/`. The page says when two were taken on a
  different machine, browser or size. It does not know about power mode.
- None of this is in a build. `src/measure-gl.js` is only added to a page asked for with
  `?measure`, on the dev server.
