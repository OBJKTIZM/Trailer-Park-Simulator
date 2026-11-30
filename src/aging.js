import * as THREE from 'three';
import { weatherLayer } from './weather-layer.js';
import { NEW_WEATHER } from './weather-mode.js';
import { SAND_LIGHT } from './world.js';

// Ageing. Every item gets its own copy of its materials with a little extra shader
// code driven by one number, its age (0 = fresh, 1 = as far gone as it gets):
//   - colours bleach in the sun and take on a tone (paper yellows, cardboard darkens)
//   - stains spread from a few spots until they cover most of the surface
//   - sand settles on whatever faces upward
//   - the shape gives way: paper curls, cardboard dents, bags slump
// The copies all compile to the same shader programs; only the numbers differ.

const NOISE = /* glsl */ `
float ageHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float ageNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(ageHash(i), ageHash(i + vec3(1, 0, 0)), f.x), mix(ageHash(i + vec3(0, 1, 0)), ageHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(ageHash(i + vec3(0, 0, 1)), ageHash(i + vec3(1, 0, 1)), f.x), mix(ageHash(i + vec3(0, 1, 1)), ageHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
`;

const VERTEX_PARS = /* glsl */ `
uniform float uAge;
uniform float uAgeSeed;
uniform vec3 uAgeWarp; // x: denting (m), y: curling (m), z: slumping (fraction)
uniform float uAgeDampTop; // world height the wet has climbed to; far below ground when dry
uniform float uAgeBulge; // how far soaked material splays outward
varying vec3 vAgePos;
varying float vAgeDent;
varying float vAgeWorldY;
${NOISE}
`;

const VERTEX_MAIN = /* glsl */ `
vAgePos = position;
vAgeDent = 0.0;
if (uAgeWarp.x > 0.0) {
  // Cardboard softens: patches cave in toward the middle of the box. Moving along
  // the line to the centre keeps the faces joined at the edges.
  float dent = ageNoise(position * 9.0 + uAgeSeed) * 0.65 + ageNoise(position * 21.0 + uAgeSeed * 1.7) * 0.35;
  dent = smoothstep(0.35, 0.8, dent) * uAge;
  transformed -= normalize(position) * dent * uAgeWarp.x;
  vAgeDent = dent;
}
if (uAgeWarp.y > 0.0) {
  // Paper lying flat curls up at its edges and corners.
  vec2 edge = abs(position.xz) * vec2(8.0, 14.0);
  float lift = 0.5 * dot(edge, edge) * (0.4 + 0.6 * ageNoise(vec3(position.xz * 6.0, uAgeSeed)));
  transformed.y += lift * uAge * uAgeWarp.y;
}
if (uAgeWarp.z > 0.0) {
  // Bags lose their air: lower and wider.
  float slump = uAge * uAgeWarp.z;
  transformed.y *= 1.0 - slump;
  transformed.xz *= 1.0 + slump * 0.45;
}
vAgeWorldY = (modelMatrix * vec4(transformed, 1.0)).y;
if (uAgeBulge > 0.0) {
  // Soaked board loses its strength: the part standing in the wet splays outward.
  transformed.xz *= 1.0 + uAgeBulge * (1.0 - smoothstep(uAgeDampTop - 0.03, uAgeDampTop + 0.05, vAgeWorldY));
}
`;

const FRAGMENT_PARS = /* glsl */ `
uniform float uAge;
uniform float uAgeSeed;
uniform float uAgeScale;
uniform vec3 uAgeTone;
uniform vec4 uAgeStain; // rgb: what a stain does to the colour, a: how strong
uniform vec3 uAgeMould; // a second kind of stain that takes over in places
uniform float uAgeFade;
uniform float uAgeDust;
uniform vec3 uAgeSand;
uniform float uAgeDampTop;
varying vec3 vAgePos;
varying float vAgeDent;
varying float vAgeWorldY;
${NOISE}
`;

const FRAGMENT_MAIN = /* glsl */ `
if (uAge > 0.004) {
  vec3 ageP = vAgePos * uAgeScale + uAgeSeed;
  float agePattern = ageNoise(ageP) * 0.65 + ageNoise(ageP * 2.9 + 3.1) * 0.35;

  // Sun: colour washes out toward a pale grey of the same brightness.
  float ageLuma = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(ageLuma), diffuseColor.rgb, 0.4) * 1.06, uAge * uAgeFade);
  diffuseColor.rgb *= mix(vec3(1.0), uAgeTone, uAge);

  // Stains: the threshold drops as the item ages, so blotches appear and then spread.
  float ageEdge = mix(1.02, 0.3, uAge);
  float ageStain = smoothstep(ageEdge, ageEdge + 0.22, agePattern) * uAgeStain.a;
  if (ageStain > 0.003) {
    // Not all one colour: damp-brown here, mould there, and on some items rust instead.
    float ageKind = smoothstep(0.38, 0.66, ageNoise(ageP * 0.45 + 17.0));
    vec3 ageOther = mix(uAgeMould, vec3(0.66, 0.42, 0.24), step(0.6, fract(uAgeSeed * 0.37)));
    vec3 ageTint = mix(uAgeStain.rgb, ageOther, ageKind);
    // A stain starts faint, deepens, and its heart turns dark as it matures.
    float ageCore = smoothstep(ageEdge + 0.16, ageEdge + 0.45, agePattern) * smoothstep(0.35, 1.0, uAge);
    ageTint *= mix(1.0, 0.5, ageCore);
    diffuseColor.rgb *= mix(vec3(1.0), ageTint, ageStain * (0.5 + 0.5 * uAge));
  }
  diffuseColor.rgb *= 1.0 - 0.4 * vAgeDent; // shade inside the dents

  // Sand settles on upward-facing surfaces.
  float ageDust = smoothstep(0.55, 0.97, inverseTransformDirection(normal, viewMatrix).y) * uAge * uAgeDust;
  if (ageDust > 0.003) {
    ageDust *= 0.4 + 0.6 * ageNoise(ageP * 1.9 + 9.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, uAgeSand, ageDust);
  }

  float ageMatte = max(ageStain * 0.7, ageDust);
  roughnessFactor = mix(roughnessFactor, 1.0, ageMatte);
  metalnessFactor *= 1.0 - ageMatte;
}
if (vAgeWorldY < uAgeDampTop + 0.06) {
  // Standing in water: dark and sodden below a ragged line, with a tide mark along it.
  float ageLine = uAgeDampTop + 0.04 * (ageNoise(vAgePos * 11.0 + uAgeSeed) - 0.5);
  float ageWet = 1.0 - smoothstep(ageLine - 0.008, ageLine + 0.008, vAgeWorldY);
  float ageTide = 1.0 - smoothstep(0.0, 0.012, abs(vAgeWorldY - ageLine - 0.004));
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.43, 0.34), ageWet);
  diffuseColor.rgb *= 1.0 - 0.32 * ageTide;
  roughnessFactor = mix(roughnessFactor, 0.5, ageWet);
}
`;

// Called by three with the material as `this`. Being one shared function is what
// lets every aged material reuse the same compiled program.
function inject(shader) {
  Object.assign(shader.uniforms, this.userData.age);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_MAIN}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${FRAGMENT_MAIN}`);
}

const sand = { value: new THREE.Color(SAND_LIGHT) };

// World height the damp has reached, by kind of material. The owner of the water
// sets these each frame; -100 means bone dry.
export const dampLine = { cardboard: { value: -100 }, paper: { value: -100 }, none: { value: -100 } };
const profile = ({ scale, tone, stain, mould, strength, fade, dust, warp = [0, 0, 0], damp = 'none', bulge = 0 }) => ({
  warp: new THREE.Vector3(...warp),
  uniforms: {
    uAgeScale: { value: scale }, // stain blotches per metre
    uAgeTone: { value: new THREE.Vector3(...tone) }, // colour multiplier at full age
    uAgeStain: { value: new THREE.Vector4(...stain, strength) },
    uAgeMould: { value: new THREE.Vector3(...mould) },
    uAgeFade: { value: fade },
    uAgeDust: { value: dust },
    uAgeSand: sand,
    uAgeDampTop: dampLine[damp],
    uAgeBulge: { value: bulge },
  },
});

const PROFILES = {
  // Yellows, foxes and curls.
  paper: profile({ scale: 22, tone: [0.93, 0.84, 0.64], stain: [0.62, 0.5, 0.34], mould: [0.5, 0.56, 0.46], strength: 0.8, fade: 0.35, dust: 0.6, warp: [0, 0.012, 0], damp: 'paper' }),
  // Print fades, damp patches spread, the board gives way.
  cardboard: profile({ scale: 12, tone: [0.86, 0.78, 0.66], stain: [0.5, 0.4, 0.3], mould: [0.36, 0.42, 0.3], strength: 0.85, fade: 0.5, dust: 0.6, warp: [0.024, 0, 0], damp: 'cardboard', bulge: 0.07 }),
  // The same board, on something too big to crumple.
  crate: profile({ scale: 4, tone: [0.86, 0.78, 0.66], stain: [0.5, 0.4, 0.3], mould: [0.36, 0.42, 0.3], strength: 0.8, fade: 0.5, dust: 0.5, damp: 'cardboard' }),
  // Goes dark and mouldy, fast.
  rot: profile({ scale: 40, tone: [0.8, 0.76, 0.6], stain: [0.42, 0.34, 0.24], mould: [0.3, 0.44, 0.24], strength: 0.9, fade: 0.3, dust: 0.5 }),
  // Hard things left outside: they bleach, stain a little and collect sand.
  junk: profile({ scale: 4, tone: [0.9, 0.86, 0.78], stain: [0.6, 0.5, 0.38], mould: [0.5, 0.52, 0.42], strength: 0.45, fade: 0.3, dust: 0.4 }),
  // Mostly just gathers dust and sags.
  plastic: profile({ scale: 5, tone: [0.97, 0.96, 0.93], stain: [0.62, 0.56, 0.46], mould: [0.5, 0.56, 0.44], strength: 0.3, fade: 0.2, dust: 0.5, warp: [0, 0, 0.13] }),
};

// Swap every material under `root` for an ageing copy. Returns the uniform to
// drive ({ value: 0..1 }) and a way to free the copies.
export function ageable(root, kind, warp) {
  if (NEW_WEATHER) return layered(root, kind, warp);
  const base = PROFILES[kind];
  const age = { value: 0 };
  const uniforms = {
    uAge: age,
    uAgeSeed: { value: Math.random() * 100 },
    uAgeWarp: { value: warp ?? base.warp },
    ...base.uniforms,
  };
  const copies = new Map();
  const copy = (material) => {
    let aged = copies.get(material);
    if (!aged) {
      aged = material.clone();
      aged.userData = { age: uniforms };
      aged.onBeforeCompile = inject;
      copies.set(material, aged);
    }
    return aged;
  };
  root.traverse((o) => {
    if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
  });
  return {
    age,
    dispose() {
      for (const aged of copies.values()) aged.dispose();
    },
  };
}

// The same, done by the shared weathering layer. Things turn up already worn, by
// `from` (least and most); from there the age takes them the rest of the way.
// `fallback` is what a material that does not say is taken to be made of.
const LAYERED = {
  paper: { from: [0.2, 0.45], fallback: 'paper' },
  cardboard: { from: [0.15, 0.4], fallback: 'card' },
  crate: { from: [0.25, 0.4], fallback: 'card' },
  rot: { from: [0.3, 0.6], fallback: 'plastic' },
  junk: { from: [0.5, 0.65], fallback: 'steel' },
  plastic: { from: [0.15, 0.4], fallback: 'bag' },
};

function layered(root, kind, warp) {
  const { warp: ownWarp, uniforms } = PROFILES[kind];
  const { from, fallback } = LAYERED[kind];
  const start = from[0] + (from[1] - from[0]) * Math.random();
  const layer = weatherLayer(root, {
    kindOf: (material) => material.userData.weather ?? fallback,
    warp: (warp ?? ownWarp).toArray(),
    soak: uniforms.uAgeDampTop,
    bulge: uniforms.uAgeBulge.value,
  });
  let value = 0;
  const age = {
    get value() {
      return value;
    },
    set value(v) {
      value = v;
      layer.age.value = start + (1 - start) * v;
    },
  };
  age.value = 0;
  return { age, rest: layer.rest, update: layer.update, dispose: layer.dispose };
}

export const NO_WARP = new THREE.Vector3();
