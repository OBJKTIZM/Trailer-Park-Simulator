# Industry practice for rust and metal weathering (Substance, Houdini, engines, PBR values)

Scope note: this covers how professional texturing tools and real-time engines build rust and edge wear, translated into rules a code-generated (canvas ≤512 px + GLSL, Three.js r187) pipeline could copy. Source access was partial. Several Adobe helpx pages (Substance Designer "Rust Weathering", Sampler "Rust") returned HTTP 403 and the SideFX Labs Edge Damage help page returned 404, so those parameter lists are gaps (see each section).

## 1. Substance 3D Painter/Designer: generators, smart masks, layer order

### Takeaway
Substance's wear generators are not noise generators. They are **mask compositors over baked mesh maps**: curvature (convex edges vs concave cavities, at several scales), ambient occlusion, world-space normal (up/down/side direction), position gradient (height on the object), and thickness, each with balance/contrast, then broken up by a grunge texture, often triplanar-projected. Rust is treated as a **dielectric** layer (metallic = 0) sitting over raw metal (metallic = 1), and paint is a dielectric over metal that wear removes.

### Cited Findings
- **Metal Edge Wear generator inputs**: World Space Normal, Position, Custom Grunge, Curvature ("defines the edges"), Ambient Occlusion, Micro Normal, Micro Height. — [Adobe: Metal Edge Wear (Painter)](https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/effects/generators/metal-edge-wear)
- **Metal Edge Wear parameters**: Seed; Invert; *Wear Level* (total amount of wear); *Wear Contrast*; *Use Triplanar* plus *Triplanar Blending Contrast*; *Grunge Amount*; *Grunge Scale*; *Use Custom Grunge*; *Edges Smoothness*; *Ambient Occlusion Masking* ("occluded areas receive less weathering"); *Curvature Weight* (a very low value removes all edge wear and leaves only grunge). — [Adobe: Metal Edge Wear (Painter)](https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/effects/generators/metal-edge-wear)
- **Micro Details section** (shared by generators): Curvature Type = *Standard* (sharp, lacks broad detail), *Sobel* (Sobel filter on the normal map, slightly blurrier), *Smooth* (blurred at several mip-like levels, smoother curves that lose detail); Curvature Intensity; Height Details Intensity; AO Radius; AO Depth. — [Adobe: Metal Edge Wear (Painter)](https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/effects/generators/metal-edge-wear)
- The Substance Designer version of Metal Edge Wear "generates a black and white mask based on baked maps and user settings"; inputs Curvature, World Space Normal, Position; Wear Level and Wear Contrast range 0.0–1.0. — [Adobe: Metal Edge Wear (Designer node)](https://helpx.adobe.com/substance-3d-designer/substance-compositing-graphs/nodes-reference-for-substance-compositing-graphs/node-library/mesh-based-generators/mask-generators/metal-edge-wear.html) (seen in a search snippet; direct fetch of helpx pages was blocked with 403)
- Users report edge wear fails unless curvature is baked "from mesh". This shows the generator depends on real geometric curvature, not just a normal-map curvature. — [Adobe community thread](https://community.adobe.com/questions-59/generator-filter-metal-edge-wear-doesn-t-work-correctly-628059)
- **Mask Editor generator** (the general "smart mask" building block) layers seven sources, each with its own opacity and blend mode: Texture, Texture 2, AO, Curvature, World Space Normal, Position Gradient, Thickness. Then Global Invert/Blur/Balance/Contrast are applied. — [Adobe: Mask Editor](https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/effects/generators/mask-editor)
  - Curvature layer: *Mode* = Edges (convex) / Cavities (concave) / Dual / Unprocessed, plus per-scale sliders **Sharp, Fine, Soft, Medium, Large, Big, Huge**, Contrast, Brightness.
  - World Space Normal (directional): Right→Left, Top→Bottom, Front→Back, each with Invert and Blend mode, plus Blur, Balance, Contrast. This is how "top-facing surfaces collect dust/water" masks are made.
  - Position Gradient: per-axis gradients (e.g. bottom of object = more grime) with Balance/Contrast/Brightness.
  - Thickness: Blur, Contrast, Brightness (thin parts wear or rust through).
  - Texture layers: Scale, Contrast, Brightness, **Triplanar** and Triplanar Contrast. Grunge break-up is projected triplanar to avoid UV seams.
- **Designer has a dedicated "Rust Weathering" mesh-based generator node** (Node library → Mesh-based generators → Weathering). Its parameter page could not be fetched (403). — [Adobe: Rust Weathering node](https://helpx.adobe.com/substance-3d-designer/substance-compositing-graphs/nodes-reference-for-substance-compositing-graphs/node-library/mesh-based-generators/weathering/rust-weathering.html)
- Designer also has a "Paint Wear" mesh-based mask generator, and Painter has "MatFX Edge Damages" and "MatFX Detail Edge Wear" filters (found in search, not fetched). — [Paint Wear node](https://helpx.adobe.com/substance-3d-designer/substance-compositing-graphs/nodes-reference-for-substance-compositing-graphs/node-library/mesh-based-generators/mask-generators/paint-wear.html); [MatFX Edge Damages](https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/effects/filters/matfx-filters/matfx-edge-damages); [MatFX Detail Edge Wear](https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/effects/filters/matfx-filters/matfx-detail-edge-wear)
- Substance 3D Sampler has a "Wear and Finish" filter family: Rust, Oxidate, Paint, Scratch, Erode, Metal Finish. The pages returned 403, so their parameters are unknown. — [Sampler Rust](https://helpx.adobe.com/substance-3d-sampler/filters/wear-and-finish/rust.html); [Oxidate](https://helpx.adobe.com/substance-3d-sampler/filters/wear-and-finish/oxidate.html)
- Ubisoft material artist Loic Anquetil (24 procedural rust materials in Designer): rust is "incredibly rich in micro-detail". He studies structure before colour, and the core logic is the link between **breakup pattern, height and roughness**, with colour variation tied to surface detail. Patina, erosion and **water streaks** are built from custom noises, mostly single grayscale outputs blended together. Variants add peeling paint, blended corrosion stages, and dirt/accumulation. Within a narrow colour range he looks for small tone shifts and accents. — [80.lv: Desirable Patina](https://80.lv/articles/desirable-patina-how-to-make-realistic-rust-in-3d)

### Inferences
- **A practical layer stack** (common practice, not stated as a fixed order in any fetched official page): base metal (metallic 1) → primer (dielectric, often red-oxide/grey) → paint (dielectric) → edge wear (removes paint on convex curvature, revealing primer, then metal) → rust (dielectric, grows from exposed metal and cavities) → drips/streaks (vertical, gravity-aligned under rust sources) → dirt/dust (cavities via AO, top-facing via world normal). Every layer after the base is a mask × material.
- **Translating the Mask Editor to GLSL**: each source maps to a per-fragment scalar.
  - *curvature*: baked to a vertex attribute (see section 3), or estimated in-shader from `fwidth(normal)` / `length(dFdx(N))+length(dFdy(N))` as a cheap, resolution-dependent proxy.
  - *AO*: vertex AO, or the `aoMap` in Three.js.
  - *world-space normal*: `dot(normalW, vec3(0,1,0))`.
  - *position gradient*: object-space `y` normalised by the bounding box.
  - *thickness*: needs an offline bake (or approximate it with inverse AO computed from inside the mesh).

  Combine them with balance/contrast as `saturate((x - balance) * contrast + 0.5)` and blend them with grunge noise sampled triplanar in world or object space.
- The "Wear Level" control is an age/threshold slider: wear = `smoothstep(level - contrast, level + contrast, curvatureMask * w + grunge * (1 - w))`. This maps directly onto the existing 0..1 age uniform. As age rises, the threshold drops and wear grows from the highest-curvature edges outward, which is the behaviour the generators produce.
- Using grunge to *modulate a threshold on* curvature (rather than adding noise on top) is what stops the "uniform noise blobs" look. Noise only decides where along an edge the wear breaks through.

### Gaps
- Exact parameter lists for Designer's **Rust Weathering** node, Sampler **Rust/Oxidate** filters and the **Paint Wear** node. The pages were 403 to automated fetch.
- No official Adobe page fetched states a canonical smart-material layer order. The order above is an inference from common practice.
- Internal maths of the generators (how curvature, AO and grunge are combined) is not documented publicly.

## 2. Houdini (SideFX Labs) and Blender weathering tools

### Takeaway
Houdini's approach is to compute wear masks **on geometry as point/vertex attributes** (curvature, AO, edge-damage) and then export them as vertex colour or bake them to textures. This is the same data model a runtime system can use with Three.js vertex attributes. Detailed official parameter docs were not retrievable in this session.

### Cited Findings
- SideFX Labs ships an **Edge Damage** SOP, featured as "Day 26" in SideFX's March 2024 Labs challenge. The staff post links an example scene. — [SideFX forum: Day 26 Labs Edge Damage](https://www.sidefx.com/forum/topic/95170)
- Forum users describe it as fast for quick results but heavy to compute, and as useful for softening edges and for building masks for shading. These are user opinions, not official guidance. — [SideFX forum post](https://www.sidefx.com/forum/post/417873/)
- A Blender Geometry Nodes procedural-weathering guide stores edge wear, dirt and rust in **separate RGB vertex-colour channels**, which an engine material reads back. It builds rust as a **product of masks** (paint-damage mask × water-collection mask × rust pattern). — [StraySpark: Procedural weathering with Blender Geometry Nodes](https://www.strayspark.studio/blog/procedural-weathering-blender-geometry-nodes); [StraySpark: Procedural damage workflow](https://www.strayspark.studio/blog/procedural-damage-game-assets-complete-workflow) (blog by a tool vendor; treat as practitioner guidance)
- A community "Procedural wear from A to Z in Blender" document exists covering node-based wear (search result only, not fetched). — [Google Doc](https://docs.google.com/document/u/2/d/1fWaorEppgDpnP08XbTKipR7S0JdARZgoMI9ApmCmBa4/mobilebasic)

### Inferences
- **"Rust = paint damage × water collection × pattern"** is a good rule to copy. Rust needs (a) exposed metal (paint wear), (b) moisture (cavities, top-facing surfaces, bottoms where water pools), and (c) a breakup pattern. A product of the three, rather than a single noise, gives shape-aware rust.
- A Houdini-style mesh pass can be done at load time in JavaScript on the BufferGeometry, since meshes are procedural and small:
  - per-vertex curvature from the angle between neighbouring face normals (convex/concave sign from `dot(n_i, p_j - p_i)`);
  - per-vertex AO by casting a few dozen rays against the mesh's own triangles (or against a BVH, for example via three-mesh-bvh);
  - edge-damage noise sampled at vertex positions.

  Write the results into a `color` or custom attribute. This avoids texture baking entirely, but resolution is limited by vertex density.

### Gaps
- Official SideFX Labs Edge Damage help page (`sidefx.com/docs/houdini/nodes/sop/labs--edge_damage.html`) returned 404. The parameter list and any Labs "rust" or "weathering" tools are unverified.
- Specific Blender add-ons (commercial weathering add-ons) were not researched within the tool budget.

## 3. Real-time engine practice (layered materials, vertex colour, height blend, decals, runtime wear)

### Takeaway
Shipped real-time pipelines blend 2–4 tiling materials per surface with masks from **vertex colour, a packed mask texture, or baked AO/curvature stored per vertex**, use **height-based blending** for natural transitions, and expose wear as parameters. All of this is cheap enough for WebGL2 when the layer count stays small.

### Cited Findings
- **Unity HDRP Layered Lit**: up to **4 layers** (Main + Layers 1–3). A Layer Mask texture drives visibility per channel (A = main, R/G/B = layers 1–3). If no texture is set, "the Material uses the maximum value for every channel." — [Unity HDRP Layered Lit inspector reference](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.0/manual/layered-lit-material-inspector-reference.html)
- **Vertex Color Modes**: *None*, *Multiply* (vertex colour × mask channel, can only reduce a layer), and *AddSubstract* (vertex colour remapped to −1..1 and added, so below 0.5 weakens a layer and above 0.5 strengthens it). — [Unity HDRP Layered Lit](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.0/manual/layered-lit-material-inspector-reference.html)
- **Use Height Based Blend**: blends layers with a heightmap. *Height Transition* sets the transition size. *Main Layer Influence* lets the base layer's albedo, normal and height bleed into upper layers, limited by an Influence Mask. — [Unity HDRP Layered Lit](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.0/manual/layered-lit-material-inspector-reference.html)
- **Unreal Material Layers**: Material Layer assets hold one layer's logic and parameters. *Material Layer Blend* assets take a bottom and top layer through `BlendMaterialAttributes` with an Alpha mask. Layers are stacked and reordered in the Material Instance editor. Without a blend asset, the topmost layer overrides those below. Each layer in the stack can have its own blend asset. — [Epic: Using Material Layers](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-material-layers-in-unreal-engine)
- **Baked AO and curvature in vertex colour** drove dirt and weathering in Neon Giant's *The Ascent* (GDC talk "Building the World of The Ascent"). A UE5 breakdown inspired by the talk links the technique to Epic's **Talisman** demo, where it was used "to meet project size constraints". The material also used world position for a hue-shift gradient. — [ArtStation: Scout Ships breakdown](https://phi.artstation.com/projects/0lWWg5) (secondary source; the talk itself was not fetched; video referenced there: https://youtu.be/FodXp5BkENk?t=782)
- Epic's Talisman demo workflow stored AO, curvature and mask data on the mesh as vertex colours and blended materials from it. — [Epic forums: Talisman demo templates for UEFN](https://forums.unrealengine.com/t/new-talisman-demo-templates-now-available-for-uefn/1912280/7)
- A UV-less Nanite authoring breakdown packs **signed curvature → R, AO → G, fractal wear → B** into one composite mask. — [ArtStation: UV-less Material Authoring with Medium Density Nanite Meshes](https://alexstachelek.artstation.com/projects/dL8NmW)
- Practitioners note vertex-baked AO is more stable than SSAO for dirt masks, but changes across LODs. — [Unreal forum: dirt and grunge](https://forums.unrealengine.com/t/how-to-make-surface-dirty-and-grunge-properly/2715519)
- **Time-driven rust reveal in a pixel shader** was shown as early as GDC 2003 (Gary King / NVIDIA "Procedural Shading Effects", *Time Machine* demo). — [GDC 2003 demos notes (Northwestern mirror)](https://users.cs.northwestern.edu/~ago820/cs395/Slides/GDC2003_demos_NOTES.pdf)

### Inferences
- **Recommended WebGL2 recipe** (all runtime, no offline bake):
  1. At startup, compute a per-vertex `wearData` attribute (vec4: signed curvature, AO, top-facing factor, random per-object seed) in JavaScript, Talisman/Ascent-style.
  2. In the ageing shader, build masks.
     - `edge = saturate(curv * k)`
     - `cavity = saturate(-curv * k) + (1 - ao)`
     - `wet = cavity * a + saturate(N.y) * b + (1 - heightNorm) * c` (water pools on tops and runs down to bottoms)
  3. Sample one or two tiling noise/grunge textures **triplanar in object space**. That costs 3 samples per texture, or use the dominant-axis "biplanar" variant for 2.
  4. Height-lerp between layers: `h_rust = rustHeight + mask; h_paint = paintHeight + (1 - mask); w = saturate((h_rust - h_paint) / transition + 0.5)`. This is the HDRP Height Transition idea, and it gives crisp, pitted borders instead of soft blobs.
  5. Drive all thresholds from `uAge`: paint-wear threshold, rust spread, streak length.
- For normal detail without baking, perturb the normal with the gradient of the rust height via `dFdx`/`dFdy` (bump from height). Three.js `bumpMap` already does this from a texture. Rust should get raised and pitted height, and paint edges a small step down.
- **Drips and streaks**: in object space, take rust/edge-mask sources and stretch noise along −Y (sample noise with `uv = vec2(x * 8, y * 0.5)`), masked by side-facing normals (`1 - abs(N.y)`) and limited below source areas. Engines often use deferred decals for leaks. Three.js has no deferred decal buffer. Its `DecalGeometry` (projected mesh decal, in examples/jsm) is the closest equivalent: one extra draw call per decal, no baking. That is a known Three.js addon, not verified via fetch in this session.

### Gaps
- No primary GDC slide deck on rust/edge wear for a post-apocalyptic or survival game (e.g. Fallout, Metro, The Last of Us, Rust) was found within budget. *The Ascent* evidence is second-hand.
- Unreal's documentation did not discuss the runtime cost of material layers.
- **AI 3D asset-generation tools and how they handle wear were not researched** (tool budget exhausted).

## 4. Artist rules of thumb (where rust starts, how much, avoiding uniform noise)

### Takeaway
Across sources, rust is **conditional**. It appears where metal is exposed (worn paint edges, scratches), where water collects or lingers (cavities, crevices, top faces, bottoms, joints), and it **streaks downward** from those sources. The break-up should come from height/roughness micro-structure, not from colour noise alone.

### Cited Findings
- Rust needs exposed metal, water collection and a pattern; build it as a product of a paint-damage mask, a water-collection mask and a rust pattern. — [StraySpark: Blender procedural weathering](https://www.strayspark.studio/blog/procedural-weathering-blender-geometry-nodes)
- Occluded areas get *less* edge wear (Substance AO Masking). Wear sits on exposed convex edges, while dirt and moisture sit in occluded cavities. — [Adobe: Metal Edge Wear](https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/effects/generators/metal-edge-wear)
- Rust is rich in micro-detail. Height and roughness relationships, plus small tone shifts within a narrow hue range, matter more than broad colour variation. Water streaks and erosion come from directional, custom-built noises. — [80.lv: Desirable Patina](https://80.lv/articles/desirable-patina-how-to-make-realistic-rust-in-3d)
- Rust is a mix of iron oxides and hydroxides, "often interspersed with residual bare metal", with roughness ranging from smooth oxidised patches to coarse flaky deposits. — [Filament: Crafting physically-based materials](https://google.github.io/filament/notes/material_properties.html) (via search snippet)

### Inferences
- **Avoid the uniform-noise look by**:
  - (a) never letting noise alone decide coverage; use it only to break up a geometry-derived mask;
  - (b) using two or more noise scales (a large patch mask, plus a fine pitting mask that also drives height and roughness);
  - (c) stretching streak noise along gravity;
  - (d) varying hue slightly with rust "age" (fresh orange in the centre or wet areas, dark brown at old crust edges);
  - (e) leaving residual bare-metal flecks inside rust areas (metallic noise inside the rust mask).
- Give each object a random per-object seed and age offset so a yard full of props doesn't share the same rust pattern.

### Gaps
- No sourced numeric "how much rust" coverage percentages, or official colour palettes from artists, were found.

## 5. PBR values for rust, bare steel/iron, paint, galvanized zinc

### Takeaway
Rust is a **dielectric** (metalness 0), dark reddish brown (around sRGB 118, 68, 35 per physicallybased.info), and rough. Bare iron and steel are metals with sRGB base colour of about 185–215. Zinc (galvanized) is a brighter metal at about sRGB 232–239. Dielectric paints must stay within sRGB 30/50–240.

### Cited Findings
- **physicallybased.info** values (linear RGB; see the Inference for conversion):
  - Rust 0.181, 0.057, 0.017, IOR 1.5
  - Iron 0.530, 0.513, 0.494
  - Cast Iron 0.027, 0.026, 0.026
  - Stainless Steel 0.669, 0.639, 0.598
  - Zinc 0.808, 0.844, 0.865
  - Chromium 0.654, 0.685, 0.701
  - Car Paint 0.100, 0.100, 0.100, IOR 1.5
  - Concrete 0.51 grey, IOR 1.5

  The page lists no roughness or metalness values, and no "galvanized steel" or plain steel entry. — [physicallybased.info](https://physicallybased.info/)
- Filament lists iron at about sRGB **192, 189, 186**. Recommended ranges: **non-metal sRGB 10–240**, **metal sRGB 170–255**. — [Filament material properties](https://google.github.io/filament/notes/material_properties.html)
- Unreal lists iron BaseColor linear **(0.560, 0.570, 0.580)**. — [Epic: Physically Based Materials](https://dev.epicgames.com/documentation/en-us/unreal-engine/physically-based-materials-in-unreal-engine)
- **Adobe/Allegorithmic PBR Guide**:
  - Raw metal reflectance is 70–100%, i.e. **sRGB 180–255** in base colour.
  - Raw metal in the metallic map is **sRGB 235–255**.
  - Dielectric albedo should be no darker than **30 sRGB (tolerant) / 50 sRGB (strict)** and no brighter than **240 sRGB**.
  - Dielectric F0 is 0.02–0.05 linear (default 0.04).
  - **Oxidised or rusted metal is a dielectric and goes to 0 in the metallic map.**
  - In painted metal, the paint is black (0) in the metallic map and the exposed metal stays white.
  - Thin dielectric layers such as dirt may use **transitional grey** metallic values. When metallic drops below 235 sRGB, lower the base-colour reflectance toward dielectric values too.
  - Roughness has no fixed numeric ranges; it is artist-directed.

  — [Adobe: The PBR Guide, Part 2](https://www.adobe.com/learn/substance-3d-designer/web/the-pbr-guide-part-2)
- A procedural rusty-steel material in the xeokit SDK treats rust as a dielectric ("shouldn't read as a tinted Fresnel mirror") and raises roughness from metal roughness to rust roughness inside rust patches. — [xeokit: paintRustyMetal](https://xeokit.github.io/sdk/docs/api/functions/model.procgen.materials.paintRustyMetal.html)

### Inferences
- Converting physicallybased.info linear values to sRGB 8-bit (my calculation with the standard sRGB transfer function; the iron result matches Filament's 192/189/186, which confirms the site's values are linear):
  - Rust ≈ **(118, 68, 35)**
  - Iron ≈ **(192, 190, 187)**
  - Stainless ≈ **(214, 209, 203)**
  - Zinc ≈ **(232, 237, 239)**
- **Working table for the canvas generator** (roughness values are inferred, typical artist ranges, not from a fetched source):

  | Material | Base colour (sRGB) | Metalness | Roughness |
  |---|---|---|---|
  | Fresh rust | about (140–170, 70–90, 30–45), oranger | 0 | 0.6–0.8 |
  | Old crusty rust | about (70–118, 35–68, 20–35) | 0 | 0.8–1.0 |
  | Bare worn steel or iron | 185–200 grey | 1 | 0.3–0.5 |
  | Polished edge wear | 200–215 grey | 1 | 0.15–0.3 |
  | Galvanized zinc | about 225–240 with spangle variation; goes grey-white and dull as it weathers (zinc oxide/carbonate is a dielectric) | 1 when fresh, 0 when weathered | 0.3–0.5 fresh, 0.6–0.8 weathered |
  | Paint | in sRGB 50–240 | 0 | 0.3–0.6, rising with age |
  | Dirt and dust | | 0 | 0.8–1.0 |

  The galvanized-zinc weathering behaviour is general materials knowledge, not sourced here.
- Because MeshStandardMaterial uses a metalness map, keep metalness near binary (0 or 1). Use grey only in thin transition bands at rust and paint borders, following the PBR Guide's transitional-value rule.

### Gaps
- No sourced numeric roughness values for rust, steel, paint or zinc. physicallybased.info and the PBR Guide do not give them.
- No physicallybased.info entry for galvanized steel or a sourced albedo for primer (red-oxide or grey).
- The DONTNOD PBR chart was not fetched.
