# Performance starting point

2026-12-01, at commit 97d86fe. Nothing has been optimised and the yard looks the same.
The full numbers are in `reports/performance/baseline.json` and `baseline-again.json`
(the same run twice).

## In short

1. A young yard is held back by the graphics card, mostly the sand. From about day 4 it
   is held back by the processor, and nearly all of that is asking for the loose things
   to be drawn. Drawing fewer pixels then gains nothing.
2. At day 30 a frame is 2,685 draws. Giving things of the same shape and material one
   draw would cut the 1,458 spent on things to 669. Sharing textures as well: 305.
3. Reshaping the sand stops everything for 5 to 12 ms, 6.75 times a second. Half of it or
   more is one step, the normals, which has a simple replacement about 20 times faster.
4. Graphics memory is at least 490 MB fresh and 710 MB at day 30. 446 MB of it is the
   same at every age: the shadow map, the smoothed picture and the passes.
5. The first frame took 9 to 11 seconds on three runs while shaders were being made, and
   0.4 to 1.7 s on the rest. Not explained yet (see Not settled).

## How far to trust this

- MacBook Pro, M4 Max (40 graphics cores), 48 GB, macOS 27.2.1. **On battery, in Low
  Power Mode** (`pmset`: powermode 1; on mains it is set to 2, high power). So these are
  not this machine's best times. Other sessions were working on it (load 4 to 9).
- Chrome 158 with no window (`--headless=new`), 2400 × 1350 pixels, seed 1. The browser
  pane and the Chrome window were tried first and given up: the pane was hidden, and the
  window got covered part of the way through, which spoilt the timings.
- **Counts and memory were exactly the same in both runs** (the script heap aside).
- Times for playing agreed to about 10% at days 1 to 30. Whole-frame times did not: day 0
  was 5.9 ms in one run and 13.6 in the other, day 30 was 21.6 and 10.5. Use them for
  rough size only. The with-and-without rows are taken by turns and are better. Where
  both runs are given below, the two agreeing is the evidence.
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
| Frame, flat out, passes on (ms) | 5.9, 13.6 | 10.6, 5.0 | 14.5, 16.7 | 21.6, 10.5 |
| Frame, flat out, passes off (ms) | 4.0, 6.3 | 5.9, 5.2 | 14.2, 12.4 | 14.8, 12.7 |
| CPU to ask for the frame (ms) | 0.6, 1.0 | 4.3, 3.4 | 11.0, 11.4 | 10.0, 9.4 |
| Playing one step, average (ms) | 0.6, 0.9 | 0.9, 1.0 | 1.6, 1.5 | 1.2, 1.2 |
| Reshaping the sand once (ms) | 4.5, 5.4 | 5.5, 6.3 | 11.6, 9.2 | 8.2, 8.0 |
| Real frames at 60 Hz that came late | 0%, 0% | 0%, 0% | 24%, 34% | 36%, 33% |

Build: 1,107 KB of script, 331 KB compressed, 1,110 KB in all. It matches what was
thought, and `vite build` passes with none of the measuring code in it.

### What takes the time

What a frame saves when a thing is left out, as a share of the frame, and CPU ms saved.

| Left out | Fresh | Day 1 | Day 4 | Day 30 |
| --- | --- | --- | --- | --- |
| All things (frame) | 1%, −1% | 12%, 13% | 53%, 44% | 28%, 52% |
| All things (CPU ms) | 0.3, 0.3 | 3.3, 3.5 | 10.6, 8.9 | 9.0, 9.1 |
| Weathering and own materials (CPU ms) | 0.2, 0.2 | 2.0, 2.1 | 4.4, 6.0 | 8.0, 6.0 |
| Sand, near and far (frame) | 69%, 61% | 43%, 37% | 6%, 32% | 22%, 4% |
| Three quarters of the pixels (frame) | 59%, 59% | 14%, 21% | −12%, −17% | −10%, −1% |
| Sun and lamp shadows, not redrawn (frame) | 2%, 5% | 4%, 4% | 2%, −6% | 24%, 15% |
| Fence (frame) | 9%, 10% | 10%, 10% | 6%, 9% | 0%, 19% |

- CPU time in drawing at day 4: 16 to 19% `uniformMatrix4fv`, 10 to 19% the other `uniform`
  calls, the rest spread across three's own bookkeeping for each draw. Profiled with Chrome's own
  profiler: `npm run measure -- x profile`.
- Playing: about 75% of CPU time is the sand. Its normals are 36 to 38%, piling and
  digging about 30%, the rest of the grid about 10%. Things moving is 5%.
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

- What the passes cost. 11 to 19% of a fresh frame; unclear later (−19% to 31%).
- Contact shadows, bloom and focus each: inside the noise, except 13% for contact shadows
  fresh (both runs).
- The fence's three string lights are out by day but still worked out for every pixel.
  Leaving them out saved anything from −26% to 31%.
- The slow first frame. The likely cause is making 54 programs with nothing stored from
  before. It came and went between new, empty Chrome profiles, so something else decides.
- All of it on mains power and on a weaker machine. Rerun: `npm run measure -- mains`.

## What to do next

Ranked by what it should gain on what was measured, against work and risk. Expected gains
are worked out from the numbers above. They are not tested, unless it says so.

| # | Do this | Expected gain | Work | Notes |
| --- | --- | --- | --- | --- |
| 1 | **Sand normals by differences across the grid**, in place of `computeVertexNormals` (`src/terrain.js`) | 3.7 to 0.18 ms each time, tested in Node at the same size. A reshape: roughly 8 to 4 ms, or better | Small | Shading shifts: 1.4° at worst in the test. Look at it before keeping |
| 2 | **One draw for each thing in shadows**: no split by material when casting | Up to 632 of 1,085 shadow draws at day 30 | Small to medium | No change to see. Cut-out materials must stay apart |
| 3 | **Instance the things that repeat, with their weathering as per-copy values** instead of cloned materials | 1,458 to 669 draws for things; most of the 4 to 8 ms of CPU for weathering and materials at days 4 to 30 | Large | The biggest single gain. Values move from uniforms to instance attributes or a data texture. Needs care with picking up, sinking and arrivals |
| 4 | **Texture arrays** for prints of one size, on top of 3 | 669 to about 305 draws; fewer binds | Medium | 33 different sizes in use now. An array's layers share one size, so sizes have to be agreed first. Also cuts memory if 512s become 256s |
| 5 | **Pile pieces standing in for many** (build order step 4) | Each stands in for what it replaces: 20 pieces is about 35 draws, plus shadows | Medium | The only one that also lowers simulation and memory. Wanted anyway |
| 6 | **Put the render targets on a diet**: shadow map 4096 to 2048 where it cannot be told apart, no smoothing on the canvas (the passes already smooth) | Shadow map: about 100 MB. Canvas: perhaps 100 MB, not counted here | Small | Compare pictures with a seed. Two 4096 targets are held for one sun shadow; find out why first |
| 7 | **Warm the programs up** (`renderer.compileAsync`) behind a first picture | The first frame, if programs are the cause | Small | Must match the composer's output, or they are made twice. Fewer material variants help too |
| 8 | **Redraw shadows less often** (each second frame, or only when something moved) | Up to 0.5 to 1.3 ms of CPU; 15 to 24% of a frame at day 30 | Small | Do 2 first. Two runs agree only at day 30 |
| 9 | **Detail by distance and size** for bags, the can and paper balls; drop unseen backs | Triangles down perhaps a third; little CPU time | Medium | Not the limit here. It may be on phones. Measure there first |
| 10 | **Sand on the graphics card** | Reshape work and the 1.2 MB upload go | Large, risky | Things lie on the ground by `heightAt`, so the processor needs heights back. Only worth it when the live ground grows to the lot (about 66,000 more cells) |

Order: 1, 2 and 6 are small and safe. Then 3 with 4 designed together, since one layout of
per-copy data serves both. 5 is already planned, and 3 makes it cheaper. 7 and 8 as they
come up. Leave 10 until the ground tuner has settled what each spot remembers.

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

- `npm run measure -- <name>` with the dev server running. About 10 minutes for the four
  ages. Add ages and a seed: `npm run measure -- quick 1,4 7`.
- Or open `/measure.html` in a browser and keep it in front. It also sets any two kept runs
  side by side, with the change, and checks that a yard repeats.
- Results are kept in `reports/performance/`. The page says when two were taken on a
  different machine, browser or size. It does not know about power mode.
- None of this is in a build. `src/measure-gl.js` is only added to a page asked for with
  `?measure`, on the dev server.
