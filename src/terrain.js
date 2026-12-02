import * as THREE from 'three';
import { GROUND, TUNING } from './ground.js';

// The patch of sand around the scene that changes shape: it drifts up against
// whatever sits on it, keeps a hollow where something has gone under, and soaks
// up whatever leaks. It is a grid of heights that slowly chases a target rebuilt
// from scratch every tick, so nothing ever pops - it only creeps.

export const WIND = new THREE.Vector2(0.75, -0.66).normalize(); // blowing to the right and away from the camera, into the fence

// How fast the ground changes, how deep it goes and how it banks are in ground.json
// (see ground.js), read afresh at every reshape so that the tuner can change them.
//
// What each spot remembers, 0..1 unless it says otherwise (ask with at(x, z)):
//   height   metres, up or down from level
//   damp     wet with muck leaked from the trash, now
//   stain    what being damp has left behind; it fades slowly
//   water    waterlogged with clean water, now
//   growth   what has grown where it has stayed waterlogged
//   load     how much has been lying on it lately: things on it, or not long gone.
//            Recovery can be held back until it drops (recovery.loadHolds)
//   packed   walked on: the path. Where trash lies on it or sand banks over it, nobody walks
//            it and it fades; once it is clear it is walked back in
//   litter   how much small debris lies here: caps, scraps, cigarette ends (src/debris.js)
//   heat, char
//            kept for fire; nothing sets them yet
// Worked out when asked, not kept:
//   dry      the opposite of damp and water (and, one day, of rain or drought)
//   pool     metres of standing water over it
// The first five are drawn by the sand's shader (aWet). The rest are only kept here,
// and shown in the ground tuner.
//
// Two more are kept only for how the ground looks (aMark), not as part of a spot:
//   nearby   how much trash has piled close by lately; it adds up, so a heap counts
//            for more than one can. Stained ground there is darker and grosser
//   goo      how deep leaked goo has stood here; it leaves a dark imprint with
//            drying rings once the goo has gone, and fades slowly
//   worn     how much of the path as it was laid is still walked (packed as a share of it)
// How far down the path is, 0..1 of its depth, for how worn it is (0..1). It gets to
// full depth well before the middle, so its sides are firm rather than a long slope.
export function pathDip(worn) {
  const s = Math.min(1, worn / Math.max(0.01, GROUND.path.steep));
  return s * s * (3 - 2 * s);
}

export const SPOT = ['height', 'damp', 'stain', 'water', 'growth', 'load', 'packed', 'litter', 'heat', 'char'];

// `base(x, z)` is the lie of the land before anything acts on it, and `packed(x, z)`
// how worn it is to begin with.
export function createTerrain(material, { x0, x1, z0, z1 }, base = () => 0, cell = 0.075, packedAt = () => 0) {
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
  const load = new Float32Array(count);
  const loadGoal = new Float32Array(count);
  const packed = new Float32Array(count);
  const litter = new Float32Array(count);
  const litterGoal = new Float32Array(count);
  const heat = new Float32Array(count);
  const char = new Float32Array(count);
  const nearby = new Float32Array(count);
  const nearbyGoal = new Float32Array(count);
  const gooMark = new Float32Array(count);
  const marks = new Float32Array(count * 3); // nearby, goo and worn, for the shader
  const across = new Float32Array(count);
  geo.setAttribute('aMark', new THREE.BufferAttribute(marks, 3));
  for (let i = 0; i < count; i++) marks[i * 3 + 2] = 1;
  // The tuner shows what the shader does not otherwise get: load, packed, litter, heat.
  const shown = TUNING ? new Float32Array(count * 4) : null;
  if (TUNING) geo.setAttribute('aSpot', new THREE.BufferAttribute(shown, 4));
  let waterLevel = null; // height of standing water, if there is any

  // The rim of the patch stays flat so it meets the ground around it.
  const rim = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const ix = i % cols;
    const iz = (i / cols) | 0;
    const t = Math.min(1, (Math.min(ix, nx - ix, iz, nz - iz) * cell) / GROUND.edges.rim);
    rim[i] = t * t * (3 - 2 * t);
  }

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;

  const resting = new Float32Array(count);
  for (let i = 0; i < count; i++) resting[i] = base(x0 + (i % cols) * cell, z0 + ((i / cols) | 0) * cell) * rim[i];
  for (let i = 0; i < count; i++) packed[i] = packedAt(x0 + (i % cols) * cell, z0 + ((i / cols) | 0) * cell);
  const laid = packed.slice(); // the path as it was laid: where it wears back in to

  function showSpots() {
    if (!TUNING) return;
    for (let i = 0; i < count; i++) {
      shown[i * 4] = load[i];
      shown[i * 4 + 1] = packed[i];
      shown[i * 4 + 2] = litter[i];
      shown[i * 4 + 3] = heat[i];
    }
    geo.attributes.aSpot.needsUpdate = true;
  }
  showSpots();

  // Where goo stood, softened over the points either side before the shader gets it,
  // so its outline does not run straight along the grid.
  function softenGoo() {
    for (let iz = 0, i = 0; iz <= nz; iz++) {
      for (let ix = 0; ix <= nx; ix++, i++) {
        across[i] = (gooMark[ix > 0 ? i - 1 : i] + gooMark[i] + gooMark[ix < nx ? i + 1 : i]) / 3;
      }
    }
    for (let iz = 0, i = 0; iz <= nz; iz++) {
      const up = iz > 0 ? cols : 0;
      const down = iz < nz ? cols : 0;
      for (let ix = 0; ix <= nx; ix++, i++) marks[i * 3 + 1] = (across[i - up] + across[i] + across[i + down]) / 3;
    }
  }

  // Which way the ground faces at each point, from how high its neighbours are. Much
  // quicker than going over every triangle (computeVertexNormals).
  const normal = geo.attributes.normal;
  function slopes() {
    const out = normal.array;
    for (let iz = 0, i = 0; iz <= nz; iz++) {
      const up = iz > 0 ? cols : 0;
      const down = iz < nz ? cols : 0;
      const dz = (up + down) / cols;
      for (let ix = 0; ix <= nx; ix++, i++) {
        const left = ix > 0 ? 1 : 0;
        const right = ix < nx ? 1 : 0;
        const sx = (height[i - left] - height[i + right]) / ((left + right) * cell);
        const sz = (height[i - up] - height[i + down]) / (dz * cell);
        const long = 1 / Math.sqrt(sx * sx + 1 + sz * sz);
        out[i * 3] = sx * long;
        out[i * 3 + 1] = long;
        out[i * 3 + 2] = sz * long;
      }
    }
    normal.needsUpdate = true;
  }

  height.set(resting);
  for (let i = 0; i < count; i++) position.setY(i, height[i]);
  slopes();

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
    const { lip } = GROUND.sinking;
    around(x, z, radius * 2.2, (i, dx, dz) => {
      const d = Math.hypot(dx, dz) / radius;
      // A bowl, with a low lip of displaced sand round it.
      hollows[i] += depth * (lip * Math.exp(-((d - 1.35) ** 2) / 0.1) - Math.exp(-d * d));
    });
  }

  // A value at a point, between the four grid points round it.
  function between(values, stride, offset, fx, fz) {
    const ix = Math.min(nx - 1, Math.floor(fx));
    const iz = Math.min(nz - 1, Math.floor(fz));
    const i = iz * cols + ix;
    const tx = fx - ix;
    const tz = fz - iz;
    const at = (k) => values[k * stride + offset];
    const near = at(i) + (at(i + 1) - at(i)) * tx;
    const far = at(i + cols) + (at(i + cols + 1) - at(i + cols)) * tx;
    return near + (far - near) * tz;
  }

  return {
    mesh,

    // What the spot at (x, z) remembers (see SPOT at the top), into `out`. Outside the
    // live patch nothing happens to the ground: it is level and clean, and `live` is false.
    at(x, z, out = {}) {
      const fx = (x - x0) / cell;
      const fz = (z - z0) / cell;
      out.live = fx >= 0 && fz >= 0 && fx <= nx && fz <= nz;
      for (const name of SPOT) out[name] = 0;
      if (out.live) {
        out.height = between(height, 1, 0, fx, fz);
        out.damp = between(soaked, 4, 0, fx, fz);
        out.stain = between(soaked, 4, 1, fx, fz);
        out.water = between(soaked, 4, 2, fx, fz);
        out.growth = between(soaked, 4, 3, fx, fz);
        out.load = between(load, 1, 0, fx, fz);
        out.packed = between(packed, 1, 0, fx, fz);
        out.litter = between(litter, 1, 0, fx, fz);
        out.heat = between(heat, 1, 0, fx, fz);
        out.char = between(char, 1, 0, fx, fz);
      }
      out.dry = 1 - Math.max(out.damp, out.water);
      // Water stands where waterlogged ground is below its level, as the shader has it.
      const logged = Math.min(1, Math.max(0, (out.water - 0.25) / 0.3));
      out.pool = waterLevel === null ? 0 : Math.max(0, waterLevel - out.height) * logged * logged * (3 - 2 * logged);
      return out;
    },

    // The live patch, for whatever scatters things over it.
    bounds: { x0, x1, z0, z1 },

    // For things that read the same spot again and again (plants): the number of
    // the grid point nearest (x, z), or -1 off the live patch...
    spotIndex(x, z) {
      const ix = Math.round((x - x0) / cell);
      const iz = Math.round((z - z0) / cell);
      return ix < 0 || iz < 0 || ix > nx || iz > nz ? -1 : iz * cols + ix;
    },

    // ...and what that point remembers, into `out`: as at(), without the in-between
    // or what is kept for later.
    spotOf(i, out) {
      out.height = height[i];
      out.damp = soaked[i * 4];
      out.stain = soaked[i * 4 + 1];
      out.water = soaked[i * 4 + 2];
      out.growth = soaked[i * 4 + 3];
      out.load = load[i];
      out.packed = packed[i];
      const logged = Math.min(1, Math.max(0, (out.water - 0.25) / 0.3));
      out.pool = waterLevel === null ? 0 : Math.max(0, waterLevel - out.height) * logged * logged * (3 - 2 * logged);
      return out;
    },

    // The height of standing water, or null for none. One for the whole yard for now.
    setWater(y) {
      waterLevel = y;
    },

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
      loadGoal.fill(0);
      nearbyGoal.fill(0);
      litterGoal.fill(0);
    },

    // Something lying on the ground over this radius. `amount` 0..1 is how much it
    // covers: a bag all of it, a can or a scrap of paper less.
    // Nearby, it adds to how much trash is piled close by.
    // Called for every piece of trash at every reshape, so it is written out longhand.
    lie(x, z, radius, amount = 1) {
      const edge = radius + 0.1;
      const reach = Math.max(0.01, GROUND.wetness.pileReach);
      const far = radius + Math.max(0.1, reach);
      const ix0 = Math.max(0, Math.floor((x - far - x0) / cell));
      const ix1 = Math.min(nx, Math.ceil((x + far - x0) / cell));
      const iz0 = Math.max(0, Math.floor((z - far - z0) / cell));
      const iz1 = Math.min(nz, Math.ceil((z + far - z0) / cell));
      const farSq = far * far;
      const half = 0.5 * amount;
      for (let iz = iz0; iz <= iz1; iz++) {
        const dz = z0 + iz * cell - z;
        for (let ix = ix0, i = iz * cols + ix0; ix <= ix1; ix++, i++) {
          const dx = x0 + ix * cell - x;
          const dSq = dx * dx + dz * dz;
          if (dSq > farSq) continue;
          const d = Math.sqrt(dSq);
          if (d <= edge) {
            const v = d <= radius ? amount : amount * (1 - (d - radius) / 0.1);
            if (v > loadGoal[i]) loadGoal[i] = v;
          }
          const n = d <= radius ? half : half * (1 - (d - radius) / reach);
          if (n > 0) nearbyGoal[i] = Math.min(1, nearbyGoal[i] + n);
        }
      }
    },

    // Small debris lying here: `amount` of litter over `radius` round (x, z). It adds up.
    strew(x, z, radius, amount) {
      around(x, z, radius, (i, dx, dz) => {
        const v = amount * Math.max(0, 1 - Math.hypot(dx, dz) / radius);
        if (v > 0) litterGoal[i] = Math.min(1, litterGoal[i] + v);
      });
    },

    // Sand banked up to `amp` high around a footprint of the given radius. It
    // climbs higher on the side facing the wind and trails off further downwind.
    mound(x, z, radius, amp, spread = 0.15) {
      const { height: tall, spread: wide, downwindReach, besideShare, windLean } = GROUND.levels;
      amp *= tall;
      spread *= wide;
      around(x, z, radius + spread * 4, (i, dx, dz) => {
        const d = Math.hypot(dx, dz);
        let h = amp;
        if (d > radius) {
          const downwind = (dx * WIND.x + dz * WIND.y) / d;
          const s = spread * (1 + downwindReach * Math.max(0, downwind));
          h *= Math.exp(-(((d - radius) / s) ** 2)) * (besideShare - windLean * downwind);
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
      const { deepest, sag } = GROUND.sinking;
      const { wetness, recovery } = GROUND;
      const { stainAbove, stainSoft, greenAbove } = wetness;
      // The share of the way left that is covered in `dt`.
      const share = (seconds) => 1 - Math.exp(-dt * (1 / seconds));
      const rise = share(recovery.riseSeconds);
      const settle = share(recovery.settleSeconds);
      const cave = share(recovery.caveSeconds); // sand falling into a hollow moves much faster than sand blowing away
      const soak = share(wetness.soakSeconds);
      const dry = share(recovery.drySeconds);
      const flood = share(wetness.floodSeconds);
      const drain = share(recovery.drainSeconds);
      const stain = 1 / wetness.stainSeconds; // how fast soaked ground takes on a lasting stain...
      const fade = 1 / recovery.fadeSeconds; // ...and how slowly that weathers away
      const green = 1 / wetness.greenSeconds; // ground that stays waterlogged slowly greens over...
      const wither = 1 / recovery.witherSeconds; // ...and the growth dies back slowly once it dries
      const loadOn = share(recovery.loadOnSeconds);
      const loadOff = share(recovery.loadOffSeconds);
      const { loadHolds } = recovery;
      const marked = share(wetness.gooMarkSeconds);
      const unmark = 1 / recovery.gooMarkFadeSeconds;
      const markDepth = Math.max(0.002, wetness.gooMarkDepth);
      const { depth: pathDepth, buryAt } = GROUND.path;
      const unwalk = share(GROUND.path.fadeSeconds);
      const walk = share(GROUND.path.wearSeconds);
      for (let i = 0; i < count; i++) {
        // Where something has gone under, the hollow wins over any sand banked nearby.
        const was = load[i];
        load[i] = was + (loadGoal[i] - was) * (loadGoal[i] > was ? loadOn : loadOff);
        litter[i] += (litterGoal[i] - litter[i]) * loadOn;
        const close = nearby[i];
        nearby[i] = close + (nearbyGoal[i] - close) * (nearbyGoal[i] > close ? loadOn : loadOff);
        // Where things lie, or have just been, the ground does not yet come back.
        const free = loadHolds > 0 ? 1 - loadHolds * Math.min(1, load[i]) : 1;
        const dug = Math.min(1, Math.max(0, -hollows[i] / 0.03));
        // The path is walked where it is clear. Under something heavy (a bag, a box, the
        // mail heap: loose litter is only kicked aside), or under sand banked over it, it
        // is not: it fades and its dip fills; once clear it is walked back in.
        if (laid[i] > 0) {
          const over = Math.min(1, Math.max(0, (mounds[i] * (1 - dug)) / Math.max(0.001, buryAt)));
          const t = Math.min(1, Math.max(0, (load[i] - 0.55) / 0.4));
          const walked = laid[i] * (1 - Math.max(t * t * (3 - 2 * t), over));
          packed[i] += (walked - packed[i]) * (walked > packed[i] ? walk : unwalk);
        }
        // Overlapping hollows merge rather than dig a pit.
        const goal = resting[i] + (mounds[i] * (1 - dug) + Math.max(-deepest, hollows[i]) - sag * soaked[i * 4 + 2] + pathDepth * (pathDip(laid[i]) - pathDip(packed[i]))) * rim[i];
        height[i] += (goal - height[i]) * (goal > height[i] ? rise : dug > 0.05 ? cave : settle * free);
        position.setY(i, height[i]);
        const wetTo = wetGoal[i] * rim[i];
        const wet = soaked[i * 4];
        soaked[i * 4] = wet + (wetTo - wet) * (wetTo > wet ? soak : dry * free);
        // A stain only gets as deep as the ground is wet, so it thins out toward its
        // edge rather than stopping at a line. It fades fastest while deep and lingers
        // faintly: a full stain stops showing after about 0.7 of fadeSeconds and is
        // gone after about 0.9.
        const had = soaked[i * 4 + 1];
        const full = Math.min(1, Math.max(0, (wet - stainAbove) / stainSoft));
        if (had < full) soaked[i * 4 + 1] = Math.min(full, had + dt * stain);
        else if (wet <= stainAbove) soaked[i * 4 + 1] = Math.max(0, had - dt * fade * free * (2 * had + 0.4));
        const mudTo = mudGoal[i] * rim[i];
        const mud = soaked[i * 4 + 2];
        soaked[i * 4 + 2] = mud + (mudTo - mud) * (mudTo > mud ? flood : drain * free);
        soaked[i * 4 + 3] = Math.min(1, Math.max(0, soaked[i * 4 + 3] + dt * (mud > greenAbove ? green : -wither * free)));
        // Goo stands where soaked ground has sunk, as the shader draws it. How deep it
        // stood is kept, and fades like a stain, only slower.
        const s = Math.min(1, Math.max(0, (Math.max(soaked[i * 4], soaked[i * 4 + 1]) - 0.2) / 0.3));
        const goo = Math.min(1, Math.max(0, (-0.02 - height[i]) / markDepth)) * s * s * (3 - 2 * s);
        const mark = gooMark[i];
        if (goo > mark) gooMark[i] = mark + (goo - mark) * marked;
        else if (mark > 0) gooMark[i] = Math.max(0, mark - dt * unmark * free * (2 * mark + 0.4));
        marks[i * 3] = nearby[i];
        marks[i * 3 + 2] = laid[i] > 0.001 ? packed[i] / laid[i] : 1;
      }
      softenGoo();
      position.needsUpdate = true;
      geo.attributes.aWet.needsUpdate = true;
      geo.attributes.aMark.needsUpdate = true;
      slopes();
      showSpots();
    },

    reset() {
      scars.length = 0;
      height.set(resting);
      soaked.fill(0);
      load.fill(0);
      nearby.fill(0);
      litter.fill(0);
      gooMark.fill(0);
      marks.fill(0);
      packed.set(laid);
      for (let i = 0; i < count; i++) marks[i * 3 + 2] = 1;
      geo.attributes.aMark.needsUpdate = true;
      showSpots();
      for (let i = 0; i < count; i++) position.setY(i, height[i]);
      position.needsUpdate = true;
      geo.attributes.aWet.needsUpdate = true;
      slopes();
    },
  };
}
