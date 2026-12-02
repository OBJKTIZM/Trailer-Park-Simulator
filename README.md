# Trailer Park Simulator

A yard in the desert that never stops filling up. Mail overflows the mailbox, parcels stack until they topple, rubbish bags split, the water main springs a leak, and everything rusts, rots and sinks into the sand.

![The yard, four days in](public/cover.jpg)

Everything is made in code with [three.js](https://threejs.org): no models and no image textures are loaded.

## Run it

Needs Node 20.19 or later (or 22.12 or later).

```bash
npm install
npm run dev
```

Then open http://localhost:5183. Add `?skip=4` to start four days in, and `?seed=1` (or any other) to get the same yard every time.

`npm run build` puts the site in `dist/`. It uses relative paths, so it can be hosted in any folder.

## Controls

| Do this | To |
| --- | --- |
| Drag, scroll | Orbit and zoom |
| Click a piece of junk | Take it away |
| Click the mailbox, the can or the water main | Move in on it |
| Double-click open ground | Go back to the whole yard |
| Space | Pause and play |
| Delete | Start over (so does reloading the page) |
| P | Turn the finishing passes off and on |

The bar at the bottom has the time of day on the left, start over in the middle and the speed on the right. Point at the sun (or moon) or the speed to open its slider. Clicking the sun or moon runs day and night or holds the time; dragging the time holds it there. Clicking the speed steps it from 1× up to 9× and back down.

## Pages for building it

These run on the dev server only and are left out of the build.

| Page | What it is |
| --- | --- |
| `/map.html` | The yard and the lot from above, for placing and moving things. Saves to `src/layout.json`. |
| `/library.html` | Every piece on its own: worn, clean or clay, with its triangles, textures and memory. |
| `/ground.html` | How the sand, path, water, stains, recovery, plants and debris look and behave, changed while you watch. Saves to `src/ground.json`. |
| `/junk-preview.html` | A bench for the large junk. |
| `/weather-bench.html` | A bench for the shared weathering layer. |
| `/measure.html` | What the yard costs at several ages, and how that compares with before. Also `npm run measure -- <name>`, with no window. Keeps results in `reports/performance/`. |
| `/rust-bench.html` | An earlier rust experiment. |
| `node scripts/check-ground.mjs` | Checks the ground tuner and its yard, as someone using it would. Needs the dev server. |
| `node scripts/same-seed.mjs` | The yard's fingerprint and pictures for a seed; with `BEFORE=<port>`, compared with the code as it was, served on that port. |

## Where things are

| Path | What it is |
| --- | --- |
| `src/main.js` | Puts the yard together and runs it. The timings and limits are at the top. |
| `src/layout.json` | Where everything stands (read through `src/layout.js`). |
| `src/ground.json` | How the ground looks and behaves (read through `src/ground.js`). |
| `src/assets.js` | Everything that can be placed on the map. |
| `src/seed.js` | Makes a yard repeatable (`?seed=`). |
| `src/sim.js` | How things arrive, fall, pile up and sink. |
| `src/weather-*.js` | The weathering every piece shares: rust, dirt, fading, mould. |
| `src/props/` | The pieces. |
| `src/props/junk/` | Large junk, one file each ([how to add one](src/props/junk/README.md)). |
| `src/plants.js` | Where the grasses come up, grow, brown and go, from what each spot of ground remembers. |
| `src/props/plants/` | The plants: nine grasses, one file each ([how to add one](src/props/plants/README.md)). |
| `src/debris.js` | The small stuff: left by what happens in the yard, worn away in time. |
| `src/props/debris/` | Bottle caps, paper scraps, cigarette ends, one file each ([how to add one](src/props/debris/README.md)). |
| `src/props/structures/` | What stands on the lot, and the stand-ins for what has no model yet ([how to replace one](src/props/structures/README.md)). |
| `src/props/trash/` | Small trash, one file each ([how to add one](src/props/trash/README.md)). |
