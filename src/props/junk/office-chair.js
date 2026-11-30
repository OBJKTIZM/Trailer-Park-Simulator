import * as THREE from 'three';
import { canvasTexture, rand, smoothstep } from '../../util.js';
import { grimeTexture, madeOf, weatheredMaterial } from '../wear.js';
import { bar, blotches, box, finish, merge, place, roundedBox, scrap, settle, shade, taper, tint, warp } from './kit.js';

export const meta = {
  name: 'office chair',
  ready: true,
  size: [1.12, 0.59, 0.95],
  leanDepth: 0,
  notes:
    'Swivel chair tipped over on its left side, the back toward +z and to the left, the five-star base up at the far right with one arm of it in the air. The torn seat faces front left. Nothing should sit closer than the footprint: the base sticks out.',
};

// Built standing, the front of the seat toward +z.
const SEAT_Y = 0.53; // the top of the seat pad

// --- cloth: office blue, flecked, worn pale and greasy

const TILE = 0.7;
const CLOTH = canvasTexture(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#5c6f8c';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = ['rgba(20, 28, 44, 0.3)', 'rgba(150, 170, 200, 0.25)', 'rgba(40, 52, 76, 0.3)'][i % 3];
    ctx.fillRect(Math.random() * w, Math.random() * h, 1.2, 1.2);
  }
  blotches(ctx, w, h, { count: 6, size: 44, color: [150, 156, 160], alpha: 0.35 });
  blotches(ctx, w, h, { count: 7, size: 26, color: [40, 36, 30], alpha: 0.4 });
  blotches(ctx, w, h, { count: 4, size: 30, color: [120, 96, 60], alpha: 0.3, ring: 0.6 });
});
CLOTH.wrapS = CLOTH.wrapT = THREE.RepeatWrapping;
CLOTH.repeat.set(1 / TILE, 1 / TILE);

const FABRIC = new THREE.MeshStandardMaterial({ ...madeOf('fabric'), map: CLOTH, roughness: 0.95, vertexColors: true });
const PLASTIC = new THREE.MeshStandardMaterial({ ...madeOf('plastic'), color: '#2b2b2e', roughness: 0.6, map: grimeTexture(1.2, 64) });
const FOAM = new THREE.MeshStandardMaterial({ ...madeOf('fabric'), roughness: 0.95, vertexColors: true });
const CHROME = weatheredMaterial({ w: 64, h: 64, base: [190, 192, 194], rough: 0.25, metal: 0.9, density: 2.5, size: 1, scratches: 8 }, madeOf('steel'));

const CHAIR = (() => {
  const plastic = [];
  const chrome = [];
  const cloth = [];
  const foam = [];

  // --- the base: five arms from a hub, a castor under four of them

  plastic.push(new THREE.CylinderGeometry(0.04, 0.05, 0.075, 12).translate(0, 0.105, 0));
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const dir = [Math.cos(a), Math.sin(a)];
    const tip = [dir[0] * 0.31, 0.078, dir[1] * 0.31];
    plastic.push(taper([dir[0] * 0.03, 0.11, dir[1] * 0.03], tip, 0.03, 0.019, 6));
    // The pin every castor hangs from. On the arm that points along +x it is all
    // that is left.
    chrome.push(bar([tip[0], 0.085, tip[2]], [tip[0], 0.045, tip[2]], 0.0055));
    if (k === 0) continue;
    const swivel = rand(0, Math.PI * 2);
    const castor = merge(
      new THREE.CylinderGeometry(0.027, 0.027, 0.05, 10).rotateZ(Math.PI / 2).translate(0, 0.027, 0.018),
      new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-0.9).translate(0, 0.03, 0.016),
      new THREE.CylinderGeometry(0.014, 0.014, 0.03, 8).translate(0, 0.056, 0),
    );
    plastic.push(castor.rotateY(swivel).translate(tip[0], 0, tip[2]));
  }

  // --- the column: the shroud has gone and the gas strut stands bare

  plastic.push(new THREE.CylinderGeometry(0.026, 0.028, 0.17, 12).translate(0, 0.225, 0));
  chrome.push(new THREE.CylinderGeometry(0.014, 0.014, 0.15, 10).translate(0, 0.38, 0));
  // The works under the seat, its lever, and the bar that carries the back.
  plastic.push(
    box(0.17, 0.035, 0.21, [0, 0.445, -0.01]),
    box(0.45, 0.014, 0.43, [0, 0.462, 0]),
    box(0.06, 0.014, 0.24, [0, 0.44, -0.2]),
    box(0.06, 0.4, 0.014, [0, 0.62, -0.325], [-0.12, 0, 0]),
    // One armrest. The other has snapped off at the stump.
    box(0.03, 0.2, 0.05, [-0.262, 0.56, -0.03]),
    roundedBox(0.06, 0.032, 0.25, 0.014, 1).translate(-0.262, 0.672, -0.03),
    box(0.03, 0.07, 0.05, [0.262, 0.495, -0.03], [0, 0, -0.2]),
  );
  chrome.push(bar([0.07, 0.44, 0.03], [0.25, 0.425, 0.05], 0.006));
  plastic.push(bar([0.25, 0.425, 0.05], [0.3, 0.42, 0.056], 0.011, 8));

  // --- the pads

  const pad = (geo) => {
    const shift = [Math.random() * TILE, Math.random() * TILE];
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + shift[0], uv.getY(i) + shift[1]);
    return geo;
  };
  // Seat: dished where it was sat in, rolled over at the front.
  const seat = warp(roundedBox(0.48, 0.07, 0.46, 0.032, 2, [2, 1, 3]), (v) => {
    if (v.y > 0) v.y -= 0.018 * Math.max(0, 1 - (v.x / 0.2) ** 2) * Math.max(0, 1 - ((v.z + 0.03) / 0.19) ** 2);
    v.y -= 0.35 * Math.max(0, v.z - 0.12) ** 2;
    return v;
  });
  cloth.push(pad(seat).translate(0, SEAT_Y - 0.035, 0));
  // Back: curved round the sitter, leaning.
  const back = warp(roundedBox(0.44, 0.46, 0.06, 0.028, 2, [3, 2, 1]), (v) => {
    v.z += 0.5 * v.x * v.x;
    return v;
  });
  cloth.push(place(pad(back), [0, 0.86, -0.29], [-0.14, 0, 0]));

  // The seat has split across: foam showing, the cloth curled back from it.
  const gash = [0.04, SEAT_Y - 0.014, -0.01];
  foam.push(
    tint(place(scrap(0.17, 0.1, 11, 0.4), [gash[0], gash[1] + 0.002, gash[2]], [-Math.PI / 2, 0, 0.5]), '#c9a650'),
    tint(place(scrap(0.1, 0.045, 9, 0.4), [gash[0] + 0.01, gash[1] + 0.004, gash[2] - 0.005], [-Math.PI / 2, 0, 0.5]), '#7d6535'),
    // A lump of it torn out at the front corner.
    tint(roundedBox(0.1, 0.045, 0.07, 0.02, 1).translate(0.17, SEAT_Y - 0.035, 0.215), '#c9a650'),
  );
  const flap = (rx, ry, at, rot) => {
    const front = place(scrap(rx, ry, 7, 0.4), at, rot);
    const rear = front.clone();
    rear.index.array.reverse();
    const nor = rear.attributes.normal;
    for (let i = 0; i < nor.count; i++) nor.setXYZ(i, -nor.getX(i), -nor.getY(i), -nor.getZ(i));
    return [front, rear];
  };
  cloth.push(
    flap(0.09, 0.03, [gash[0] - 0.06, gash[1] + 0.014, gash[2] + 0.115], [-1.2, 0.5, 0]),
    flap(0.07, 0.03, [gash[0] + 0.07, gash[1] + 0.014, gash[2] - 0.115], [-1.95, 0.5, 0]),
  );

  const fabric = merge(cloth);
  // Worn pale on top where it was sat on and leant against, grubby at the edges.
  shade(fabric, (p, n) => 0.72 + 0.28 * smoothstep(-0.2, 0.9, Math.max(n.y, n.z)));
  const padding = merge(foam);
  shade(padding, () => 1);
  return { plastic: merge(plastic), chrome: merge(chrome), fabric, foam: padding };
})();

export default function makeOfficeChair() {
  const obj = new THREE.Group();
  const pose = new THREE.Group();
  pose.add(new THREE.Mesh(CHAIR.plastic, PLASTIC), new THREE.Mesh(CHAIR.chrome, CHROME), new THREE.Mesh(CHAIR.fabric, FABRIC), new THREE.Mesh(CHAIR.foam, FOAM));
  // Over on its side, resting on the armrest and two castors.
  pose.rotation.set(0, rand(0.75, 1.05), rand(1.58, 1.64));
  obj.add(settle(pose, 0.03));
  return finish(obj, { sinkDepth: 0.62, footprint: 0.74 });
}
