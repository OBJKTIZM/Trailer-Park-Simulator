# Structures

What stands on the lot: the house, the shed, the tree. Until one has a real model it
is a **stand-in**, a plain block of the right size (`stand-ins.js`). Stand-ins are
placed and sized on the map (`/map.html`) and can be looked at in the library, but
the yard leaves them out.

## Replacing a stand-in

Add one file here, `src/props/structures/<name>.js`:

```js
import * as THREE from 'three';

export const meta = {
  name: 'house',           // the stand-in's name, to take over from it
  ready: false,            // true once it is finished: the yard then shows it
  size: [7.32, 2.74, 10.36], // metres: across (x), up (y, to the eaves for a house), front to back (z)
};

export default function makeHouse() {
  const obj = new THREE.Group();
  // ... build it, origin on the ground in the middle, front toward +z ...
  return { obj, groundY: 0 };
}
```

Once it is `ready`, it appears everywhere its stand-in was placed, in the same spot
and facing the same way. A real model is never stretched: the size the stand-in was
given on the map is what it was meant to be, and the map says so if the two differ.

A name with no stand-in is simply a new thing that can be placed.

## Built so far

Models only for now: what they do comes with their systems (DIRECTIONS.md). Each
returns its moving parts and points in `parts`, set up in working order; the file's
own comments give the angles. Specs and lessons:
`research_notes/Asset Database/batch-4-specs-2026-12-04.md`.

| Thing | File | Parts |
| --- | --- | --- |
| dumpster | `dumpster.js` | `lids` (two, on their pins), `mouth` (a Box3), `floor`; exports `LID_ANGLES` |
| power box | `power-box.js` | `door`, `handle` (ON/OFF), `disc` (the meter), `lid` (the outlet), `spark`, `feed`; exports `DOOR`, `HANDLE`, `LID` |
| propane tank | `propane-tank.js` | `hood`, `needle` (fill level), `wheel` (the service valve), `leak`, `vent`, `lineEnd`; exports `NEEDLE_EMPTY`, `NEEDLE_FULL` |
| street sign | `street-sign.js` | `blades` (turn on the post), `stop` |

The dumpster's open lid rests on the sand behind it, so its depth is 2.47 m: leave room
behind it.
