import * as THREE from 'three';
import { clamp01, makeNoise } from './weathering-noise.js';

// The weathering materials every piece shares (see weather-layer.js). Painted once,
// tiling, and laid on by position, so a piece's own UVs do not matter.

const SIZE = 256;

const ramp = (stops, t) => {
  const x = clamp01(t) * (stops.length - 1);
  const i = Math.min(stops.length - 2, x | 0);
  return stops[i].map((c, k) => c + (stops[i + 1][k] - c) * (x - i));
};

// In this order in the array texture. Each gives [colour, height 0..1] at a pixel.
const LAYERS = {
  rust: (n) => {
    const t = clamp01(0.5 + (n.mid - 0.5) * 1.1 + (n.fine - 0.5) * 0.9);
    const pit = n.grain > 0.93 ? 0.68 : 0.9 + n.grain * 0.16;
    return [ramp([[150, 92, 54], [124, 72, 42], [98, 56, 36], [70, 43, 32], [48, 35, 30]], t).map((c) => c * pit), 0.35 + 0.65 * n.fine * (n.grain > 0.93 ? 0.4 : 1)];
  },
  grime: (n) => [ramp([[66, 56, 44], [48, 41, 33], [32, 28, 24]], n.mid), n.fine],
  mud: (n) => [ramp([[150, 122, 86], [122, 97, 66], [98, 76, 52]], 0.6 * n.mid + 0.4 * n.fine).map((c) => c * (0.92 + 0.14 * n.grain)), clamp01(n.mid * 0.6 + n.cell * 0.4)],
  dust: (n) => [ramp([[222, 196, 152], [206, 178, 134], [186, 156, 114]], 0.5 * n.mid + 0.5 * n.grain), n.grain],
  mould: (n) => [ramp([[104, 108, 82], [62, 70, 52], [34, 38, 32]], n.fine * 0.7 + n.grain * 0.3), n.fine],
};
export const LAYER = Object.fromEntries(Object.keys(LAYERS).map((name, i) => [name, i]));

let made = null;

export function weatherTextures() {
  if (made) return made;
  const S = SIZE;
  const noise = makeNoise(71);
  const coarse = noise.fbm(S, S, 3, 3, 6);
  const mid = noise.fbm(S, S, 6, 6, 5);
  const fine = noise.fbm(S, S, 24, 24, 3);
  const flake = noise.cells(S, S, 26, 26, mid, 0.9).id;
  const streak = noise.fbm(S, S, 22, 2, 3);
  const grain = Float32Array.from({ length: S * S }, noise.random);

  const names = Object.keys(LAYERS);
  const colors = new Uint8Array(S * S * 4 * names.length);
  names.forEach((name, layer) => {
    const own = makeNoise(90 + layer);
    const m = own.fbm(S, S, 5, 5, 5);
    const f = own.fbm(S, S, 20, 20, 4);
    for (let i = 0; i < S * S; i++) {
      const [rgb, height] = LAYERS[name]({ mid: m[i], fine: f[i], grain: grain[(i * 7 + layer * 911) % (S * S)], cell: flake[i] });
      const o = (layer * S * S + i) * 4;
      colors[o] = rgb[0];
      colors[o + 1] = rgb[1];
      colors[o + 2] = rgb[2];
      colors[o + 3] = 255 * clamp01(height);
    }
  });
  const color = new THREE.DataArrayTexture(colors, S, S, names.length);
  color.colorSpace = THREE.SRGBColorSpace;

  // r: big soft patches, g: angular flakes, b: fine breakup, a: runs down the canvas.
  const fields = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    fields[i * 4] = 255 * coarse[i];
    fields[i * 4 + 1] = 255 * flake[i];
    fields[i * 4 + 2] = 255 * fine[i];
    fields[i * 4 + 3] = 255 * streak[i];
  }
  const field = new THREE.DataTexture(fields, S, S);

  for (const tex of [color, field]) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = tex === color ? 2 : 1;
    tex.needsUpdate = true;
  }
  made = { color, field };
  return made;
}
