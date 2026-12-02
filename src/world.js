import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GROUND, GROUND_PARS, groundUniforms, setGround, TUNING } from './ground.js';
import { createTerrain, pathDip } from './terrain.js';
import { smoothstep, TAU } from './util.js';

const ORIGIN = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

// Sky colours overhead and at the horizon, by time of day.
const ZENITH_DAY = new THREE.Color('#4a8fd4');
const ZENITH_NIGHT = new THREE.Color('#04071a');
const ZENITH_TWILIGHT = new THREE.Color('#47508c');
const HORIZON_DAY = new THREE.Color('#cfdfe8');
const HORIZON_NIGHT = new THREE.Color('#161d38');
const HORIZON_TWILIGHT = new THREE.Color('#f3a468');
const SUN_COLOR = new THREE.Color('#fff1d6');
const SUN_LOW_COLOR = new THREE.Color('#ffb070');
const MOON_COLOR = new THREE.Color('#9db4ff');
export const SAND_LIGHT = GROUND.sand.light;
export const SAND_DARK = GROUND.sand.dark;

// The stretch of ground that can change shape (see terrain.js), and the ground the
// sun's shadows cover, in metres, unless the layout says otherwise (layout.js).
const LIVE_SAND = { x0: -7, x1: 6, z0: -5, z1: 5 };
const SHADOWS = { x0: -6, x1: 6, z0: -6, z1: 6 };
const TALLEST = 6; // what stands on it, at most

// The sand is computed per pixel from world position instead of a repeating image,
// so it never tiles: drifting tone, grain, and wind ripples that wander, fork and
// fade in and out the way real ones do.
const SAND_PARS = /* glsl */ `
varying vec2 vSandPos;
varying vec4 vSandWet; // x: damp with muck now, y: stained over time, z: waterlogged, w: overgrown
varying float vSandLift;
varying vec3 vSandMark; // x: trash piled close by lately, y: how deep goo has stood, z: how much of the path is still walked
uniform float uSandWater; // height of the water table; well below ground when there is none
uniform float uSandTime; // seconds, for whatever moves
uniform float uSandGust; // 0 still air .. 1 a strong gust
uniform vec3 uSandLight;
uniform vec3 uSandDark;
uniform vec3 uTrail; // the beaten path: x, z of the gate it passes through, and its half-width
uniform float uFenceGap; // half the width of the gateway, where nothing collects
uniform vec2 uFenceEnds; // where along x the front fence starts and stops
uniform vec3 uSandDrip; // x, z of where the tap's water lands, and how hard it is falling (0..1)

float sHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float sNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x),
             mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float sFbm(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += amp * sNoise(p);
    p = p * 2.03 + 17.3;
    amp *= 0.5;
  }
  return sum / 0.9375;
}
// The trail runs toward and away from the camera, wandering a little either side
// of a line through the gate. This is where its middle is at a given z.
float trailCentre(float z) {
  float along = z - uTrail.y;
  return uTrail.x + G_path_wander * sin(along * 0.7) + G_path_wanderFine * sin(along * 1.9);
}
// How worn the ground is at p: 0 untouched .. 1 the middle of the trail. The edge
// wavers, the way a path does where people cut corners.
float sandWorn = 1.0; // how much of the path here is still walked (from the ground; set in main)
// Half its width at z: as narrow as the gate where it goes through, wider away from it.
float trailHalf(float z) {
  return uTrail.z + G_path_widen * smoothstep(0.0, G_path_widenOver, abs(z - uTrail.y));
}
float trailAt(vec2 p) {
  float off = abs(p.x - trailCentre(p.y)) + (sNoise(p * 1.3) - 0.5) * G_path_edgeWaver;
  float halfWidth = trailHalf(p.y);
  return (1.0 - smoothstep(halfWidth * G_path_inner, halfWidth * G_path_outer, off)) * sandWorn;
}
// Stones on the trail: a grid of cells, some of which hold one. Returns 0..1 inside
// a stone; chance is the fraction of cells that have one.
float trailStones(vec2 p, float scale, float chance) {
  vec2 g = p * scale;
  vec2 id = floor(g);
  if (sHash(id + 11.0) > chance) return 0.0;
  vec2 d = fract(g) - 0.5 - (vec2(sHash(id + 2.1), sHash(id + 6.4)) - 0.5) * 0.5;
  float r = 0.14 + 0.2 * sHash(id + 4.9);
  return 1.0 - smoothstep(r * 0.55, r, length(d * vec2(1.0, 0.75 + 0.5 * sHash(id + 8.0))));
}
// Two octaves: for things that only need to be lumpy, not detailed.
float sFbm2(vec2 p) {
  return (sNoise(p) + 0.5 * sNoise(p * 2.03 + 17.3)) / 1.5;
}
// One layer of bubbles in the sludge: a grid of cells, about half of which hold a
// bubble that swells, bursts, and leaves a ring that spreads and dies away, each on
// its own clock. Returns the tilt it gives the surface (xy) and a little extra light (z).
vec3 gooBubbles(vec2 p, float scale, float seed) {
  vec2 g = p * scale;
  vec2 id = floor(g) + seed;
  float pick = sHash(id);
  if (pick < 0.5) return vec3(0.0);
  vec2 d = fract(g) - 0.5 - (vec2(sHash(id + 3.3), sHash(id + 8.1)) - 0.5) * 0.4;
  float dist = max(length(d), 1e-4);
  float size = 0.16 + 0.24 * sHash(id + 1.1); // as a fraction of the cell
  float t = fract(uSandTime / (2.0 + 5.0 * sHash(id + 5.7)) + pick * 7.0);
  if (t < 0.78) {
    float r = max(size * smoothstep(0.0, 0.78, t), 1e-4);
    float dome = 1.0 - smoothstep(r * 0.85, r, dist);
    float rim = smoothstep(r * 0.6, r * 0.95, dist) * dome;
    return vec3((d / dist) * (dist / r) * dome * 1.3, dome * 0.07 + rim * 0.2);
  }
  float k = (t - 0.78) / 0.22;
  float r = size * (1.0 + 1.3 * k);
  float ring = (1.0 - smoothstep(0.0, size * 0.25, abs(dist - r))) * (1.0 - k);
  return vec3((d / dist) * ring * 0.9 * sign(dist - r), ring * 0.1);
}
// Height of the surface in metres. warp bends the ripple lines; strength is how
// developed the ripples are at this spot.
float sandHeight(vec2 p, float warp, float strength, float fade) {
  float trail = trailAt(p);
  float phase = (p.y * 0.93 + p.x * 0.36 + warp) * G_sand_rippleCloseness;
  float ripple = 0.5 + 0.5 * sin(phase + 0.9 * sNoise(p * 7.0));
  ripple = pow(ripple, G_sand_rippleSharp); // broad troughs, narrower crests
  // Feet flatten the ripples and leave their own marks instead.
  float h = ripple * strength * G_sand_rippleHeight * fade * (1.0 - trail);
  if (trail > 0.01) {
    float verge = trail * (1.0 - trail) * 4.0; // 1 along the trail's margins, 0 in its middle and outside
    // Loose sand pushed aside lies in a low, crumbling ridge along each edge.
    h += verge * (0.003 + G_path_vergeHeight * sNoise(p * vec2(9.0, 3.0))) * fade;
    // Stones stand proud: a few trodden into the middle, more kicked to the sides.
    h += (trailStones(p, 26.0, G_path_stonesMiddle + G_path_stonesEdge * verge) * G_path_stoneHeight + trailStones(p + 5.3, 60.0, 0.1 + G_path_stonesEdge * verge) * 0.0015) * fade;
  }
  h += (sFbm2(p * G_sand_lumpScale) - 0.5) * G_sand_lumps * fade * (1.0 - 0.5 * trail); // lumps, scuffs and hollows
  h += (sNoise(p * 38.0) - 0.5) * G_sand_coarse * fade; // coarse grain
  return h;
}
`;

const SAND_COLOR = /* glsl */ `
sandWorn = vSandMark.z;
float sandDist = length(vViewPosition);
float sandFade = 1.0 - smoothstep(4.0, 24.0, sandDist);
float sandWarp = (sFbm2(vSandPos * 0.3) - 0.5) * G_sand_rippleWander + (sFbm2(vSandPos * 1.1 + 31.7) - 0.5) * 0.5;
float sandStrength = smoothstep(G_sand_rippleFrom, G_sand_rippleTo, sFbm2(vSandPos * 0.19 + 7.0));
float sandH = sandFade > 0.0 ? sandHeight(vSandPos, sandWarp, sandStrength, sandFade) : 0.0;

// Slow drifts between paler and darker sand, plus finer mottling.
float sandTone = sFbm(vSandPos * G_sand_toneScale + 3.1) * 0.55 + sNoise(vSandPos * 0.07 + 11.0) * 0.45;
vec3 sandCol = mix(uSandDark, uSandLight, smoothstep(G_sand_toneFrom, G_sand_toneTo, sandTone));
sandCol *= 1.0 - 0.5 * G_sand_mottle + G_sand_mottle * sFbm2(vSandPos * 8.0 + 5.0);
// Individual grains, close up only: mostly pale, a few dark.
float sandGrain = sHash(floor(vSandPos * 320.0));
float sandNear = 1.0 - smoothstep(1.5, 9.0, sandDist);
sandCol *= 1.0 + (sandGrain - 0.5) * G_sand_grain * sandNear;
sandCol *= 1.0 - step(0.985, sandGrain) * G_sand_darkGrains * sandNear;
// Coarser, darker grains collect in the troughs.
sandCol *= 1.0 - G_sand_troughDark + G_sand_troughDark * smoothstep(0.0, G_sand_rippleHeight, sandH / max(0.25, sandStrength));
// The trail. Its middle is packed hard: greyer, darker, streaked along the way people
// walk and mottled with trodden-in dirt. Its margins are the opposite - pale loose
// sand thrown aside, crumbling back in. Stones show throughout, thickest at the edges.
float sandTrail = trailAt(vSandPos);
if (sandTrail > 0.01) {
  float sandVerge = sandTrail * (1.0 - sandTrail) * 4.0;
  float sandAcrossTrail = vSandPos.x - trailCentre(vSandPos.y);
  float sandStreak = sFbm2(vec2(sandAcrossTrail * 22.0, vSandPos.y * 1.6));
  vec3 sandPacked = sandCol * G_path_tint * (1.0 - 0.5 * G_path_streaks + G_path_streaks * sandStreak) * (1.0 - 0.5 * G_path_mottle + G_path_mottle * sNoise(vSandPos * 26.0));
  sandCol = mix(sandCol, sandPacked, sandTrail * (0.55 + 0.45 * sandTrail));
  sandCol = mix(sandCol, uSandLight * (0.96 + 0.16 * sNoise(vSandPos * vec2(9.0, 3.0))), sandVerge * G_path_verge);
  // A thin dark line where the packed surface breaks off into the loose.
  sandCol *= 1.0 - G_path_edgeLine * (1.0 - smoothstep(0.0, 0.12, abs(sandTrail - 0.62))) * sandFade;
  float sandStone = max(trailStones(vSandPos, 26.0, G_path_stonesMiddle + G_path_stonesEdge * sandVerge), trailStones(vSandPos + 5.3, 60.0, 0.1 + G_path_stonesEdge * sandVerge) * 0.8);
  vec3 sandStoneCol = mix(vec3(0.3, 0.27, 0.23), vec3(0.56, 0.52, 0.45), sHash(floor(vSandPos * 26.0) + 3.0));
  sandCol = mix(sandCol, sandStoneCol, sandStone * smoothstep(0.02, 0.2, sandTrail) * sandFade);
}
// Along the foot of the fence: fine sand that has drifted up against it, paler than
// the ground, peppered with whatever small rubbish the wind has left there.
float sandFence = exp(-pow((vSandPos.y - uTrail.y) / 0.3, 2.0)) * smoothstep(uFenceGap, uFenceGap + 0.35, abs(vSandPos.x - uTrail.x))
  * smoothstep(-0.2, 0.1, vSandPos.x - uFenceEnds.x) * smoothstep(-0.2, 0.1, uFenceEnds.y - vSandPos.x);
if (sandFence > 0.02) {
  sandCol = mix(sandCol, uSandLight * 1.06, sandFence * 0.4);
  float sandBit = sHash(floor(vSandPos * vec2(60.0, 60.0)) + 9.0);
  sandCol = mix(sandCol, mix(vec3(0.22, 0.18, 0.13), vec3(0.8, 0.78, 0.7), step(0.99, sandBit)), step(0.972, sandBit) * sandFence * sandFade);
}
// Sand on the move: pale streamers snaking downwind across dry ground, thick in a
// gust and gone in a lull.
float sandDry = 1.0 - smoothstep(0.08, 0.3, vSandWet.z + vSandWet.x);
if (uSandGust * sandDry > 0.03) {
  vec2 sandWind = vec2(0.751, -0.661);
  float sandAlong = dot(vSandPos, sandWind);
  float sandAcross = dot(vSandPos, vec2(-sandWind.y, sandWind.x));
  float sandSnake = sFbm2(vec2(sandAlong * 0.6 - uSandTime * 1.5, sandAcross * 4.5 + 2.2 * sNoise(vec2(sandAlong * 0.25 - uSandTime * 0.35, sandAcross * 0.8))));
  sandCol = mix(sandCol, uSandLight * G_sand_streamerBright, smoothstep(G_sand_streamersFrom, G_sand_streamersTo, sandSnake) * uSandGust * sandDry * G_sand_streamers);
}
// Freshly drifted sand is finer and paler; the floor of a hollow is darker.
sandCol *= 1.0 + clamp(vSandLift, -0.08, 0.16) * G_sand_heightTint;
// Everything below here concerns ground that something has leaked on. Most of the
// ground is dry, and skips it.
float sandWet = 0.0;
float sandSlick = 0.0;
float sandMud = 0.0;
float sandPool = 0.0;
float sandGoo = 0.0;
float sandRind = 0.0;
float sandSalt = 0.0;
float sandMoss = 0.0;
vec2 sandGooTilt = vec2(0.0);
float sandGooRough = 0.1;
float sandGrease = 0.0;
if (vSandWet.x + vSandWet.y + vSandWet.z + vSandWet.w + vSandMark.y > 0.004) {
// Leaks. Fresh, they just darken the sand. Left to stand they stain it, and what
// colour depends on what happened to seep out at that spot: brown sludge, something
// green, rusty water, a slick of oil. Drying leaves tide lines behind.
float sandRag = (sFbm(vSandPos * G_edges_raggedScale + 40.0) - 0.5) * G_edges_ragged * step(0.02, vSandWet.x + vSandWet.y + vSandWet.z);
sandWet = smoothstep(G_edges_dampFrom, G_edges_dampTo, vSandWet.x + sandRag);
// A stain does not weather evenly: as it fades it breaks up into blotches.
float sandStained = vSandWet.y * (1.0 + G_edges_stainBreakup * 2.0 * (sFbm(vSandPos * G_edges_stainBreakupScale + 90.0) - 0.5) * (1.0 - vSandWet.y));
float sandStain = smoothstep(G_edges_stainFrom, G_edges_stainTo, sandStained + sandRag * 0.6);
float sandKindA = smoothstep(0.38, 0.62, sFbm(vSandPos * 0.8 + 70.0));
float sandKindB = smoothstep(0.38, 0.62, sFbm(vSandPos * 1.7 + 13.0));
vec3 sandSeep = mix(mix(G_textures_stainBrown, G_textures_stainGreen, sandKindA),
                    mix(G_textures_stainRust, G_textures_stainOil, sandKindA), sandKindB);
float sandRings = 0.5 + 0.5 * sin(sandStained * G_textures_tideCount + sandRag * 10.0);
float sandSet = smoothstep(0.15, 0.95, sandStained); // pale at first, deep once it has set
sandSeep = mix(vec3(1.0), sandSeep * (1.0 - 0.5 * G_textures_tideLines + G_textures_tideLines * sandRings), G_textures_stainFaint + (1.0 - G_textures_stainFaint) * sandSet);
sandCol *= mix(vec3(1.0), sandSeep, sandStain);
// Under and close by piled trash, the stain is darker and grosser: greasy blotches
// that catch the light, a yellow leachate, spots of mould, and crumbs of rot.
float sandPile = vSandMark.x * sandStain;
if (sandPile > 0.01) {
  sandCol *= mix(1.0, G_textures_pileDark, sandPile);
  float sandLeach = smoothstep(0.48, 0.64, sFbm(vSandPos * 2.2 + 51.0)) * sandPile * G_textures_leachate;
  sandCol *= mix(vec3(1.0), G_textures_leachateColour, min(1.0, sandLeach));
  sandGrease = min(1.0, smoothstep(0.54, 0.7, sFbm(vSandPos * 3.3 + 17.0)) * sandPile * G_textures_grease);
  sandCol = mix(sandCol, G_textures_greaseColour * (0.8 + 0.4 * sNoise(vSandPos * 25.0)), sandGrease * 0.85);
  // Mould grows in colonies: dark, fuzzy-edged spots, gathered in patches.
  vec2 sandCell = floor(vSandPos * 12.0);
  float sandSpotHash = sHash(sandCell + 31.0);
  vec2 sandSpotAt = (vec2(sHash(sandCell + 5.0), sHash(sandCell + 8.0)) - 0.5) * 0.35;
  float sandSpotR = length(fract(vSandPos * 12.0) - 0.5 - sandSpotAt) / (0.1 + 0.18 * sandSpotHash);
  sandSpotR *= 0.75 + 0.5 * sNoise(vSandPos * 90.0);
  float sandColony = step(0.6, sandSpotHash) * smoothstep(0.42, 0.58, sFbm(vSandPos * 3.0 + 33.0)) * sandPile * G_textures_mould;
  sandCol = mix(sandCol, G_textures_mouldColour * (0.75 + 0.5 * sandSpotHash), min(1.0, (1.0 - smoothstep(0.4, 1.0, sandSpotR)) * sandColony * 0.85));
  float sandCrumb = step(0.975, sHash(floor(vSandPos * 130.0) + 3.0)) * sandPile * G_textures_crumbs;
  sandCol = mix(sandCol, vec3(0.12, 0.09, 0.06), min(1.0, sandCrumb));
}
// Where goo has stood and gone, a dark imprint, darkest where it was deepest. It is
// ringed with the shorelines it left as it dried and sank away, and a dark crust
// marks where its edge was. As it fades, the outline draws in.
float sandMarked = vSandMark.y;
if (sandMarked > 0.005) {
  float sandM = sandMarked * (0.6 + 0.8 * sFbm(vSandPos * 7.0 + 61.0)) + sandRag * 0.12;
  float sandIn = smoothstep(0.02, 0.1, sandM);
  sandCol *= mix(vec3(1.0), G_textures_gooMarkColour, sandIn * (0.55 + 0.45 * smoothstep(0.1, 0.7, sandM)));
  // The lines crowd toward the edge, where it shrank slowest.
  float sandLevel = fract(sqrt(max(sandM, 0.0)) * G_textures_gooMarkRingCount);
  float sandShore = smoothstep(0.72, 0.96, sandLevel) * (1.0 - smoothstep(0.96, 1.0, sandLevel));
  sandCol *= 1.0 - sandShore * sandIn * (1.0 - 0.75 * smoothstep(0.15, 0.6, sandM)) * 0.55 * G_textures_gooMarkRings;
  float sandCrust = smoothstep(0.0, 0.035, sandM) * (1.0 - smoothstep(0.06, 0.14, sandM)) * (0.6 + 0.4 * sFbm(vSandPos * 18.0 + 4.0));
  sandCol = mix(sandCol, G_textures_gooMarkEdgeColour, min(1.0, sandCrust * G_textures_gooMarkEdge));
}
sandCol *= mix(1.0, G_textures_damp, sandWet);
// Where something has gone under in soaked ground, what leaked from the heap
// collects in the hollow. It is not one flat colour: slow marbling, a paler scum
// riding on it, an oily film, bits afloat, and bubbles that swell and burst.
float sandSoaked = smoothstep(0.2, 0.5, max(vSandWet.x, vSandWet.y));
float sandGooDepth = -0.02 - vSandLift + sandRag * G_edges_shoreRagged;
sandGoo = smoothstep(0.0, 0.018, sandGooDepth) * sandSoaked;
if (sandGoo > 0.002) {
  vec2 flow = vec2(uSandTime * 0.012, -uSandTime * 0.008);
  float swirl = sFbm(vSandPos * 5.0 + flow + 3.0 * sFbm(vSandPos * 2.3 - flow));
  float scum = smoothstep(0.5, 0.68, swirl);
  vec3 goo = mix(G_textures_sludgeGreen, G_textures_sludgeBrown, sandKindA);
  goo = mix(goo, G_textures_sludgeScum, scum * 0.7);
  float film = sFbm(vSandPos * 9.0 - flow * 2.0);
  goo += (0.5 + 0.5 * cos(6.2832 * (film * 2.0 + vec3(0.0, 0.33, 0.67)))) * G_textures_sludgeFilm * (1.0 - scum);
  goo = mix(goo, vec3(0.32, 0.29, 0.2), step(0.993, sHash(floor(vSandPos * 70.0) + 2.0)) * 0.6);
  vec3 bubbles = gooBubbles(vSandPos, 11.0, 0.0) + gooBubbles(vSandPos + 3.7, 6.0, 40.0);
  bubbles *= G_textures_bubbles;
  goo += bubbles.z;
  // A thick, slowly heaving surface, plus the bubbles.
  sandGooTilt = bubbles.xy + (vec2(sFbm(vSandPos * 14.0 + flow * 3.0), sFbm(vSandPos * 14.0 + 9.0 - flow * 3.0)) - 0.5) * 0.4;
  sandGooRough = mix(0.07, 0.55, scum);
  sandCol = mix(sandCol, goo, sandGoo);
}
// Round its edge, a rind of dried muck.
sandRind = smoothstep(-0.016, -0.004, sandGooDepth) * (1.0 - smoothstep(0.0, 0.012, sandGooDepth)) * sandSoaked;
sandCol = mix(sandCol, mix(vec3(0.1, 0.08, 0.045), vec3(0.3, 0.27, 0.18), step(0.94, sHash(floor(vSandPos * 110.0) + 7.0))), sandRind * G_edges_rind);
// Clean water: the sand goes dark and heavy, and slick where it is saturated.
sandMud = smoothstep(G_edges_mudFrom, G_edges_mudTo, vSandWet.z + sandRag * 0.7);
sandSlick = smoothstep(0.6, 0.95, vSandWet.z + sandRag * 0.4);
sandCol *= mix(vec3(1.0), G_textures_mud, sandMud);
sandCol *= mix(1.0, G_textures_slick, sandSlick);
// Standing water: wherever waterlogged ground has dropped below the water table -
// the basin under the tap, the holes things leave as they go under. The edge is
// feathered and ragged so it reads as a shoreline, not a cut-out.
float sandLogged = smoothstep(0.25, 0.55, vSandWet.z) * (1.0 - sandTrail);
float sandDepth = uSandWater - vSandLift + sandRag * G_edges_shoreRagged; // metres under water; negative = above it
sandPool = smoothstep(0.0, G_edges_shore, sandDepth) * smoothstep(0.25, 0.55, vSandWet.z);
// It is muddy water: silt-brown, paler where it is shallow enough to see the bottom,
// with sediment turning slowly in it.
vec3 sandWaterCol = mix(G_textures_waterShallow, G_textures_waterDeep, smoothstep(0.0, G_textures_waterDeepAt, sandDepth));
sandWaterCol *= 0.82 + 0.36 * sFbm2(vSandPos * 6.0 + vec2(uSandTime * 0.03, -uSandTime * 0.02));
sandCol = mix(sandCol, sandWaterCol, sandPool);
// What rings a puddle that has stood for a while, working outward from the water:
// a dark scum in the shallows, a pale crust of dried salt at the waterline, then
// moss on the damp ground just above it. Beyond that, nothing.
float sandShallows = smoothstep(-0.001, 0.004, sandDepth) * (1.0 - smoothstep(0.006, 0.016, sandDepth)) * sandLogged;
sandCol = mix(sandCol, vec3(0.19, 0.15, 0.08), sandShallows * G_edges_scum);
sandSalt = smoothstep(-0.011, -0.005, sandDepth) * (1.0 - smoothstep(-0.001, 0.004, sandDepth))
               * sandLogged * smoothstep(0.03, 0.2, vSandWet.w);
// The crust is broken up: flaked, cracked, thicker in places.
sandSalt *= smoothstep(0.36, 0.6, sFbm(vSandPos * 5.0 + 2.0)) * (0.4 + 0.6 * smoothstep(0.3, 0.65, sFbm(vSandPos * 42.0 + 6.0)));
sandCol = mix(sandCol, G_textures_saltColour * (0.8 + 0.35 * sHash(floor(vSandPos * 200.0))), sandSalt * G_edges_salt);
sandMoss = smoothstep(-0.028, -0.021, sandDepth) * (1.0 - smoothstep(-0.011, -0.006, sandDepth))
               * sandLogged * smoothstep(0.25, 0.7, vSandWet.w) * smoothstep(0.3, 0.55, sFbm(vSandPos * 7.0 + 21.0));
sandCol = mix(sandCol, G_textures_mossColour * (0.65 + 0.7 * sFbm(vSandPos * 33.0)), sandMoss * G_edges_moss);
}
diffuseColor.rgb *= sandCol;
`;

const SAND_NORMAL = /* glsl */ `
// Start from the real slope of the ground (drifts and hollows), then add the ripples
// - which only show close to, so the far ground skips them.
vec3 sandN = inverseTransformDirection(normal, viewMatrix);
if (sandFade > 0.0) {
  float sandE = 0.01;
  float sandHx = sandHeight(vSandPos + vec2(sandE, 0.0), sandWarp, sandStrength, sandFade);
  float sandHz = sandHeight(vSandPos + vec2(0.0, sandE), sandWarp, sandStrength, sandFade);
  sandN.xz -= vec2(sandHx - sandH, sandHz - sandH) / sandE * (1.0 - 0.6 * sandWet) * (1.0 - 0.85 * sandSlick);
}
sandN = mix(sandN, vec3(0.0, 1.0, 0.0), max(sandPool, sandGoo)); // liquid lies flat
sandN.xz += sandGooTilt * sandGoo;
if (sandPool > 0.01) {
  // The water is never quite still: a slow shimmer everywhere, and rings spreading
  // from where the tap's stream lands.
  vec2 sandShimmer = vec2(sNoise(vSandPos * 24.0 + uSandTime * vec2(0.5, 0.3)), sNoise(vSandPos * 24.0 + 7.0 - uSandTime * vec2(0.3, 0.45))) - 0.5;
  vec2 sandFromDrip = vSandPos - uSandDrip.xy;
  float sandDripDist = max(length(sandFromDrip), 1e-3);
  float sandRing = sin(sandDripDist * 70.0 - uSandTime * 9.0) * exp(-sandDripDist * 4.5) * uSandDrip.z;
  sandN.xz += (sandShimmer * 0.1 + (sandFromDrip / sandDripDist) * sandRing * 0.4) * sandPool;
}
// Very gentle swells, too broad to see as shapes but enough to vary the light.
sandN.xz += (vec2(sNoise(vSandPos * 0.5 + 5.0), sNoise(vSandPos * 0.5 + 9.0)) - 0.5) * G_sand_swell;
normal = normalize((viewMatrix * vec4(normalize(sandN), 0.0)).xyz);
roughnessFactor = mix(roughnessFactor, G_textures_dampShine, sandWet); // wet sand glistens
roughnessFactor = mix(roughnessFactor, 0.3, sandGrease); // grease shines
roughnessFactor = mix(mix(roughnessFactor, 0.6, sandMud), 0.34, sandSlick);
// The pool catches the light, but it is too cloudy to be a mirror.
roughnessFactor = mix(roughnessFactor, G_textures_waterShine, sandPool);
metalnessFactor = mix(metalnessFactor, 0.22, sandPool);
// Sludge shines but does not mirror; moss is matt.
roughnessFactor = mix(roughnessFactor, sandGooRough, sandGoo);
roughnessFactor = mix(roughnessFactor, 1.0, max(max(sandMoss, sandSalt), sandRind));
metalnessFactor = mix(metalnessFactor, 0.15, sandGoo);
`;

// In the tuner's yard, what each spot remembers can be shown in place of the sand:
// 1 height, 2 damp, 3 stain, 4 waterlogged, 5 growth, 6 load, 7 packed, and two kept
// only for the look: 8 trash nearby, 9 where goo stood.
const SAND_VIEW = /* glsl */ `
if (uSandView > 0.5) {
  vec3 sandShown = vec3(0.06);
  if (uSandView < 1.5) sandShown = vSandLift > 0.0 ? vec3(1.0, 0.72, 0.25) * min(1.0, vSandLift / 0.15) : vec3(0.25, 0.55, 1.0) * min(1.0, -vSandLift / 0.15);
  else if (uSandView < 2.5) sandShown = vec3(0.75, 0.45, 1.0) * vSandWet.x;
  else if (uSandView < 3.5) sandShown = vec3(1.0, 0.4, 0.25) * vSandWet.y;
  else if (uSandView < 4.5) sandShown = vec3(0.3, 0.65, 1.0) * vSandWet.z;
  else if (uSandView < 5.5) sandShown = vec3(0.35, 0.9, 0.3) * vSandWet.w;
  else if (uSandView < 6.5) sandShown = vec3(1.0, 0.85, 0.3) * vSandSpot.x;
  else if (uSandView < 7.5) sandShown = vec3(0.85, 0.8, 0.75) * vSandSpot.y;
  else if (uSandView < 8.5) sandShown = vec3(1.0, 0.55, 0.75) * vSandMark.x;
  else sandShown = vec3(0.55, 0.85, 0.75) * vSandMark.y;
  outgoingLight = sandShown + 0.02;
}
#include <opaque_fragment>`;

// The sky is the inside of a big sphere, shaded by direction: a gradient from the
// horizon haze up to the zenith, the sun with its glow, and at night a moon and stars.
const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSun;
uniform vec3 uMoonDir;
uniform float uNight;
varying vec3 vDir;

float skyHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec3 d = normalize(vDir);
  vec3 col = mix(uHorizon, uZenith, pow(max(d.y, 0.0), 0.55));

  // Sun: a hard disc, a tight halo, and a broad warm wash around it.
  float s = max(dot(d, uSunDir), 0.0);
  col += uSunColor * uSun * (smoothstep(0.9994, 0.9997, s) * 8.0 + pow(s, 180.0) * 0.6 + pow(s, 8.0) * 0.16);

  float m = max(dot(d, uMoonDir), 0.0);
  col += vec3(0.86, 0.9, 1.0) * uNight * (smoothstep(0.9996, 0.9998, m) * 1.6 + pow(m, 90.0) * 0.1);

  // Stars: one per cell of a grid wrapped round the sky, most cells empty.
  vec2 grid = vec2(atan(d.z, d.x), asin(clamp(d.y, -1.0, 1.0))) * 64.0;
  vec2 cell = floor(grid);
  vec2 offset = (vec2(skyHash(cell + 3.1), skyHash(cell + 7.7)) - 0.5) * 0.7;
  float star = step(0.9, skyHash(cell)) * smoothstep(0.08, 0.0, length(fract(grid) - 0.5 - offset));
  col += vec3(star * (0.35 + 0.65 * skyHash(cell + 1.3))) * uNight * uNight * smoothstep(0.03, 0.3, d.y);

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const sandLight = { value: new THREE.Color(SAND_LIGHT) };
const sandDark = { value: new THREE.Color(SAND_DARK) };
const sandView = { value: 0 };
const sandWater = { value: -1 };
const sandTime = { value: 0 };
const sandGust = { value: 0 };
const fenceGap = { value: 0.5 };
const fenceLimits = { value: new THREE.Vector2(-1000, 1000) };
const sandDrip = { value: new THREE.Vector3() };

// A small smooth wobble along x, for things that should not be dead level.
const wobble = (x) => 0.5 + 0.3 * Math.sin(x * 1.7 + 0.6) + 0.2 * Math.sin(x * 4.3 + 2.1);
const sandTrail = { value: new THREE.Vector3(0, 0, GROUND.path.width) };

// Where the middle of the trail is at a given z. Must match trailCentre() in the shader.
export function trailCentre(z) {
  const along = z - sandTrail.value.y;
  return sandTrail.value.x + GROUND.path.wander * Math.sin(along * 0.7) + GROUND.path.wanderFine * Math.sin(along * 1.9);
}
// How worn the ground is at (x, z), without the wavering edge the shader adds.
// Half the trail's width at a given z. Must match trailHalf() in the shader.
export function trailHalf(z) {
  return sandTrail.value.z + GROUND.path.widen * smoothstep(0, GROUND.path.widenOver, Math.abs(z - sandTrail.value.y));
}

function trailWear(x, z) {
  const half = trailHalf(z);
  return 1 - smoothstep(half * GROUND.path.inner, half * GROUND.path.outer, Math.abs(x - trailCentre(z)));
}

function sandMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSandWater = sandWater;
    shader.uniforms.uSandTime = sandTime;
    shader.uniforms.uSandGust = sandGust;
    shader.uniforms.uFenceGap = fenceGap;
    shader.uniforms.uFenceEnds = fenceLimits;
    shader.uniforms.uSandDrip = sandDrip;
    shader.uniforms.uTrail = sandTrail;
    shader.uniforms.uSandLight = sandLight;
    shader.uniforms.uSandDark = sandDark;
    Object.assign(shader.uniforms, groundUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aWet;\nattribute vec3 aMark;\nvarying vec2 vSandPos;\nvarying vec4 vSandWet;\nvarying float vSandLift;\nvarying vec3 vSandMark;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSandPos = (modelMatrix * vec4(transformed, 1.0)).xz;\nvSandWet = aWet;\nvSandMark = aMark;\nvSandLift = transformed.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${GROUND_PARS}\n${SAND_PARS}`)
      .replace('#include <map_fragment>', SAND_COLOR)
      .replace('#include <normal_fragment_maps>', SAND_NORMAL);
    if (TUNING) {
      shader.uniforms.uSandView = sandView;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uSandView;')
        .replace('#include <opaque_fragment>', SAND_VIEW)
        .replace('#include <common>', '#include <common>\nvarying vec4 vSandSpot;');
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aSpot;\nvarying vec4 vSandSpot;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSandSpot = aSpot;');
    }
  };
  return mat;
}

// Desert floor, sky, and a sun/moon that follow the time of day
// (0..1, 0.5 = noon). `gate` is where the trail passes through the fence, `fenceEnds`
// where that fence starts and stops along x, `sand` the ground that can change shape
// and `shadows` the ground that is given them.
export function createWorld(scene, renderer, { gate = { x: 0, z: 0, width: 1 }, fenceEnds = [-1000, 1000], sand: live = LIVE_SAND, shadows = SHADOWS } = {}) {
  sandTrail.value.set(gate.x, gate.z, GROUND.path.width);
  fenceGap.value = gate.width / 2;
  fenceLimits.value.set(...fenceEnds);
  const horizon = new THREE.Color();
  const zenith = new THREE.Color();
  scene.background = horizon;
  scene.fog = new THREE.Fog(horizon, 16, 75); // distance fades into the horizon colour

  const skyUniforms = {
    uZenith: { value: zenith },
    uHorizon: { value: horizon },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color() },
    uSun: { value: 1 },
    uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
    uNight: { value: 0 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(170, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const hemi = new THREE.HemisphereLight(0xffffff, 0xb89868, 1);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  scene.add(sun, sun.target);

  // The sun's shadows are drawn for a box round the ground they have to cover, as
  // tight as it can be from wherever the sun is. `toSun` is the way to it.
  const lightAxes = new THREE.Matrix4();
  const corner = new THREE.Vector3();
  const toSun = new THREE.Vector3(0, 1, 0);
  let shadowGround = shadows;
  function fitShadows() {
    const { x0, x1, z0, z1 } = shadowGround;
    sun.target.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    lightAxes.lookAt(toSun, ORIGIN, UP).invert();
    const box = { left: 0, right: 0, bottom: 0, top: 0, near: 0, far: 0 };
    for (const x of [x0, x1]) for (const y of [0, TALLEST]) for (const z of [z0, z1]) {
      corner.set(x, y, z).sub(sun.target.position).applyMatrix4(lightAxes);
      box.left = Math.min(box.left, corner.x);
      box.right = Math.max(box.right, corner.x);
      box.bottom = Math.min(box.bottom, corner.y);
      box.top = Math.max(box.top, corner.y);
      box.near = Math.max(box.near, corner.z); // how far toward the sun
      box.far = Math.min(box.far, corner.z);
    }
    const away = box.near + 5;
    sun.position.copy(sun.target.position).addScaledVector(toSun, away);
    Object.assign(sun.shadow.camera, { left: box.left, right: box.right, bottom: box.bottom, top: box.top, near: 0.5, far: away - box.far + 1 });
    sun.shadow.camera.updateProjectionMatrix();
    // Enough to hide the size of a texel, and no more.
    const texel = Math.max((box.right - box.left) / sun.shadow.mapSize.x, (box.top - box.bottom) / sun.shadow.mapSize.y);
    sun.shadow.normalBias = 1.7 * texel;
  }
  sun.shadow.bias = -0.0002;
  // 2048 across even for the whole lot: side by side with 4096 on the same seed it cannot be
  // told apart (shadow edges a shade softer), and it holds a quarter of the memory.
  // Performance report, item 6.
  {
    const size = Math.min(2048, renderer.capabilities.maxTextureSize);
    sun.shadow.mapSize.set(size, size);
  }

  // The ground is one material in two pieces: a big fixed sheet with a rectangular
  // hole in it, and the live patch that fills the hole.
  const sand = sandMaterial();
  const { x0, x1, z0, z1 } = live;
  const sheet = new THREE.Shape().absarc(0, 0, 90, 0, TAU, false);
  // Laying the shape flat turns its y into -z.
  sheet.holes.push(new THREE.Path().moveTo(x0, -z1).lineTo(x1, -z1).lineTo(x1, -z0).lineTo(x0, -z0).closePath());
  const sheetGeo = new THREE.ShapeGeometry(sheet, 48).rotateX(-Math.PI / 2);
  sheetGeo.setAttribute('aWet', new THREE.BufferAttribute(new Float32Array(sheetGeo.attributes.position.count * 4), 4));
  // Off the live patch the path is always walked.
  sheetGeo.setAttribute('aMark', new THREE.BufferAttribute(new Float32Array(sheetGeo.attributes.position.count * 3).map((v, i) => (i % 3 === 2 ? 1 : 0)), 3));
  if (TUNING) sheetGeo.setAttribute('aSpot', new THREE.BufferAttribute(new Float32Array(sheetGeo.attributes.position.count * 4), 4));
  const ground = new THREE.Mesh(sheetGeo, sand);
  ground.receiveShadow = true;
  // The trail is trodden a little below the sand either side of it.
  // ...and sand has banked up along the foot of the fence, unevenly, except in the gateway.
  const fenceBank = (x, z) => {
    const clear =
      smoothstep(gate.width / 2, gate.width / 2 + 0.35, Math.abs(x - gate.x)) *
      smoothstep(-0.3, 0.1, x - fenceEnds[0]) *
      smoothstep(-0.3, 0.1, fenceEnds[1] - x);
    // Wider on the near side, where the wind comes from.
    const across = (z - gate.z) / (z > gate.z ? GROUND.levels.fenceNear : GROUND.levels.fenceFar);
    return (GROUND.levels.fenceBank + GROUND.levels.fenceUneven * wobble(x)) * Math.exp(-across * across) * clear;
  };
  // The trail is sunk into the sand, with a low lip of the sand it pushed aside along each edge.
  const trailLip = (x, z) => {
    const out = Math.abs(x - trailCentre(z)) - trailHalf(z) * GROUND.path.outer;
    return GROUND.path.berm * Math.exp(-((out / 0.1) ** 2));
  };
  const terrain = createTerrain(sand, live, (x, z) => -GROUND.path.depth * pathDip(trailWear(x, z)) + trailLip(x, z) + fenceBank(x, z), undefined, trailWear);
  scene.add(ground, terrain.mesh);

  // Returns how much daylight there is (0..1) so effects can dim at night.
  function update(dayT) {
    const angle = (dayT - 0.25) * Math.PI * 2;
    const elev = Math.sin(angle); // 1 at noon, -1 at midnight
    const dayness = smoothstep(-0.2, 0.3, elev);
    const twilight = (1 - smoothstep(0, 0.3, Math.abs(elev))) * 0.4;

    zenith.copy(ZENITH_NIGHT).lerp(ZENITH_DAY, dayness).lerp(ZENITH_TWILIGHT, twilight);
    horizon.copy(HORIZON_NIGHT).lerp(HORIZON_DAY, dayness).lerp(HORIZON_TWILIGHT, Math.min(0.75, twilight * 1.9));
    scene.fog.color.copy(horizon);

    // One shadow-casting light plays both sun and moon; it swaps at the horizon
    // where its intensity is zero.
    const up = elev >= 0;
    const sign = up ? 1 : -1;
    toSun.set(Math.cos(angle) * 0.8 * sign, Math.abs(elev) + 0.05, 0.55).normalize();
    fitShadows();
    // In the sky the sun and moon sit opposite each other and really do set.
    skyUniforms.uSunDir.value.set(Math.cos(angle) * 0.8, elev, 0.55).normalize();
    skyUniforms.uMoonDir.value.set(-Math.cos(angle) * 0.8, -elev, 0.55).normalize();
    skyUniforms.uSun.value = smoothstep(-0.08, 0.06, elev);
    skyUniforms.uNight.value = 1 - dayness;
    if (up) {
      sun.color.copy(SUN_LOW_COLOR).lerp(SUN_COLOR, smoothstep(0, 0.5, elev));
      sun.intensity = smoothstep(0, 0.25, elev) * 3.4;
      skyUniforms.uSunColor.value.copy(sun.color);
    } else {
      sun.color.copy(MOON_COLOR);
      sun.intensity = smoothstep(0, 0.25, -elev) * 0.7;
    }

    hemi.color.copy(zenith).lerp(horizon, 0.6);
    hemi.intensity = 0.7 + dayness * 0.45;
    scene.environmentIntensity = 0.2 + dayness * 0.4;
    return dayness;
  }

  update(0.3);
  // Height of standing water over the live sand (see the sand shader); null for none.
  const setWater = (y) => (sandWater.value = y ?? -1);

  // Seconds, for the things in the sand that move (sludge, blowing sand), and how hard it is gusting.
  const setTime = (seconds, gust = 0) => {
    sandTime.value = seconds;
    sandGust.value = gust;
  };

  // Where falling water is hitting a pool, and how hard (0..1), for the rings it makes.
  const setDrip = (x, z, strength) => sandDrip.value.set(x, z, strength);

  // Move the trail to a gate somewhere else, and change where the fence ends and what
  // ground has shadows (the map does this as they are dragged). The sand banked along
  // the fence, and the live sand itself, stay where they were first laid.
  const setLayout = (to) => {
    sandTrail.value.x = to.gate.x;
    sandTrail.value.y = to.gate.z;
    fenceGap.value = to.gate.width / 2;
    fenceLimits.value.set(...to.fenceEnds);
    shadowGround = to.shadows;
    fitShadows();
  };

  // For the ground tuner: try other numbers for the ground (the whole of ground.json),
  // and choose what of it to show (see SAND_VIEW). How the land lies to begin with is
  // only laid when the yard is loaded.
  const tune = {
    set(numbers) {
      setGround(numbers);
      sandLight.value.set(GROUND.sand.light);
      sandDark.value.set(GROUND.sand.dark);
      sandTrail.value.z = GROUND.path.width;
    },
    show(view) {
      sandView.value = view;
    },
  };

  return { update, ground, terrain, setWater, setTime, setDrip, setLayout, tune };
}
