import * as THREE from 'three';
import { rand, TAU } from './util.js';
import { keepThin, SWAY } from './props/plants/kit.js';

// Thin, dry grass: sparse tufts of single blades that sway a little.

// One blade: a strip that tapers to a point and arcs over, standing on its base.
function bladeGeometry() {
  const geo = new THREE.PlaneGeometry(1, 1, 1, 5).translate(0, 0.5, 0);
  const pos = geo.attributes.position;
  const normal = geo.attributes.normal;
  const side = new Float32Array(pos.count * 3); // the way across, for keepThin
  for (let i = 0; i < pos.count; i++) {
    const v = pos.getY(i);
    const x = pos.getX(i) * (1 - 0.9 * v ** 1.5);
    side[i * 3] = Math.sign(pos.getX(i)) * Math.max(Math.abs(x), 1e-4);
    pos.setXYZ(i, x, v, 0.3 * v * v);
    // Every blade is lit as if it faced the sky, so thin strips don't flicker dark and light.
    normal.setXYZ(i, 0, 0.94, 0.34);
  }
  geo.setAttribute('aSide', new THREE.BufferAttribute(side, 3));
  return geo;
}

const DRY = new THREE.Color('#b8a25c');
const GREEN = new THREE.Color('#7f8b47');
const LUSH = new THREE.Color('#5c8f37'); // what grows where there is water

// `patches`: [{ x, z, inner, outer, tufts, arc?, sprout? }] - rings of ground to grow
// tufts in, optionally only between two directions (atan2(z, x), radians). A patch
// with `sprout: [from, to]` starts bare: its tufts come up one by one as setGrowth()
// rises through that range, and they are greener than the dry grass elsewhere.
export function createGrass(patches) {
  const blades = [];
  for (const patch of patches) {
    const [from, to] = patch.arc ?? [0, TAU];
    for (let t = 0; t < patch.tufts; t++) {
      const a = rand(from, to);
      const r = rand(patch.inner, patch.outer);
      const cx = patch.x + Math.cos(a) * r;
      const cz = patch.z + Math.sin(a) * r;
      const tall = rand(0.5, 1); // each tuft has its own vigour
      const tint = Math.random();
      const sprout = patch.sprout ? rand(patch.sprout[0], patch.sprout[1]) : -1;
      for (let b = 0, count = 3 + ((Math.random() * 6) | 0); b < count; b++) {
        blades.push({
          x: cx + rand(-0.025, 0.025),
          z: cz + rand(-0.025, 0.025),
          height: tall * rand(0.12, 0.34),
          width: rand(0.006, 0.012),
          yaw: rand(0, TAU),
          lean: rand(-0.35, 0.35),
          tint: tint + rand(-0.2, 0.2),
          sprout,
        });
      }
    }
  }

  const time = { value: 0 };
  const growth = { value: 0 };
  const gust = { value: 0.5 };
  const material = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGrassTime = time;
    shader.uniforms.uGrassGrow = growth;
    shader.uniforms.uGrassGust = gust;
    shader.uniforms.uGrassSwayAll = SWAY;
    keepThin(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uGrassTime;\nuniform float uGrassGrow;\nuniform float uGrassGust;\nuniform float uGrassSwayAll;\nattribute float aSprout;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n// Darker toward the root, as the shading in crevices would make it (it skips grass).\nvColor.rgb *= mix(0.55, 1.0, smoothstep(0.0, 0.5, position.y));')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        // Blades that have yet to sprout are folded away to nothing.
        float grassUp = aSprout < 0.0 ? 1.0 : smoothstep(aSprout, aSprout + 0.25, uGrassGrow);
        transformed *= vec3(mix(0.4, 1.0, grassUp), grassUp, grassUp);
        // Sway grows toward the tip; each blade is out of step with its neighbours.
        float grassPhase = instanceMatrix[3].x * 2.7 + instanceMatrix[3].z * 3.3;
        float grassSway = sin(uGrassTime * 1.6 + grassPhase) * 0.5 + sin(uGrassTime * 3.7 + grassPhase * 1.7) * 0.05;
        // In a gust it sways harder and is pressed over downwind.
        float grassBend = (grassSway * (0.5 + 1.1 * uGrassGust) + 1.3 * uGrassGust) * position.y * position.y * uGrassSwayAll;
        transformed.x += grassBend * 0.14;
        transformed.z += grassBend * 0.06;
        vec3 thinSide = aSide * vec3(mix(0.4, 1.0, grassUp), grassUp, grassUp);`,
      );
  };

  const mesh = new THREE.InstancedMesh(bladeGeometry(), material, blades.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const color = new THREE.Color();
  blades.forEach((blade, i) => {
    q.setFromEuler(e.set(blade.lean, blade.yaw, blade.lean * 0.5, 'YXZ'));
    m.compose(new THREE.Vector3(blade.x, 0, blade.z), q, new THREE.Vector3(blade.width, blade.height, blade.height));
    mesh.setMatrixAt(i, m);
    const tint = THREE.MathUtils.clamp(blade.tint, 0, 1);
    color.copy(blade.sprout < 0 ? DRY : GREEN).lerp(blade.sprout < 0 ? GREEN : LUSH, tint);
    mesh.setColorAt(i, color.multiplyScalar(rand(0.8, 1.05)));
  });
  mesh.geometry.setAttribute('aSprout', new THREE.InstancedBufferAttribute(Float32Array.from(blades, (b) => b.sprout), 1));
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;

  return {
    mesh,
    update(seconds, wind = 0.5) {
      time.value = seconds;
      gust.value = wind;
    },
    // 0 = nothing has sprouted, 1 = every sprouting patch is fully grown.
    setGrowth(amount) {
      growth.value = amount;
    },
  };
}
