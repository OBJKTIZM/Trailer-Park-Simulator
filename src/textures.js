import * as THREE from 'three';
import { canvasTexture, gauss, lerp, rand, smoothstep } from './util.js';

// Procedural textures: everything here is painted onto canvases at startup,
// so the project needs no image files.

// Rust runs from a bright, powdery fringe through red-brown to a near-black flaking core.
const RUST_EDGE = [156, 86, 42];
const RUST_MID = [112, 56, 30];
const RUST_DARK = [58, 32, 22];
const RUST_STAIN = [138, 96, 60]; // the wash that bleeds out around and below a patch
const DUST = [206, 178, 134];
const GRIME = [40, 32, 26];

const rgba = (c, a) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;

function canvas2d(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d', { willReadFrequently: true })];
}

function readRed(ctx, w, h) {
  const data = ctx.getImageData(0, 0, w, h).data;
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = data[i * 4] / 255;
  return out;
}

// Tileable fractal noise, 0..1. `cell` is the size in pixels of the largest features.
function fbm(w, h, cell, octaves = 5) {
  const out = new Float32Array(w * h);
  let amp = 0.5;
  let total = 0;
  for (let o = 0; o < octaves && cell >= 1; o++, cell /= 2, amp *= 0.5) {
    const cw = Math.max(2, Math.round(w / cell));
    const ch = Math.max(2, Math.round(h / cell));
    const lattice = new Float32Array(cw * ch);
    for (let i = 0; i < lattice.length; i++) lattice[i] = Math.random();
    for (let y = 0; y < h; y++) {
      const fy = (y / h) * ch;
      const y0 = Math.floor(fy) % ch;
      const y1 = (y0 + 1) % ch;
      let ty = fy - Math.floor(fy);
      ty = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < w; x++) {
        const fx = (x / w) * cw;
        const x0 = Math.floor(fx) % cw;
        const x1 = (x0 + 1) % cw;
        let tx = fx - Math.floor(fx);
        tx = tx * tx * (3 - 2 * tx);
        const top = lerp(lattice[y0 * cw + x0], lattice[y0 * cw + x1], tx);
        const bottom = lerp(lattice[y1 * cw + x0], lattice[y1 * cw + x1], tx);
        out[y * w + x] += amp * lerp(top, bottom, ty);
      }
    }
    total += amp;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

// Soft additive blob that wraps around the edges, so the result tiles.
function softBlob(ctx, w, h, x, y, r, alpha) {
  for (const ox of [-w, 0, w]) {
    for (const oy of [-h, 0, h]) {
      const cx = x + ox;
      const cy = y + oy;
      if (cx + r < 0 || cx - r > w || cy + r < 0 || cy - r > h) continue;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
  }
}

// Clumps of blobs, plus the runs that trickle down from them. `weight(u, v)` (0..1
// across and down the canvas) says how likely a clump is to settle at a spot.
function clumps(w, h, { count, size, weight = null, runs = 0 }) {
  const [, blobCtx] = canvas2d(w, h);
  const [, runCtx] = canvas2d(w, h);
  for (const ctx of [blobCtx, runCtx]) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
  }
  for (let i = 0; i < count; i++) {
    let x, y;
    let tries = 0;
    do {
      x = Math.random() * w;
      y = Math.random() * h;
    } while (weight && Math.random() > weight(x / w, y / h) && ++tries < 40);
    const s = size * rand(0.4, 1.5);
    const blobs = 2 + ((Math.random() * 6) | 0);
    for (let k = 0; k < blobs; k++) {
      // Stretch clumps sideways a little: rust follows seams more than it forms discs.
      softBlob(blobCtx, w, h, x + gauss() * s * 1.1, y + gauss() * s * 0.5, s * rand(0.35, 1), 0.5);
    }
    if (Math.random() < runs) {
      const len = s * rand(3, 10);
      const rw = s * rand(0.2, 0.6);
      const g = runCtx.createLinearGradient(0, y, 0, y + len);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.7)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      runCtx.fillStyle = g;
      runCtx.beginPath();
      runCtx.moveTo(x - rw / 2, y);
      runCtx.lineTo(x + rw / 2, y);
      runCtx.lineTo(x + rw * 0.15 + gauss() * 2, y + len);
      runCtx.lineTo(x - rw * 0.15 + gauss() * 2, y + len);
      runCtx.fill();
    }
  }
  return { patches: readRed(blobCtx, w, h), runs: readRed(runCtx, w, h) };
}

// A base surface being eaten by patches (rust unless the patch colours say otherwise).
// Returns a colour map plus a matching roughness (G) / metalness (B) map.
export function weathered({
  w = 512,
  h = 512,
  base = [180, 188, 194],
  rough = 0.4,
  metal = 0.85,
  patchEdge = RUST_EDGE,
  patchMid = RUST_MID,
  patchDark = RUST_DARK,
  patchRough = 0.95,
  patchMetal = 0.05,
  stain = RUST_STAIN,
  density = 1, // how many clumps
  size = 1, // how big they are
  lo = 0.45, // field value where a patch starts...
  hi = 0.7, // ...and where it is solid
  weight = null,
  streaks = 0.3, // chance that a clump leaves a run below it
  dust = 0, // sand settling toward the bottom of the texture
  haze = 0, // sand dusted evenly everywhere
  grime = 0, // dark muck building up toward the bottom
  scratches = 24,
  repeat = null,
} = {}) {
  const big = Math.max(w, h);
  const field = clumps(w, h, {
    count: Math.round((density * w * h) / 9000),
    size: (size * big) / 26,
    weight,
    runs: streaks,
  });
  const edge = fbm(w, h, big / 10); // breaks patch outlines into flakes and tendrils
  const tone = fbm(w, h, big / 3, 3); // slow drift in colour across the surface

  const [colorCanvas, colorCtx] = canvas2d(w, h);
  const [ormCanvas, ormCtx] = canvas2d(w, h);
  const color = colorCtx.createImageData(w, h);
  const orm = ormCtx.createImageData(w, h);

  for (let i = 0; i < w * h; i++) {
    const grain = Math.random();
    const n = edge[i];
    const t = tone[i];
    const v = ((i / w) | 0) / h;

    const a = field.patches[i] + (n - 0.5) * 0.7;
    const core = smoothstep(lo, hi, a);
    const deep = smoothstep(hi, hi + 0.35, a);
    const halo = smoothstep(lo - 0.3, lo, a);
    const run = Math.min(1, field.runs[i]) * (0.45 + 0.55 * n);
    const stained = Math.min(0.8, Math.max(halo * 0.65, run * 0.6));
    const mucky = Math.min(1, grime * smoothstep(0.35, 1, v) * (0.4 + 0.9 * n));
    const dusty = Math.min(1, dust * smoothstep(0.5, 1, v) + haze) * (0.3 + 0.7 * grain);
    const shade = 0.9 + 0.16 * t + (grain - 0.5) * 0.05;
    const pit = grain > 0.965 ? 0.62 : 0.85 + 0.3 * grain; // pitting inside the rust

    const o = i * 4;
    for (let c = 0; c < 3; c++) {
      const clean = lerp(base[c] * shade, stain[c], stained);
      let patch = lerp(patchEdge[c], patchMid[c], smoothstep(0.15, 0.75, core));
      patch = lerp(patch, patchDark[c], deep) * pit;
      let px = lerp(clean, patch, core);
      px = lerp(px, GRIME[c], mucky);
      color.data[o + c] = lerp(px, DUST[c], dusty);
    }
    color.data[o + 3] = 255;

    let r = lerp(Math.min(1, rough + stained * 0.4), patchRough, core);
    let m = lerp(metal * (1 - stained * 0.7), patchMetal, core);
    r = lerp(lerp(r, 0.8, mucky), 0.92, dusty);
    m *= (1 - mucky) * (1 - dusty);
    orm.data[o] = 255;
    orm.data[o + 1] = 255 * r;
    orm.data[o + 2] = 255 * m;
    orm.data[o + 3] = 255;
  }
  colorCtx.putImageData(color, 0, 0);
  ormCtx.putImageData(orm, 0, 0);

  colorCtx.lineWidth = 1;
  for (let i = 0; i < scratches; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const len = rand(8, w / 6);
    const ang = rand(0, Math.PI);
    colorCtx.strokeStyle = Math.random() < 0.6 ? 'rgba(255, 255, 255, 0.14)' : 'rgba(30, 20, 12, 0.2)';
    colorCtx.beginPath();
    colorCtx.moveTo(x, y);
    colorCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    colorCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const ormMap = new THREE.CanvasTexture(ormCanvas);
  for (const tex of [map, ormMap]) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (repeat) tex.repeat.set(repeat[0], repeat[1]);
  }
  return { map, orm: ormMap };
}

export function weatheredMaterial(options, extra = {}) {
  const { map, orm } = weathered(options);
  return new THREE.MeshStandardMaterial({
    map,
    roughnessMap: orm,
    metalnessMap: orm,
    roughness: 1,
    metalness: 1,
    ...extra,
  });
}

// Whitish map with brown stains, for multiplying onto plain-coloured props.
export function grimeTexture(amount = 1, size = 128) {
  const { patches } = clumps(size, size, { count: Math.round(5 * amount) + 2, size: size / 7 });
  const noise = fbm(size, size, size / 6, 4);
  const [canvas, ctx] = canvas2d(size, size);
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const grain = Math.random();
    const s = smoothstep(0.2, 0.75, patches[i] + (noise[i] - 0.5) * 0.6) * Math.min(0.85, 0.6 * amount);
    const speck = grain > 0.985 ? 0.7 : 1;
    for (let c = 0; c < 3; c++) {
      img.data[i * 4 + c] = lerp(255 * (0.9 + 0.1 * noise[i]), [104, 78, 54][c], s) * speck;
    }
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Translucent blotches painted straight onto a 2D canvas (grease, damp, dirt).
export function stains(ctx, w, h, { count = 6, size = 30, color = [90, 62, 38], alpha = 0.25 } = {}) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const blobs = 2 + ((Math.random() * 4) | 0);
    for (let k = 0; k < blobs; k++) {
      const cx = x + gauss() * size * 0.5;
      const cy = y + gauss() * size * 0.5;
      const r = size * rand(0.3, 1);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, rgba(color, alpha * rand(0.4, 1)));
      g.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
  }
}

// The top of a mass of compacted rubbish: scraps of every colour, ground into muck.
export function rubbishTexture(size = 256) {
  const SCRAPS = ['#e8e4d8', '#d8d2c0', '#b98c58', '#8a6a42', '#d9b83a', '#c0382e', '#2f5fa0', '#3f8a52', '#1e1c1a', '#9aa0a4', '#e9e9e4'];
  return canvasTexture(size, size, (ctx) => {
    ctx.fillStyle = '#2e261f';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1100; i++) {
      ctx.save();
      ctx.translate(Math.random() * size, Math.random() * size);
      ctx.rotate(rand(0, Math.PI));
      ctx.globalAlpha = rand(0.55, 0.95);
      ctx.fillStyle = SCRAPS[(Math.random() * SCRAPS.length) | 0];
      const w = rand(3, 20);
      const h = rand(2, 12);
      if (Math.random() < 0.3) {
        ctx.beginPath();
        ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-w / 2, -h / 2, w, h);
      }
      ctx.restore();
    }
    // Everything is stained the same brown in the end.
    stains(ctx, size, size, { count: 40, size: size / 7, color: [40, 30, 22], alpha: 0.55 });
    stains(ctx, size, size, { count: 14, size: size / 10, color: [96, 70, 34], alpha: 0.4 });
    ctx.fillStyle = 'rgba(46, 36, 26, 0.28)';
    ctx.fillRect(0, 0, size, size);
  });
}

// Chain-link mesh: one diamond per tile, clear between the wires.
export function chainLinkTexture(size = 64, rusty = true) {
  const tex = canvasTexture(size, size, (ctx) => {
    ctx.clearRect(0, 0, size, size);
    ctx.lineCap = 'square';
    for (const [color, width] of [['#8c9294', size * 0.1], ['#b9bfc1', size * 0.04]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(-4, -4);
      ctx.lineTo(size + 4, size + 4);
      ctx.moveTo(size + 4, -4);
      ctx.lineTo(-4, size + 4);
      ctx.stroke();
    }
    // Rust where the wires cross.
    ctx.globalCompositeOperation = 'source-atop';
    if (rusty) stains(ctx, size, size, { count: 3, size: size / 4, color: [120, 62, 28], alpha: 0.8 });
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// A ragged tear in a rubbish bag, with what is inside showing through.
export function tearTexture(size = 128) {
  const SCRAPS = ['#e8e4d8', '#b98c58', '#d9b83a', '#c0382e', '#2f5fa0', '#3f8a52', '#9aa0a4'];
  return canvasTexture(size, size, (ctx) => {
    ctx.clearRect(0, 0, size, size);
    const c = size / 2;
    const outline = (scale) => {
      ctx.beginPath();
      for (let i = 0; i <= 22; i++) {
        const a = (i / 22) * Math.PI * 2;
        // Long and narrow, with jagged edges.
        const r = scale * (0.75 + 0.25 * Math.sin(i * 2.9) + (i % 2 ? 0.14 : -0.1));
        ctx.lineTo(c + Math.cos(a) * r * 0.46 * size, c + Math.sin(a) * r * 0.27 * size);
      }
      ctx.closePath();
    };
    // Stretched, paler plastic round the tear.
    outline(1);
    ctx.fillStyle = 'rgba(150, 150, 146, 0.55)';
    ctx.fill();
    outline(0.82);
    ctx.fillStyle = '#0c0b0a';
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (let i = 0; i < 60; i++) {
      ctx.save();
      ctx.translate(rand(0.1, 0.9) * size, rand(0.3, 0.7) * size);
      ctx.rotate(rand(0, Math.PI));
      ctx.fillStyle = SCRAPS[(Math.random() * SCRAPS.length) | 0];
      ctx.globalAlpha = rand(0.5, 0.95);
      ctx.fillRect(-rand(3, 9), -rand(2, 5), rand(6, 18), rand(4, 10));
      ctx.restore();
    }
    stains(ctx, size, size, { count: 10, size: size / 6, color: [30, 22, 16], alpha: 0.6 });
    ctx.restore();
  });
}

// Round, feathered dot for sprites and points.
export function softDotTexture(size = 64, hardness = 0) {
  return canvasTexture(size, size, (ctx) => {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255, 255, 255, 1)');
    g.addColorStop(Math.max(0.01, hardness), 'rgba(255, 255, 255, 1)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  });
}

// Sun-bleached, cracked timber. Grain runs up the canvas.
export function woodTexture(w = 128, h = 512) {
  return canvasTexture(w, h, (ctx) => {
    ctx.fillStyle = '#93826c';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const x = Math.random() * w;
      ctx.strokeStyle = Math.random() < 0.7 ? rgba([48, 34, 22], rand(0.05, 0.3)) : rgba([226, 214, 196], rand(0.05, 0.22));
      ctx.lineWidth = rand(0.5, 2.2);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      const wobble = rand(-4, 4);
      ctx.bezierCurveTo(x + wobble, h * 0.33, x - wobble, h * 0.66, x + rand(-3, 3), h);
      ctx.stroke();
    }
    // Splits and knots.
    for (let i = 0; i < 7; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      ctx.strokeStyle = rgba([26, 18, 12], rand(0.5, 0.85));
      ctx.lineWidth = rand(1, 2.4);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + rand(-3, 3), y + rand(40, 170));
      ctx.stroke();
    }
    for (let i = 0; i < 2; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      for (let r = 9; r > 1; r -= 2.5) {
        ctx.strokeStyle = rgba([40, 28, 18], 0.45);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(x, y, r * 0.6, r, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    stains(ctx, w, h, { count: 8, size: 40, color: [60, 44, 30], alpha: 0.3 });
    const dust = ctx.createLinearGradient(0, h * 0.72, 0, h);
    dust.addColorStop(0, rgba(DUST, 0));
    dust.addColorStop(1, rgba(DUST, 0.75));
    ctx.fillStyle = dust;
    ctx.fillRect(0, 0, w, h);
  });
}
