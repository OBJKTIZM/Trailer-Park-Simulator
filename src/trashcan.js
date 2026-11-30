import * as THREE from 'three';
import { madeOf, weatheredMaterial } from './props/wear.js';
import { rubbishTexture } from './textures.js';
import { rand, shadows, smoothstep, TAU } from './util.js';
import { weatherLayer } from './weather-layer.js';
import { NEW_WEATHER } from './weather-mode.js';

// Dimensions before `scale` is applied.
const H = 0.72;
const R_TOP = 0.3;
const R_BOTTOM = 0.25;
const RIBS = 20;

const radiusAt = (y) => R_BOTTOM + (R_TOP - R_BOTTOM) * (y / H);

function ring(radius, tube, y) {
  const geo = new THREE.TorusGeometry(radius, tube, 10, 64).rotateX(Math.PI / 2);
  geo.translate(0, y, 0);
  return geo;
}

// Muck on the outside of the can, driven by one number (0 clean .. 1 filthy): a crust
// under the rim, and runs that start there and creep down. The can's texture wraps
// once around it, so splitting it into columns gives each run its own track.
const GRIME_PARS = /* glsl */ `
uniform float uGrime;
float grimeHash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float grimeNoise(float x) {
  float i = floor(x);
  float f = fract(x);
  return mix(grimeHash(i), grimeHash(i + 1.0), f * f * (3.0 - 2.0 * f));
}
`;
const GRIME_MAIN = /* glsl */ `
{
  float gDown = 1.0 - vMapUv.y; // 0 at the rim, 1 at the ground
  float gTrack = vMapUv.x * 64.0;
  float gId = floor(gTrack);
  // Not every track runs; each starts at its own moment and reaches its own length.
  float gStarted = smoothstep(0.0, 1.0, uGrime * 1.6 - grimeHash(gId + 2.2) * 0.6);
  float gLen = step(0.4, grimeHash(gId)) * (0.1 + 0.8 * grimeHash(gId + 7.3)) * gStarted;
  float gWide = 0.14 + 0.22 * grimeHash(gId + 3.1);
  float gX = fract(gTrack) - 0.5 + 0.12 * sin(gDown * 24.0 + gId * 1.7);
  float gRun = (1.0 - smoothstep(gWide * 0.5, gWide, abs(gX))) * (1.0 - smoothstep(gLen * 0.8, gLen, gDown));
  // The bead hanging at the end of each run.
  float gBead = (1.0 - smoothstep(0.0, gWide * 1.5, length(vec2(gX, (gDown - gLen * 0.93) * 9.0)))) * step(0.03, gLen);
  // Crust building down from the rim, ragged along its lower edge.
  float gCrust = 0.012 + 0.1 * uGrime * (0.35 + 0.65 * grimeNoise(vMapUv.x * 46.0));
  float gRim = (1.0 - smoothstep(gCrust * 0.6, gCrust, gDown)) * smoothstep(0.0, 0.2, uGrime);
  // A paler smear either side of each run.
  float gSmear = (1.0 - smoothstep(gWide, gWide * 2.8, abs(gX))) * (1.0 - smoothstep(gLen * 0.9, gLen * 1.3, gDown)) * step(0.03, gLen);

  float gMask = max(max(gRun, gBead), gRim);
  vec3 gMuck = mix(vec3(0.15, 0.11, 0.07), vec3(0.17, 0.19, 0.09), grimeHash(gId + 5.5)); // brown to green-black
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.58, 0.46), max(gSmear * 0.5, uGrime * 0.25));
  diffuseColor.rgb = mix(diffuseColor.rgb, gMuck, gMask * 0.93);
  roughnessFactor = mix(roughnessFactor, 0.32, gMask); // still wet
  metalnessFactor *= 1.0 - gMask;
}
`;

// `lidAngle` is the direction (atan2(z, x) in the can's frame) the lid leans on.
export function createTrashCan({ scale = 1.3, lidAngle = 2.97 } = {}) {
  const group = new THREE.Group();
  group.scale.setScalar(scale);

  // Galvanised steel: rust creeps up from the ground and down from the rim,
  // and runs below wherever it has taken hold.
  const galvanised = { base: [168, 176, 182], rough: 0.42, metal: 0.85 };
  const bodyMat = weatheredMaterial({
    ...galvanised,
    w: 1024,
    h: 512,
    density: 1.5,
    size: 0.8,
    weight: (u, v) => Math.min(1, 0.06 + smoothstep(0.55, 0.97, v) + 0.6 * (1 - smoothstep(0, 0.1, v))),
    streaks: 0.6,
    dust: 0.8,
    haze: 0.05,
    scratches: 90,
  }, madeOf('steel'));
  const grime = { value: 0 };
  bodyMat.onBeforeCompile = (shader) => {
    shader.uniforms.uGrime = grime;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${GRIME_PARS}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${GRIME_MAIN}`);
  };
  const trimMat = weatheredMaterial(
    { ...galvanised, w: 256, h: 256, density: 1.6, size: 0.8, streaks: 0.2, haze: 0.08 },
    { ...madeOf('steel'), side: THREE.DoubleSide },
  );
  // The inside has had years of wet rubbish against it: mostly rust, stained
  // everywhere else, with black muck building up toward the bottom.
  const insideMat = weatheredMaterial(
    {
      w: 512,
      h: 256,
      base: [118, 112, 102],
      rough: 0.7,
      metal: 0.45,
      stain: [96, 62, 38],
      density: 4.5,
      size: 1.3,
      lo: 0.36,
      hi: 0.62,
      weight: (u, v) => 0.45 + 0.55 * smoothstep(0.2, 0.9, v),
      streaks: 0.8,
      grime: 1.1,
      haze: 0.04,
      scratches: 60,
    },
    { ...madeOf('steel'), side: THREE.BackSide },
  );
  const floorMat = weatheredMaterial({
    w: 256,
    h: 256,
    base: [96, 88, 78],
    rough: 0.8,
    metal: 0.3,
    stain: [70, 48, 32],
    density: 5,
    size: 1.4,
    lo: 0.34,
    hi: 0.6,
    streaks: 0,
    grime: 0.6,
    haze: 0.25,
  }, madeOf('steel'));

  // Tapered, open-topped body with pressed vertical ribs and a few dents.
  const bodyGeo = new THREE.CylinderGeometry(R_TOP, R_BOTTOM, H, RIBS * 8, 24, true);
  const dents = Array.from({ length: 6 }, () => ({
    a: rand(0, TAU),
    y: rand(-0.26, 0.26),
    r: rand(0.05, 0.11),
    depth: rand(0.04, 0.1),
  }));
  const pos = bodyGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    let s = 1;
    if (Math.abs(y) < H * 0.4) s += 0.02 * Math.cos(ang * RIBS);
    for (const d of dents) {
      const da = Math.atan2(Math.sin(ang - d.a), Math.cos(ang - d.a)) * 0.27;
      const dy = y - d.y;
      s -= d.depth * Math.exp(-(da * da + dy * dy) / (d.r * d.r));
    }
    pos.setXYZ(i, x * s, y, z * s);
  }
  bodyGeo.computeVertexNormals();
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = H / 2 + 0.01;
  group.add(body);

  // Same shape a hair smaller, facing inward, so the interior gets its own surface.
  const inside = new THREE.Mesh(bodyGeo, insideMat);
  inside.position.copy(body.position);
  inside.scale.set(0.988, 1, 0.988);
  group.add(inside);

  const bottom = new THREE.Mesh(new THREE.CircleGeometry(R_BOTTOM, 40).rotateX(-Math.PI / 2), floorMat);
  bottom.position.y = 0.03;
  group.add(bottom);

  // The rim gets its own material so it can blacken along with the muck below it.
  const rimMat = trimMat.clone();
  const rim = new THREE.Mesh(ring(R_TOP, 0.014, H + 0.01), rimMat);
  group.add(rim);
  group.add(new THREE.Mesh(ring(radiusAt(H - 0.07) + 0.004, 0.008, H - 0.06), trimMat));
  group.add(new THREE.Mesh(ring(radiusAt(0.07) + 0.004, 0.008, 0.08), trimMat));
  group.add(new THREE.Mesh(ring(R_BOTTOM, 0.012, 0.014), trimMat));

  // Side handles.
  for (const side of [1, -1]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 8, 20, Math.PI), trimMat);
    handle.rotation.z = (-side * Math.PI) / 2;
    handle.position.set(side * (radiusAt(0.5) + 0.004), 0.51, 0);
    group.add(handle);
  }

  // Lid, leaning against the side of the can.
  const lid = new THREE.Group();
  const LID_R = 0.32;
  lid.add(new THREE.Mesh(new THREE.CylinderGeometry(LID_R, LID_R, 0.025, 48), trimMat));
  const domeR = 0.925;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(domeR, 40, 8, 0, TAU, 0, 0.33), trimMat);
  dome.position.y = 0.0125 - domeR * Math.cos(0.33);
  const grip = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 8, 20, Math.PI), trimMat);
  grip.position.y = 0.055;
  lid.add(dome, grip);
  lid.position.set(0, 0.325, -0.415);
  lid.rotation.x = -1.31;

  // The lid is modelled leaning on the -z side; swing it round to `lidAngle`.
  const lidPivot = new THREE.Group();
  lidPivot.rotation.y = Math.atan2(-Math.cos(lidAngle), -Math.sin(lidAngle));
  lidPivot.add(lid);
  group.add(lidPivot);

  // Years in the yard, and more to come: see setGrime.
  const worn = NEW_WEATHER ? weatherLayer(group, { seed: 7 }) : null;
  if (worn) {
    worn.place.set(0.35, 0.6, 0);
    worn.age.value = 0.6;
  }

  // What the can is full of. Loose items only ever sit on the surface; this lumpy
  // mass rises underneath them so there is no empty space lower down.
  const fillGeo = new THREE.RingGeometry(0.0001, 1, 44, 6).rotateX(-Math.PI / 2);
  const fp = fillGeo.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i);
    const z = fp.getZ(i);
    const r2 = x * x + z * z;
    const lumps = Math.sin(x * 9 + 1.3) * Math.cos(z * 7.5 + 0.4) * 0.5 + Math.sin(x * 17 - z * 13) * 0.3 + rand(-0.4, 0.4);
    fp.setY(i, 0.035 * (1 - r2) + 0.022 * lumps * (1 - r2 * r2));
  }
  fillGeo.computeVertexNormals();
  const fillTex = rubbishTexture();
  const fill = new THREE.Mesh(fillGeo, new THREE.MeshStandardMaterial({ map: fillTex, roughness: 0.92 }));
  fill.position.y = 0;
  group.add(fill);
  let fillTarget = 0;

  shadows(group);

  return {
    group,
    scale,
    height: H,
    rimRadius: R_TOP,
    radiusAt,
    lidAngle,
    // 0 = as it came, 1 = caked: drives the crust under the rim and the runs down the side.
    setGrime(amount) {
      grime.value = amount;
      if (worn) worn.age.value = 0.6 + 0.3 * amount;
      rim.material.color.setRGB(1 - 0.7 * amount, 1 - 0.76 * amount, 1 - 0.82 * amount);
    },
    // `level` is the height (in the can's own units) of the top of the compacted mass.
    setFill(level) {
      fillTarget = Math.min(H - 0.03, Math.max(0, level));
    },
    update(dt) {
      fill.position.y += (fillTarget - fill.position.y) * Math.min(1, dt * 4);
      const r = radiusAt(fill.position.y) * 0.975;
      fill.scale.set(r, 1, r);
      fill.visible = fill.position.y > 0.04; // below that it is under the can's floor
    },
  };
}
