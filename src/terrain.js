import * as THREE from 'three';

// The patch of sand around the scene that changes shape: it drifts up against
// whatever sits on it, keeps a hollow where something has gone under, and soaks
// up whatever leaks. It is a grid of heights that slowly chases a target rebuilt
// from scratch every tick, so nothing ever pops - it only creeps.

export const WIND = new THREE.Vector2(0.75, -0.66).normalize(); // blowing to the right and away from the camera, into the fence

// Fraction of the remaining distance covered per (simulated) second.
const RISE = 1 / 30;
const SETTLE = 1 / 75;
const CAVE = 1 / 9; // sand falling into a hollow moves much faster than sand blowing away
const SOAK = 1 / 45;
const DRY = 1 / 110;
const STAIN = 1 / 70; // how fast soaked ground takes on a lasting stain...
const FADE = 1 / 500; // ...and how slowly that weathers away
const FLOOD = 1 / 22; // clean water soaking in...
const DRAIN = 1 / 160; // ...and draining away once the source stops
const SAG = 0.012; // waterlogged ground settles by this much
const GREEN = 1 / 150; // ground that stays waterlogged slowly greens over...
const WITHER = 1 / 600; // ...and the growth dies back slowly once it dries

// `base(x, z)` is the lie of the land before anything acts on it.
export function createTerrain(material, { x0, x1, z0, z1 }, base = () => 0, cell = 0.075) {
  const nx = Math.round((x1 - x0) / cell);
  const nz = Math.round((z1 - z0) / cell);
  const cols = nx + 1;
  const count = cols * (nz + 1);

  // PlaneGeometry numbers its vertices row by row, so vertex i is grid cell
  // (i % cols, floor(i / cols)) once it is laid flat.
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz)
    .rotateX(-Math.PI / 2)
    .translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const position = geo.attributes.position;

  const height = new Float32Array(count);
  const mounds = new Float32Array(count); // target: sand piled against things (highest wins)
  const hollows = new Float32Array(count); // target: depressions (they add up)
  // Per vertex: how damp with leaked muck it is right now, how stained that has left
  // it, how waterlogged it is with clean water, and how much has grown on it since.
  const soaked = new Float32Array(count * 4);
  const wetGoal = new Float32Array(count);
  const mudGoal = new Float32Array(count);
  geo.setAttribute('aWet', new THREE.BufferAttribute(soaked, 4));

  // The rim of the patch stays flat so it meets the ground around it.
  const rim = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const ix = i % cols;
    const iz = (i / cols) | 0;
    const t = Math.min(1, (Math.min(ix, nx - ix, iz, nz - iz) * cell) / 0.8);
    rim[i] = t * t * (3 - 2 * t);
  }

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;

  const resting = new Float32Array(count);
  for (let i = 0; i < count; i++) resting[i] = base(x0 + (i % cols) * cell, z0 + ((i / cols) | 0) * cell) * rim[i];

  height.set(resting);
  for (let i = 0; i < count; i++) position.setY(i, height[i]);
  geo.computeVertexNormals();

  const scars = []; // hollows left behind, fading as the wind fills them

  // Visit the grid cells within `reach` of (x, z): fn(index, dx, dz).
  function around(x, z, reach, fn) {
    const ix0 = Math.max(0, Math.floor((x - reach - x0) / cell));
    const ix1 = Math.min(nx, Math.ceil((x + reach - x0) / cell));
    const iz0 = Math.max(0, Math.floor((z - reach - z0) / cell));
    const iz1 = Math.min(nz, Math.ceil((z + reach - z0) / cell));
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) fn(iz * cols + ix, x0 + ix * cell - x, z0 + iz * cell - z);
    }
  }

  function dig(x, z, radius, depth) {
    around(x, z, radius * 2.2, (i, dx, dz) => {
      const d = Math.hypot(dx, dz) / radius;
      // A bowl, with a low lip of displaced sand round it.
      hollows[i] += depth * (0.3 * Math.exp(-((d - 1.35) ** 2) / 0.1) - Math.exp(-d * d));
    });
  }

  return {
    mesh,

    // Height of the ground right now at a point (0 outside the live patch).
    heightAt(x, z) {
      const fx = (x - x0) / cell;
      const fz = (z - z0) / cell;
      if (fx < 0 || fz < 0 || fx >= nx || fz >= nz) return 0;
      const ix = Math.floor(fx);
      const iz = Math.floor(fz);
      const i = iz * cols + ix;
      const tx = fx - ix;
      const tz = fz - iz;
      const near = height[i] + (height[i + 1] - height[i]) * tx;
      const far = height[i + cols] + (height[i + cols + 1] - height[i + cols]) * tx;
      return near + (far - near) * tz;
    },

    // Start a new target. Call the shaping functions below, then end().
    begin() {
      mounds.fill(0);
      hollows.fill(0);
      wetGoal.fill(0);
      mudGoal.fill(0);
    },

    // Sand banked up to `amp` high around a footprint of the given radius. It
    // climbs higher on the side facing the wind and trails off further downwind.
    mound(x, z, radius, amp, spread = 0.15) {
      around(x, z, radius + spread * 4, (i, dx, dz) => {
        const d = Math.hypot(dx, dz);
        let h = amp;
        if (d > radius) {
          const downwind = (dx * WIND.x + dz * WIND.y) / d;
          const s = spread * (1 + 0.9 * Math.max(0, downwind));
          h *= Math.exp(-(((d - radius) / s) ** 2)) * (0.65 - 0.35 * downwind);
        }
        if (h > mounds[i]) mounds[i] = h;
      });
    },

    // A depression for as long as it keeps being asked for (something going under).
    hollow: dig,

    // A depression that is left behind and fills in over `life` seconds.
    scar(x, z, radius, depth, life = 110) {
      scars.push({ x, z, radius, depth, age: 0, life });
      if (scars.length > 400) scars.shift();
    },

    // Ground soaked by something leaking at (x, z).
    soak(x, z, radius, amount = 1) {
      around(x, z, radius * 2, (i, dx, dz) => {
        const w = amount * Math.exp(-(dx * dx + dz * dz) / (radius * radius));
        if (w > wetGoal[i]) wetGoal[i] = w;
      });
    },

    // Ground waterlogged by clean water spreading from (x, z).
    flood(x, z, radius, amount = 1) {
      around(x, z, radius * 2, (i, dx, dz) => {
        const m = amount * Math.exp(-(dx * dx + dz * dz) / (radius * radius));
        if (m > mudGoal[i]) mudGoal[i] = m;
      });
    },

    // Move the sand toward the target by `dt` simulated seconds.
    end(dt) {
      for (let k = scars.length - 1; k >= 0; k--) {
        const scar = scars[k];
        scar.age += dt;
        if (scar.age >= scar.life) scars.splice(k, 1);
        else dig(scar.x, scar.z, scar.radius, scar.depth * (1 - scar.age / scar.life));
      }
      const rise = 1 - Math.exp(-dt * RISE);
      const settle = 1 - Math.exp(-dt * SETTLE);
      const cave = 1 - Math.exp(-dt * CAVE);
      const soak = 1 - Math.exp(-dt * SOAK);
      const dry = 1 - Math.exp(-dt * DRY);
      const flood = 1 - Math.exp(-dt * FLOOD);
      const drain = 1 - Math.exp(-dt * DRAIN);
      for (let i = 0; i < count; i++) {
        // Where something has gone under, the hollow wins over any sand banked nearby.
        const dug = Math.min(1, Math.max(0, -hollows[i] / 0.03));
        // Overlapping hollows merge rather than dig a pit.
        const goal = resting[i] + (mounds[i] * (1 - dug) + Math.max(-0.14, hollows[i]) - SAG * soaked[i * 4 + 2]) * rim[i];
        height[i] += (goal - height[i]) * (goal > height[i] ? rise : dug > 0.05 ? cave : settle);
        position.setY(i, height[i]);
        const wetTo = wetGoal[i] * rim[i];
        const wet = soaked[i * 4];
        soaked[i * 4] = wet + (wetTo - wet) * (wetTo > wet ? soak : dry);
        soaked[i * 4 + 1] = Math.min(1, Math.max(0, soaked[i * 4 + 1] + dt * (wet > 0.3 ? STAIN : -FADE)));
        const mudTo = mudGoal[i] * rim[i];
        const mud = soaked[i * 4 + 2];
        soaked[i * 4 + 2] = mud + (mudTo - mud) * (mudTo > mud ? flood : drain);
        soaked[i * 4 + 3] = Math.min(1, Math.max(0, soaked[i * 4 + 3] + dt * (mud > 0.35 ? GREEN : -WITHER)));
      }
      position.needsUpdate = true;
      geo.attributes.aWet.needsUpdate = true;
      geo.computeVertexNormals();
    },

    reset() {
      scars.length = 0;
      height.set(resting);
      soaked.fill(0);
      for (let i = 0; i < count; i++) position.setY(i, height[i]);
      position.needsUpdate = true;
      geo.attributes.aWet.needsUpdate = true;
      geo.computeVertexNormals();
    },
  };
}
