// Seeded, tiling noise for weathering.js. The same seed always paints the same thing.

export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

export function makeNoise(seed) {
  let state = (seed * 2654435761) >>> 0 || 1;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Gradient noise summed over octaves, cw by ch cells across the canvas, spread so
  // that it fills 0..1 with the middle at 0.5.
  function fbm(w, h, cw, ch, octaves) {
    const out = new Float32Array(w * h);
    let amp = 1;
    for (let o = 0; o < octaves && cw <= w / 2 && ch <= h / 2; o++, cw *= 2, ch *= 2, amp *= 0.55) {
      const gx = new Float32Array(cw * ch);
      const gy = new Float32Array(cw * ch);
      for (let i = 0; i < gx.length; i++) {
        const a = random() * Math.PI * 2;
        gx[i] = Math.cos(a);
        gy[i] = Math.sin(a);
      }
      for (let y = 0, i = 0; y < h; y++) {
        const fy = ((y + 0.5) / h) * ch;
        const y0 = fy | 0;
        const ty = fy - y0;
        const r0 = y0 * cw;
        const r1 = ((y0 + 1) % ch) * cw;
        const sy = ty * ty * ty * (ty * (ty * 6 - 15) + 10);
        for (let x = 0; x < w; x++, i++) {
          const fx = ((x + 0.5) / w) * cw;
          const x0 = fx | 0;
          const tx = fx - x0;
          const x1 = (x0 + 1) % cw;
          const sx = tx * tx * tx * (tx * (tx * 6 - 15) + 10);
          const a = gx[r0 + x0] * tx + gy[r0 + x0] * ty;
          const b = gx[r0 + x1] * (tx - 1) + gy[r0 + x1] * ty;
          const c = gx[r1 + x0] * tx + gy[r1 + x0] * (ty - 1);
          const d = gx[r1 + x1] * (tx - 1) + gy[r1 + x1] * (ty - 1);
          const top = a + (b - a) * sx;
          out[i] += amp * (top + (c + (d - c) * sx - top) * sy);
        }
      }
    }
    let sum = 0;
    for (const x of out) sum += x * x;
    const k = 0.2 / (Math.sqrt(sum / out.length) || 1);
    for (let i = 0; i < out.length; i++) out[i] = clamp01(0.5 + out[i] * k);
    return out;
  }

  // Angular cells: a random number 0..1 per cell. `warp` (a field, 0..1) bends the
  // outlines by up to `bend` cells.
  function cells(w, h, cw, ch, warp, bend) {
    const n = cw * ch;
    const jx = Float32Array.from({ length: n }, random);
    const jy = Float32Array.from({ length: n }, random);
    const tag = Float32Array.from({ length: n }, random);
    const id = new Float32Array(w * h);
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const off = (warp[i] - 0.5) * 2 * bend;
        const fx = ((x + 0.5) / w) * cw + off;
        const fy = ((y + 0.5) / h) * ch - off;
        const cx = Math.floor(fx);
        const cy = Math.floor(fy);
        let best = 9;
        for (let oy = -1; oy <= 1; oy++) {
          const ry = (((cy + oy) % ch) + ch) % ch;
          for (let ox = -1; ox <= 1; ox++) {
            const c = ry * cw + ((((cx + ox) % cw) + cw) % cw);
            const dx = cx + ox + jx[c] - fx;
            const dy = cy + oy + jy[c] - fy;
            const d = dx * dx + dy * dy;
            if (d < best) {
              best = d;
              id[i] = tag[c];
            }
          }
        }
      }
    }
    return { id };
  }

  return { random, fbm, cells };
}
