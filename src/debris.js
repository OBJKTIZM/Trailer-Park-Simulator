import * as THREE from 'three';
import { rand, TAU } from './util.js';
import { weatherLayer } from './weather-layer.js';
import { masked } from './weather-masks.js';
import { NEW_WEATHER } from './weather-mode.js';

// The small stuff: bottle caps, scraps of paper, cigarette ends. None of it can be
// picked up - it is what is left when everything bigger has been and gone. It
// arrives a piece at a time, and lies on whatever the ground is doing underneath it.

const CAP_COLORS = ['#c0392b', '#2c5f8a', '#e9e6dc', '#d9a62e', '#2f8a4c', '#1c1c1e', '#b9bec3'];
const PAPER_COLORS = ['#e9e4d4', '#d9d0b8', '#cdbb95', '#dfe6ea', '#e6c9c2', '#c9c2b0'];
const BUTT_COLORS = ['#e9e4d6', '#d9b98a', '#e2dccb'];

const KINDS = [
  { made: 'tinplate', age: 0.42, share: 0.36, geo: new THREE.CylinderGeometry(0.014, 0.014, 0.006, 10), colors: CAP_COLORS, lift: 0.003, flat: true },
  // A torn scrap: a small sheet, creased.
  { made: 'paper', age: 0.6, share: 0.44, geo: new THREE.PlaneGeometry(1, 1, 2, 2).rotateX(-Math.PI / 2), colors: PAPER_COLORS, lift: 0.002, sheet: true },
  { made: 'paper', age: 0.6, share: 0.2, geo: new THREE.CylinderGeometry(0.004, 0.004, 0.028, 6).rotateZ(Math.PI / 2), colors: BUTT_COLORS, lift: 0.004 },
];
// Crease the scrap so it is not a perfect rectangle of light.
{
  const pos = KINDS[1].geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, rand(-0.06, 0.06));
  KINDS[1].geo.computeVertexNormals();
}
if (NEW_WEATHER) {
  for (const kind of KINDS) kind.geo = masked(kind.geo);
  // The scrap is a metre square until it is scaled, so its edges are nearer than they look.
  const { array } = KINDS[1].geo.attributes.wxEdge;
  for (let i = 0; i < array.length; i++) array[i] *= 0.045;
}

// `spot()` returns a place for one piece ({ x, z }) or null to skip it.
export function createDebris({ count, spot }) {
  const group = new THREE.Group();
  const layers = KINDS.map((kind) => {
    const pieces = [];
    const target = Math.round(count * kind.share);
    for (let tries = 0; pieces.length < target && tries < target * 6; tries++) {
      const at = spot();
      if (!at) continue;
      pieces.push({
        x: at.x,
        z: at.z,
        yaw: rand(0, TAU),
        tilt: kind.flat ? rand(-0.15, 0.15) : rand(-0.3, 0.3),
        scale: kind.sheet ? new THREE.Vector3(rand(0.03, 0.075), 1, rand(0.02, 0.05)) : new THREE.Vector3(1, 1, 1).multiplyScalar(rand(0.85, 1.2)),
        order: Math.random(), // when in the build-up it appears
      });
    }
    pieces.sort((a, b) => a.order - b.order);
    const mesh = new THREE.InstancedMesh(kind.geo, new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), pieces.length);
    const color = new THREE.Color();
    pieces.forEach((piece, i) => mesh.setColorAt(i, color.set(kind.colors[(Math.random() * kind.colors.length) | 0]).multiplyScalar(rand(0.7, 1))));
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
    if (NEW_WEATHER) {
      const layer = weatherLayer(mesh, { kindOf: () => kind.made, seed: 3, span: 0.1 });
      layer.age.value = kind.age;
      // Marked by where each lies, a little clear of the ground: mud would hide it all.
      layer.uniforms.uWxGround.value.set(-0.03, 0.06);
    }
    return { kind, pieces, mesh };
  });

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();

  return {
    group,
    // `amount` 0..1: how much of it has turned up so far. `surfaceAt(x, z)` gives the
    // height of the ground (or water) for each piece to lie on.
    update(amount, surfaceAt) {
      for (const { kind, pieces, mesh } of layers) {
        mesh.count = Math.floor(pieces.length * Math.min(1, amount));
        for (let i = 0; i < mesh.count; i++) {
          const piece = pieces[i];
          q.setFromEuler(e.set(piece.tilt, piece.yaw, piece.tilt * 0.6, 'YXZ'));
          m.compose(p.set(piece.x, surfaceAt(piece.x, piece.z) + kind.lift, piece.z), q, piece.scale);
          mesh.setMatrixAt(i, m);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
