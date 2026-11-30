# Open-source code for procedural rust and metal weathering (for a small Three.js r187 project)

Scope note: research done 2026-11-29. Repo metadata (license, last push, stars) was read straight from the GitHub API, and code excerpts were read from the repos themselves, not from search snippets. Shadertoy blocks scripted access (HTTP 403 / robots), so Shadertoy coverage is thin; see Gaps.

## 1. Which repos, shaders and engine examples implement procedural rust, edge wear, chipping, streaks or weathering, and what technique does each use?

### Takeaway
There is very little ready-made, permissively licensed "rust shader" code on GitHub. The useful material is either (a) one recent MIT three.js project that does almost exactly what this project needs (an onBeforeCompile weathering injection with derivative-based curvature, triplanar detail, chips, streaks, rust, dust and a bump from a procedural height), or (b) building blocks (curvature, AO, height-blend, slope-blur, scratches) in Material Maker (MIT), ArmorPaint (zlib), TextureLab (GPL-3) and Blender Cycles (Apache-2.0). The masks that work everywhere are the same few: curvature/edge, cavity/AO, up-facing (dust/water pooling), vertical-face (streaks), height above ground, and noise breakup. They are combined with threshold+smoothstep against a wear/age value, which gives the "growth" behaviour.

### Cited Findings

**snadeem07/abrams-turntable (three.js, MIT, pushed 2026-11-26, 0 stars, one 150 KB index.html)**: the closest match to this project's architecture.
- Description: "Fully procedural three.js Abrams tank viewer with a golden-hour desert, studio lighting and custom weathering shaders." MIT — [GitHub](https://github.com/snadeem07/abrams-turntable)
- Uses "One shader injection for every MeshStandardMaterial (onBeforeCompile)", the same hook this project uses — [index.html](https://github.com/snadeem07/abrams-turntable/blob/main/index.html)
- Detail maps are generated on canvas and packed in RGB: "R chips/scratches, G rain streaks, B grain/dents". About 160 chip clusters and 420 "vertical rain streaks fading downward" are drawn with 2D canvas and then blurred — [index.html](https://github.com/snadeem07/abrams-turntable/blob/main/index.html)
- Triplanar sampling of that detail map in object space with weights `pow(abs(n), 4)`, normalised, so the detail is not tied to UVs — [index.html](https://github.com/snadeem07/abrams-turntable/blob/main/index.html)
- **Edge mask without baking:** `curv = length(fwidth(vObjNrm)) / max(length(fwidth(vObjPos)), 1e-4)`, then `wEdge = smoothstep(12,50,curv) * mix(1.0, 0.35, smoothstep(70,150,curv))`. The second term is commented "tiny parts (bolts) chip less". This is a screen-space normal-change-per-distance curvature — [index.html](https://github.com/snadeem07/abrams-turntable/blob/main/index.html)
- Orientation masks: `wVert = 1 - smoothstep(0.35,0.75,|n.y|)` limits streaks to vertical faces, and `wUp = smoothstep(0.3,0.92,n.y)` puts dust on up-facing faces. A "low" mask (`1 - smoothstep(0.25,1.15,pos.y)`) adds dirt near the ground — [index.html](https://github.com/snadeem07/abrams-turntable/blob/main/index.html)
- **Age-driven growth by a moving threshold:** `field = wEdge*0.6 + noise*0.55; th = 1.12 - uWear*0.62;` the top-coat chip is `smoothstep(th, th+0.03, field)` and the deeper chip to bare steel is `smoothstep(th+0.12, th+0.15, field)`. Rust appears only when `uWear > 0.55`, with `smoothstep(th+0.08, th+0.2, field + noise*0.12)`, and is also seeded where streaks are strong. This gives nested primer, then steel, then rust layers that grow outward from edges as one uniform rises — [index.html](https://github.com/snadeem07/abrams-turntable/blob/main/index.html)
- Per-layer PBR: rust roughness 0.88, exposed steel roughness 0.42 with metalness 0.85, and metalness forced toward 0 under rust, dust, mud and soot — [index.html](https://github.com/snadeem07/abrams-turntable/blob/main/index.html)
- **Normal detail without a normal map:** it builds a scalar micro-height `wH` (grain and dents from the triplanar B channel, a negative "paint step at chips" for both chip layers, and lumpy mud). The normal is perturbed with `dFdx(wH)`/`dFdy(wH)` and surface-position derivatives, the same Mikkelsen surface-gradient method three.js's bumpmap chunk uses — [index.html](https://github.com/snadeem07/abrams-turntable/blob/main/index.html)
- Caveat: a brand-new, single-author, zero-star repo. It is very readable but not "maintained" in any real sense.

**Evan Wallace, "Screen Space Curvature Shader" (WebGL demo, code explicitly CC0)**
- The fragment shader header says `// License: CC0`. Curvature is computed from `dFdx(n)`/`dFdy(n)`: `curvature = (cross(n-dx, n+dx).y - cross(n-dy, n+dy).x) * 4.0 / length(vertex)`. This is signed, so convex and concave can be told apart — [madebyevan.com](https://madebyevan.com/shaders/curvature/)
- Its "Metal" variant uses `corrosion = clamp(-curvature*3, 0, 1)` (concave becomes corroded) and `shine = clamp(curvature*5, 0, 1)` (convex becomes polished bare metal), which is the classic rule of rust in crevices and wear on edges — [madebyevan.com](https://madebyevan.com/shaders/curvature/)
- Undated on the page. It uses the WebGL1 `GL_OES_standard_derivatives` extension, which suggests it is older (roughly pre-2018). The technique is still valid in WebGL2.

**Material Maker example "rusted_metal.ptex" (MIT)**
- The example graph is simple: 3 Perlin nodes (8 iterations each, persistence 0.7 / 0.8 / 0.9, scale 4), 5 Colorize nodes (gradient ramps), 2 Blend nodes, and a Material output with normal, depth, roughness, metallic and AO enabled — [rusted_metal.ptex](https://github.com/RodZill4/material-maker/blob/master/material_maker/examples/rusted_metal.ptex)
- The Material Maker website's shared library has a "Rust" category alongside "Grunge" — [materialmaker.org/materials](https://www.materialmaker.org/materials)

**TextureLab directional-scratches node (GPL-3)**: tileable scratch lines. Each band hashes at most one scratch with random start, length, offset, thickness and intensity, and integer-coefficient rotations keep the pattern tileable at 0/45/90/135 degrees — [directionalscratches.ts](https://github.com/njbrown/texturelab/blob/master/web/packages/runtime/src/core/libraries/v3/directionalscratches.ts)

**Shadertoy**
- "Realistic Anime Metal" by Nekodigi (Dec 2024) is described by the author as a "stylized yet realistic rusted material" and is raymarched — [Shadertoy 4fGBDc](https://www.shadertoy.com/view/4fGBDc). Its corrosion logic was not verified, because Shadertoy blocked fetching.

**Godot**
- "Pixel-art noise damage texture with edge bias" is a canvas_item shader made for metal textures that biases noise damage toward edges using a user-supplied edge distance map — [godotshaders.com](https://godotshaders.com/shader/pixel-art-noise-damage-texture-with-edge-bias/)
- "ORM material blending using vertex colors and noise with hard/soft transitions" covers vertex-colour-masked material blending with a noise-broken transition, which applies to "paint over metal" — [godotshaders.com](https://godotshaders.com/shader/orm-material-blending-using-vertex-colors-and-noise-with-hard-soft-transitions/)

**Unity**
- JesseYang1017/ProceduralWeathering is a URP HLSL shader with "procedural paint chipping, noise-based material blending, and geometry-aware edge wear". It has no license file and 0 stars, so read it but do not copy it — [GitHub](https://github.com/JesseYang1017/ProceduralWeathering)

**three.js forum**
- In "Visual Wear and tear texture mapping system design" (April 2024), manthrax suggests cross-fading to a noise-based rust or scuffed-paint material as wear increases. He also suggests using an alpha cutoff on noise at varying depths to fake chipped paint over metal, and using `onBeforeCompile` to keep the original textures. No code is posted — [discourse.threejs.org](https://discourse.threejs.org/t/visual-wear-and-tear-texture-mapping-system-design/63713)

**Blender techniques (node logic, not code)**
- AO node with "Inside" plus a Color Ramp gives edge wear, and flipping the ramp gives cavity dirt — [CG Cookie thread](https://cgcookie.com/community/10412-procedural-edge-wear-and-cavity-dirt)
- The AO node does not work on shader bevels, so a real bevel is needed for AO-based edge masks — [Blender bug T88292](https://developer.blender.org/T88292)
- One commenter says AO "can not produce edge shading" and that the Bevel shader is better for edges but "cannot separate convex from concave edges" — [BlenderArtists](https://blenderartists.org/t/ambient-occlusion-procedural/690856)
- "Procedural wear from A to Z" guide (Blender Insight) covers Pointiness, normal-based edge masks and random wear — [80.lv](https://80.lv/articles/blender-guide-procedural-wear-from-a-to-z); [Google Doc](https://docs.google.com/document/u/2/d/1fWaorEppgDpnP08XbTKipR7S0JdARZgoMI9ApmCmBa4/mobilebasic); [BlenderNation 2019](https://www.blendernation.com/2019/02/17/blender-2-8-edges-dust-and-rust/)
- Neil Blevins' worn-edges tricks (2016 thread) — [BlenderArtists](https://blenderartists.org/t/worn-edges-texturing-tricks-from-neil-blevins/661288)
- An 80.lv interview argues that pointiness, curvature, AO and proximity masks "all just shade the edge differently; none of them actually takes any material away". In other words, real chipping needs a height step, not just a colour change — [80.lv](https://80.lv/articles/3d-artist-on-creating-a-geometry-based-plugin-that-makes-realistic-worn-edges)

**Commercial reference for node logic (not open source, documentation only)**
- Substance Designer has dedicated "Rust Weathering" and "Dripping Rust" mesh-based generators. Its docs are a free description of which inputs (curvature, AO, position) such generators consume — [Rust Weathering](https://helpx.adobe.com/substance-3d-designer/substance-compositing-graphs/nodes-reference-for-substance-compositing-graphs/node-library/mesh-based-generators/weathering/rust-weathering.html); [Dripping Rust](https://helpx.adobe.com/substance-3d-designer/substance-compositing-graphs/nodes-reference-for-substance-compositing-graphs/node-library/mesh-based-generators/mask-generators/dripping-rust.html)
- Substance Painter's Metal Edge Wear uses the curvature map to define edges, and a very low curvature weight removes the edge wear and leaves only grunge — [Adobe](https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/effects/generators/metal-edge-wear)

**Research (no code found)**
- Chen et al., "Visual Simulation of Weathering by γ-ton Tracing" (SIGGRAPH 2005) traces "aging-inducing particles" through the scene like photons, then derives weathering from the recorded transport. No public implementation was found — [paper PDF](https://www.csee.umbc.edu/courses/graduate/CMSC691B/spring06/papers/p1127-chen.pdf); [Microsoft Research](https://www.microsoft.com/en-us/research/?p=151897)

### Inferences
- The Abrams repo shows the whole pipeline the project lacks (mesh-aware edges, orientation masks, ground proximity, age-driven thresholds, a procedural bump), inside the same MeshStandardMaterial + onBeforeCompile + canvas-texture setup. It is the best single file to read first.
- Screen-space curvature (`fwidth`/`dFdx` of normals) depends on resolution and distance, and on flat-shaded low-poly meshes it only fires on smoothing-group edges. The Abrams code divides by `fwidth(pos)` to make it distance-invariant, and Evan Wallace divides by depth. For hard-edged junk geometry, a per-vertex baked curvature (Blender pointiness, see Q3) is more stable.
- "Rust grows from edges and crevices, then spreads" can be expressed as one scalar field (edge + cavity + noise + streak) compared against an age-driven threshold. Nested thresholds then give the paint, primer, bare metal and rust order.

### Gaps
- No well-maintained, permissively licensed GitHub repo dedicated to a "rust shader" turned up. Repo searches for "procedural rust shader", "edge wear shader" and "paint chipping shader" returned nothing relevant.
- Shadertoy could not be searched or read (403, robots). Specific popular rust or corrosion shaders (for example by Shane or iq) could not be verified, so none are listed beyond 4fGBDc.
- No Babylon.js, PlayCanvas or Bevy example dedicated to rust or edge wear was found. Babylon's procedural texture library has no rust texture (not re-verified this session).
- No open implementation of flow- or drip-simulated rust streaks (Dorsey-style water flow) or of reaction-diffusion rust was found.

## 2. Which open-source procedural texture tools have rust or weathering nodes with readable node graphs or GLSL?

### Takeaway
Material Maker (MIT, Godot, very active) is the best study target. Its nodes are JSON (`.mmg`) with GLSL embedded, it has mesh-map bakers (curvature, cavity, pointiness, AO, thickness, bent normals), and it ships a rusted-metal example. ArmorPaint (zlib, very active) has readable C and shader bakers for curvature, AO and thickness. TextureLab (GPL-3, active) has the most directly portable WebGL GLSL nodes for this problem (slope blur, height blend, curvature-from-height, fast AO, scratches), but GPL-3 means ideas only. texgen.js (MIT) is old and generic.

### Cited Findings

**Material Maker — RodZill4/material-maker**
- MIT ("Unless otherwise specified, files in this repository are licensed under the MIT license"), 6.3k stars, pushed 2026-11-28 — [GitHub](https://github.com/RodZill4/material-maker)
- Relevant node files (JSON `.mmg` graphs or shader nodes) — [nodes dir](https://github.com/RodZill4/material-maker/tree/master/addons/material_maker/nodes):
  - `bevel.mmg`, `edge_detect*.mmg`, `smooth_curvature.mmg` / `smooth_curvature2.mmg` (curvature from a height map)
  - `occlusion.mmg`, `occlusion2.mmg`, `hbao.mmg` (height-map AO)
  - `slope_blur.mmg`, `slope_blur2.mmg` (blur along the height gradient, used for drips and eroded or worn edges)
  - `height_blend_levels.mmg`, `dirt.mmg`, `slope.mmg`, `mesh_curvature.mmg` (wraps `meshmap` maps 0 and 1 into curvature outputs)
- The Mesh Map node "bakes maps for the current custom mesh" and outputs "Position, Normal, Tangent, Minimum/Maximum Curvature, Cavity, Pointiness, Ambient Occulusion, Bent Normals, Thickness, Adjacency" — [node_miscellaneous_mesh_map.rst](https://github.com/RodZill4/material-maker/blob/master/material_maker/doc/node_miscellaneous_mesh_map.rst)
- AO baker: a GLSL fragment shader that rasterises in UV space (`gl_Position = uv*2-1`) and ray-traces against a BVH stored in a texture (`intersect_aabb`, Möller–Trumbore `intersects_triangle`, `intersects_bvh`) — [ao_fragment.tres](https://github.com/RodZill4/material-maker/blob/master/addons/material_maker/map_generator/ao_fragment.tres); [curvature_vertex.tres](https://github.com/RodZill4/material-maker/blob/master/addons/material_maker/map_generator/curvature_vertex.tres)
- The curvature generator is GDScript "ported from" Blender Cycles' pointiness code (blender_mesh.cpp) — [curvature_generator.gd](https://github.com/RodZill4/material-maker/blob/master/addons/material_maker/map_generator/curvature_generator.gd)
- Example rusted metal graph (3 Perlin, colorize ramps, blends) — [rusted_metal.ptex](https://github.com/RodZill4/material-maker/blob/master/material_maker/examples/rusted_metal.ptex)
- Shared materials website with "Rust" and "Grunge" categories. The license of website-shared materials was not confirmed — [materialmaker.org](https://www.materialmaker.org/materials)

**ArmorPaint / ArmorLab — armory3d/armortools**
- zlib/libpng license (`license.md`; GitHub reports NOASSERTION because it does not auto-detect it), 5.5k stars, pushed 2026-11-27 — [GitHub](https://github.com/armory3d/armortools); [license.md](https://github.com/armory3d/armortools/blob/main/license.md)
- Bakers in the source tree:
  - `paint/sources/render/make_curvature.c`: CPU curvature bake using a spatial hash grid of cells, with per-cell normal bins for 6 dominant axis directions and a weighted position sum that "tells convex from concave" — [make_curvature.c](https://github.com/armory3d/armortools/blob/main/paint/sources/render/make_curvature.c)
  - `paint/sources/render/make_bake.c`: a shader-side curvature bake, `float3 dx = ddx(n); float3 dy = ddy(n); curvature = max(dot(dx,dx), dot(dy,dy)); curvature = clamp(pow(curvature, (1/radius)*0.25) * strength*2 + offset/10, 0, 1)`, with an optional per-axis mask `curvature *= dot(n, axis)` — [make_bake.c](https://github.com/armory3d/armortools/blob/main/paint/sources/render/make_bake.c)
  - Ray-traced AO, bent-normal and thickness bakes in `base/shaders/raytrace/raytrace_bake_ao.shader`, `raytrace_bake_bent.shader` and `raytrace_bake_thick.shader`; a `depth_to_ao_pass.shader`; and a `curvature_bake_node.c` material node — [repo tree](https://github.com/armory3d/armortools/tree/main/base/shaders/raytrace)
- No rust or weathering smart material was found in the file tree (grep for rust, wear, dirt and grunge returned nothing) — [repo tree](https://github.com/armory3d/armortools)

**TextureLab — njbrown/texturelab**
- GPL-3 (LICENSE: "GNU General Public License"), 817 stars, pushed 2026-10-28. It is a "GPU-Accelerated Procedural Texture Generator", and its nodes are TypeScript classes with embedded GLSL — [GitHub](https://github.com/njbrown/texturelab); [LICENSE](https://github.com/njbrown/texturelab/blob/master/LICENSE)
- Nodes relevant to weathering (v2/v3 libraries): `slopeblur`, `heightblend`, `curvature`, `ambientocclusion`, `fastao`, `edgedetect`, `distancetransform`, `directionalscratches`, `fbmdomainwarp`, `warp`, `directionalwarp`, `normalmapv3`, `bevelv2`, `highpass`, `floodfill*`, `roughgrain`, `spread`, `maskedblur`, `voronoifractal` — [libraries dir](https://github.com/njbrown/texturelab/tree/master/web/packages/runtime/src/core/libraries)
- Slope blur GLSL: computes the slope from 3 taps of a "slope" input and iteratively advects the UV along it, accumulating colour, with UVs deliberately not reset so "the blur should follow the path of the previous slope". That is drip or erosion smearing in a few lines — [slopeblur.ts](https://github.com/njbrown/texturelab/blob/master/web/packages/runtime/src/core/libraries/v2/slopeblur.ts)
- Height blend GLSL: `coverage = clamp(wearMask*blend*2,0,1); cutoff = max(hA*(1-coverage), hB*coverage); bFactor = smoothstep(cutoff-ew, cutoff+ew, hB*coverage)`. A mask (for example edge or age) drives a height-aware transition between two layers — [heightblend.ts](https://github.com/njbrown/texturelab/blob/master/web/packages/runtime/src/core/libraries/v3/heightblend.ts)
- Curvature from a height map uses a Laplacian with sharp, medium and smooth radius weights (8, 3, 1.5) and a "mix" mode — [curvature.ts](https://github.com/njbrown/texturelab/blob/master/web/packages/runtime/src/core/libraries/v3/curvature.ts)
- Fast AO from a height map uses golden-angle disc sampling with interleaved gradient noise and a 4x4 resolve — [fastao.ts](https://github.com/njbrown/texturelab/blob/master/web/packages/runtime/src/core/libraries/v3/fastao.ts)

**texgen.js — mrdoob/texgen.js**
- MIT, 1.9k stars, last push 2021-01-23 (the project dates from roughly 2012–2013). It is a generic JS canvas texture generator with no weathering-specific operators, so it is not much use here — [GitHub](https://github.com/mrdoob/texgen.js)

**Materialize — BoundingBoxSoftware/Materialize**
- GPL-3.0, last push 2024-06-24. It converts images to materials (height, normal, AO, edge maps from a photo). It is for photo-sourced rust, not procedural rust — [GitHub](https://github.com/BoundingBoxSoftware/Materialize)

**LYGIA shader library — patriciogonzalezvivo/lygia**
- Licensed under "The Prosperity Public License 3.0.0", which "allows you to use and share this software for noncommercial purposes for free and to try this software for commercial purposes for thirty days" (a separate patron license is needed for commercial use). It has good GLSL noise, but it is not MIT-compatible for a commercial game — [LICENSE.md](https://github.com/patriciogonzalezvivo/lygia/blob/main/LICENSE.md)

### Inferences
- The most valuable things to port into a canvas/GLSL pipeline at 512 px or less are four: (1) slope blur, for streaks that follow a height or gravity field instead of straight UV lines; (2) height blend, for paint-over-rust transitions that respect pits and bumps; (3) curvature or AO from height, for cavity masks inside a texture; (4) mesh-map style bakes (pointiness, AO) for mesh awareness. Material Maker (MIT) and ArmorPaint (zlib) versions can be ported. TextureLab's versions are GPL-3, so reimplement from the algorithm description only.
- Material Maker's `.mmg` files are JSON, so their GLSL can be read with a small script, as was done here for the rusted_metal example.

### Gaps
- The internals of Material Maker's `slope_blur.mmg` and `height_blend_levels.mmg` were not extracted (their JSON layout differs from simple shader nodes). They need a manual read.
- No Material Maker library material named "rust" was opened to inspect its graph. The website listing shows the category but not its license.
- Blender's bundled "Rust" asset or node groups (Blender 4.x Essentials asset library) were not checked.

## 3. Is there JS/WebGL code that bakes curvature, AO or edge-wear masks at runtime in the browser?

### Takeaway
Yes, and several options are MIT or public domain. Per-vertex AO: geo-ambient-occlusion (Unlicense, 2019) or a three-mesh-bvh raycast loop. Lightmap and AO textures: react-three-lightmap (MIT), the PlayCanvas lightmapper (MIT), and the Blockbench AO plugin (uses three-mesh-bvh). Curvature: compute Blender-style pointiness per vertex in JS (Cycles source is Apache-2.0, about 100 lines), or compute it per pixel with derivatives (Evan Wallace CC0, the Abrams MIT code, ArmorPaint's ddx(n) bake). Rasterising in UV space, the way Material Maker and ArmorPaint bake, turns any of these into a texture.

### Cited Findings
- **Blender Cycles pointiness** (`attr_create_pointiness` in `intern/cycles/blender/mesh.cpp`, SPDX "Apache-2.0"). The steps are: (1) merge duplicated vertices by position; (2) accumulate and normalise vertex normals across duplicates; (3) for each vertex, average the normalised edge vectors to its neighbours, take `angle = acos(dot(normal, edge_avg))` and store `angle / PI`; (4) "Blur vertices to approximate 2 ring neighborhood" — [mesh.cpp](https://github.com/blender/blender/blob/main/intern/cycles/blender/mesh.cpp)
- Material Maker's GDScript port of the same algorithm — [curvature_generator.gd](https://github.com/RodZill4/material-maker/blob/master/addons/material_maker/map_generator/curvature_generator.gd)
- **wwwtyro/geo-ambient-occlusion**: "Generates a per-vertex ambient occlusion array for arbitrary meshes". Unlicense, last push 2019-02-01 (older, but simple) — [GitHub](https://github.com/wwwtyro/geo-ambient-occlusion). A three.js forum reply recommends it for baking AO into vertex colours, and another suggests raycasting from each vertex and storing the hit ratio as the vertex colour — [discourse.threejs.org](https://discourse.threejs.org/t/how-would-i-begin-to-bake-lighting-ao-into-vertex-color-data/48689)
- **gkjohnson/three-mesh-bvh**: MIT, pushed 2026-11-28, 3.6k stars. It makes the per-vertex hemisphere raycasts fast and has `distancecast` and `sdfGeneration` examples, where an SDF can give a "distance to other geometry" mask for contact grime — [GitHub](https://github.com/gkjohnson/three-mesh-bvh); [sdfGeneration example](https://github.com/gkjohnson/three-mesh-bvh/blob/master/example/sdfGeneration.js)
- **Blockbench "Mr Salmon's Baked Ambient Occlusion" plugin**: bakes AO to textures in the browser and credits "ThreeJS Bounding Volume Heiarachies by Garrett Johnson" for "Massive performance gains". The repo has no detected license, so check the plugin folder before copying — [README](https://cdn.jsdelivr.net/gh/JannisX11/blockbench-plugins@master/plugins/baked_ambient_occlusion/README.md); [src/index.ts](https://cdn.jsdelivr.net/gh/JannisX11/blockbench-plugins@master/plugins/baked_ambient_occlusion/src/index.ts); [repo](https://github.com/JannisX11/blockbench-plugins)
- **pmndrs/react-three-lightmap**: "In-browser lightmap/AO baker for react-three-fiber and ThreeJS", MIT, pushed 2026-10-11 — [GitHub](https://github.com/pmndrs/react-three-lightmap). Its predecessor, unframework/threejs-lightmap-baker, has no license and was last pushed 2021 — [GitHub](https://github.com/unframework/threejs-lightmap-baker)
- **"Quick AO Lightmapper" for the three.js Editor**: a Chrome extension using "GPU-accelerated WebGL2 ray tracing". It is a tool, not a library — [discourse.threejs.org](https://discourse.threejs.org/t/quick-ao-lightmapper-is-now-available-for-three-js-editor/92030.md)
- **PlayCanvas engine lightmapper**: MIT. It has a runtime lightmapper with an ambient bake pass (`src/framework/lightmapper/bake-light-ambient.js`, `lightmapper.js`, `lightmap-filters.js`) — [GitHub](https://github.com/playcanvas/engine/tree/main/src/framework/lightmapper)
- **gkjohnson/three-gpu-pathtracer**: MIT, active, built on three-mesh-bvh. No dedicated AO-bake example file was found in its tree this session — [GitHub](https://github.com/gkjohnson/three-gpu-pathtracer)
- **Derivative curvature in the shader** (no bake): Evan Wallace, CC0 — [madebyevan.com](https://madebyevan.com/shaders/curvature/); Abrams `fwidth(n)/fwidth(p)` code, MIT — [index.html](https://github.com/snadeem07/abrams-turntable/blob/main/index.html); ArmorPaint `ddx(n)`/`ddy(n)` bake, zlib — [make_bake.c](https://github.com/armory3d/armortools/blob/main/paint/sources/render/make_bake.c)
- **UV-space baking pattern:** the vertex shader outputs `gl_Position = vec4(uv*2.0-1.0, 0, 1)` and passes position and normal through, so a fragment shader can write any mesh-derived mask into a texture — [Material Maker curvature_vertex.tres](https://github.com/RodZill4/material-maker/blob/master/addons/material_maker/map_generator/curvature_vertex.tres)

### Inferences
- For a junkyard of mostly low-poly props, the cheapest route is to compute pointiness (port of the Apache-2.0 Cycles code) and a per-vertex AO (geo-ambient-occlusion or a three-mesh-bvh raycast loop) once at startup, and store them as vertex attributes the onBeforeCompile shader reads. "Height above ground" and "up-facing" need no bake at all. Low-poly meshes need enough vertices for per-vertex masks to have resolution; otherwise bake to a UV texture using the UV-raster pattern.
- Derivative curvature is free per pixel but flickers or aliases with distance and does nothing across flat-shaded faces. A hybrid (vertex pointiness for broad edges, `fwidth` for fine bevels) is reasonable.

### Gaps
- None of the browser bakers were run or benchmarked here, so startup cost at the scale of a junkyard scene is unknown.
- I could not confirm whether three-gpu-pathtracer still ships an AO material or example.

## 4. How do these sources generate normal or height detail for rust (scale, pits, blisters, chip steps)?

### Takeaway
In every open example, rust and wear normals come from a scalar height that is composited alongside the masks, then turned into a normal. In a shader this uses screen-space derivatives (Mikkelsen surface gradient, as in three.js `bumpMap` and the Abrams code). In texture tools it uses a height-to-normal node (Material Maker's Material depth/normal, TextureLab `normalmapv3`). Chip steps are a negative height offset per chip layer, and rust height is high-octave noise. Blisters and pits had no specific open implementation.

### Cited Findings
- three.js's own `bumpmap_pars_fragment` implements "Bump Mapping Unparametrized Surfaces on the GPU by Morten S. Mikkelsen" (`dHdxy_fwd()` forward-differences the height along `dFdx`/`dFdy` of the UV, and `perturbNormalArb()` uses `dFdx`/`dFdy` of surface position). Setting `material.bumpMap` to a canvas height texture therefore already gives rust relief, with no normal map needed — [three.js bumpmap_pars_fragment.glsl.js](https://github.com/mrdoob/three.js/blob/dev/src/renderers/shaders/ShaderChunk/bumpmap_pars_fragment.glsl.js); [Mikkelsen paper](https://mmikk.github.io/papers3d/mm_sfgrad_bump.pdf)
- Abrams: `wH = (grain - 0.5)*0.00045 + (dents - 0.5)*0.0003 ... - chipTop*0.0002 - chipSteel*0.0001 + mud*(...)*0.0015`. The "paint step at chips" is a small negative height under each chip layer, and the normal is perturbed with `dFdx(wH)`/`dFdy(wH)` and `dFdx(-vViewPosition)` — [index.html](https://github.com/snadeem07/abrams-turntable/blob/main/index.html)
- Material Maker rusted metal: high-octave Perlin (8 iterations, persistence 0.7–0.9, so very rough fbm) feeds colour ramps and the Material node with depth and normal enabled. Height and colour share one noise source — [rusted_metal.ptex](https://github.com/RodZill4/material-maker/blob/master/material_maker/examples/rusted_metal.ptex)
- The TextureLab height blend uses both layers' heights to place the transition, so rust shows first in low spots and paint survives on high spots — [heightblend.ts](https://github.com/njbrown/texturelab/blob/master/web/packages/runtime/src/core/libraries/v3/heightblend.ts)
- Slope blur (TextureLab GPL-3, Material Maker MIT) smears a layer along the gradient of a height or slope map. This gives streaks and drips that bend around relief instead of running straight down in UV space — [slopeblur.ts](https://github.com/njbrown/texturelab/blob/master/web/packages/runtime/src/core/libraries/v2/slopeblur.ts); [Material Maker slope_blur.mmg](https://github.com/RodZill4/material-maker/blob/master/addons/material_maker/nodes/slope_blur.mmg)
- Curvature or AO computed from the generated height map (TextureLab Laplacian curvature, fast AO; Material Maker `smooth_curvature`, `occlusion`, `hbao`) gives cavity masks inside the texture, for example rust collecting in its own pits — [curvature.ts](https://github.com/njbrown/texturelab/blob/master/web/packages/runtime/src/core/libraries/v3/curvature.ts); [fastao.ts](https://github.com/njbrown/texturelab/blob/master/web/packages/runtime/src/core/libraries/v3/fastao.ts); [Material Maker nodes](https://github.com/RodZill4/material-maker/tree/master/addons/material_maker/nodes)
- The 80.lv interview argues that mask-only approaches do not "take any material away", which supports adding an explicit height step at chip boundaries — [80.lv](https://80.lv/articles/3d-artist-on-creating-a-geometry-based-plugin-that-makes-realistic-worn-edges)

### Inferences
- For this project, the cheapest upgrade is to draw a height channel into the existing canvas generator (rust fbm height, chip step, scratch grooves) and set it as `bumpMap`, or compute it in the injected shader as Abrams does. Then derive a cavity mask from that height (Laplacian, a few taps) to bias where rust colour and roughness collect.
- Real-world scale cues (fine granular scale versus large flakes) would come from layering two or three noise frequencies with separate thresholds. That is an inference: no source above models flake or scale shapes explicitly.

### Gaps
- No open-source code was found that models blisters (paint bubbling over rust), flaking scale, or pitting as distinct height features. Material Maker and TextureLab cellular/voronoi nodes (`voronoifractal`, `cellv3`, `solidcellv3`) are plausible primitives, but no source shows them used this way.
- Physically based corrosion growth (diffusion or reaction-diffusion of oxide fronts) has no open graphics implementation that I could find. The corrosion-simulation repos on GitHub are materials-science codes (for example Charlene717/Mg_Pitting_Corrosion_Simulation, MIT) and were not evaluated for graphics use — [GitHub](https://github.com/Charlene717/Mg_Pitting_Corrosion_Simulation)

## 5. What license does each source have, and is porting into an MIT-style project OK?

### Takeaway
You can port, with attribution, from: MIT (Material Maker, three.js, three-mesh-bvh, three-gpu-pathtracer, react-three-lightmap, PlayCanvas, texgen.js, Abrams), zlib (ArmorPaint), Apache-2.0 (Blender Cycles pointiness, Babylon.js; keep the notice), CC0 (Evan Wallace curvature) and Unlicense (geo-ambient-occlusion). Read only and reimplement from the idea: GPL-3 (TextureLab, Materialize). Avoid copying: Prosperity-licensed code (LYGIA), default Shadertoy code (CC BY-NC-SA 3.0 unless stated), and repos with no license (JesseYang ProceduralWeathering, Blockbench plugins repo, threejs-lightmap-baker).

### Cited Findings
| Source | License | Activity | Port into MIT project? |
|---|---|---|---|
| snadeem07/abrams-turntable | MIT | pushed 2026-11-26 | Yes, keep the copyright notice — [GitHub](https://github.com/snadeem07/abrams-turntable) |
| RodZill4/material-maker | MIT ("unless otherwise specified") | pushed 2026-11-28 | Yes — [GitHub](https://github.com/RodZill4/material-maker) |
| armory3d/armortools (ArmorPaint) | zlib/libpng | pushed 2026-11-27 | Yes; altered versions must be marked as altered — [license.md](https://github.com/armory3d/armortools/blob/main/license.md) |
| Blender Cycles `intern/cycles/blender/mesh.cpp` | Apache-2.0 (SPDX header) | active | Yes, with Apache notice and attribution — [mesh.cpp](https://github.com/blender/blender/blob/main/intern/cycles/blender/mesh.cpp) |
| Evan Wallace curvature shader | CC0 (stated in shader header) | undated, WebGL1-era | Yes — [madebyevan.com](https://madebyevan.com/shaders/curvature/) |
| wwwtyro/geo-ambient-occlusion | Unlicense | last push 2019-02 | Yes — [GitHub](https://github.com/wwwtyro/geo-ambient-occlusion) |
| gkjohnson/three-mesh-bvh | MIT | pushed 2026-11-28 | Yes — [GitHub](https://github.com/gkjohnson/three-mesh-bvh) |
| gkjohnson/three-gpu-pathtracer | MIT | pushed 2026-11-29 | Yes — [GitHub](https://github.com/gkjohnson/three-gpu-pathtracer) |
| pmndrs/react-three-lightmap | MIT | pushed 2026-10-11 | Yes — [GitHub](https://github.com/pmndrs/react-three-lightmap) |
| playcanvas/engine lightmapper | MIT | active | Yes — [GitHub](https://github.com/playcanvas/engine) |
| mrdoob/three.js bump chunk | MIT | active | Yes — [file](https://github.com/mrdoob/three.js/blob/dev/src/renderers/shaders/ShaderChunk/bumpmap_pars_fragment.glsl.js) |
| mrdoob/texgen.js | MIT | last push 2021-01 (older project) | Yes, but little weathering value — [GitHub](https://github.com/mrdoob/texgen.js) |
| BabylonJS/Babylon.js | Apache-2.0 | pushed 2026-11-27 | Yes, with notice — [GitHub](https://github.com/BabylonJS/Babylon.js) |
| njbrown/texturelab | GPL-3 | pushed 2026-10-28 | No copying into MIT; ideas only — [LICENSE](https://github.com/njbrown/texturelab/blob/master/LICENSE) |
| BoundingBoxSoftware/Materialize | GPL-3.0 | last push 2024-06 | No copying; ideas only — [GitHub](https://github.com/BoundingBoxSoftware/Materialize) |
| patriciogonzalezvivo/lygia | Prosperity Public License 3.0.0 (noncommercial; 30-day commercial trial) | pushed 2026-10-24 | No, unless noncommercial or with a commercial license — [LICENSE.md](https://github.com/patriciogonzalezvivo/lygia/blob/main/LICENSE.md) |
| Shadertoy shaders (default) | CC BY-NC-SA 3.0 unless the author states otherwise | — | No, unless the individual shader states a permissive license — [Godot port note](https://godotshaders.com/shader/protean-clouds/); [Godot seascape discussion](https://godotshaders.com/shader/seascape-shader/) |
| godotshaders.com shaders | per-shader (site shows license on each page) | — | Check each page — [godotshaders.com](https://godotshaders.com/shader/pixel-art-noise-damage-texture-with-edge-bias/) |
| JesseYang1017/ProceduralWeathering | none | pushed 2026-10 | No (all rights reserved by default) — [GitHub](https://github.com/JesseYang1017/ProceduralWeathering) |
| unframework/threejs-lightmap-baker | none | last push 2021 | No — [GitHub](https://github.com/unframework/threejs-lightmap-baker) |
| JannisX11/blockbench-plugins (AO plugin) | none detected at repo level | active | Check the plugin's own folder before copying — [GitHub](https://github.com/JannisX11/blockbench-plugins) |

- Material Maker's curvature generator says it is a port of Blender Cycles code. That Cycles file is Apache-2.0, not GPL, so the lineage does not taint the MIT license — [curvature_generator.gd](https://github.com/RodZill4/material-maker/blob/master/addons/material_maker/map_generator/curvature_generator.gd); [mesh.cpp](https://github.com/blender/blender/blob/main/intern/cycles/blender/mesh.cpp)
- The Shadertoy default license comes from secondary sources (Godot porters quoting it). Shadertoy's own terms page returned 403 — [godotshaders.com](https://godotshaders.com/shader/protean-clouds/)

### Inferences
- Algorithms and techniques (screen-space curvature, height blend, slope blur, threshold growth, pointiness) are not copyrightable as ideas. Reimplementing them from a description is generally fine even when the reference code is GPL. Copying GPL code verbatim into an MIT project is not. This is general licensing practice, not legal advice.
- Apache-2.0 and zlib ports should keep the original copyright line in a comment, and Apache-2.0 also asks for a note of modifications.

### Gaps
- Shadertoy's current terms wording could not be read directly (403).
- The licenses of materials shared on the Material Maker website, and of the specific Blockbench AO plugin folder, were not confirmed.
