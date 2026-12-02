import * as THREE from 'three';
import { GROUND } from './ground.js';
import { WIND } from './terrain.js';
import { PLANTS } from './props/plants/index.js';
import { keepThin, litFromAbove, SWAY } from './props/plants/kit.js';
import { smoothstep } from './util.js';

// What grows on the live ground, and where: the grasses in src/props/plants/.
//
// Each grass grows where its kind would. The dry ones are where grass has always
// grown (the rings round the post, the can and the pad); the ones that stand being
// walked on are along the edges of the path; and the rest come and go with the ground:
// Yorkshire-fog where it is damp and has grown over, the sedge where it is wet, and
// cock's-foot where what leaks from the trash has fed it. Each place has its own need,
// so where the ground suits a grass only a little, only a few come up, and where it
// suits it well, most do; and the ground they come and go with is in patches, so they
// grow in clumps with bare ground between.
//
// At every reshape each place reads the spot under it. While the spot suits it, the
// grass comes up over a day or two, greens, and in time puts up its flowering stems;
// once it stops suiting it, it browns, slumps and then goes. Nothing grows under what
// is lying on the ground. Only the grasses that are up are drawn: one draw for each
// specimen, two to a species.
//
// The numbers are in the Plants group of ground.json. The layout has random numbers of
// its own (from the grass's name), so it never moves anything else in the yard.

const TAU = Math.PI * 2;

const dry = (s) => 1 - smoothstep(0.35, 0.7, Math.max(s.water, s.damp));
const unflooded = (s) => 1 - smoothstep(0.02, 0.05, s.pool);

// How well a spot suits each grass, 0..1, and where its places are: `old` the rings
// where grass has always grown, `path` the edges of the path, `ground` scattered over
// the live ground. `p` is GROUND.plants.
const KINDS = {
  redFescue: { where: 'old', suits: dry },
  commonBent: { where: 'old', suits: (s) => 1 - smoothstep(0.5, 0.85, s.water) },
  sweetVernal: { where: 'old', suits: dry },
  quakingGrass: { where: 'old', suits: (s) => 1 - smoothstep(0.15, 0.4, Math.max(s.water, s.damp)) },
  meadowGrass: { where: 'path', suits: (s) => 1 - smoothstep(0.5, 0.85, s.water) },
  dogsTail: { where: 'path', suits: dry },
  yorkshireFog: { where: 'ground', suits: (s, p) => smoothstep(p.dampFrom, p.dampFrom + 0.3, s.growth) * (1 - smoothstep(0.65, 0.9, s.water)) * (1 - 0.8 * s.packed) * unflooded(s) },
  sedge: { where: 'ground', suits: (s, p) => smoothstep(p.wetFrom, p.wetFrom + 0.3, s.growth) * smoothstep(0.4, 0.7, s.water) * (1 - 0.8 * s.packed) * unflooded(s) },
  cocksfoot: { where: 'ground', suits: (s, p) => smoothstep(p.fedFrom, p.fedFrom + 0.3, s.stain + 0.4 * s.growth) * (1 - 0.8 * s.packed) * unflooded(s) },
};

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

// Smooth noise 0..1 over the ground, for patches: plants come up in clumps with gaps.
function patchiness(x, z, seed) {
  const cell = (i, j) => (Math.imul(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ seed, 2654435761) >>> 0) / 4294967296;
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const near = cell(ix, iz) + (cell(ix + 1, iz) - cell(ix, iz)) * sx;
  const far = cell(ix, iz + 1) + (cell(ix + 1, iz + 1) - cell(ix, iz + 1)) * sx;
  return near + (far - near) * sz;
}

// A small seeded random number generator (mulberry32).
function numbers(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function plantMaterial(shared) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  const own = { uPlantSway: { value: 1 }, uPlantSlump: { value: 0.55 }, uPlantSeedAt: { value: 2 } };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, own);
    litFromAbove(shader);
    keepThin(shader);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uPlantTime;
uniform float uPlantGust;
uniform vec3 uPlantDead;
uniform vec2 uPlantWind;
uniform float uPlantSway;
uniform float uPlantSlump;
uniform float uPlantSeedAt;
uniform float uPlantHeads;
uniform float uPlantSwayAll;
attribute float aBend;
attribute float aPart;
attribute vec3 aLife; // grown, browned, bloom`,
      )
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
// Darker toward the root, as the shading in crevices would make it (it skips grass).
vColor.rgb *= mix(0.55, 1.0, smoothstep(0.0, 0.5, aBend));
// Browning starts at the tips.
vColor.rgb = mix(vColor.rgb, uPlantDead * (0.85 + 0.3 * aBend), clamp(aLife.y * (0.7 + 0.6 * aBend), 0.0, 1.0));`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
// Flower stalks, flowers and seed heads come and go with the bloom; what is not
// out yet is folded away to nothing.
float plantBloom = aLife.z;
float plantShow = aPart < 0.5 ? 1.0
  : aPart < 1.5 ? smoothstep(0.15, 0.35, plantBloom) * uPlantHeads
  : aPart < 2.5 ? step(0.25, plantBloom) * (1.0 - step(uPlantSeedAt, plantBloom))
  : step(uPlantSeedAt, plantBloom);
float plantUp = smoothstep(0.0, 1.0, aLife.x);
transformed *= plantShow * vec3(mix(0.35, 1.0, plantUp), plantUp, mix(0.35, 1.0, plantUp));
// Browned, it slumps: lower, and splayed outward.
transformed.y *= 1.0 - uPlantSlump * aLife.y;
transformed.xz *= 1.0 + 0.35 * uPlantSlump * aLife.y * aBend;
// Sway grows toward the tip, each plant out of step with its neighbours; in a gust it
// sways harder and is pressed over downwind. The wind is turned into the plant's own frame.
float plantPhase = instanceMatrix[3].x * 2.7 + instanceMatrix[3].z * 3.3;
float plantSway = sin(uPlantTime * 1.6 + plantPhase) * 0.5 + sin(uPlantTime * 3.7 + plantPhase * 1.7) * 0.05;
float plantBend = (plantSway * (0.5 + 1.1 * uPlantGust) + 1.3 * uPlantGust) * aBend * aBend * uPlantSway * uPlantSwayAll * (1.0 - 0.6 * aLife.y);
// The flowering stems are the tallest, so they would swing furthest; they nod more gently.
plantBend *= aPart > 0.5 ? 0.35 : 1.0;
mat3 plantTurn = mat3(instanceMatrix);
transformed += transpose(plantTurn) * vec3(uPlantWind.x, 0.0, uPlantWind.y) / dot(plantTurn[0], plantTurn[0]) * plantBend * 0.12;
vec3 thinSide = aSide * plantShow * vec3(mix(0.35, 1.0, plantUp), plantUp, mix(0.35, 1.0, plantUp));`,
      );
  };
  return mat;
}

// `rings` and `paths`: [{ x, z, inner, outer, count, arc? }], where grass has always
// grown and the tufts along the edges of the path. `blocked(x, z)`: true where nothing
// can grow (under the can, the pad).
export function createPlants({ terrain, rings = [], paths = [], blocked = () => false }) {
  const group = new THREE.Group();
  const shared = {
    uPlantTime: { value: 0 },
    uPlantGust: { value: 0.5 },
    uPlantDead: { value: new THREE.Color() },
    uPlantWind: { value: new THREE.Vector2(WIND.x, WIND.y) },
    uPlantHeads: { value: 1 },
    uPlantSwayAll: SWAY,
  };
  const { x0, x1, z0, z1 } = terrain.bounds;
  const p = GROUND.plants;
  const spot = {};
  const kinds = [];
  const material = plantMaterial(shared);

  for (const [key, kind] of Object.entries(KINDS)) {
    if (!PLANTS[key]) continue;
    const random = numbers(hash(key));
    const specimens = [PLANTS[key].make(random), PLANTS[key].make(random)];
    const sites = [];
    const add = (x, z, needs) => {
      const i = terrain.spotIndex(x, z);
      if (i < 0 || (kind.where === 'ground' && blocked(x, z))) return;
      const yaw = random() * TAU;
      sites.push({ x, z, i, cos: Math.cos(yaw), sin: Math.sin(yaw), size: 0.75 + random() * 0.5, needs, tint: 0.85 + random() * 0.25, specimen: random() < 0.5 ? 0 : 1 });
    };
    // In a ring, `share` of a place for each tuft of the old grass there.
    const scatter = (list, share) => {
      for (const ring of list) {
        const [from, to] = ring.arc ?? [0, TAU];
        const many = ring.count * share;
        for (let n = 0; n < Math.floor(many) + (random() < many % 1 ? 1 : 0); n++) {
          const a = from + random() * (to - from);
          const d = ring.inner + random() * (ring.outer - ring.inner);
          add(ring.x + Math.cos(a) * d, ring.z + Math.sin(a) * d, 0.05 + random() * 0.9);
        }
      }
    };
    if (kind.where === 'old') scatter(rings, p.ringShare);
    else if (kind.where === 'path') scatter(paths, p.pathShare);
    else {
      const step = p.spacing;
      for (let z = z0 + step / 2; z < z1; z += step) {
        for (let x = x0 + step / 2; x < x1; x += step) {
          const px = x + (random() - 0.5) * step;
          const pz = z + (random() - 0.5) * step;
          // About a third of the ground is in bare patches where this grass never comes
          // up, so even the wettest ground has gaps.
          const patch = patchiness(px * 1.4, pz * 1.4, hash(key));
          add(px, pz, patch < 0.38 ? 2 : Math.max(0.03, 0.45 * random() + 0.6 * (1 - (patch - 0.38) / 0.62) - 0.1));
        }
      }
    }
    const n = sites.length;
    const meshes = specimens.map((geometry) => {
      const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, n));
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('aLife', new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3).setUsage(THREE.DynamicDrawUsage));
      const white = new THREE.Color(1, 1, 1);
      for (let k = 0; k < Math.max(1, n); k++) mesh.setColorAt(k, white);
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    });
    kinds.push({ key, kind, sites, meshes, grown: new Float32Array(n), browned: new Float32Array(n), bloom: new Float32Array(n) });
  }

  // The grass that has always been there starts up; everything else starts bare.
  function start() {
    for (const k of kinds) {
      k.grown.fill(k.kind.where === 'ground' ? 0 : 1);
      k.browned.fill(0);
      k.bloom.fill(0);
    }
  }
  start();

  const plants = {
    group,

    // Every reshape, after the ground has moved on by `dt` seconds.
    update(dt) {
      const p = GROUND.plants;
      shared.uPlantDead.value.setRGB(...p.dead);
      const grow = dt / p.growSeconds;
      const green = dt / p.greenSeconds;
      const brown = dt / p.brownSeconds;
      const bloom = dt / p.bloomSeconds;
      shared.uPlantHeads.value = p.heads;
      SWAY.value = p.sway;
      const die = dt / p.dieSeconds;
      for (const { kind, sites, meshes, grown, browned, bloom: bloomed } of kinds) {
        const shown = [0, 0];
        for (let s = 0; s < sites.length; s++) {
          const site = sites[s];
          terrain.spotOf(site.i, spot);
          const fit = kind.suits(spot, p) * (1 - spot.load);
          let g = grown[s];
          let b = browned[s];
          let f = bloomed[s];
          if (fit > site.needs) {
            g = Math.min(1, g + grow);
            b = Math.max(0, b - green);
            if (b < 0.3 && g > 0.95) f = Math.min(1, f + bloom);
          } else if (fit < site.needs - 0.08 && g > 0) {
            b = Math.min(1, b + brown);
            if (b >= 1) g = Math.max(0, g - die);
          }
          if (g <= 0) {
            b = 0;
            f = 0;
          }
          grown[s] = g;
          browned[s] = b;
          bloomed[s] = f;
          if (g <= 0.001) continue;
          // Upright, turned, at its own size, standing on the sand as it is now.
          const mesh = meshes[site.specimen];
          const at = shown[site.specimen]++;
          const m = mesh.instanceMatrix.array;
          const l = mesh.geometry.attributes.aLife.array;
          const c = mesh.instanceColor.array;
          const k = site.size * p.size;
          const o = at * 16;
          m[o] = site.cos * k;
          m[o + 1] = 0;
          m[o + 2] = -site.sin * k;
          m[o + 3] = 0;
          m[o + 4] = 0;
          m[o + 5] = k;
          m[o + 6] = 0;
          m[o + 7] = 0;
          m[o + 8] = site.sin * k;
          m[o + 9] = 0;
          m[o + 10] = site.cos * k;
          m[o + 11] = 0;
          m[o + 12] = site.x;
          m[o + 13] = spot.height;
          m[o + 14] = site.z;
          m[o + 15] = 1;
          l[at * 3] = g;
          l[at * 3 + 1] = b;
          l[at * 3 + 2] = f;
          c[at * 3] = c[at * 3 + 1] = c[at * 3 + 2] = site.tint;
        }
        meshes.forEach((mesh, j) => {
          mesh.count = shown[j];
          mesh.instanceMatrix.needsUpdate = true;
          mesh.instanceColor.needsUpdate = true;
          mesh.geometry.attributes.aLife.needsUpdate = true;
        });
      }
    },

    // Every frame: the clock and how hard the wind is blowing (0..1).
    animate(seconds, wind = 0.5) {
      shared.uPlantTime.value = seconds;
      shared.uPlantGust.value = wind;
    },

    // Back to the start, laid out at once (not at the next reshape) so nothing pops in.
    reset() {
      start();
      plants.update(0);
    },

    // How many of each kind are up, for the tuner and for checking.
    counts() {
      return Object.fromEntries(kinds.map((k) => [k.key, k.meshes[0].count + k.meshes[1].count]));
    },
  };
  // The grass that has always been there shows from the first frame.
  plants.update(0);
  return plants;
}
