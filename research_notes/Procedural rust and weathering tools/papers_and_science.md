# Weathering and corrosion: graphics papers and corrosion science as rules for a procedural rust system

Scope: (a) academic computer-graphics work on weathering/corrosion, with each core algorithm and how feasible it is in a Three.js game (real time vs cheap startup bake); (b) real corrosion science (where rust starts, how it spreads, how it looks, how metals differ, timescales) turned into design rules. Throughout, **[FACT]** marks physical or measured behaviour from a cited source, **[CONVENTION]** marks an artistic or graphics shortcut, and **[INFERENCE]** marks my own synthesis.

Research method note: about 25 tool calls. Several PDFs (the ISO 9223 table, most of the Mérillou 2001 body text) could not be fully extracted, so some values are marked as unverified. Nothing below is invented; unsourced items are in the Gaps sections.

---

## Q1. Graphics papers on weathering and corrosion: core algorithm, real-time feasibility, open code

### Takeaway
The literature falls into three families: (1) **physically or phenomenologically driven simulation** (Dorsey & Hanrahan 1996 patina layers; Mérillou et al. 2001 rust random walk with initiation rules; Chen et al. 2005 γ-ton particle tracing); (2) **data-driven time-varying appearance** (Gu et al. 2006 STAF; Wang et al. 2006 appearance manifolds); (3) **single-texture or single-image "age it forwards/backwards"** methods (Bellini et al. 2016; Iizuka et al. 2016), plus a small amount of recent neural work. For a browser game, the useful pattern combines the three: a startup bake of an **exposure / initiation map** (Mérillou rules, a simplified γ-ton pass), a **per-texel rate/offset that remaps one global age 0..1** (the STAF idea), and **layered compositing** in the shader (the Dorsey layer stack). None of the classic papers is known to ship public code; the Columbia STAF time-varying appearance database is publicly released.

### Cited Findings

**Survey**
- Mérillou, S. & Ghazanfarpour, D., "A survey of aging and weathering phenomena in computer graphics", *Computers & Graphics* 32(2):159–174, 2008, DOI [10.1016/j.cag.2008.01.003](https://doi.org/10.1016/j.cag.2008.01.003). It groups techniques by the physical process behind the ageing, because those processes affect texture, reflectance and geometry. Open-archive record: [HAL hal-00333283](https://hal.archives-ouvertes.fr/hal-00333283); bibtex at [researchr](https://researchr.org/publication/MerillouG08/bibtex).
- Stéphane Mérillou's doctoral/HDR-era thesis material from Limoges is at [cdn.unilim.fr thesis PDF (2007LIMO4022)](https://cdn.unilim.fr/files/theses-doctorat/2007LIMO4022.pdf). (Found in search, not read.)

**Dorsey & Hanrahan, "Modeling and Rendering of Metallic Patinas", SIGGRAPH 1996** — [Yale graphics page](https://graphics.cs.yale.edu/node/167)
- Algorithm: the surface is a **stack of layers**. Operators such as **coat, erode and polish** act on the stack, and **Kubelka-Munk theory** computes light reflection and transmission through the layers. Demonstrated on copper (green patina). A patina is defined as a film or crust made by removing material, adding material or chemically altering the surface — [Yale page](https://graphics.cs.yale.edu/node/167); secondary summary in [CESCG'97 write-up](https://old.cescg.org/CESCG97/spatzek/index4.html).
- Feasibility: **real time.** A two- or three-layer stack (metal, oxide, paint) with per-texel thicknesses baked at startup, composited in the fragment shader by a simplified Kubelka-Munk or alpha-over formula, is cheap. [INFERENCE]

**Dorsey, Pedersen & Hanrahan, "Flow and Changes in Appearance", SIGGRAPH 1996** (water-flow streaking/dirt deposition with particles)
- The Mérillou 2001 paper cites it as the model of "dirtiness brought by flow processes" — [Mérillou et al. 2001 PDF](https://graphicsinterface.org/wp-content/uploads/gi2001-20.pdf). Algorithm detail and DOI were **not verified** in this session (see Gaps).

**Mérillou, Dischler & Ghazanfarpour, "Corrosion: Simulating and Rendering", Graphics Interface 2001, pp. 167–174** — [PDF](https://graphicsinterface.org/wp-content/uploads/gi2001-20.pdf), [HAL record](https://hal.archives-ouvertes.fr/hal-01250536)
- From the abstract and introduction (extracted from the PDF): it models **destructive iron-type corrosion** (as opposed to protective copper patinas), including **real holes from material loss**. It accounts for **real-world time and different atmospheric-condition categories using experimental data**, so it can predict how corrosion evolves over time. The reaction is simulated with a **random-walk technique**. Rendering uses a **BRDF plus colour and bump texture models**, so corrosion changes colour, reflectance and geometry. It also proposes a **set of rules that predict the preferred starting locations of corrosion**. Section titles: "Physics of corrosion: qualitative models / quantification", "Starting points of corrosion", "Computing the corrosion-map" — [PDF](https://graphicsinterface.org/wp-content/uploads/gi2001-20.pdf).
- The intro separates corrosion into **"metallic patinas" (protective, mostly colour/reflectance change) and "rusty layers" (iron, destructive, matter loss, holes)** — [PDF](https://graphicsinterface.org/wp-content/uploads/gi2001-20.pdf).
- Feasibility: **cheap startup bake.** Seed points from rules, random-walk growth into a 2D corrosion map per texture (or per UV island), then shade. A 512² random-walk map takes milliseconds to tens of milliseconds in JS. [INFERENCE] The paper's specific rules could not be extracted (compressed PDF text), see Gaps.

**Chen, Xia, Wong, Tong, Bao, Guo & Shum, "Visual Simulation of Weathering by γ-ton Tracing", ACM TOG 24(3), SIGGRAPH 2005** — [Microsoft Research page](https://www.microsoft.com/en-us/research/?p=151897), [author PDF mirror (Georgia Tech)](https://faculty.cc.gatech.edu/~jarek/graphics/papers/15WeatheringChen.pdf), [UMBC course mirror p1127-chen.pdf](https://www.csee.umbc.edu/courses/graduate/CMSC691B/spring06/papers/p1127-chen.pdf), [SIGGRAPH history archive](https://history.siggraph.org/?p=113957), [Monash record](https://research.monash.edu/en/publications/visual-simulation-of-weathering-by-%CE%B3-ton-tracing/)
- Algorithm: **γ-tons are "ageing-inducing particles" emitted from sources and traced through the scene like photons** (photon mapping). Pass 1 builds a **γ-ton map** of transport and deposition; pass 2 generates the weathering from that map. It handles **texture changes and large-scale geometry changes**, iterates over time to produce consistent ageing sequences, and covers global transport effects like **"stain bleeding"** (material carried from one surface onto another). Explicitly a **visual, not physically accurate** simulation — [MSR page](https://www.microsoft.com/en-us/research/?p=151897). Patented by Microsoft: [US 7,557,807](https://patents.google.com/patent/US7557807).
- Feasibility: **startup bake**, in simplified form: drop N particles from a "sky" hemisphere, bounce or flow them along surfaces with a downward bias, and accumulate hits into a per-object texture. Cheaper stand-ins are sky visibility or AO plus a "downhill from the rust source" smear. [INFERENCE] The patent may matter for a commercial product (US patents run 20 years from filing, and this one was filed around 2005), so it is probably expired or close to it. Not verified; check before relying on it.

**Gu, Tu, Ramamoorthi, Belhumeur, Matusik & Nayar, "Time-varying Surface Appearance: Acquisition, Modeling, and Rendering", SIGGRAPH 2006 / ACM TOG** — [Columbia PDF](https://www.cs.columbia.edu/CAVE/publications/pdfs/Gu_TOG06.pdf), [UCSD PDF](https://cseweb.ucsd.edu/%7Eravir/tsvbrdf.pdf), [MIT PDF](https://cdfg.csail.mit.edu/pdf/journal/2006-gu-time-varying-surface-appearance-acquisition-modeling-and.pdf)
- Main contribution: **Space-Time Appearance Factorization (STAF)**, with a released **database of 26 measured time-varying samples covering phenomena including burning and corrosion** (rusting among them) — [STAF database page](https://www.cs.columbia.edu/CAVE/databases/staf/STAF_about.html), [about page](https://www.cs.columbia.edu/CAVE/databases/staf/about.php); a related TVBRDF database is at [Columbia TVBRDF](https://www.cs.columbia.edu/CAVE/databases/tvbrdf/about.php).
- The factorization, as I recall it from the paper: the time variation of every texel follows **one shared "temporal characteristic curve"**, and each texel has its own spatial **rate** and **offset** (when it starts and how fast it moves along the curve), plus static spatial textures. That is exactly "one global age 0..1, remapped per texel". I did not re-read the equations this session; verify in the PDF. [INFERENCE from memory of the paper]
- Feasibility: **real time.** Store per-texel `rate` and `offset` in one RG texture (baked from exposure/initiation rules), compute `localAge = clamp((globalAge - offset) * rate, 0, 1)`, and look up a 1D colour/roughness ramp. Open data: STAF database is downloadable from Columbia (license terms not checked). [INFERENCE]

**Wang, Tong, Lin, Pan, Bao, Guo & Shum, "Appearance Manifolds for Modeling Time-Variant Appearance of Materials", SIGGRAPH 2006** — [Microsoft Research page](https://www.microsoft.com/en-us/research/?p=152023), patent [US 7,933,442](https://patents.google.com/patent/US7933442)
- Algorithm: from a **single capture at one moment**, different regions of the sample are at different weathering stages. The method builds a low-dimensional **appearance manifold** of the observed appearances and orders them along a weathering-degree axis. A per-point **degree map** then lets the whole sample be moved forwards or backwards in time — [MSR page](https://www.microsoft.com/en-us/research/?p=152023), [patent](https://patents.google.com/patent/US7933442).
- Feasibility: offline analysis, real-time playback. The practical takeaway for a game is the idea itself: **one rusty photo already contains the whole timeline**. Sort its texels by "rustiness" to get a ramp, and use a degree map to choose where each texel sits on that ramp. [INFERENCE]

**Lu, Georghiades, Glaser, Wu, Rushmeier, Dorsey et al., "Context-aware textures" (ACM TOG, ~2007)** — [PDF (svbrdf.github.io)](https://svbrdf.github.io/publications/CAT/TOG_CAT.pdf); related Yale "aging materials" PDFs: [aging_materials.pdf](https://graphics.cs.yale.edu/sites/default/files/aging_materials.pdf), [p1-lu.pdf](https://graphics.cs.yale.edu/sites/default/files/p1-lu.pdf)
- Captured weathering is transferred onto new geometry according to **context**: for example, rust is more likely to form at surface points more exposed to the rust-causing agent (search-result summary of the paper). Feasibility: an exposure-map bake drives texture selection. Author list and year not fully verified.

**Xue, Wang, Tong, Dai, Guo, "Image-based Material Weathering" (Eurographics 2008)** — [Microsoft Research page](https://www.microsoft.com/en-us/research/?p=343022), [ResearchGate](https://www.researchgate.net/publication/227700409_Image-based_Material_Weathering)
- Extends the appearance-manifold idea to **a single ordinary photograph**. **Conflict:** one search snippet described this title as "a decay texture generator using a style-based GAN and neural ODEs". That description fits newer neural work (see below) better than a 2008 paper. Treat the snippet as unreliable. The authors and year above are from memory; only the title and MSR/RG pages were seen.

**Bellini, Kleiman & Cohen-Or, "Time-varying Weathering in Texture Space", SIGGRAPH 2016 (ACM TOG 35(4))** — [SIGGRAPH history archive](https://history.siggraph.org/?p=102864), [Lester Banks summary](https://lesterbanks.com/2016/05/weather-textures-automatically/)
- Algorithm: from **one input texture**, estimate how weathered each region is by measuring **how prevalent its patches are** (rare patches mean weathered regions, common patches mean intact ones). Then change how common the weathered patches are, which moves the texture **backwards or forwards in time**. It learns the material's reaction from the texture itself, not from physics. Extended to 3D scenes, multi-layer textures, weathering transfer and interactive weathering painting — [SIGGRAPH archive](https://history.siggraph.org/?p=102864). A 2025 paper notes it needs no annotations but **handles only one weathering type** — [arXiv 2511.01513](https://arxiv.org/pdf/2511.01513).
- Feasibility: offline (patch analysis plus synthesis). The "rare patch = weathered" heuristic could prepare authored rust photos into age-ramp textures as a tooling step. [INFERENCE]

**Iizuka, Endo, Kanamori & Mitani, "Single Image Weathering via Exemplar Propagation", Computer Graphics Forum 35(2) (Eurographics 2016), pp. 501–509, DOI [10.1111/cgf.12850](https://doi.org/10.1111/cgf.12850)** — [EG digital library](https://diglib.eg.org/handle/10.1111/cgf12850), [project page](https://iizuka.cs.tsukuba.ac.jp/projects/weathering/weathering_eng.html), [PDF](https://iizuka.cs.tsukuba.ac.jp/projects/weathering/data/weathering.pdf)
- Algorithm: a graph-cut optimization picks the **most weathered region as a "weathering exemplar"** and samples patches from it. **Weathering degree is estimated with radial basis functions**, and weathering is modelled as **propagation of detailed features from highly weathered regions outward** — [EG DL](https://diglib.eg.org/handle/10.1111/cgf12850).
- Feasibility: offline. The concept (rust grows outward from existing foci) matches the corrosion science in Q2. [INFERENCE]

**Other rust-specific and recent work found**
- Tanabe et al., "A Generation Method of Rust Aging Texture Considering Rust Spreading", IWAIT 2015 (Nishita lab) — [PDF](http://nishitalab.org/user/UEI/publication/Tanabe_IWAIT2015.pdf). A rust-specific texture-generation method that models spreading. Algorithm not read in detail.
- N. Mérillou et al., atmospheric-pollution weathering (2010), which cites Mérillou 2001 as prior corrosion work — [PDF (LIRIS, E. Galin)](https://perso.liris.cnrs.fr/egalin/Articles/2010-atmospheric-weathering.pdf).
- "Neural Differential Appearance Equations" (2024), learned time-varying appearance with neural ODEs — [arXiv 2410.07128](https://arxiv.org/pdf/2410.07128). This is the best candidate for the "neural ODE" description mixed up above.
- "Example-Based Feature Painting on Textures" (2025), which reviews Bellini/Iizuka-style weathering and extends it to example-based painting of features — [arXiv 2511.01513](https://arxiv.org/pdf/2511.01513).
- "Compositional Neural Textures" (2024), which cites Bellini 2016 in its weathering-related applications — [arXiv 2404.12509](https://arxiv.org/pdf/2404.12509).
- "Weathering Effects on Concrete Objects Based on 3D Scanned Examples and Geometric Features", *Sensors* 23(21):8979, 2023 — [MDPI](https://mdpi.com/1424-8220/23/21/8979). Concrete, not metal, but it uses the same idea of driving weathering from geometric features.
- An open-source example of game/real-time-oriented weathering: a GitHub PR adding "low-relief edge wear, texture-driven breakup, coating substrates, scan-fitted rust and moss" to a PBR project — [wrong-nebula/hypbr PR #5](https://github.com/wrong-nebula/hypbr/pull/5). Not a paper; quality unknown.

### Inferences
- **Recommended composite for this project (startup bake + real-time shader):**
  1. *Bake an exposure/initiation map per object* (Mérillou-style rules and a simplified γ-ton pass): edges/convexity (thin paint), concavities and upward-facing traps (standing water), the ground-contact band (wicking from sand), fastener and weld locations, scratches. The Q2 science grounds each rule.
  2. *Grow corrosion from seeds* with a random walk or distance field (Mérillou 2001; Iizuka-style outward propagation) into a per-texel `offset` (when that texel starts rusting) and `rate` (how fast) — the STAF idea.
  3. *In the shader:* `localAge = saturate((age - offset) * rate)`. Drive a **layer stack** (bare metal, oxide colour ramp, flaking scale, holes) à la Dorsey 1996. Use alpha-cutout for perforation (Mérillou's holes) once `localAge` passes about 0.9.
  4. *Run-off staining* (Chen's "stain bleeding"): a cheap downward smear of the oxide colour onto surfaces below the rust source, baked once.
- The data-driven papers (Gu, Wang, Bellini, Iizuka) are **mainly useful as tooling**: turn one rusty reference photo into an ordered age ramp or a degree map offline, then ship small ramps.
- **Open code:** I found **no official public code** for Dorsey 1996, Mérillou 2001, Chen 2005, Wang 2006, Bellini 2016 or Iizuka 2016 (not exhaustively checked). The **STAF/TVBRDF datasets are public**. Two Microsoft patents exist (γ-ton tracing US7557807; appearance manifolds US7933442).

### Gaps
- DOIs not verified this session: Dorsey & Hanrahan 1996, Dorsey/Pedersen/Hanrahan 1996, Chen 2005, Gu 2006, Wang 2006, Bellini 2016. All are SIGGRAPH/TOG papers in the ACM DL (dl.acm.org) and can be searched by title. I deliberately did not list DOIs I could not confirm.
- **Bosch, Pueyo, Mérillou, Ghazanfarpour flow-based stain work** (around 2004): not found in searches; citation and algorithm unverified.
- Paquette et al. (peeling paint, cracks) and other paint-specific ageing papers were not searched.
- Mérillou 2001's actual **initiation rules** and random-walk parameters could not be extracted (compressed PDF text). Read pages 3–5 of the [PDF](https://graphicsinterface.org/wp-content/uploads/gi2001-20.pdf) by hand.
- Whether any of these methods has open source code on GitHub was not exhaustively checked.
- Recent (2023–2026) **diffusion-model texture ageing/rust** papers: searches did not find a clear, citable rust-specific one.

---

## Q2. Corrosion science as design rules: conditions, where rust starts, how it spreads

### Takeaway
Steel rusts where it is **wet for long, salty or polluted, and unprotected**. In practice that means coating defects and **thin-paint edges**, **crevices and water traps**, **sheltered, unwashed undersides** (salt and dust collect and rain doesn't rinse them), **dissimilar-metal contacts** (the less noble metal corrodes, worst when its area is small), and ground contact. Under paint, corrosion creeps outward from defects as **filiform threads or blisters**. Severity scales with ISO 9223 atmospheric corrosivity: a dry inland desert is C1–C2, where steel loses at most about 25 µm in the first year, versus 80–200+ µm on a salt-spray coast.

### Cited Findings

**Conditions and rate (ISO 9223 corrosivity categories)**
- ISO 9223 classifies atmospheres into **corrosivity categories by the first-year corrosion rate of standard metal specimens** — [ISO 9223:2012 (ISO page)](https://www.iso.org/standard/53499.html); [ANSI preview](https://webstore.ansi.org/preview-pages/ISO/preview_ISO+9223-2012.pdf); a [NZ building code copy](https://codehub.building.govt.nz/assets/_generated_pdfs/iso-92232012-7236.pdf); [Eskom appendix copy](https://www.eskom.co.za/wp-content/uploads/2024/04/Appendix_5.8.E_SO_9223_2012en.pdf). ISO 9224 gives long-term and steady-state guiding rates — [ISO 9224 preview](https://webstore.ansi.org/preview-pages/ISO/preview_ISO+9224-2012.pdf).
- Confirmed from a secondary table citing EN ISO 9223: **C1 (very low): carbon steel ≤1.3 µm/yr, zinc ≤0.1 µm/yr; CX (extreme): steel >200–700 µm/yr, zinc >8.4–25 µm/yr** — [MDPI *Materials* 14:5219, Table 1 (PMC8467660)](https://pmc.ncbi.nlm.nih.gov/articles/PMC8467660/table/materials-14-05219-t001).
- Intermediate rows, **from memory of ISO 9223:2012, not verified this session**. Carbon steel first-year loss: C2 1.3–25, C3 25–50, C4 50–80, C5 80–200 µm. Zinc: C2 0.1–0.7, C3 0.7–2.1, C4 2.1–4.2, C5 4.2–8.4 µm. Treat as approximate until checked against the standard (links above).
- **Sheltered areas are especially aggressive** (underside of sloping roofs, downpipes under eaves, a building's rain shadow) **because rain does not wash salt away** — [ASSDA, preventing coastal corrosion / tea staining](https://www.assda.asn.au/blog/141-preventing-coastal-corrosion-tea-staining). (Stated for stainless; the deposit-and-no-rinse mechanism is general.)
- Weathering steel guidance: **not suitable where the steel stays constantly wet or humid and can't dry**, and **salt prevents the protective patina and sharply accelerates corrosion** — [AISC Modern Steel Construction, SteelWise Feb 2009](https://www.aisc.org/globalassets/modern-steel/steelwise/022009_steelwise_web.pdf).

**Where corrosion initiates on coated steel**
- **Filiform corrosion always starts at coating defects** such as scratches, and at weak points such as burrs ("beards"), **cut edges and holes**. It is anodic undermining that runs under the paint film — [Cristoforetti et al. review, Progress in Organic Coatings 2024 (Univ. Trento repository)](https://iris.unitn.it/retrieve/2c3795ee-8e42-46ac-a3df-ff1c8a8dafc1/1-s2.0-S0300944024002613-main%20POC%20Cristoforetti%20REV%20com.pdf); a related paper describes **corrosion-driven delamination with filaments starting from cut-edge defects** — [Swansea Univ. (cronfa69055)](https://cronfa.swan.ac.uk/Record/cronfa69055/Download/69055__33821__bd6cf2b1e4b745fdae58c326b1b15421.pdf).
- Reported **filiform growth rates on coated steel: about 0.2–0.9 mm per day** (search summary attributed to one of the reviews above; verify the exact source before quoting).
- **Edges fail first because the coating pulls back from sharp edges during cure (surface tension) and ends up thin.** The fixes are rounding or chamfering edges and applying a stripe coat — [Corrosionpedia: edge failure](https://www.corrosionpedia.com/definition/2101/edge-failure). One military spec requires about **70% average edge retention** of film thickness (MIL-PRF-23236C, as cited by Corrosionpedia), so edges get **thinner film than flats even on good coatings** — [Corrosionpedia](https://corrosionpedia.com/definition/edge-failure).
- **Fasteners and sharp skin edges are common filiform initiation points** (aircraft context) — [Corrosionpedia](https://www.corrosionpedia.com/?p=82651).
- **Filiform corrosion is less likely on galvanized steel**, and multi-coat systems resist it better than single coats — [Corrosionpedia](https://www.corrosionpedia.com/?p=82651).

**Crevices and pitting (stainless, aluminium)**
- **Chlorides (halides) are the main trigger for pitting and crevice attack on stainless steel** — [Outokumpu, corrosion resistance](https://www.outokumpu.com/en/expertise/stainless-basics/corrosion-resistance). **The critical crevice temperature is always lower than the critical pitting temperature**, so crevices are attacked first — [Atlas Steels Tech Note 2](https://atlassteels.com.au/wp-content/uploads/2021/07/Atlas-Tech-Note-No-2-Pitting-Crevice-Corrosion-of-Stainless-Steels-17-06-21.pdf).

**Galvanic (dissimilar-metal) corrosion**
- **The less noble metal becomes the anode and dissolves faster.** A large cathode intensifies the attack, which concentrates on the small anode — [Fraunhofer IFAM](https://www.ifam.fraunhofer.de/en/magazine/avoiding-galvanic-corrosion.html).
- **Area rule:** a large cathode with a small anode is unfavourable. Classic example: **steel rivets in copper plate corrode severely; copper rivets in steel plate cause negligible galvanic corrosion** — [NPTEL lecture (IIT)](https://archive.nptel.ac.in/content/storage2/courses/113108051/module1/lecture4.pdf).
- For aluminium alloys in 3.5% NaCl, **galvanic current was proportional to the cathode area and independent of the anode area**, and the damage ranking of partner metals was **silver > copper > 4130 steel** — [ASTM STP41395](https://store.astm.org/stp41395s.html). Steel–aluminium galvanic corrosion in salt water is **cathode-dominant** — [Honda R&D Technical Review 22-2](https://global.honda/en/technical-review/PDF/022-2/22-2_193e.pdf). The UK NPL guide on bimetallic corrosion — [NPL Corrosion Guide No 5](https://www.npl.co.uk/getattachment/29dda13f-3434-4de4-9ac5-a03d4b3911aa/Corrosion-Guide-No-5.pdf?lang=en-US); galvanic/anodic index — [Wikipedia: galvanic corrosion](https://www.wikipedia.org/wiki/Anodic_index).
- Mitigation: use metals close together in the galvanic series, avoid unfavourable area ratios, insulate contacts — [NPTEL](https://archive.nptel.ac.in/content/storage2/courses/113108051/module1/lecture4.pdf); coatings such as paint, rubber or anodizing also help — [Misumi](https://uk.misumi-ec.com/en/techblog/technical-guide/contact-corrosion-chemical-affinity-impact).

**Graphics framing of the same science**
- Mérillou 2001 explicitly drives its model with **real-world time and atmospheric-category experimental data**, and gives rules for **preferred starting locations** — [GI 2001 PDF](https://graphicsinterface.org/wp-content/uploads/gi2001-20.pdf).

### Inferences
Design rules (each maps to a mask channel or seed source):
1. **Exposure × wetness × salt = rate.** One global "climate" scalar, mapped roughly onto ISO categories: the sandy, dry yard is about C2, so ageing is **slow and patchy**, not a uniform orange coat. Use `rate` to scale how much of the ramp a texel covers by a given age. [INFERENCE from ISO 9223]
2. **Seed sources, in priority order:** scratches/chips → sharp edges and corners (thin paint, about 70% film) → holes, fasteners, welds and cut edges → crevices and overlaps → **water traps** (upward-facing concavities, the bottoms of containers, the inside lips of drums) → the **ground-contact band** (sand holds moisture against the bottom edge; INFERENCE, not directly sourced) → **sheltered undersides** (unwashed salt and dust deposits). [INFERENCE from Corrosionpedia, Cristoforetti, ASSDA]
3. **Spread under paint as threads and blisters, not as a disc:** grow from seeds with an anisotropic random walk (filiform) or a noisy distance field, and lift or bubble the paint (normal bump plus a lighter halo) slightly ahead of the visible rust front. [INFERENCE]
4. **Run-off:** below any rust source, smear an orange-brown stain downward onto whatever is underneath (paint, concrete, sand, other junk). This matches the stain-bleeding idea of Chen et al. 2005. [CONVENTION grounded in observed behaviour; no corrosion-science source fetched for run-off staining specifically, see Gaps]
5. **Galvanic pairs:** where steel touches copper/brass or stainless, the steel side rusts faster near the contact, and worst when the steel part is small (a steel bolt in a copper sheet). Where aluminium touches steel or copper, the aluminium corrodes (white). [INFERENCE from NPTEL/Fraunhofer/ASTM]
6. **Pitting vs uniform:** stainless and aluminium show **local pits and stains** (pitting/crevice) rather than a uniform layer; plain mild steel tends toward general surface rust, then scale. [INFERENCE; pitting fact from Outokumpu/Atlas]

### Gaps
- No fetched source specifically quantifies **"time of wetness"** (ISO 9223 defines it as hours with RH > 80% and T > 0 °C, from memory, not verified here) or the effect of **sand/soil contact and wicking**.
- No dedicated corrosion-science source was fetched on **drip/run-off staining onto concrete or other surfaces**. The rule above is a convention backed only by the graphics literature.
- **Blistering mechanism** (osmotic, cathodic delamination) was only touched indirectly via the delamination paper.

---

## Q3. Appearance by stage and by oxide (colour)

### Takeaway
Rust colour is set mainly by which iron oxide dominates. **Hematite reads red to reddish-brown, goethite yellow-brown, lepidocrocite orange, magnetite brown-black, ferrihydrite brownish-orange.** Measured hematite spans roughly Munsell 7.5R 3/3 to 2.5YR 4/11, a wide range from dark maroon to bright red-orange. Finer crystals look redder. Colour alone is an unreliable way to tell the oxides apart, so a procedural ramp blending yellow-orange (young, wet), red-brown (aged, dry) and black (dense inner scale) is defensible.

### Cited Findings
- Munsell-based descriptions: **hematite "moderate reddish brown", goethite "strong yellowish brown", lepidocrocite "moderate orange", ferrihydrite "brownish orange"** — [Wolkersdorfer-hosted paper, "Color identification of iron oxides and hydroxysulfates: use and limitation"](https://literature.wolkersdorfer.info/literature/Color%20Identification%20of%20Iron%20Oxides%20and%20Hydroxysulfates%20Use%20and%20Limitation.pdf). The same paper reports that **predicting oxide type from Munsell colour largely failed**, and cites Schwertmann & Lentz (1966): Munsell coordinates for 90 synthetic and 174 natural Fe-oxide samples.
- Measured **hematite colour range about 7.5R 3/3 to 2.5YR 4/11** (diffuse reflectance converted to Munsell) — [Mineralogical Magazine 43:327–347, "Diffuse reflectance spectra and optical properties of some iron and titanium oxides and oxyhydroxides" (RRUFF)](https://rruff.geo.arizona.edu/doclib/MinMag/Volume_43/43-327-347.htm).
- **Goethite vs hematite colour depends on a reflectance band edge near 565–605 nm**: yellowest minerals around 565 nm, reddest around 605 nm (search-result summary of [Clays & Clay Minerals, hematite visible spectrum vs colour](https://www.cambridge.org/core/journals/clays-and-clay-minerals/article/visible-diffuse-reflectance-spectrum-in-relation-to-the-color-and-crystal-properties-of-hematite/A3612620C82A7BBE41D2F429A5316398); also [Springer CCMN 51(3)](https://link.springer.com/article/10.1346/CCMN.2003.0510307)).
- Crystal size matters: **higher Munsell value (lighter) with larger crystallites; redness increases as crystallites shrink** (Al-substituted oxides study) — [Purdue dissertation AAI8423380](https://docs.lib.purdue.edu/dissertations/AAI8423380).
- Pigment-industry summary: **haematite Fe₂O₃ red; magnetite Fe₃O₄ brown to black; goethite FeOOH yellow; lepidocrocite yellow** — [NSW Resources, iron oxide pigments](https://www.resources.nsw.gov.au/sites/default/files/2022-11/ironoxide.pdf); [South Australia, iron oxide pigments](https://www.energymining.sa.gov.au/industry/minerals-and-mining/mineral-commodities/iron-oxide-pigments).
- **Conflict:** lepidocrocite is "moderate orange" in the Munsell table (Wolkersdorfer) and "yellow" in the pigment summary (NSW). Treat it as **yellow-orange**.
- Copper patina mineralogy: **brochantite (basic copper sulfate) dominates at SO₂-polluted sites, atacamite (copper chloride) at an unpolluted marine site** — [Corrosionpedia via search](https://www.corrosionpedia.com/?p=82165); [Copper in architecture (Wikipedia)](https://EN.wikipedia.com/wiki/Copper_in_architecture).

### Inferences
- **Suggested ramp for mild steel (artistic, anchored to the oxide colours above):**
  - 0.00–0.05 bare/painted metal;
  - 0.05–0.20 **flash/early rust**: thin, translucent yellow-orange (lepidocrocite/goethite-like) blush along seeds; still low roughness change;
  - 0.20–0.50 **surface rust**: opaque orange to red-brown, roughness rises toward ~0.9, metallic → 0;
  - 0.50–0.80 **scale**: darker red-brown to maroon (hematite 7.5R 3/3 end), with **near-black patches** (magnetite-like dense inner layer) where flakes have lifted, plus laminar flaking as bump/height noise;
  - 0.80–1.00 **perforation**: alpha-cutout holes with ragged, darker rims.
  This stage breakdown is **[CONVENTION]**. The oxide hue anchors are **[FACT]**, but the mapping of specific oxides to specific stages is only loosely supported. Fresh, wet rust is commonly lepidocrocite-rich and older dry rust goethite/hematite-rich, but I did not fetch a source stating that order (see Gaps).
- Use a **wide hue and value spread**, not one "rust orange": the hematite range alone runs from about 7.5R 3/3 (dark maroon) to about 2.5YR 4/11 (saturated red-orange). [INFERENCE]

### Gaps
- No source fetched for the **stage taxonomy** (flash rust → surface rust → scale/laminar flaking → perforation) as a formal sequence. The SSPC/AMPP surface-preparation "rust grades" (ISO 8501-1 grades A–D) would be the authoritative reference but were not fetched.
- No published **sRGB/hex values** were found. Converting the Munsell values above to sRGB (for example with the Munsell renotation data) is a straightforward next step that was not done here.
- The order of oxides in time (lepidocrocite → goethite → hematite/magnetite layering) is not sourced in these notes.

---

## Q4. How different metals weather, and rough timescales (dry/sandy vs humid)

### Takeaway
Only iron and steel make **red/orange** rust. Zinc (galvanized) goes **dull grey, then white** (white rust/wet-storage stain when kept damp), and shows red only after the zinc is used up. Aluminium goes **dull grey-white with white powdery pits**, never red. Copper, brass and bronze go **brown to black, then green over 5–30 years**, or **may never turn green in dry climates**. Stainless shows **brown "tea staining" and pits** near salt, mostly cosmetic. Weathering steel forms a **dense brown patina in about 2–8 years** if it can dry between wettings, but behaves like plain steel when kept wet or salty. In a **dry, sandy inland yard (about C1–C2)** everything ages slowly. In humid or coastal settings, rates are many times higher.

### Cited Findings

**Galvanized steel (zinc)**
- **Wet storage stain: a bulky white or grey deposit** from accelerated zinc corrosion when newly galvanized parts are **stacked close together in damp, poorly ventilated conditions**. Trapped moisture changes how the normal zinc patina develops and **rapidly produces white powdery zinc corrosion product** — [American Galvanizers Association (AGA), wet storage stain](https://galvanizeit.org/knowledgebase/article/wet-storage-stain); [AGA guide PDF](https://galvanizeit.org/uploads/publications/Wet_Storage_Stain_On_Galvanized_Steel.pdf).
- **White rust can develop over weeks or even overnight** in the right conditions — [Galvanizers Association of Australia](https://gaa.com.au/wet-storage-stain-white-rust/).
- Light stain **converts to normal zinc patina by reaction with CO₂ in air**. Medium and heavy stain must be removed, or the patina can't form and coating life suffers — [AGA](https://galvanizeit.org/knowledgebase/article/wet-storage-stain); AGA distinguishes "wet storage stain" from "white rust" — [AGA: wet storage stain vs white rust](https://galvanizeit.org/knowledgebase/article/wet-storage-stain-vs.-white-rust).
- Zinc's first-year loss is roughly **1/10 to 1/30 of carbon steel's** across ISO categories (C1 zinc ≤0.1 vs steel ≤1.3 µm; CX zinc 8.4–25 vs steel 200–700 µm) — [PMC8467660 Table 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC8467660/table/materials-14-05219-t001).

**Weathering steel (Corten-type)**
- **Wet/dry cycling is essential** to form a dense, adherent rust layer. Patina quality depends on the cycle ratio and frequency, humidity and chlorides; it **usually stabilizes in about 2 to 6–8 years**, after which weathering steel corrodes **4–8× slower than plain carbon steel** (review summary) — [Atmospheric corrosion resistant steel bridges performance review (PMC12347768)](https://pmc.ncbi.nlm.nih.gov/articles/PMC12347768); see also [CSIC review "Weathering steels"](https://digital.csic.es/bitstream/10261/94988/1/Wheathering%20steels.pdf), [FHWA ch. 8](https://www.fhwa.dot.gov/publications/research/infrastructure/structures/09044/chap8.cfm).
- **Persistent chloride exposure prevents proper patina formation and gives corrosion rates similar to carbon steel**, limiting weathering steel in C4/C5 — [NRC Canada 2026 report](https://publications.gc.ca/collections/collection_2026/cnrc-nrc/NR24-146-2026-eng.pdf). Not for constantly wet sites — [AISC 2009](https://www.aisc.org/globalassets/modern-steel/steelwise/022009_steelwise_web.pdf).

**Copper / brass / bronze**
- Copper Development Association: green patina **forms in about 5–7 years in industrial and seacoast atmospheres**, and **may not reach a dominant stage for 10–14 years in rural atmospheres** (low SO₂) — [copper.org architectural considerations](https://live.copper.org/applications/architecture/arch_dhb/technical-discussion/fundamentals/arch_considerations.php); [copper.org finishes](https://copper.org/applications/architecture/finishes.php).
- NZ Metal Roofing reference: **marine about 5 yr, industrial about 10 yr, moderate about 18 yr; over 30 years in mild environments; "in some dry environments it may never turn colour"** — [metalroofing.org.nz, copper patina](https://www.metalroofing.org.nz/node/3860). US GSA preservation note on copper — [GSA](https://origin-www.gsa.gov/real-estate/historic-preservation/historic-preservation-policy-tools/preservation-tools-resources/technical-procedures/copper-characteristics-uses-and-problems).
- Dorsey & Hanrahan 1996 built their patina model on copper — [Yale](https://graphics.cs.yale.edu/node/167). Getty Conservation Institute's bronze references: [Bronze guidelines](https://www.getty.edu/publications/bronze-guidelines/vol-1/8/).

**Stainless steel**
- **Tea staining is brown surface discolouration, usually cosmetic, not affecting structural integrity or life.** It is most common **within about 5 km of surf** but can reach further inland with wind, pollution or heat. **Sheltered, unwashed areas are worst** — [ASSDA](https://www.assda.asn.au/blog/141-preventing-coastal-corrosion-tea-staining); [AECOM bulletin](https://aecom.com/wp-content/uploads/documents/hunt-quality/bulletins/Bulletins101026/Issue_68_051300_SS_Tea_Staining_081626.pdf).
- **Higher Cr/Mo/N grades resist it better** — [Thermo Fisher blog](https://www.thermofisher.com/blog/metals/?p=2299); pitting/crevice driven by chlorides — [Outokumpu](https://www.outokumpu.com/en/expertise/stainless-basics/corrosion-resistance).

**Mild steel (painted), cast iron, tinplate, chrome plate, aluminium**
- Painted mild steel fails from defects and edges, with filiform/underfilm spread (see Q2) — [Cristoforetti review](https://iris.unitn.it/retrieve/2c3795ee-8e42-46ac-a3df-ff1c8a8dafc1/1-s2.0-S0300944024002613-main%20POC%20Cristoforetti%20REV%20com.pdf); [Corrosionpedia edge failure](https://www.corrosionpedia.com/definition/2101/edge-failure).
- Aluminium: the galvanic data show it is the anode against copper and steel — [ASTM STP41395](https://store.astm.org/stp41395s.html). No fetched source on aluminium's own atmospheric appearance (see Gaps).
- Cast iron, tinplate cans and chrome-plated steel: **no sources fetched** (see Gaps).

### Inferences
Per-metal rule table for the game. Physical behaviour is marked [FACT] only where cited above; the rest is [INFERENCE] or [CONVENTION]:

| Material | Early look | Late look | Red rust? | Speed in dry sandy yard (≈C2) | Notes |
|---|---|---|---|---|---|
| Painted mild steel | chips/edges show orange; paint blisters near seeds | paint lifts in sheets, red-brown scale, holes | yes | slow, patchy, edge/defect-led | filiform threads from edges [FACT: initiation]; sheet-lifting [CONVENTION] |
| Bare mild steel | uniform orange blush within days-weeks if wetted | dark red-brown scale, flakes, perforation | yes | moderate, mostly on wettable/shaded faces | flash-rust timing not sourced |
| Galvanized steel | dull grey, white powdery bloom where water sat or parts were stacked [FACT] | red only after zinc consumed, starting at cut edges/scratches [INFERENCE] | late | very slow (zinc ~10–30× slower than steel per ISO) [FACT ratio] | white rust "overnight to weeks" if trapped damp [FACT] |
| Weathering steel | orange, uneven | dense, uniform dark brown-purple patina in ~2–8 yr [FACT] | yes, but stable | good patina if it dries between wettings [FACT] | stays flaky/orange where always wet or salty [FACT] |
| Stainless | brown tea stains in sheltered spots, rust-coloured pits at crevices [FACT] | stays mostly bright | stains only | very slow inland | cosmetic [FACT] |
| Aluminium | dull grey, white powdery spots | white crusty pits, worst at steel/copper contacts [FACT galvanic] | **never** | very slow | white, not red, is a well-known fact but unsourced here |
| Copper/brass/bronze | bright → brown → dark brown/black | green (brochantite in polluted air, atacamite near sea) [FACT] after 5–30 yr | no | **may never go green in dry climates** [FACT] | in a dry sandy yard, keep copper brown/black; green only in drip zones/wet spots [INFERENCE] |
| Cast iron | — | — | yes | — | unsourced (see Gaps) |
| Tinplate can | — | — | yes (once tin layer breached) | — | unsourced (see Gaps) |
| Chrome-plated steel | — | — | yes, as pinpoint rust dots through the plating | — | unsourced (see Gaps) |

- **Climate scaling for the yard:** a dry, sandy, inland yard maps to roughly ISO C1–C2. Expect **years, not weeks**, for steel to go from intact paint to heavy scale, and copper may stay brown indefinitely. A humid or coastal variant (C4–C5) would justify 3–10× faster ageing. These multipliers come from the ISO category bands and are approximate. [INFERENCE]
- Because the game uses a normalized age (0..1), give each material its own **age multiplier** (zinc ≈ 0.05–0.1× steel; weathering steel ≈ steel until about 0.3, then plateauing; stainless and aluminium near 0 with pit/stain masks only) rather than separate timelines. [INFERENCE]

### Gaps
- No fetched sources for: **cast iron** (graphitic corrosion, typically darker and more stable crust), **tinplate cans** (tin is cathodic to steel, so steel rusts fast at scratches once the tin is breached), **chrome-plated steel** (pinpoint rust through micro-cracks, plus chrome peeling), and **aluminium's atmospheric appearance** (white Al oxide/hydroxide, pitting). The parenthetical notes here are from general knowledge only; verify before treating them as fact.
- **Flash-rust timing** (hours to days on freshly wetted bare steel) and **perforation timescales** for sheet steel by climate were not found.
- **Galvanized coating life** ("time to first maintenance" charts from AGA) were not fetched; AGA publishes a service-life chart that would give years by environment.
- Full ISO 9223 C2–C5 numeric rows need confirmation against the standard.
