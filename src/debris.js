import * as THREE from 'three';
import { GROUND } from './ground.js';
import { DEBRIS } from './props/debris/index.js';
import { smoothstep, TAU } from './util.js';
import { weatherLayer } from './weather-layer.js';
import { masked } from './weather-masks.js';
import { NEW_WEATHER } from './weather-mode.js';

// The small stuff: bottle caps, scraps of paper, cigarette ends (src/props/debris/).
// None of it can be picked up. It is left by what happens - a bag splitting, trash
// spilling from the can, boxes toppling, litter blowing about - near where it happened
// (scatter()), lies on whatever the ground is doing, and goes again in its own time.
// Each piece wears at its own pace: faster where the ground is wet (paper most of
// all: it turns to pulp) and where the path is walked. As it wears, paper bleaches,
// shrinks and is gone; cigarette ends brown and sink into the sand; caps rust and are
// slowly buried. So a busy yard settles at a steady amount of it, thickest where most
// happens, and once things stop happening it thins out over weeks.
//
// The numbers are in the Debris group of ground.json. There is room for `most` pieces
// at once; past that, the most worn one makes way.

const worn = new THREE.Color();

export function createDebris({ terrain }) {
  const group = new THREE.Group();
  const spot = {};
  const kinds = DEBRIS.map((piece) => {
    let geo = piece.shape();
    if (NEW_WEATHER) {
      geo = masked(geo);
      // The scrap is a metre square until it is scaled, so its edges are nearer than they look.
      if (piece.meta.sheet) for (let i = 0, a = geo.attributes.wxEdge.array; i < a.length; i++) a[i] *= 0.045;
    }
    const room = Math.max(1, Math.round(GROUND.debris.most * piece.meta.share));
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), room);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const white = new THREE.Color(1, 1, 1);
    for (let i = 0; i < room; i++) mesh.setColorAt(i, white);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
    if (NEW_WEATHER) {
      const layer = weatherLayer(mesh, { kindOf: () => piece.meta.made, seed: 3, span: 0.1 });
      layer.age.value = piece.meta.age;
      // Marked by where each lies, a little clear of the ground: mud would hide it all.
      layer.uniforms.uWxGround.value.set(-0.03, 0.06);
    }
    return { piece, meta: piece.meta, mesh, room, lying: [], worn: new THREE.Color(piece.meta.worn) };
  });
  const byShare = kinds.reduce((sum, k) => sum + k.meta.share, 0);

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();

  // Which kind a new piece is: by share, or only paper (`paper`) for what boxes and mail shed.
  function pickKind(paperOnly) {
    if (paperOnly) return kinds.find((k) => k.meta.sheet) ?? kinds[0];
    let r = Math.random() * byShare;
    for (const k of kinds) if ((r -= k.meta.share) <= 0) return k;
    return kinds[kinds.length - 1];
  }

  return {
    group,

    // Leave `count` pieces (a fraction is a chance of one more) within about `radius`
    // of (x, z). `paperOnly` for what comes off boxes and mail.
    scatter(x, z, radius, count, paperOnly = false) {
      const n = Math.floor(count) + (Math.random() < count % 1 ? 1 : 0);
      for (let k = 0; k < n; k++) {
        const kind = pickKind(paperOnly);
        const a = Math.random() * TAU;
        const r = radius * Math.sqrt(Math.random());
        const piece = {
          x: x + Math.cos(a) * r,
          z: z + Math.sin(a) * r,
          yaw: Math.random() * TAU,
          tilt: (Math.random() - 0.5) * (kind.meta.flat ? 0.3 : 0.6),
          scale: kind.piece.scale ? kind.piece.scale() : new THREE.Vector3(1, 1, 1).multiplyScalar(0.85 + Math.random() * 0.35),
          colour: new THREE.Color(kind.meta.colours[(Math.random() * kind.meta.colours.length) | 0]).multiplyScalar(0.7 + Math.random() * 0.3),
          // How long this one lasts, in seconds where nothing speeds it up.
          life: GROUND.debris[kind.meta.lasts] * (0.6 + Math.random() * 0.8),
          wear: 0,
        };
        // Full: the most worn piece makes way.
        if (kind.lying.length >= kind.room) {
          let most = 0;
          for (let i = 1; i < kind.lying.length; i++) if (kind.lying[i].wear > kind.lying[most].wear) most = i;
          kind.lying[most] = piece;
        } else kind.lying.push(piece);
      }
    },

    // While the ground is being reshaped (between terrain.begin() and end()): tell each
    // spot how much small litter lies on it.
    strew() {
      for (const { meta, lying } of kinds) {
        for (const piece of lying) terrain.strew(piece.x, piece.z, 0.12, meta.litter * (1 - piece.wear));
      }
    },

    // Every reshape: wear each piece by `dt` seconds, take away what has gone, and lay
    // the rest on `surfaceAt(x, z)`, the ground or the water.
    update(dt, surfaceAt) {
      const d = GROUND.debris;
      for (const kind of kinds) {
        const { meta, mesh, lying } = kind;
        // How much wet speeds this kind up: paper fully, the rest less.
        const wetMatters = meta.made === 'paper' ? (meta.sheet ? 1 : 0.5) : 0.3;
        let n = 0;
        const c = mesh.instanceColor.array;
        for (let i = 0; i < lying.length; i++) {
          const piece = lying[i];
          const at = terrain.spotIndex(piece.x, piece.z);
          let pace = 1;
          if (at >= 0) {
            terrain.spotOf(at, spot);
            pace *= 1 + (d.wetFaster - 1) * wetMatters * smoothstep(0.25, 0.6, Math.max(spot.damp, spot.water));
            pace *= 1 + (d.trodFaster - 1) * spot.packed;
          }
          piece.wear += (dt * pace) / piece.life;
          if (piece.wear >= 1) continue;
          lying[n++] = piece;
          // Paper shrinks as it tears away; the rest sink into the sand.
          const w = piece.wear;
          const sink = meta.sheet ? 0 : meta.lift * 2.2 * w * w;
          const shrink = meta.sheet ? 1 - 0.65 * w ** 1.5 : 1;
          q.setFromEuler(e.set(piece.tilt * (1 - 0.6 * w), piece.yaw, piece.tilt * 0.6 * (1 - 0.6 * w), 'YXZ'));
          m.compose(p.set(piece.x, surfaceAt(piece.x, piece.z) + meta.lift - sink, piece.z), q, s.copy(piece.scale).multiplyScalar(shrink).setY(piece.scale.y));
          mesh.setMatrixAt(n - 1, m);
          worn.copy(piece.colour).lerp(kind.worn, smoothstep(0.1, 0.9, w));
          c[(n - 1) * 3] = worn.r;
          c[(n - 1) * 3 + 1] = worn.g;
          c[(n - 1) * 3 + 2] = worn.b;
        }
        lying.length = n;
        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    },

    reset() {
      for (const kind of kinds) {
        kind.lying.length = 0;
        kind.mesh.count = 0;
      }
    },

    // How many of each kind are lying about, for checking.
    counts() {
      return Object.fromEntries(kinds.map((k) => [k.meta.name, k.lying.length]));
    },
  };
}
