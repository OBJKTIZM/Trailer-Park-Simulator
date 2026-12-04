# Checking a piece of small trash

The rules are in [README.md](README.md). This is how to check a piece against
them, and how to look at it.

Open `/library.html` on the dev server (`npm run dev`, port 5183; if it is
already running, use it rather than starting another). Every file in this folder
shows under Trash. A file that fails to load is named in red at the top right
instead of breaking the page. If your piece has the same name as one that
exists, the library calls it `<name> (new)`.

From the page's console:

```js
trash.check('aerosol can')   // or the file name: trash.check('aerosol-can')
trash.shoot('aerosol can', { run: 'my-run' })
trash.checkAll()             // every piece of trash, as a table
```

With no window (the dev server running), the same as `trash.shoot`, printing the check:

```bash
node scripts/check-trash.mjs aerosol-can --run my-run
node scripts/check-trash.mjs aerosol-can --check-only
```

Pitfalls found while building earlier batches, worth reading before you start, are
listed under Known failures in
`research_notes/Asset Database/trash-batch-specs-2026-12-03.md`.

## trash.check

Builds the piece from 20 seeds and returns JSON:

```js
{ name, file, pass, failed: ['ground', …], gates: { loads: { pass, detail }, … }, measured: { … } }
```

| Gate | Passes when |
| --- | --- |
| `loads` | The file imports and 20 copies build without throwing |
| `contract` | Each copy returns `{ obj, groundY, lie }`; `groundY` is positive; `lie` is `flat`, `side` or `any`; the returned `obj` is not moved, turned or scaled (the scene overwrites those); `meta` has a size, a lie and `ready` |
| `geometry` | Meshes only (no lines, points, sprites or lights), each with vertices, normals and no NaN |
| `ground` | Lying as the scene lays it (`side` turns it a quarter about `z`), the lowest point is on the ground: no more than 5 mm (or 15% of `groundY`) above it, no more than 10 mm (or 60%) into it. For `any`, `groundY` lies between the nearest and farthest the piece reaches from its origin. The origin is near the middle |
| `size` | As it rests, within 15% of `meta.size`. Lying down, across and front to back are compared as a pair, since the scene turns it |
| `materials` | `MeshStandardMaterial`, opaque, not alpha-tested, not emissive, no `onBeforeCompile` |
| `clean` | Every material names its kind in `userData.weather`, and the file does not use `grimy`, `stains`, `weathered`, `weatheredMaterial` or `grimeTexture`. Wear drawn by hand is not caught: look for it on the sheet |
| `cost` | At most 3 meshes, 4 draws (one per material on each mesh), 1,500 triangles and 512 px textures (canvasTexture 256 at its default detail of 2), in the worst copy |
| `sharing` | Building the same copy twice shares its geometry and textures: no more than 400 triangles and one texture made afresh per copy |
| `variety` | 12 seeds give at least two different copies |

`detail` says what is wrong and, for the ground, what `groundY` should be.
`measured` has the size, triangles, meshes, texture size, how far off the ground
and the middle it is, and what is built per copy.

Whether only your one file changed is not checked here.

## trash.shoot

Runs the check, draws a contact sheet and saves both to
`shots/<run>/<file>.png` and `.check.json`. It returns the
paths. Open the PNG to look at it. The sheet has:

- clean, three-quarter and from above: the shape and the print, age 0
- clay with edge lines, from the front and from behind: the shape with no
  texture to hide behind
- as it arrives (age 0.4) and fully aged (age 1), under the shared weathering layer
- in the yard on sand, 3 m away, as it arrives, beside a drinks can and a paper ball
- six copies side by side, clean
- against the yardsticks, all as they arrive: the drinks can, the paper ball, and
  anything named in `{ with: ['sardine tin'] }`

Ask of it: can you tell what it is from 3 m? Is it the right size next to the
can? Does the clay alone say what it is, and that it was thrown away (crushed,
torn, bent)? Is the clean print clean, with no dirt, fading or shading drawn on?
Weathered, does each material wear as it should?
