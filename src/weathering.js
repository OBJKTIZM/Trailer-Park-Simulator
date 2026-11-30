import * as THREE from 'three';
import { clamp01, makeNoise } from './weathering-noise.js';

// Layered weathering, painted at startup: metal, the coat over it (paint or zinc),
// the coat flaking off, rust eating out from where it has gone, stain running down
// from the rust, and dirt over the lot. Unlike `weathered()` in textures.js it
//   - is told about the part it covers (`shape`), so wear starts for a reason;
//   - works in metres, so flakes are the same size on every piece;
//   - keeps a height for every layer and returns a normal map made from it.
// Rust and dirt are amounts of *area*: rust 0.3 rusts three tenths of the surface.

const ramp = (stops, t) => {
  const x = clamp01(t) * (stops.length - 1);
  const i = Math.min(stops.length - 2, x | 0);
  const f = x - i;
  const [a, b] = [stops[i], stops[i + 1]];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
};
const step = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// Thin orange bloom, red-brown, dark brown, near-black scale.
const RUST = [[164, 94, 46], [134, 70, 36], [100, 53, 32], [66, 39, 29], [46, 32, 27]];
const OCHRE = [168, 118, 62];
const STAIN = [122, 72, 38];
const MUCK = [52, 42, 31];
const MUD = [112, 88, 60];
const SAND = [196, 166, 122];
const WHITE_RUST = [196, 198, 192];

// Turn a field into 0..1 by rank, so that `x > 0.7` picks out exactly three tenths.
function rank(field) {
  let lo = Infinity;
  let hi = -Infinity;
  for (const x of field) {
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  const BINS = 4096;
  const bins = new Float32Array(BINS + 1);
  const scale = (BINS - 1) / (hi - lo || 1);
  for (const x of field) bins[((x - lo) * scale + 1) | 0]++;
  for (let i = 1; i <= BINS; i++) bins[i] += bins[i - 1];
  for (let i = 0; i < field.length; i++) {
    const at = (field[i] - lo) * scale;
    const k = at | 0;
    field[i] = (bins[k] + (bins[Math.min(BINS, k + 1)] - bins[k]) * (at - k)) / field.length;
  }
  return field;
}

// A wrapping blur, `r` pixels each way: two box passes along each axis.
function blur(field, w, h, r) {
  r = Math.max(1, Math.round(r));
  let src = Float32Array.from(field);
  let out = new Float32Array(w * h);
  const pass = (count, length, stride, jump) => {
    const reach = Math.min(r, (length - 1) >> 1);
    for (let line = 0; line < count; line++) {
      const at = (k) => line * jump + (((k % length) + length) % length) * stride;
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += src[at(k)];
      for (let k = 0; k < length; k++) {
        out[at(k)] = sum / (2 * reach + 1);
        sum += src[at(k + reach + 1)] - src[at(k - reach)];
      }
    }
    [src, out] = [out, src];
  };
  for (let n = 0; n < 2; n++) {
    pass(h, w, 1, w);
    pass(w, h, w, 1);
  }
  return src;
}

// Water running down from wherever `source` is, leaving a stain that thins out.
// `gravity(u, v)` is which way is down there, in metres across and down the canvas.
function runoff(source, { w, h, size, random, drops, length, width, gravity, grain }) {
  const out = new Float32Array(w * h);
  const [px, py] = [w / size[0], h / size[1]];
  for (let n = 0; n < drops; n++) {
    let x = random() * w;
    let y = random() * h;
    for (let tries = 0; tries < 30 && random() > source[(y | 0) * w + (x | 0)]; tries++) {
      x = random() * w;
      y = random() * h;
    }
    const load = source[(y | 0) * w + (x | 0)];
    if (load < 0.05) continue;
    const reach = length * (0.2 + 1.5 * random() ** 2.2);
    const wide = width * (0.35 + 1.1 * random());
    const strength = load * (0.3 + 0.7 * random());
    const pace = Math.min(1 / px, 1 / py);
    let drift = 0;
    for (let gone = 0; gone < reach; gone += pace) {
      const [gx, gy] = gravity(x / w, y / h);
      const pull = Math.hypot(gx, gy);
      if (pull < 0.05) break;
      const lean = grain[(((y | 0) % h) * w + (x | 0)) | 0] - 0.5;
      drift = drift * 0.96 + lean * 0.035;
      x += ((gx - gy * drift) / pull) * pace * px;
      y += ((gy + gx * drift) / pull) * pace * py;
      if (y < 0 || y >= h) break; // off the edge of the part
      x = ((x % w) + w) % w;
      const t = gone / reach;
      const a = strength * (1 - t) ** 1.4 * Math.min(1, gone / 0.004 + 0.3);
      const spread = Math.max(0.6 / Math.max(px, py), wide * (1 - 0.5 * t));
      // Across the run, whichever way it is heading.
      const [ox, oy] = [(-gy / pull) * px, (gx / pull) * py];
      const half = spread * Math.hypot(ox, oy);
      const cells = Math.max(1, Math.ceil(half));
      for (let k = -cells; k <= cells; k++) {
        const s = k / cells;
        const qx = ((((x + ox * spread * s) | 0) % w) + w) % w;
        const qy = (y + oy * spread * s) | 0;
        if (qy < 0 || qy >= h) continue;
        const q = qy * w + qx;
        out[q] += (1 - out[q]) * a * (1 - s * s) * 0.6;
      }
    }
  }
  return out;
}

const FLAT = () => ({});
const DOWN = () => [0, 1];

// `shape(u, v)` describes the part at a point (across and down the canvas, 0..1):
//   edge    0..1  knocked and rubbed: rims, ribs, corners
//   wet     0..1  where water sits or wicks: feet, seams, ledges
//   cavity  0..1  hollows muck collects in
//   up      0..1  faces the sky: sand settles
//   ground  0..1  splashed from below, 1 at the ground
//   rot     0..1  rusted right through or close to it
// `coat` is { color, rough, metal, draw(ctx, w, h)?, zinc?: true }.
export function weatherSurface({
  w = 512,
  h = 512,
  size = [1, 1],
  seed = 1,
  coat = { color: [120, 130, 120], rough: 0.5, metal: 0 },
  steel = [132, 130, 126],
  rust = 0.25,
  dirt = 0.5,
  dust = 0.3,
  runs = 1,
  relief = 1,
  fade = 0.4,
  shape = FLAT,
  gravity = DOWN,
} = {}) {
  const N = w * h;
  const noise = makeNoise(seed);
  const { random } = noise;
  const fbm = (metres, octaves, aspect = 1) => noise.fbm(w, h, Math.max(2, Math.round(size[0] / metres)), Math.max(2, Math.round((size[1] / metres) * aspect)), octaves);
  const broad = fbm(0.22, 5);
  const mid = fbm(0.05, 5);
  const fine = fbm(0.011, 4);
  const other = fbm(0.11, 4);
  // Paint lifts off in angular flakes, and zinc freezes in angular crystals.
  const flakes = noise.cells(w, h, Math.max(2, Math.round(size[0] / 0.016)), Math.max(2, Math.round(size[1] / 0.016)), mid, 0.55);
  const spangle = coat.zinc ? noise.cells(w, h, Math.max(2, Math.round(size[0] / 0.021)), Math.max(2, Math.round(size[1] / 0.021)), fine, 0.2) : null;

  // --- what the part is like at each point
  const part = { edge: new Float32Array(N), wet: new Float32Array(N), cavity: new Float32Array(N), up: new Float32Array(N), ground: new Float32Array(N), rot: new Float32Array(N) };
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const s = shape((x + 0.5) / w, (y + 0.5) / h);
      for (const key in s) part[key][i] = s[key];
    }
  }

  // --- where the coat fails: the part decides, noise breaks it up
  const weak = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    weak[i] = 0.55 * part.edge[i] + 0.62 * part.wet[i] + 0.3 * part.ground[i] + 2 * part.rot[i] + 1.15 * (broad[i] - 0.5) + 0.75 * (mid[i] - 0.5) + 0.24 * (flakes.id[i] - 0.5) + 0.22 * (fine[i] - 0.5);
  }
  rank(weak);
  const bare = new Float32Array(N); // the coat is gone
  const eaten = new Float32Array(N); // rust, 0..1
  const depth = new Float32Array(N); // how far gone that rust is
  const gone = 1 - clamp01(rust);
  for (let i = 0; i < N; i++) {
    const f = weak[i];
    bare[i] = coat.zinc ? step(gone - 0.06, gone + 0.02, f) : step(gone - 0.004, gone + 0.004, f);
    eaten[i] = Math.max(coat.zinc ? step(gone - 0.01, gone + 0.05, f) : step(gone + 0.004, gone + 0.02, f + 0.02 * (fine[i] - 0.5)), clamp01(part.rot[i] * 1.6 - 0.2));
    depth[i] = clamp01(((f - gone) / Math.max(0.12, rust)) * 0.75 + 0.5 * (mid[i] - 0.5) + 0.35 * (fine[i] - 0.5) + part.rot[i] * 0.5);
  }
  const scab = fbm(0.018, 4);
  // Stain soaking out around the rust, and running down from it.
  const halo = blur(eaten, w, h, (0.012 * w) / size[0]);
  const area = size[0] * size[1];
  const source = new Float32Array(N);
  for (let i = 0; i < N; i++) source[i] = eaten[i] * (0.35 + 0.65 * halo[i]) + 0.1 * part.edge[i] * rust;
  const rustRuns = runs ? runoff(source, { w, h, size, random, drops: Math.round(2600 * area * runs), length: 0.16, width: 0.004, gravity, grain: mid }) : new Float32Array(N);
  // Dirty water: from ledges, rims and hollows.
  for (let i = 0; i < N; i++) source[i] = clamp01(0.75 * part.cavity[i] + 0.35 * part.edge[i] + 0.05);
  const dirtRuns = runs && dirt ? runoff(source, { w, h, size, random, drops: Math.round(2200 * area * runs * dirt), length: 0.24, width: 0.006, gravity, grain: other }) : new Float32Array(N);

  // --- splashes of mud thrown up from the ground
  const splash = new Float32Array(N);
  const spots = Math.round(1500 * area * dirt);
  for (let n = 0; n < spots; n++) {
    const x = random() * w;
    const y = random() * h;
    if (random() > part.ground[((y | 0) * w + (x | 0)) | 0] ** 1.3) continue;
    const r = 0.001 + 0.006 * random() ** 4;
    const [rx, ry] = [(r * w) / size[0], (r * h) / size[1]];
    for (let dy = -Math.ceil(ry); dy <= ry; dy++) {
      for (let dx = -Math.ceil(rx); dx <= rx; dx++) {
        const d = Math.hypot(dx / Math.max(0.7, rx), dy / Math.max(0.7, ry));
        const qy = (y | 0) + dy;
        if (d > 1 || qy < 0 || qy >= h) continue;
        const q = qy * w + ((((x | 0) + dx) % w) + w) % w;
        splash[q] = Math.max(splash[q], (1 - d ** 3) * (0.4 + 0.5 * random() ** 0.2));
      }
    }
  }

  // --- paint it
  let coatPixels = null;
  if (coat.draw) {
    const [canvas, ctx] = canvas2d(w, h);
    ctx.fillStyle = `rgb(${coat.color})`;
    ctx.fillRect(0, 0, w, h);
    coat.draw(ctx, w, h);
    coatPixels = ctx.getImageData(0, 0, w, h).data;
    canvas.width = 0;
  }
  const height = new Float32Array(N); // millimetres
  const [colorCanvas, colorCtx] = canvas2d(w, h);
  const [ormCanvas, ormCtx] = canvas2d(w, h);
  const color = colorCtx.createImageData(w, h);
  const orm = ormCtx.createImageData(w, h);
  const px = [0, 0, 0];
  const blend = (c, a) => {
    for (let k = 0; k < 3; k++) px[k] += (c[k] - px[k]) * a;
  };
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    const [B, M, F, O] = [broad[i], mid[i], fine[i], other[i]];
    const grain = random() - 0.5;
    const worn = part.edge[i];

    // The coat, uneven and tired.
    for (let k = 0; k < 3; k++) px[k] = coatPixels ? coatPixels[o + k] : coat.color[k];
    let rough = coat.rough + 0.22 * (M - 0.4) + 0.1 * grain;
    let metal = coat.metal;
    let mm = 0.05 * (F - 0.5);
    if (coat.zinc) {
      const tone = 0.9 + 0.1 * spangle.id[i] + 0.3 * (B - 0.5);
      for (let k = 0; k < 3; k++) px[k] *= tone;
      rough += 0.13 * (spangle.id[i] - 0.5);
      // Years outside: dull, cloudy, powdery white where damp has sat.
      const cloud = step(0.42, 0.7, O * 0.75 + F * 0.25);
      blend([112, 115, 113], 0.6 * cloud);
      const powder = step(0.5, 0.72, 0.5 * O + 0.35 * M + 0.28 * part.wet[i] + 0.1 * grain) * 0.4 * (1 - 0.5 * worn);
      blend(WHITE_RUST, powder);
      rough += 0.2 * cloud + 0.35 * powder;
      metal *= (1 - 0.35 * cloud) * (1 - 0.85 * powder);
      mm += 0.06 * powder * F;
    } else {
      const luma = px[0] * 0.3 + px[1] * 0.59 + px[2] * 0.11;
      blend([luma * 1.06 + 8, luma * 1.06 + 7, luma * 1.03 + 4], fade * (0.25 + 0.75 * step(0.3, 0.7, B * 0.6 + O * 0.4)));
      const tone = 0.9 + 0.22 * O + 0.06 * grain;
      for (let k = 0; k < 3; k++) px[k] *= tone;
      rough += 0.2 * fade;
      mm += 0.28; // the thickness of the paint
      // It lifts a little before it goes.
      mm += 0.3 * step(1 - rust - 0.07, 1 - rust - 0.004, weak[i]) * (0.4 + 0.6 * M);
    }

    // Stain soaking out of the rust and running from it.
    const soak = step(0.02, 0.7, halo[i]) * (0.45 + 0.6 * M);
    const run = clamp01(rustRuns[i] * (0.8 + 0.9 * M));
    blend(STAIN, clamp01(0.62 * soak));
    blend([104, 56, 28], 0.9 * run);
    rough += (0.9 - rough) * 0.55 * Math.max(soak, run);
    metal *= 1 - 0.8 * Math.max(soak, run);

    // Bare metal where the coat has gone, dulled already.
    const b = bare[i];
    const tone = 0.72 + 0.4 * F + 0.1 * grain;
    blend([steel[0] * tone, steel[1] * tone, steel[2] * tone], b * (coat.zinc ? 0.35 : 1));
    rough += (0.55 - rough) * b;
    metal += (0.75 - metal) * b;
    if (!coat.zinc) mm *= 1 - b;

    // Rust.
    const e = eaten[i];
    const d = clamp01(depth[i] + 0.28 * (scab[i] - 0.5));
    if (e > 0) {
      const c = ramp(RUST, d);
      const bloom = step(0.56, 0.75, M * 0.5 + F * 0.5) * (1 - 0.6 * d) * 0.6;
      const pit = step(0.6, 0.76, F) * (0.35 + 0.65 * d);
      const dark = (0.82 + 0.36 * scab[i] + 0.22 * grain) * (1 - 0.5 * pit);
      blend([(c[0] + (OCHRE[0] - c[0]) * bloom) * dark, (c[1] + (OCHRE[1] - c[1]) * bloom) * dark, (c[2] + (OCHRE[2] - c[2]) * bloom) * dark], e);
      rough += (0.92 - 0.14 * d * scab[i] - rough) * e;
      metal *= 1 - e;
      // Scabs stand proud of the metal, pits go down into it.
      mm += e * (0.16 + 0.75 * d * step(0.36, 0.66, scab[i]) + 0.22 * (F - 0.5) - 0.55 * pit - 1.1 * part.rot[i]);
    }

    // Dirt: ground into hollows, splashed up from the sand, run down from above.
    const hollow = dirt * part.cavity[i] * (0.35 + 0.9 * M);
    const film = dirt * 0.55 * step(0.38, 0.8, O * 0.55 + M * 0.45 + 0.12 * part.ground[i]);
    const foot = dirt * 0.9 * step(0.3, 1.1, part.ground[i] + 0.7 * (M - 0.5) + 0.6 * (O - 0.5) + 0.16 * (F - 0.5));
    const drip = clamp01(dirtRuns[i] * (0.55 + 0.9 * O));
    const muck = clamp01(Math.max(hollow, 0.85 * drip) + 0.6 * film);
    blend(MUCK, muck * 0.8);
    blend(MUD, clamp01(0.82 * foot + 0.85 * splash[i]));
    const caked = clamp01(Math.max(muck * 0.8, foot, splash[i]));
    rough += (0.9 - rough) * caked;
    metal *= 1 - 0.9 * caked;
    mm += 0.3 * foot * (0.4 + F) + 0.45 * splash[i] + 0.15 * muck * M;

    // Sand on what faces up, and a little in the grain of everything.
    const settled = clamp01(dust * (0.9 * part.up[i] * step(0.2, 0.6, M * 0.6 + F * 0.4 + 0.2 * part.up[i]) + 0.22 * step(0.35, 0.75, F)));
    blend(SAND, settled);
    rough += (0.95 - rough) * settled;
    metal *= 1 - settled;

    height[i] = mm;
    for (let k = 0; k < 3; k++) color.data[o + k] = px[k];
    color.data[o + 3] = 255;
    orm.data[o] = 255;
    orm.data[o + 1] = 255 * clamp01(rough);
    orm.data[o + 2] = 255 * clamp01(metal);
    orm.data[o + 3] = 255;
  }

  // Low spots sit in shade: darken them a touch, and let muck find them.
  const around = blur(height, w, h, Math.max(2, (0.006 * w) / size[0]));
  for (let i = 0; i < N; i++) {
    const shade = 1 + Math.max(-0.4, Math.min(0.14, (height[i] - around[i]) * 0.5)) * relief;
    for (let k = 0; k < 3; k++) color.data[i * 4 + k] *= shade;
  }
  colorCtx.putImageData(color, 0, 0);
  ormCtx.putImageData(orm, 0, 0);

  const texture = (canvas, srgb) => {
    const t = new THREE.CanvasTexture(canvas);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  return { map: texture(colorCanvas, true), orm: texture(ormCanvas), normal: texture(normalCanvas(height, w, h, size, relief)) };
}

// Slopes are exaggerated: real rust is only a few tenths of a millimetre deep.
const SLOPE = 1.6;
function normalCanvas(height, w, h, size, relief) {
  const [canvas, ctx] = canvas2d(w, h);
  const img = ctx.createImageData(w, h);
  const kx = (SLOPE * relief * w) / (size[0] * 1000) / 2;
  const ky = (SLOPE * relief * h) / (size[1] * 1000) / 2;
  for (let y = 0, i = 0; y < h; y++) {
    const up = ((y + h - 1) % h) * w;
    const down = ((y + 1) % h) * w;
    for (let x = 0; x < w; x++, i++) {
      const dx = (height[y * w + ((x + 1) % w)] - height[y * w + ((x + w - 1) % w)]) * kx;
      const dy = (height[up + x] - height[down + x]) * ky; // v runs up the canvas
      const k = 127.5 / Math.hypot(dx, dy, 1);
      img.data[i * 4] = 127.5 - dx * k;
      img.data[i * 4 + 1] = 127.5 - dy * k;
      img.data[i * 4 + 2] = 127.5 + k;
      img.data[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function canvas2d(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d', { willReadFrequently: true })];
}

// Put a surface on a standard material, replacing whatever maps it had.
export function applySurface(material, { map, orm, normal }) {
  Object.assign(material, { map, roughnessMap: orm, metalnessMap: orm, normalMap: normal, roughness: 1, metalness: 1 });
  material.needsUpdate = true;
  return material;
}

export const weatherMaterial = (options, extra = {}) => applySurface(new THREE.MeshStandardMaterial(extra), weatherSurface(options));
