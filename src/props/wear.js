import * as THREE from 'three';
import { grimeTexture as paintedGrime, stains as paintedStains, weathered as paintedWeathered } from '../textures.js';
import { NEW_WEATHER } from '../weather-mode.js';

// The painters in ../textures.js, as the pieces use them. With the shared
// weathering layer on, what they paint comes out clean: the layer does the rust,
// dirt and fading. Wear a piece paints by hand asks PAINT_WEAR first.

export * from '../textures.js'; // what is not named below comes through as it is

export const PAINT_WEAR = !NEW_WEATHER;

// What a material is made of, for the layer: `{ ...madeOf('card'), roughness: 0.9 }`.
// The names are in ../weather-layer.js (KINDS).
export const madeOf = (weather) => ({ userData: { weather } });

export const stains = PAINT_WEAR ? paintedStains : () => {};

// Never reached by any patch, with no halo round it and nothing settled on it.
const CLEAN = { density: 0, lo: 2, hi: 3, streaks: 0, dust: 0, haze: 0, grime: 0, scratches: 0 };
export const weathered = PAINT_WEAR ? paintedWeathered : (options) => paintedWeathered({ ...options, ...CLEAN });

export function weatheredMaterial(options, extra = {}) {
  const { map, orm } = weathered(options);
  return new THREE.MeshStandardMaterial({ map, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, ...extra });
}

function plain() {
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
export const grimeTexture = PAINT_WEAR ? paintedGrime : plain;
