# Asset Database — Session Notes

Nov 29–30, 2026 · junkyard game, low-poly trash and objects library

Companion file: `trash-objects-library-draft-v0.1.md` (full taxonomy table of 83 categories).

---

## 1. Asset layers: model, base texture, weathering

Every asset splits into **what the object is** and **what has happened to it**.

- **Mesh:** low-poly geometry.
- **Base color texture:** graphics and labels, kept **factory-clean**. The test assets (egg carton, chip bag, spray can) had grime painted into the base. Move it out to avoid double dirt and to allow fresh-looking items.
- **Weathering layer:** two parts.
    - **Mask (where):** generated per asset from the shape. Edges get wear (convex curvature), crevices get dirt (cavity/AO), up-facing surfaces get dust, the area near the ground gets mud and water lines. Bake into vertex colors at import (R = edge wear, G = cavity, B = up-facing), so there's no extra texture per asset.
    - **Weathering materials (what):** a shared library of about 6–10 tileable surfaces (rust, mud, dust, water stain, sun-fade, soot) reused by every asset.
- **Change over time:** each placed instance has an `age` value (0–1) that thresholds the mask, plus location values like `wetness`, `sun`, and `buried`. Age only goes up, so the decay never reverses.
- **Material tag drives decay type:** metal rusts at seams and rims; paper and cardboard stain, soften and darken; plastic fades and goes chalky; glass gets a dusty film.
- **Per-asset deliverables:** mesh, clean base texture, material tag. The mask bake is automatic.

## 2. Database approach: archetypes × variation, not a million rows

- Target about **1M items** generated from about **5,000–10,000 base models** (archetypes). The database stores the rules; the full item list is generated.
- **Hierarchy:** Library → Group → Category → Family → Base model → Variant → State.
    - Example: Appliances and electronics → TVs and screens → CRT console → 25" wood-grain 1970s → brand/color → cracked screen.
- **Four variation patterns:**
    - **Singletons** (yard flamingo): one model, a few states.
    - **Families** (TVs, fridges): many archetypes with size and era variants.
    - **Label-driven** (cans, wrappers): few meshes × thousands of labels. Most of the item count comes from here.
    - **Modular** (car doors, tires): model × side × color × damage.
- **Candidate fields per base model:** id, name, family, era, material, size class (pocket / handheld / two-hand / furniture), settings, rarity weight, variation axes, allowed states, poly budget, production status.

## 3. Library structure and rules

- **Three sibling libraries.** This chat covers only the first.
    1. **Trash and Objects:** 83 categories in 14 groups.
    2. **Large and landmark:** whole vehicles, heavy equipment, shipping containers, large sheds, giant statues.
    3. **Natural environment:** rocks, logs, branches, tumbleweeds.
- **Size ceiling:** if one or two people can't move it, it goes to the Large library.
- **Category = what it is.** Era, style, condition, setting and material are **tags**, not categories.
- **Fold rule:** a category with fewer than 5 families folds into a neighbor.
- **Packaging vs. containers:** thrown away once empty = packaging; reused = container.
- **The 14 groups (category count):** Packaging (5), Appliances and electronics (6), Home (11), Personal (5), Vehicles (6), Building materials (7), Home systems and utilities (4), Tools and industrial (8), Yard (5), Rural and sporting (5), Leisure (5), Commercial and public (8), Survival and hazard (6), Ground and waste (2).
- **Parked or folded:**
    - Improvised/makeshift: parked, possible group 15 later.
    - Rail: dropped; ties go under Lumber.
    - Aviation: small pieces go to Scrap and salvage.
    - Party: merged into Decor and celebration.
    - Heavy equipment: small site gear goes to Construction and roadwork; the rest moves to the Large library.
    - Whole wrecks: moved to the Large library.

## 4. Rough size estimates

These are planning numbers, to be refined once families are drafted. Items = base models × variants × about 5 condition states.

| Group | Base models | Items |
|---|---|---|
| Packaging | 400 | 550,000 |
| Home | 800 | 70,000 |
| Commercial and public | 600 | 60,000 |
| Personal | 400 | 50,000 |
| Vehicles | 720 | 45,000 |
| Leisure | 500 | 40,000 |
| Tools and industrial | 600 | 30,000 |
| Ground and waste | 250 | 30,000 |
| Appliances and electronics | 350 | 18,000 |
| Rural and sporting | 350 | 14,000 |
| Yard | 300 | 12,000 |
| Survival and hazard | 300 | 12,000 |
| Building materials | 300 | 10,000 |
| Home systems and utilities | 200 | 6,000 |
| **Total** | **≈6,000** | **≈950,000** |

- Base models are about 150× fewer than items.
- Weathering-only condition states are free (shader). Only physical damage (crushed, dented, broken) needs mesh work.
- Packaging is mostly a **label job**, not a modeling job.

## 5. Production pipeline (AI-generated)

All models are low-poly and generated by Sonnet or Opus with a skill and custom review and build tools.

- **The database rows are the prompts.** Better specs mean fewer retries.
- **Generate families, not single models:** one parametric generator per family, so about 1,000 scripts produce the base models. Families stay consistent, and fixing one generator fixes its whole family.
- **Model split:** Sonnet for simple bulk shapes, Opus for complex families and for the review/judge pass. Use the Batch API for overnight runs.
- **Automated checks before human review:** triangle count, real-world scale, pivot at the base, normals, texture assigned. Failures regenerate automatically.
- **Human review is the bottleneck.** Use the 4-view sheet (three-quarter, from above, clay, clay from behind) in grids of about 50, with approve / reject / regenerate-with-note. At 1–2 minutes per model: 5,000 models ≈ 85–170 hrs, 10,000 ≈ 170–330 hrs.
- **Labels:** generated as SVG. Keep every brand fictional (e.g. "Cruncho").

## 6. Prep and pre-prompting spec (three levels)

**Global style guide (one document, every prompt includes it)**

- Units in meters, Y-up, pivot at bottom center, front facing +Z.
- Flat-shaded facets, defined junk irregularity, no bevels.
- Triangle budgets by size class. Starting points, to tune against the test assets:
    - Pocket: 20–150
    - Handheld: 150–600
    - Two-hand: 400–1,500
    - Furniture: 1,000–3,000
- Texel density, atlas size, palette, label rules, export format, naming.

**Family spec (where most of the prep goes)**

- **Anatomy:** parts list and how the parts connect.
- **Proportions:** real dimensions as ranges, plus key ratios.
- **Detail hierarchy:** geometry vs. texture-only vs. dropped. This is the key field for staying in budget.
- **Variation parameters.**
- **Must-haves:** 3–5 features that make the object read instantly; checked in review.
- **Damage states:** what each state does physically.
- **Known failures:** reject notes added over time. This is how the pipeline improves.

```
family: crt_tv
anatomy: cabinet, screen (convex bulge), control panel, back housing (tapered)
proportions: width 40–75cm, depth ≈ 0.9 × width, back tapers to 60%
geometry: cabinet box, screen bulge (4–6 segs), 2–3 knobs, antenna rods
texture_only: speaker grille, brand badge, buttons, wood grain
drop: vents, screws, cables
must_haves: bulged screen, deep back, knobs on the right
params: size, era (60s wood / 80s plastic / 90s black), antenna on/off
states: intact, cracked screen, smashed screen, gutted, burned
known_failures: antenna too thick; knobs floating off the face
```

**Item row (the family parameters filled in)**

```
family: paper_cup
size: 12oz — height 11cm, top Ø 9cm, bottom Ø 6cm
geometry: tapered body (8 sides), rolled rim lip, optional sleeve band
texture_only: seam line, label
tri_budget: 120
must_haves: taper reads at a glance, rim lip visible
```

Suggested start: write 5–10 family specs by hand from the test assets, then have Claude draft the rest for correction.

## 7. Presentation and navigation ideas (black and white)

- **Tried:** force-directed bubble graph of groups and categories. Verdict: not the direction. Labels pile up, and it shows structure rather than objects.
- **Still open, object-first options:**
    - **Clay contact sheet:** dense grid of clay renders with filters.
    - **Specimen cards / archive drawers:** catalog number, 4-view sheet, specs.
    - **True-scale lineup:** one strip sorted by real size, from bottle cap to fridge.
    - **Zoomable mosaic:** whole library as tiles sized by count.
    - **Field guide / parts manual:** one spread per family, doubling as the family spec.
    - **Terminal archive:** keyboard-driven folders.
    - **Isometric junk yard:** piles by group.

## 8. Open questions and next steps

- [ ] Sheds and small structures: does it fill 5 families, or fold into Yard?
- [ ] Home has 11 categories: split it (e.g. a Kitchen and pantry group) or keep it?
- [ ] Break each category into families.
- [ ] Lock the base-model field list and the global style guide.
- [ ] Write the first 5–10 family specs from the test assets.
- [ ] Pick a presentation direction and mock it with the test assets.
- [ ] Move the taxonomy into a spreadsheet once families are drafted.
