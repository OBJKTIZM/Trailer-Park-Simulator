import * as THREE from 'three';
import { canvasTexture, rand, smoothstep } from '../../util.js';
import { madeOf } from '../wear.js';
import { blotches, box, boxUV, finish, merge, settle, shade, warp } from './kit.js';

export const meta = {
  name: 'garden chair',
  ready: true,
  size: [1.02, 0.67, 1.06],
  leanDepth: 0,
  notes:
    'White plastic stacking chair on its right side, feet to the left, the seat turned toward +z. One of the two legs in the air is snapped short and the broken piece lies in front. Light and pale: it shows best against something darker.',
};

// White once. The sun has yellowed it and chalked the surface, and dirt has
// settled into every scuff.
const PLASTIC = new THREE.MeshStandardMaterial({
  ...madeOf('plastic'),
  roughness: 0.42,
  vertexColors: true,
  map: (() => {
    const tex = canvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#f2efe2';
      ctx.fillRect(0, 0, w, h);
      blotches(ctx, w, h, { count: 8, size: 30, color: [226, 210, 150], alpha: 0.32 });
      blotches(ctx, w, h, { count: 4, size: 12, color: [150, 134, 104], alpha: 0.2 });
      for (let i = 0; i < 40; i++) {
        ctx.strokeStyle = `rgba(120, 108, 86, ${rand(0.05, 0.18)})`;
        ctx.lineWidth = rand(0.4, 0.8);
        const x = Math.random() * w;
        const y = Math.random() * h;
        const a = rand(0, Math.PI);
        const len = rand(3, 14);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
        ctx.stroke();
      }
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  })(),
});

// Built standing, front toward +z, then laid over.
const SEAT = 0.42;
const ARM = 0.625;
const TOP = 0.8;
const SNAP = 0.26; // where the front left leg broke, up from the foot

const CHAIR = (() => {
  // A square post from `a` up to `b`, `wa` wide at one end and `wb` at the other,
  // `flat` times as thick as it is wide.
  const post = (a, b, wa, wb, flat = 0.85, edgeOn = false) => {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const w = pos.getY(i) < 0 ? wa : wb;
      pos.setXYZ(i, pos.getX(i) * w * (edgeOn ? flat : 1), pos.getY(i), pos.getZ(i) * w * (edgeOn ? 1 : flat));
    }
    const from = new THREE.Vector3(...a);
    const along = new THREE.Vector3(...b).sub(from);
    geo.scale(1, along.length(), 1);
    geo.computeVertexNormals();
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.clone().normalize()));
    const mid = from.addScaledVector(along, 0.5);
    return geo.translate(mid.x, mid.y, mid.z);
  };
  // A leg is an angle: two thin flanges meeting along the outside corner. `sx` and
  // `sz` say which corner of the chair it stands at.
  const leg = (a, b, wa, wb, sx, sz) => {
    const t = 0.16;
    const shift = (p, w, dx, dz) => [p[0] + dx * w * (0.5 - t / 2), p[1], p[2] + dz * w * (0.5 - t / 2)];
    return [post(shift(a, wa, 0, sz), shift(b, wb, 0, sz), wa, wb, t), post(shift(a, wa, sx, 0), shift(b, wb, sx, 0), wa, wb, t, true)];
  };
  const wrap = (x) => 0.38 * x * x; // the back curves round the sitter
  const parts = [];

  // The seat: dished, rolled over at the front, with a skirt under its edge.
  parts.push(
    warp(new THREE.BoxGeometry(0.47, 0.01, 0.45, 6, 1, 6), (v) => {
      v.y -= 0.014 * Math.max(0, 1 - (v.x / 0.2) ** 2) * Math.max(0, 1 - (v.z / 0.2) ** 2) + 0.5 * Math.max(0, v.z - 0.14) ** 2 * 3;
      v.y += 0.04 * (v.z < -0.1 ? (v.z + 0.1) * -1 : 0);
      return v;
    }).translate(0, SEAT, 0),
    box(0.45, 0.04, 0.008, [0, SEAT - 0.03, 0.205]),
    box(0.008, 0.04, 0.4, [-0.226, SEAT - 0.024, 0]),
    box(0.008, 0.04, 0.4, [0.226, SEAT - 0.024, 0]),
  );
  // Legs. The back pair carry on up as the sides of the back; the front pair
  // carry on up to the arms. The front left one has snapped.
  for (const s of [-1, 1]) {
    parts.push(
      leg([s * 0.25, 0, -0.245], [s * 0.228, SEAT + 0.02, -0.2], 0.042, 0.062, s, -1),
      post([s * 0.228, SEAT, -0.2], [s * 0.218, TOP - 0.02, -0.295 + wrap(0.218)], 0.05, 0.04, 0.5),
      post([s * 0.262, ARM, 0.19], [s * 0.224, ARM + 0.04, -0.262], 0.055, 0.05, 0.22), // the arm
    );
    if (s > 0) parts.push(leg([s * 0.272, 0, 0.24], [s * 0.255, ARM, 0.19], 0.042, 0.062, s, 1));
    else {
      const at = (y) => [s * (0.272 - 0.017 * (y / ARM)), y, 0.24 - 0.05 * (y / ARM)];
      parts.push(leg(at(SNAP + 0.06), at(ARM), 0.05, 0.062, s, 1), post(at(SNAP - 0.03), at(SNAP + 0.06), 0.004, 0.05, 0.16));
    }
  }
  // The back: a rail low down, five slats, and an arched rail across the top.
  parts.push(post([-0.22, SEAT + 0.05, -0.207], [0.22, SEAT + 0.05, -0.207], 0.045, 0.045, 0.2));
  for (const x of [-0.15, -0.075, 0, 0.075, 0.15]) {
    parts.push(post([x, SEAT + 0.05, -0.208 + wrap(x)], [x * 0.96, TOP - 0.05, -0.287 + wrap(x)], 0.046, 0.046, 0.16));
  }
  parts.push(
    warp(new THREE.BoxGeometry(0.47, 0.085, 0.012, 6, 1, 1), (v) => {
      v.z += wrap(v.x);
      v.y += 0.03 * (1 - (v.x / 0.235) ** 2) * (v.y > 0 ? 1 : 0.3);
      return v;
    })
      .rotateX(-0.24)
      .translate(0, TOP - 0.03, -0.296),
  );

  // Over onto its right side, turned to show the seat.
  const lay = new THREE.Matrix4().makeRotationY(-0.7).multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2 - 0.13));
  const chair = merge(parts).applyMatrix4(lay);
  chair.computeBoundingBox();
  const ground = chair.boundingBox.min.y;
  // The piece of leg that came off, on the sand in front.
  const stray = merge(leg([0, 0, 0], [0, SNAP - 0.03, 0], 0.042, 0.05, -1, 1), post([0, SNAP - 0.03, 0.02], [0.004, SNAP + 0.05, 0.02], 0.05, 0.004, 0.16));
  stray.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.3, 0.9, Math.PI / 2)));
  stray.translate(chair.boundingBox.min.x + 0.38, ground + 0.022, chair.boundingBox.max.z + 0.02);

  const geo = boxUV(merge(chair, stray), 0.45);
  // Chalky where the sun lands, grubby underneath and along the ground.
  const chalk = new THREE.Color('#ffffff');
  const grime = new THREE.Color('#d6c9a0');
  shade(geo, (p, n) => chalk.clone().lerp(grime, 0.5 * (1 - smoothstep(-0.5, 0.5, n.y)) + 0.45 * (1 - smoothstep(0, 0.1, p.y - ground))));
  return geo;
})();

export default function makeGardenChair() {
  const obj = new THREE.Group();
  const pose = new THREE.Group();
  pose.add(new THREE.Mesh(CHAIR, PLASTIC));
  pose.rotation.y = rand(-0.25, 0.25);
  obj.add(settle(pose, 0.025));
  return finish(obj, { sinkDepth: 0.5, footprint: 0.74 });
}
