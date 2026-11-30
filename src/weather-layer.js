import * as THREE from 'three';
import { bakeMasks } from './weather-masks.js';
import { LAYER, weatherTextures } from './weather-textures.js';

// Weathering as one shared layer over a piece's shape and its clean print.
//   - Where it goes comes from the shape (weather-masks.js) and from which way up
//     the piece lies.
//   - What it looks like comes from a few shared textures (weather-textures.js).
//   - How far it has gone is one number, the age, 0 (clean) to 1. Every effect is a
//     threshold that falls as the age rises, so wear spreads and never goes back.
//   - What can happen at all depends on the kind of each material (KINDS).
// Everything is done in the piece's own space, in metres, so the marks stay put
// when it is moved; "up" is remembered from where it last came to rest.

const PARS = /* glsl */ `
uniform mat4 uWxInv; // world to the piece's own space
varying vec3 vWxP;
varying vec3 vWxN;
varying vec4 vWxEdge;
varying vec4 vWxMask;
varying float vWxDent;
varying float vWxWorldY;
`;

const VERTEX_PARS = /* glsl */ `
attribute vec4 wxEdge;
attribute vec4 wxMask;
#ifdef WX_REST
attribute vec3 wxRest; // where each corner was before the shape was pulled about
#endif
uniform float uWxAge;
uniform float uWxSeed;
uniform vec3 uWxWarp;   // x: denting (m), y: curling (m), z: slumping (fraction)
uniform float uWxSoak;  // world height the wet has climbed to
uniform float uWxBulge; // how far soaked board splays
${PARS}
float wxHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float wxNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(wxHash(i), wxHash(i + vec3(1, 0, 0)), f.x), mix(wxHash(i + vec3(0, 1, 0)), wxHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(wxHash(i + vec3(0, 0, 1)), wxHash(i + vec3(1, 0, 1)), f.x), mix(wxHash(i + vec3(0, 1, 1)), wxHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
`;
const VERTEX_MAIN = /* glsl */ `
{
  mat4 wxM = uWxInv * modelMatrix;
#ifdef WX_REST
  vec4 wxAt = vec4(wxRest, 1.0);
#else
  vec4 wxAt = vec4(position, 1.0);
#endif
  vec3 wxTurned = normal;
#ifdef USE_INSTANCING
  // Each copy is marked by where it lies, with its height taken from its own middle.
  wxAt = instanceMatrix * wxAt;
  wxAt.y -= instanceMatrix[3].y;
  wxTurned = normalize(mat3(instanceMatrix) * normal);
#endif
  vWxP = (wxM * wxAt).xyz;
  vWxN = mat3(wxM) * wxTurned;
  vWxEdge = wxEdge;
  vWxMask = wxMask;
  // The shape gives way, as in aging.js. The marks above go by the unbent shape,
  // so they do not slide as it bends.
  vWxDent = 0.0;
  if (uWxWarp.x > 0.0) {
    float dent = wxNoise(position * 9.0 + uWxSeed) * 0.65 + wxNoise(position * 21.0 + uWxSeed * 1.7) * 0.35;
    vWxDent = smoothstep(0.35, 0.8, dent) * uWxAge;
    transformed -= normalize(position) * vWxDent * uWxWarp.x;
  }
  if (uWxWarp.y > 0.0) {
    vec2 edge = abs(position.xz) * vec2(8.0, 14.0);
    transformed.y += 0.5 * dot(edge, edge) * (0.4 + 0.6 * wxNoise(vec3(position.xz * 6.0, uWxSeed))) * uWxAge * uWxWarp.y;
  }
  if (uWxWarp.z > 0.0) {
    float slump = uWxAge * uWxWarp.z;
    transformed.y *= 1.0 - slump;
    transformed.xz *= 1.0 + slump * 0.45;
  }
  vWxWorldY = (modelMatrix * vec4(transformed, 1.0)).y;
  if (uWxBulge > 0.0) transformed.xz *= 1.0 + uWxBulge * (1.0 - smoothstep(uWxSoak - 0.03, uWxSoak + 0.05, vWxWorldY));
}
`;

const FRAGMENT_PARS = /* glsl */ `
${PARS}
uniform highp sampler2DArray uWxColor;
uniform sampler2D uWxField;
uniform float uWxAge;
uniform float uWxSeed;
uniform float uWxSoak;
uniform float uWxSpan;   // how big the piece is, metres
uniform float uWxRelief;
uniform vec3 uWxUp;      // which way was up when it came to rest
uniform vec2 uWxGround;  // x: where the ground is along up, y: the piece's height along up
uniform vec3 uWxPlace;   // x: wet, y: sun, z: how much of its height is buried
uniform vec4 uWxCoat;    // chipping: rgb what is under the coat, a how readily it goes
uniform vec4 uWxBare;    // under the coat: x metalness, y roughness; z how wide edges wear; w bare metal dulling
uniform vec4 uWxEat;     // x rust, y water stain, z mould, w grime
uniform vec4 uWxSun;     // x fade, y chalk, z yellowing, w dust
uniform vec2 uWxMud;     // x mud splash, y runs

// A field sampled from three sides and blended, so it does not stretch.
vec4 wxField(vec3 p, vec3 w) {
  return texture2D(uWxField, p.zy) * w.x + texture2D(uWxField, p.xz) * w.y + texture2D(uWxField, p.xy) * w.z;
}
// Colours come from one side only; where two sides meet, noise hides the join.
vec4 wxLayer(int layer, vec2 uv, vec2 dx, vec2 dy) {
  return textureGrad(uWxColor, vec3(uv, float(layer)), dx, dy);
}
// Amount 0..1 of an effect whose strength varies by place (0..1) and grows with 'grown' (0..1).
float wxSpread(float place, float grown, float first, float last, float soft) {
  float t = mix(first, last, clamp(grown, 0.0, 1.0));
  return smoothstep(t, t + soft, place) * smoothstep(0.0, 0.04, grown);
}
vec3 wxBump(vec3 n, float h, float face) {
  vec3 sx = dFdx(-vViewPosition);
  vec3 sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, n);
  vec3 r2 = cross(n, sx);
  float det = dot(sx, r1) * face;
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - g);
}
`;

const FRAGMENT_MAIN = /* glsl */ `
if (uWxAge > 0.002) {
  float a = uWxAge;
  float wet = uWxPlace.x;
  float sun = uWxPlace.y;
  vec3 n = normalize(vWxN) * faceDirection;

  // Textures repeat about once across a small piece, every metre on a big one.
  float tile = clamp(uWxSpan * 1.1, 0.14, 1.15);
  vec3 p = vWxP / tile + vec3(0.137, 0.291, 0.573) * uWxSeed;
  vec3 w = pow(abs(n), vec3(5.0));
  w /= w.x + w.y + w.z;
  vec4 big = wxField(p, w);
  // Colour lookups: the main side, nudged by noise.
  vec3 pick = abs(n) + (vec3(big.b, big.a, big.r) - 0.5) * 0.4;
  vec3 cp = p * 1.9;
  vec3 cx = dFdx(cp);
  vec3 cy = dFdy(cp);
  vec2 cuv = cp.xy, cdx = cx.xy, cdy = cy.xy;
  if (pick.x > pick.y && pick.x > pick.z) { cuv = cp.zy; cdx = cx.zy; cdy = cy.zy; }
  else if (pick.y > pick.z) { cuv = cp.xz; cdx = cx.xz; cdy = cy.xz; }
  vec4 small = textureGrad(uWxField, cuv * 1.42 + 0.37, cdx * 1.42, cdy * 1.42);
  float soft = clamp(0.5 + (big.r * 0.7 + small.r * 0.3 - 0.5) * 1.75, 0.0, 1.0);
  float rough2 = big.b * 0.5 + small.b * 0.5;

  // The shape.
  float edgeM = min(min(vWxEdge.x, vWxEdge.y), min(vWxEdge.z, vWxEdge.w)); // metres to the nearest edge
  float ragged = edgeM + (rough2 - 0.5) * 0.035 * tile + (soft - 0.5) * 0.06 * tile;
  float edgeNear = 1.0 - smoothstep(0.0, uWxBare.z * 0.055 * tile, ragged);
  float edgeWide = 1.0 - smoothstep(0.0, 0.2 * tile, ragged);
  float bend = vWxMask.x;
  float hollow = vWxMask.y;
  float hint = vWxMask.z;
  float up = dot(n, uWxUp);
  float side = 1.0 - abs(up);
  float high = dot(vWxP, uWxUp) - uWxGround.x;            // metres above the ground
  float level = clamp(high / max(uWxGround.y, 0.001), 0.0, 1.0); // 0 at the ground, 1 at the top

  // Runs: streaks that hang straight down.
  vec3 ax = normalize(abs(uWxUp.y) > 0.8 ? cross(uWxUp, vec3(0.0, 0.0, 1.0)) : cross(uWxUp, vec3(0.0, 1.0, 0.0)));
  vec3 az = cross(ax, uWxUp);
  float hang = -dot(vWxP, uWxUp) / tile * 0.8 + uWxSeed * 0.31 + (soft - 0.5) * 0.05;
  float acrossX = abs(dot(n, ax));
  float acrossZ = abs(dot(n, az));
  float streak = mix(texture2D(uWxField, vec2(dot(vWxP, ax) / tile * 1.3 + uWxSeed, hang)).a,
                     texture2D(uWxField, vec2(dot(vWxP, az) / tile * 1.3 + uWxSeed, hang)).a,
                     smoothstep(0.35, 0.65, acrossX / (acrossX + acrossZ + 0.001)));
  float run = smoothstep(0.5, 0.8, streak) * smoothstep(0.25, 0.7, side);

  float relief = 0.0; // metres
  vec3 c = diffuseColor.rgb;
  float r = roughnessFactor;
  float m = metalnessFactor;

  // --- sun: the print pales, card and paper yellow
  float bake = a * sun * (0.65 + 0.35 * smoothstep(-0.3, 0.9, up));
  float luma = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(c, mix(vec3(luma), c, 0.4) * 0.97 + 0.025, bake * uWxSun.x);
  c *= mix(vec3(1.0), vec3(0.95, 0.85, 0.64), bake * uWxSun.z);
  float chalk = bake * uWxSun.y * smoothstep(0.2, 0.8, soft);
  c = mix(c, vec3(luma * 0.6 + 0.32), chalk * 0.4);
  r = mix(r, 0.92, chalk);

  // --- the coat wears through: edges first, in angular flakes
  float chipAt = 0.5 * edgeNear + 0.22 * bend + 0.16 * edgeWide + 0.15 * big.g + 0.34 * soft + 0.15 * small.g + 0.35 * hint - 0.1 + 0.04 * run;
  float chipGrown = a * uWxCoat.a;
  float chip = wxSpread(chipAt, chipGrown, 1.0, 0.42, 0.025);
  float thin = wxSpread(chipAt, chipGrown, 0.88, 0.28, 0.22) - chip; // worn, not through
  c = mix(c, mix(c, uWxCoat.rgb, 0.4), max(thin, 0.0) * 0.6);
  c = mix(c, uWxCoat.rgb * (0.82 + 0.3 * rough2), chip);
  m = mix(m, uWxBare.x, chip);
  r = mix(r, uWxBare.y + 0.2 * (rough2 - 0.5), chip);
  relief -= chip * 0.00035;

  // Bare metal loses its shine.
  float dull = a * uWxBare.w;
  r = mix(r, 0.75, dull * (0.45 + 0.55 * soft));
  m *= 1.0 - 0.45 * dull * soft;
  c *= 1.0 - 0.22 * dull * rough2;

  // --- rust: out from edges, chips and wherever water sits
  float damp = 1.0 - smoothstep(0.0, 0.6, level);
  float rustAt = 0.24 * edgeWide + 0.14 * edgeNear + 0.6 * soft + 0.2 * (rough2 - 0.3) + 0.12 * hollow + 0.18 * damp + 0.35 * hint + 0.12 * chip + 0.06 * max(-up, 0.0) + 0.2 * smoothstep(0.56, 0.78, small.r) * smoothstep(0.4, 0.75, big.b) - 0.05;
  float rustGrown = a * uWxEat.x * (0.9 + 0.5 * wet);
  float rust = wxSpread(rustAt, rustGrown, 1.08, 0.4, 0.07);
  float rustDeep = wxSpread(rustAt, rustGrown, 1.2, 0.52, 0.28);
  float halo = wxSpread(rustAt, rustGrown, 0.9, 0.2, 0.26);
  float bleed = run * wxSpread(0.4 * soft + 0.55 * streak + 0.2 * edgeWide + 0.06, rustGrown, 0.86, 0.34, 0.25) * uWxMud.y;
  c *= mix(vec3(1.0), vec3(0.7, 0.52, 0.36), clamp(max(halo * 0.75, bleed * 0.95), 0.0, 1.0));
  m *= 1.0 - 0.6 * max(halo, bleed);
  r = mix(r, 0.85, 0.7 * max(halo, bleed));
  if (rust > 0.003) {
    vec4 tex = wxLayer(${LAYER.rust}, cuv, cdx, cdy);
    vec3 rc = tex.rgb * mix(1.08, 0.55, rustDeep);
    c = mix(c, rc, rust);
    r = mix(r, 0.93, rust);
    m *= 1.0 - rust * 0.96;
    relief += rust * (0.0003 + 0.0011 * tex.a * (0.4 + 0.6 * rustDeep));
  }

  // --- water stains: patches with a darker tide line round them
  float stainGrown = a * uWxEat.y * (0.45 + 0.85 * wet);
  if (stainGrown > 0.0) {
    float stainAt = 0.7 * soft + 0.16 * edgeWide + 0.14 * damp + 0.1 * rough2 + 0.1 * hollow;
    float stain = wxSpread(stainAt, stainGrown, 0.9, 0.3, 0.035);
    float ring = stain * (1.0 - wxSpread(stainAt, stainGrown, 0.95, 0.35, 0.05));
    c *= mix(vec3(1.0), vec3(0.77, 0.67, 0.5), stain * 0.75);
    c *= mix(vec3(1.0), vec3(0.6, 0.47, 0.32), ring * 0.8);
    r = mix(r, 0.95, stain * 0.6);
    m *= 1.0 - stain * 0.5;
  }

  // --- mould, in the damp and the hidden places
  float mouldGrown = a * uWxEat.z * (0.2 + 1.1 * wet);
  if (mouldGrown > 0.05) {
    float mouldAt = 0.5 * small.r + 0.22 * small.b + 0.22 * hollow + 0.2 * damp + 0.15 * big.r;
    float mould = wxSpread(mouldAt, mouldGrown, 1.1, 0.46, 0.12);
    if (mould > 0.01) c = mix(c, wxLayer(${LAYER.mould}, cuv, cdx, cdy).rgb, mould * 0.85);
    r = mix(r, 0.98, mould);
    m *= 1.0 - mould;
  }

  // --- grime: collects in hollows and against edges, hangs in runs, films the rest
  float grimeGrown = a * uWxEat.w;
  float grimeAt = 0.5 * hollow + 0.5 * (1.0 - soft) + 0.24 * rough2 + 0.12 * damp + 0.3 * run * uWxMud.y + 0.06 * edgeWide;
  float grime = wxSpread(grimeAt, grimeGrown, 0.88, 0.12, 0.42);
  // Spots and splashes on the open faces, where no edge or hollow would collect any.
  float spotAt = 0.62 * small.r + 0.3 * small.b + 0.22 * big.b;
  float spots = wxSpread(spotAt, grimeGrown, 0.92, 0.44, 0.16);
  grime = max(grime, spots * 0.8);
  float film = clamp(1.15 * grimeGrown * (0.24 + 0.5 * smoothstep(0.2, 0.8, big.b) + 0.35 * smoothstep(0.3, 0.75, streak) * side), 0.0, 1.0);
  vec4 grimeTex = grime > 0.01 ? wxLayer(${LAYER.grime}, cuv, cdx, cdy) : vec4(0.0);
  c = mix(c, c * vec3(0.6, 0.52, 0.41), film);
  c = mix(c, grimeTex.rgb, grime * 0.66);
  r = mix(r, 0.86, max(grime * 0.8, film));
  m *= 1.0 - 0.8 * max(grime, film * 0.5);
  relief += grime * 0.00025 * grimeTex.a;

  // --- mud splashed up from the ground
  float mudGrown = a * uWxMud.x * (0.55 + 0.6 * wet);
  float splash = clamp(uWxGround.y * 0.6, 0.015, 0.28);
  float mudAt = 0.95 - 0.75 * smoothstep(0.0, splash, high) + 0.42 * (soft - 0.5) + 0.5 * (big.g - 0.5) * smoothstep(0.35, 0.65, small.r) + 0.3 * (rough2 - 0.5);
  float mud = wxSpread(mudAt, mudGrown, 1.15, 0.5, 0.12);
  // Caked to the line it was buried to.
  float sunk = uWxPlace.z * uWxGround.y + (soft - 0.5) * 0.12 * uWxGround.y;
  float caked = uWxPlace.z > 0.005 ? (1.0 - smoothstep(sunk * 0.85, sunk + 0.06 * uWxGround.y, high)) * smoothstep(0.0, 0.25, a) * smoothstep(0.15, 0.4, soft + 0.35 * rough2) : 0.0;
  mud = max(mud, caked);
  if (mud > 0.003) {
    vec4 tex = wxLayer(${LAYER.mud}, cuv, cdx, cdy);
    c = mix(c, tex.rgb * mix(1.0, 0.62, wet), mud * 0.92);
    r = mix(r, mix(0.96, 0.7, wet), mud);
    m *= 1.0 - mud;
    relief += mud * (0.0003 + 0.0009 * tex.a);
  }

  // --- sand and dust on whatever faces up
  float dustGrown = a * uWxSun.w * (1.0 - 0.6 * wet);
  float dustAt = 0.62 * smoothstep(0.1, 0.95, up) + 0.3 * soft + 0.2 * hollow + 0.12 * rough2;
  float dust = wxSpread(dustAt, dustGrown, 1.05, 0.5, 0.45);
  if (dust > 0.01) c = mix(c, wxLayer(${LAYER.dust}, cuv, cdx, cdy).rgb, dust * 0.6);
  r = mix(r, 1.0, dust);
  m *= 1.0 - dust * 0.95;

  c *= 1.0 - 0.4 * vWxDent; // shade inside the dents

  // Damp things are darker and a little shinier.
  c *= 1.0 - 0.2 * wet * smoothstep(0.35, 0.7, soft) * (0.4 + 0.6 * damp);
  r *= 1.0 - 0.18 * wet;

  diffuseColor.rgb = c;
  roughnessFactor = clamp(r, 0.05, 1.0);
  metalnessFactor = clamp(m, 0.0, 1.0);
  // Relief goes flat where it is smaller than a pixel.
  float px = length(fwidth(vWxP));
  normal = wxBump(normal, relief * uWxRelief * clamp(1.0 - px / 0.012, 0.0, 1.0), faceDirection);
}
if (vWxWorldY < uWxSoak + 0.06) {
  // Standing in water: sodden below a ragged line, with a tide mark along it.
  float line = uWxSoak + 0.04 * (texture2D(uWxField, vec2(vWxP.x + vWxP.z * 0.7, vWxP.z - vWxP.x * 0.7 + vWxP.y * 0.3) * 0.55 + uWxSeed).r - 0.5);
  float under = 1.0 - smoothstep(line - 0.008, line + 0.008, vWxWorldY);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.43, 0.34), under);
  diffuseColor.rgb *= 1.0 - 0.32 * (1.0 - smoothstep(0.0, 0.012, abs(vWxWorldY - line - 0.004)));
  roughnessFactor = mix(roughnessFactor, 0.5, under);
}
`;

function inject(shader) {
  Object.assign(shader.uniforms, this.userData.wx);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_MAIN}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${FRAGMENT_MAIN}`);
}

// under: colour beneath the coat, 0..255. Everything else is 0..1 or a little over.
const kind = ({ under = [120, 120, 120], chip = 0, metal = 0, rough = 0.8, wide = 1, dull = 0, rust = 0, stain = 0, mould = 0, grime = 1, fade = 0.5, chalk = 0, yellow = 0, dust = 1, mud = 1, runs = 1 }) => {
  const c = new THREE.Color().setRGB(under[0] / 255, under[1] / 255, under[2] / 255, THREE.SRGBColorSpace);
  return {
    uWxCoat: { value: new THREE.Vector4(c.r, c.g, c.b, chip) },
    uWxBare: { value: new THREE.Vector4(metal, rough, wide, dull) },
    uWxEat: { value: new THREE.Vector4(rust, stain, mould, grime) },
    uWxSun: { value: new THREE.Vector4(fade, chalk, yellow, dust) },
    uWxMud: { value: new THREE.Vector2(mud, runs) },
  };
};

export const KINDS = {
  paintedSteel: kind({ under: [108, 98, 90], chip: 0.95, metal: 0.6, rough: 0.55, rust: 0.95, fade: 0.55, chalk: 0.6 }),
  steel: kind({ dull: 0.8, rust: 1.1, fade: 0 }),
  tinplate: kind({ under: [148, 148, 146], chip: 0.8, metal: 0.8, rough: 0.45, dull: 0.7, rust: 1.15, fade: 0.55, yellow: 0.2 }),
  aluminium: kind({ under: [176, 178, 180], chip: 0.9, metal: 0.8, rough: 0.4, dull: 0.8, rust: 0.45, fade: 0.6, chalk: 0.3 }),
  foil: kind({ under: [172, 172, 168], chip: 0.95, metal: 0.65, rough: 0.35, wide: 0.6, dull: 0.4, stain: 0.6, mould: 0.4, fade: 0.75, chalk: 0.5, runs: 0.5 }),
  plastic: kind({ under: [190, 186, 176], chip: 0.3, rough: 0.8, stain: 0.5, mould: 0.4, fade: 0.8, chalk: 1, yellow: 0.5 }),
  // Thin bag plastic: the same colour all through, so nothing chips.
  bag: kind({ rough: 0.8, stain: 0.3, mould: 0.2, grime: 0.8, fade: 0.5, chalk: 0.7, dust: 1.25 }),
  // Moulded pulp has no printed face to wear off, so nothing browner shows under it.
  pulp: kind({ under: [126, 120, 108], chip: 0.45, rough: 1, stain: 1, mould: 1, grime: 1.15, fade: 0.2, yellow: 0.35, runs: 0.4 }),
  // Glass enamel over black iron.
  enamel: kind({ under: [46, 42, 40], chip: 0.5, metal: 0.3, rough: 0.6, wide: 0.5, rust: 0.5, stain: 0.5, grime: 0.9, fade: 0, dust: 0.9 }),
  ceramic: kind({ under: [196, 186, 168], chip: 0.45, rough: 0.9, wide: 0.5, stain: 0.8, mould: 0.4, grime: 1, fade: 0, yellow: 0.25 }),
  glass: kind({ stain: 0.35, mould: 0.15, grime: 0.8, fade: 0, dust: 1.2 }),
  // Its own grit all through, so what chips off shows only paler.
  concrete: kind({ under: [158, 150, 138], chip: 0.45, rough: 1, stain: 0.6, mould: 0.8, grime: 0.65, dust: 0.7, fade: 0, runs: 0.6 }),
  fabric: kind({ rough: 1, stain: 1, mould: 0.8, grime: 1.15, fade: 0.5, yellow: 0.35, dust: 1.1, mud: 1.2, runs: 0.2 }),
  rubber: kind({ rough: 0.95, mould: 0.2, grime: 0.6, fade: 0.2, chalk: 0.7, dust: 1.35, mud: 1.2, runs: 0.4 }),
  // Bleached grey on top, dark and damp at the bottom.
  wood: kind({ under: [142, 124, 100], chip: 0.5, rough: 1, stain: 0.8, mould: 0.6, grime: 1, fade: 0.9, dust: 0.9 }),
  // Browns inward from its edges in spots (its "coat" wearing through), then goes mouldy.
  food: kind({ under: [66, 44, 26], chip: 0.6, rough: 0.9, wide: 0.15, stain: 1.5, mould: 1.5, grime: 1.1, fade: 0.2, yellow: 0.4, dust: 0.8, runs: 0 }),
  paper: kind({ under: [214, 206, 188], chip: 0.35, rough: 1, wide: 0.6, stain: 0.95, mould: 0.6, grime: 0.95, fade: 0.45, yellow: 0.75, dust: 0.9, runs: 0.3 }),
  card: kind({ under: [150, 118, 80], chip: 0.95, rough: 1, wide: 0.75, stain: 1, mould: 0.85, grime: 0.9, fade: 0.6, yellow: 0.5, runs: 0.4 }),
};

const texUniforms = () => {
  const { color, field } = weatherTextures();
  return { uWxColor: { value: color }, uWxField: { value: field } };
};

const untouched = THREE.Material.prototype.onBeforeCompile;

// Put the layer on everything under `root`, whose own position and turn are what
// will move. `kindOf(material, mesh)` names the kind; without it a material's
// `userData.weather` does. Null leaves that material alone. `warp`, `soak` and `bulge` are how its shape gives way
// (as aging.js has it). `span` is how big the marks take it to be, if not its full
// size: a fence is long but its posts are thin. Returns what drives it.
export function weatherLayer(root, { span, seed = Math.random() * 50, kindOf = (m) => m.userData.weather ?? 'plastic', warp = [0, 0, 0], soak = { value: -100 }, bulge = 0 } = {}) {
  bakeMasks(root);
  root.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4();
  const box = new THREE.Box3();
  const point = new THREE.Vector3();
  const corners = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.computeBoundingBox();
    const { min, max } = o.geometry.boundingBox;
    inverse.copy(root.matrixWorld).invert().multiply(o.matrixWorld);
    for (let i = 0; i < 8; i++) {
      point.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(inverse);
      corners.push(point.clone());
      box.expandByPoint(point);
    }
  });
  span ??= Math.max(...box.getSize(new THREE.Vector3()).toArray());
  const uniforms = {
    ...texUniforms(),
    uWxInv: { value: new THREE.Matrix4() },
    uWxAge: { value: 0 },
    uWxSeed: { value: seed },
    uWxSpan: { value: span },
    uWxRelief: { value: 1 },
    uWxWarp: { value: new THREE.Vector3(...warp) },
    uWxSoak: soak,
    uWxBulge: { value: bulge },
    uWxUp: { value: new THREE.Vector3(0, 1, 0) },
    uWxGround: { value: new THREE.Vector2(0, span) },
    uWxPlace: { value: new THREE.Vector3(0.3, 0.6, 0) },
  };
  const copies = new Map();
  const copy = (material, mesh) => {
    const name = kindOf(material, mesh);
    if (!name) return material;
    const moved = !!mesh.geometry.attributes.wxRest;
    const key = `${material.uuid} ${name} ${moved}`;
    let out = copies.get(key);
    if (!out) {
      out = material.clone();
      out.userData = { weather: name, wx: { ...uniforms, ...KINDS[name] } };
      out.onBeforeCompile = inject;
      if (moved) out.defines = { ...out.defines, WX_REST: '' };
      if (material.onBeforeCompile !== untouched) {
        // Shader code of its own: that goes over the weathering.
        const own = material.onBeforeCompile;
        out.onBeforeCompile = function (shader, renderer) {
          own.call(this, shader, renderer);
          inject.call(this, shader);
        };
        out.customProgramCacheKey = () => `weathered ${own}`;
      }
      copies.set(key, out);
    }
    return out;
  };
  // Set as each mesh is drawn, so that however and whenever the piece was moved
  // the marks are where it now is.
  const toPiece = uniforms.uWxInv.value;
  const follow = () => toPiece.copy(root.matrixWorld).invert();
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map((m) => copy(m, o)) : copy(o.material, o);
    o.onBeforeRender = follow;
  });

  const turn = new THREE.Quaternion();
  const place = new THREE.Vector3();
  const size = new THREE.Vector3();
  const aim = new THREE.Vector3(0, 1, 0);
  const aimGround = new THREE.Vector2();
  let easing = 0; // seconds left of turning to a new resting place
  const layer = {
    uniforms,
    age: uniforms.uWxAge,
    place: uniforms.uWxPlace.value, // x wet, y sun, z buried
    relief: uniforms.uWxRelief,
    // It has come to rest as it now lies: this way is up, and the ground is here.
    // Easing over to it is done by `update`; `now` skips that.
    rest(groundY = null, now = false) {
      root.updateMatrixWorld(true);
      root.matrixWorld.decompose(place, turn, size);
      aim.set(0, 1, 0).applyQuaternion(turn.invert());
      let lo = Infinity;
      let hi = -Infinity;
      for (const c of corners) {
        const h = c.dot(aim);
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
      }
      if (groundY !== null) lo = Math.max(lo, Math.min(hi, (groundY - place.y) / size.y));
      aimGround.set(lo, hi - lo);
      if (now) {
        uniforms.uWxUp.value.copy(aim);
        uniforms.uWxGround.value.copy(aimGround);
      }
      easing = now ? 0 : 12;
    },
    // Each frame: eases over to how it last came to rest.
    update(dt) {
      if (easing <= 0) return;
      easing -= dt;
      const k = 1 - Math.exp(-dt * 0.6);
      uniforms.uWxUp.value.lerp(aim, k).normalize();
      uniforms.uWxGround.value.lerp(aimGround, k);
    },
    dispose() {
      for (const m of copies.values()) m.dispose();
    },
  };
  layer.rest(null, true);
  return layer;
}
