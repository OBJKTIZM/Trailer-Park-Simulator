import * as THREE from 'three';
import { canvasTexture, rand, smoothstep } from '../../util.js';
import { madeOf, weatheredMaterial } from '../wear.js';
import { blotches, box, finish, merge, place, roundedBox, scrap, settle, shade, tint, warp, wire } from './kit.js';

export const meta = {
  name: 'sofa',
  ready: true,
  size: [1.68, 0.81, 1.0],
  leanDepth: 0,
  notes:
    'Two-seater, standing but down at the back left corner. Front faces +z: the missing cushion and bare springs are on the left, the torn arm on the right. Wants open ground in front of it; nothing should stand on the seat.',
};

// Built standing: x across, the front toward +z, the floor at y = 0.
const W = 1.62; // over the arms
const ARM = 0.2;
const SEAT = (W - ARM * 2) / 2; // one cushion
const FRONT = 0.4;
const BACK = -0.43;
const DECK = 0.27; // the top of the base, under the cushions

// ---------------------------------------------------------------- cloth

// Wide-wale cord, painted as the sun has left it. The vertex colours put the dye
// back wherever the sun has not reached, so the tops come out bleached.
const TILE = 1.7; // metres across the texture: wider than any one face
const CLOTH = canvasTexture(512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#c9cdbd';
  ctx.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 4) {
    ctx.fillStyle = 'rgba(34, 48, 46, 0.16)';
    ctx.fillRect(x, 0, 1.4, h);
    ctx.fillStyle = 'rgba(255, 255, 250, 0.1)';
    ctx.fillRect(x + 2, 0, 1, h);
  }
  // Worn threads and pilling.
  for (let i = 0; i < 5000; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? 'rgba(30, 40, 38, 0.1)' : 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(Math.random() * w, Math.random() * h, 1, rand(1, 5));
  }
  // Where it faded unevenly, what was spilt on it, and where the damp got in.
  blotches(ctx, w, h, { count: 9, size: 70, color: [236, 232, 214], alpha: 0.3 });
  blotches(ctx, w, h, { count: 5, size: 50, color: [128, 100, 58], alpha: 0.26, ring: 0.6 });
  blotches(ctx, w, h, { count: 9, size: 30, color: [58, 46, 34], alpha: 0.34 });
  blotches(ctx, w, h, { count: 4, size: 20, color: [40, 32, 26], alpha: 0.4 });
});
CLOTH.wrapS = CLOTH.wrapT = THREE.RepeatWrapping;
CLOTH.repeat.set(1 / TILE, 1 / TILE);

const FABRIC = new THREE.MeshStandardMaterial({ ...madeOf('fabric'), map: CLOTH, roughness: 0.96, vertexColors: true });
// Frame timber, foam and the dust cloth underneath: plain, coloured per part.
const INNARDS = new THREE.MeshStandardMaterial({ ...madeOf('wood'), roughness: 0.92, vertexColors: true });
const SPRING_STEEL = weatheredMaterial({ w: 64, h: 64, base: [70, 66, 62], rough: 0.5, metal: 0.6, density: 5, size: 1.2, scratches: 0 }, madeOf('steel'));

const DYE = new THREE.Color('#4f7a70');
const DIRT = new THREE.Color('#8a7350');

// A part of the upholstery, its texture started from a different place each time.
function padded(geo, at, rot) {
  const shift = [Math.random(), Math.random()];
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + shift[0] * TILE, uv.getY(i) + shift[1] * TILE);
  return place(geo, at, rot);
}

// The frame has gone in the middle: everything above the feet sinks toward it.
const sag = (v) => {
  v.y -= 0.035 * (1 - (v.x / (W / 2)) ** 2) * smoothstep(0.04, 0.12, v.y);
  return v;
};

const SOFA = (() => {
  const armX = W / 2 - ARM / 2;
  const cloth = [];

  // The left arm whole. The right one stops short: its front has been torn away.
  cloth.push(padded(roundedBox(ARM, 0.56, FRONT - BACK, 0.075, 2, [1, 1, 2]), [-armX, 0.34, (FRONT + BACK) / 2]));
  const stump = 0.57;
  cloth.push(
    padded(roundedBox(ARM, 0.56, stump, 0.075, 2, [1, 1, 2]), [armX, 0.34, BACK + stump / 2]),
    padded(roundedBox(ARM, 0.25, FRONT - BACK, 0.06, 1, [1, 1, 2]), [armX, 0.185, (FRONT + BACK) / 2]),
  );

  // The back, between the arms, leaning a little.
  cloth.push(padded(roundedBox(W - ARM * 2 + 0.04, 0.78, 0.2, 0.07, 2, [2, 1, 1]), [0, 0.45, BACK + 0.11], [-0.07, 0, 0]));

  // The base. Under the right-hand seat it is solid; on the left only the front
  // rail is left, and the cushion that sat there has gone.
  cloth.push(padded(roundedBox(SEAT + 0.02, DECK - 0.06, FRONT - BACK - 0.2, 0.03, 1), [SEAT / 2, (DECK + 0.06) / 2, FRONT - (FRONT - BACK - 0.2) / 2]));
  cloth.push(padded(roundedBox(SEAT + 0.02, DECK - 0.06, 0.085, 0.03, 1), [-SEAT / 2, (DECK + 0.06) / 2, FRONT - 0.0425]));

  // The seat cushion that is left: flattened in the middle, pulled askew.
  const seat = roundedBox(SEAT - 0.01, 0.17, 0.62, 0.065, 2, [2, 1, 2]);
  warp(seat, (v) => {
    const middle = Math.max(0, 1 - (v.x / 0.26) ** 2) * Math.max(0, 1 - (v.z / 0.27) ** 2);
    if (v.y > 0) v.y -= 0.045 * middle;
    else v.y *= 1 - 0.3 * (1 - middle);
    return v;
  });
  cloth.push(padded(seat, [SEAT / 2 - 0.012, DECK + 0.085, 0.105], [0.03, -0.07, -0.02]));

  // Two back cushions. The right one still leans where it should; the left one,
  // with nothing under it, has slid down onto the springs and keeled over.
  const pillow = () =>
    warp(roundedBox(SEAT - 0.02, 0.44, 0.17, 0.08, 2, [2, 2, 1]), (v) => {
      v.z *= 1 + 0.35 * Math.max(0, 1 - (v.x / 0.3) ** 2) * Math.max(0, 1 - (v.y / 0.22) ** 2);
      return v;
    });
  cloth.push(padded(pillow(), [SEAT / 2 + 0.005, DECK + 0.17 + 0.2, BACK + 0.275], [-0.2, 0, 0.02]));
  cloth.push(padded(pillow(), [-SEAT / 2 - 0.035, DECK + 0.2, BACK + 0.3], [-0.3, 0.05, 0.2]));

  // Shreds of cloth round the torn arm: hanging from the cut edge and the rail.
  const tornZ = BACK + stump;
  const shred = (rx, ry, at, rot) => {
    const front = place(scrap(rx, ry, 7, 0.45), at, rot);
    const back = front.clone();
    back.index.array.reverse();
    const nor = back.attributes.normal;
    for (let i = 0; i < nor.count; i++) nor.setXYZ(i, -nor.getX(i), -nor.getY(i), -nor.getZ(i));
    return [front, back].map((g) => {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rx * 2 + 0.3, uv.getY(i) * ry * 2 + 0.9);
      return g;
    });
  };
  cloth.push(
    shred(0.07, 0.11, [armX + ARM / 2 - 0.005, 0.42, tornZ + 0.05], [0.1, 1.25, 0.2]),
    shred(0.05, 0.1, [armX - ARM / 2 + 0.012, 0.5, tornZ + 0.04], [0.2, -1.2, -0.3]),
    shred(0.085, 0.15, [armX + 0.015, 0.44, FRONT - 0.008], [-0.1, 0.12, 0.2]),
    shred(0.06, 0.1, [armX - 0.03, 0.36, FRONT + 0.004], [0.25, -0.1, -0.4]),
  );

  // --- what the cloth was hiding

  const WOOD = '#7d6a52';
  const FOAM = '#bf9a52';
  const innards = [];
  // The top of the arm's frame, bare from the tear forward.
  const rail = (w, h, d, at, rot) => tint(box(w, h, d, at, rot), WOOD);
  const gap = FRONT - tornZ;
  innards.push(
    rail(0.04, 0.3, 0.045, [armX + 0.06, 0.43, FRONT - 0.035], [0, 0, 0.04]),
    rail(0.04, 0.3, 0.045, [armX - 0.06, 0.43, FRONT - 0.035]),
    rail(0.16, 0.04, 0.045, [armX, 0.565, FRONT - 0.035]),
    rail(0.04, 0.035, gap + 0.05, [armX + 0.06, 0.568, tornZ + gap / 2 - 0.03]),
    rail(0.04, 0.035, gap + 0.05, [armX - 0.06, 0.568, tornZ + gap / 2 - 0.03]),
    // One board has sprung loose and hangs out over the side.
    rail(0.035, 0.3, 0.025, [armX + 0.1, 0.4, tornZ + 0.11], [-0.5, 0, -0.3]),
  );
  // Foam: the core of the arm showing at the cut, a slab drooping off the rail,
  // and a lump of it on the ground.
  innards.push(
    tint(roundedBox(ARM - 0.05, 0.3, 0.1, 0.045, 1), FOAM).translate(armX, 0.43, tornZ - 0.02),
    tint(warp(roundedBox(0.15, 0.05, 0.22, 0.022, 1, [1, 1, 3]), (v) => { v.y -= 6 * Math.max(0, v.z) ** 2; return v; }), FOAM).translate(armX - 0.005, 0.61, tornZ + 0.09),
    tint(roundedBox(0.1, 0.06, 0.13, 0.028, 1), FOAM).applyMatrix4(new THREE.Matrix4().makeRotationY(0.6)).translate(armX - 0.05, 0.05, FRONT + 0.07),
  );
  // Where the seat was: the rails the springs hook to, and under them the hessian,
  // split down the middle.
  const wellZ = FRONT - (FRONT - BACK - 0.3) / 2 - 0.08;
  innards.push(
    rail(SEAT - 0.02, 0.05, 0.04, [-SEAT / 2, DECK - 0.045, FRONT - 0.105]),
    rail(SEAT - 0.02, 0.05, 0.04, [-SEAT / 2, DECK - 0.045, BACK + 0.24]),
    tint(box(SEAT, 0.01, FRONT - BACK - 0.3, [-SEAT / 2, 0.15, wellZ]), '#8a7453'),
    tint(place(scrap(0.07, 0.2, 9, 0.5), [-SEAT / 2 - 0.05, 0.157, wellZ + 0.02], [-Math.PI / 2, 0, 0.5]), '#17130f'),
  );
  // Stub feet. The back left one is gone, which is why it sits the way it does.
  for (const [x, z] of [[-0.72, 0.33], [0.72, 0.33], [0.72, -0.36]]) {
    innards.push(tint(new THREE.CylinderGeometry(0.03, 0.024, 0.07, 8).translate(x, 0.035, z), '#3b2c20'));
  }

  // --- springs: zigzag wire from the front rail to the back, crowned in the middle

  const z0 = FRONT - 0.105;
  const z1 = BACK + 0.24;
  const springs = [];
  const fates = ['whole', 'snapped', 'whole', 'unhooked', 'whole'];
  fates.forEach((fate, s) => {
    const x = -SEAT + 0.085 + s * ((SEAT - 0.17) / 4);
    const steps = 9;
    const path = [];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const z = z0 + (z1 - z0) * t;
      let y = DECK - 0.015 + 0.03 * Math.sin(Math.PI * t);
      // Let go at the front, it has dropped into the well; snapped, it has curled up.
      if (fate === 'unhooked') y -= 0.15 * (1 - t) ** 2;
      if (fate === 'snapped') {
        if (t > 0.62) break;
        y += 0.5 * Math.max(0, t - 0.3) ** 2 * 3.2;
      }
      const side = k % 2 ? 1 : -1;
      path.push([x - side * 0.024, y, z], [x + side * 0.024, y, z]);
    }
    springs.push(wire(path, 0.0045, 3));
  });
  // The tie wires that keep them in step.
  for (const t of [0.33, 0.67]) {
    const z = z0 + (z1 - z0) * t;
    springs.push(wire([[-SEAT + 0.04, DECK + 0.008, z], [-0.04, DECK + 0.008, z]], 0.0026, 3));
  }

  const fabric = merge(cloth);
  const inside = merge(innards);
  const steel = merge(springs);
  for (const geo of [fabric, inside, steel]) warp(geo, sag);
  // Dye where the sun has not been, bleached on top, dirty along the bottom.
  shade(fabric, (p, n) => {
    const sun = smoothstep(-0.15, 0.85, n.y) * smoothstep(0.2, 0.5, p.y);
    const c = DYE.clone().lerp(new THREE.Color(1, 1, 1), 0.18 + 0.72 * sun);
    return c.lerp(DIRT, 0.55 * (1 - smoothstep(0.03, 0.2, p.y)));
  });
  shade(inside, (p, n) => 0.72 + 0.28 * smoothstep(-0.4, 0.8, n.y));
  return { fabric, inside, steel };
})();

export default function makeSofa() {
  const obj = new THREE.Group();
  const sofa = new THREE.Group();
  sofa.add(new THREE.Mesh(SOFA.fabric, FABRIC), new THREE.Mesh(SOFA.inside, INNARDS), new THREE.Mesh(SOFA.steel, SPRING_STEEL));
  // Down on the corner with no foot, and a little into the sand all round.
  sofa.rotation.set(-rand(0.035, 0.06), 0, rand(0.04, 0.065));
  obj.add(settle(sofa, 0.065));
  return finish(obj, { sinkDepth: 0.8, footprint: 1.0, hoverScale: 1.02 });
}
