import * as THREE from 'three';
import { rand } from '../../util.js';
import { madeOf, weathered, weatheredMaterial } from '../wear.js';
import { bar, box, boxSheet, finish, grille, lining, merge, overpaint, settle, surfaceMaterial, tint } from './kit.js';

export const meta = {
  name: 'cooker',
  ready: true,
  size: [0.73, 1.03, 1.25],
  leanDepth: 0,
  notes:
    'Stands upright, tipped a little, facing +z. The oven door hangs open and down toward +z from its left hinge, with a shelf slid out over it, so the body stands over the back half of the footprint (z -0.62 to 0) and the door covers the front half: keep that sand clear. The hob with its burn rings shows from above.',
};

// Built standing on the floor, the front at +z.
const W = 0.6;
const H = 0.9;
const D = 0.6;
const OVEN = { x: 0.255, y0: 0.15, y1: 0.76 }; // the opening in the front

// --- enamel

// One painted sheet. Top left, the hob seen from above; top right, the outside of
// the oven door; bottom right, the inside of it; a strip for the control panel;
// bottom left, a side panel. Rects are [u0, v0, u1, v1].
const HOB = [0, 0.5, 0.5, 1];
const DOOR_OUT = [0.5, 0.5, 1, 1];
const DOOR_IN = [0.5, 0, 1, 0.5];
const PANEL = [0, 0.345, 0.5, 0.48];
const SIDE = [0, 0, 0.5, 0.33];

const WHITE = [228, 226, 214];
const BURNERS = [[0.27, 0.3], [0.73, 0.3], [0.27, 0.72], [0.73, 0.72]]; // across, and front to back
const SHEET = weathered({
  w: 512,
  h: 512,
  base: WHITE,
  rough: 0.26,
  metal: 0.02,
  density: 1.5,
  size: 0.9,
  streaks: 0.5,
  scratches: 50,
  // Rust takes the feet of the side panels and the bottom edge of the door first.
  weight: (u, v) => (u < 0.5 && v > 0.67 ? 0.1 + 0.9 * ((v - 0.67) / 0.33) ** 2 : u > 0.5 && v < 0.5 ? 0.08 + 0.7 * (v / 0.5) ** 4 : 0.12),
});
overpaint(SHEET, { base: WHITE, rough: 0.26 }, (ctx, w, h) => {
  const area = ([u0, v0, u1, v1]) => [u0 * w, (1 - v1) * h, (u1 - u0) * w, (v1 - v0) * h];
  const soot = (x, y, r, strength, squash = 1) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, squash);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, `rgba(14, 11, 9, ${strength})`);
    g.addColorStop(0.5, `rgba(44, 28, 16, ${strength * 0.65})`);
    g.addColorStop(1, 'rgba(90, 60, 30, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  };

  // The hob: a burnt ring round every burner, spills baked on between them.
  {
    const [x, y, sw, sh] = area(HOB);
    for (const [bx, bz] of BURNERS) {
      soot(x + bx * sw, y + bz * sh, sw * rand(0.2, 0.27), 0.95);
      for (let i = 0; i < 4; i++) soot(x + (bx + rand(-0.16, 0.16)) * sw, y + (bz + rand(-0.16, 0.16)) * sh, sw * rand(0.04, 0.1), 0.6);
    }
    for (let i = 0; i < 16; i++) soot(x + rand(0.05, 0.95) * sw, y + rand(0.05, 0.95) * sh, rand(3, 12), 0.5);
  }
  // The control panel: scorched from below, a clean disc where each knob sat.
  {
    const [x, y, sw, sh] = area(PANEL);
    for (let i = 0; i < 9; i++) soot(x + rand(0.2, 0.8) * sw, y + sh, sw * rand(0.1, 0.22), 0.8, 0.6);
    ctx.fillStyle = 'rgb(120, 116, 108)';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText('VELMARSH  REGENT', x + sw * 0.04, y + sh * 0.3);
    for (let k = 0; k < 5; k++) {
      const kx = x + sw * (0.14 + k * 0.18);
      const ky = y + sh * 0.6;
      ctx.fillStyle = 'rgb(236, 234, 226)';
      ctx.beginPath();
      ctx.arc(kx, ky, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(70, 56, 40, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = 'rgb(20, 18, 16)';
      ctx.beginPath();
      ctx.arc(kx, ky, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // The door, outside: a dark window, and the smoke that got out round the top.
  const glass = (x, y, sw, sh) => {
    ctx.fillStyle = 'rgb(24, 22, 21)';
    ctx.beginPath();
    ctx.roundRect(x + sw * 0.2, y + sh * 0.26, sw * 0.6, sh * 0.42, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgb(128, 126, 120)';
    ctx.lineWidth = 2;
    ctx.stroke();
  };
  {
    const [x, y, sw, sh] = area(DOOR_OUT);
    glass(x, y, sw, sh);
    for (let i = 0; i < 10; i++) soot(x + rand(0.05, 0.95) * sw, y, sw * rand(0.1, 0.24), 0.85, 0.8);
    soot(x + sw * 0.5, y + sh * 0.47, sw * 0.4, 0.35);
  }
  // The door, inside: dark enamel, grease baked brown, the same window.
  {
    const [x, y, sw, sh] = area(DOOR_IN);
    ctx.fillStyle = 'rgb(58, 50, 44)';
    ctx.fillRect(x, y, sw, sh);
    ctx.strokeStyle = 'rgb(84, 74, 64)';
    ctx.lineWidth = 3;
    ctx.strokeRect(x + sw * 0.06, y + sh * 0.06, sw * 0.88, sh * 0.88);
    glass(x, y, sw, sh);
    for (let i = 0; i < 22; i++) {
      ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '112, 70, 30' : '16, 12, 10'}, ${rand(0.2, 0.6)})`;
      ctx.beginPath();
      ctx.ellipse(x + rand(0.05, 0.95) * sw, y + rand(0.05, 0.95) * sh, rand(4, 20), rand(3, 12), rand(0, 3), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // A side: smoke-stained toward the front top, grease run down from the hob.
  {
    const [x, y, sw, sh] = area(SIDE);
    for (let i = 0; i < 6; i++) soot(x + rand(0, 1) * sw, y, sw * rand(0.08, 0.2), 0.55, 0.7);
    for (let i = 0; i < 9; i++) {
      const rx = x + rand(0.03, 0.97) * sw;
      const len = sh * rand(0.2, 0.8);
      const run = ctx.createLinearGradient(0, y, 0, y + len);
      run.addColorStop(0, 'rgba(110, 72, 32, 0.6)');
      run.addColorStop(1, 'rgba(110, 72, 32, 0)');
      ctx.fillStyle = run;
      ctx.fillRect(rx, y, rand(1.5, 5), len);
    }
  }
});
const ENAMEL = surfaceMaterial(SHEET, madeOf('enamel'));
// Burnt black: the oven lining, the burners and the pan supports.
const IRON = weatheredMaterial({ w: 64, h: 64, base: [34, 31, 29], rough: 0.5, metal: 0.3, density: 3, size: 1.4, scratches: 0 }, { ...madeOf('steel'), vertexColors: true });
const STEEL = weatheredMaterial({ w: 64, h: 64, base: [164, 166, 164], rough: 0.4, metal: 0.85, density: 4, size: 1.1, scratches: 6 }, madeOf('steel'));

const COOKER = (() => {
  const sheet = (w, h, d, faces, at, rot) => {
    const geo = boxSheet(new THREE.BoxGeometry(w, h, d), faces);
    if (rot) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
    return geo.translate(...at);
  };
  const clean = [0.02, 0.2, 0.06, 0.3]; // a plain patch of the side panel, for the small parts
  const front = D / 2;

  // The carcass: sides, back, floor, hob, and the front round the oven opening.
  const enamel = [
    sheet(0.014, H - 0.04, D - 0.02, { rest: SIDE }, [-(W / 2 - 0.007), H / 2 + 0.005, 0]),
    sheet(0.014, H - 0.04, D - 0.02, { rest: SIDE }, [W / 2 - 0.007, H / 2 + 0.005, 0]),
    sheet(W, H - 0.04, 0.014, { rest: SIDE }, [0, H / 2 + 0.005, -(D / 2 - 0.007)]),
    sheet(W, 0.014, D - 0.02, { rest: clean }, [0, 0.035, 0]),
    sheet(W + 0.01, 0.03, D + 0.01, { py: HOB, rest: clean }, [0, H - 0.015, 0]),
    sheet(W, 0.045, 0.03, { rest: clean }, [0, H + 0.02, -(D / 2 - 0.015)]), // the upstand at the back
    sheet(W, 0.11, 0.03, { pz: PANEL, rest: clean }, [0, 0.82, front - 0.012]),
    sheet(W, 0.115, 0.02, { rest: clean }, [0, 0.0875, front - 0.012]),
    ...[-1, 1].map((s) => sheet(W / 2 - OVEN.x, OVEN.y1 - OVEN.y0 + 0.02, 0.02, { rest: clean }, [s * (W / 2 + OVEN.x) / 2, (OVEN.y0 + OVEN.y1) / 2, front - 0.012])),
  ];

  // The door, built shut and then let fall: open past level, and twisted down on
  // the right where its hinge has gone.
  const hinge = new THREE.Vector3(-OVEN.x, OVEN.y0, front);
  const swing = new THREE.Matrix4()
    .makeTranslation(hinge.x, hinge.y, hinge.z)
    .multiply(new THREE.Matrix4().makeRotationZ(-0.25))
    .multiply(new THREE.Matrix4().makeRotationY(0.1))
    .multiply(new THREE.Matrix4().makeRotationX(1.6))
    .multiply(new THREE.Matrix4().makeTranslation(-hinge.x, -hinge.y, -hinge.z));
  const doorH = OVEN.y1 - OVEN.y0;
  const door = sheet(OVEN.x * 2 + 0.03, doorH, 0.035, { pz: DOOR_OUT, nz: DOOR_IN, rest: clean }, [0, OVEN.y0 + doorH / 2, front + 0.018]).applyMatrix4(swing);
  enamel.push(door);
  const handleY = OVEN.y1 - 0.06;
  const handle = [
    bar([-0.2, handleY, front + 0.035], [-0.2, handleY, front + 0.075], 0.007),
    bar([-0.21, handleY, front + 0.075], [0.19, handleY - 0.07, front + 0.085], 0.009, 8), // one end has let go
  ].map((g) => g.applyMatrix4(swing));

  // Inside the oven: the lining, a shelf still on its runners, and one dragged
  // half out to rest on the door.
  const cavity = lining(new THREE.BoxGeometry(OVEN.x * 2, OVEN.y1 - OVEN.y0, D - 0.06).translate(0, (OVEN.y0 + OVEN.y1) / 2, 0.012), 0);
  const shelf = (a, b, c, d) => [...grille(a, b, c, d, 13, 1, 0.003), bar(a, b, 0.005), bar(b, c, 0.005), bar(c, d, 0.005), bar(d, a, 0.005)];
  const x = OVEN.x - 0.012;
  const steel = [
    ...handle,
    ...shelf([-x, 0.56, -0.25], [x, 0.56, -0.25], [x, 0.56, 0.2], [-x, 0.56, 0.2]),
    ...shelf([-x, 0.4, -0.08], [x, 0.4, -0.08], [x - 0.02, 0.165, 0.6], [-x - 0.02, 0.255, 0.62]),
    // The spindles the knobs pulled off, and the strap of the hinge that held.
    ...[0, 1, 2, 3, 4].map((k) => bar([W * (0.14 + k * 0.18 - 0.5), 0.8085, front], [W * (0.14 + k * 0.18 - 0.5), 0.8085, front + 0.024], 0.004)),
    bar([-OVEN.x + 0.01, OVEN.y0 + 0.01, front - 0.02], [-OVEN.x + 0.012, OVEN.y0 + 0.11, front + 0.06], 0.006, 4),
  ];

  // The burners, and the one pan support that is left, knocked askew.
  const iron = [cavity];
  BURNERS.forEach(([bx, bz], k) => {
    const at = [(bx - 0.5) * W, H, (bz - 0.5) * D];
    iron.push(new THREE.CylinderGeometry(0.045, 0.05, 0.012, 12).translate(at[0], at[1] + 0.006, at[2]));
    // One has lost its cap.
    if (k !== 2) iron.push(new THREE.CylinderGeometry(0.03, 0.034, 0.016, 10).translate(at[0], at[1] + 0.02, at[2]));
  });
  const support = [];
  const sx = 0.115;
  const sz = 0.25;
  const top = 0.036;
  for (const [a, b] of [[[-sx, -sz], [sx, -sz]], [[sx, -sz], [sx, sz]], [[sx, sz], [-sx, sz]], [[-sx, sz], [-sx, -sz]], [[-sx, 0], [sx, 0]]]) {
    support.push(bar([a[0], top, a[1]], [b[0], top, b[1]], 0.006, 5));
  }
  // Fingers reaching in over each burner, and the feet at the corners.
  for (const cz of [-0.126, 0.126]) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      support.push(bar([dx * sx, top, cz + dz * 0.12], [dx * 0.03, top + 0.004, cz + dz * 0.03], 0.0055, 5));
    }
  }
  for (const fx of [-sx, sx]) for (const fz of [-sz, sz]) support.push(bar([fx, 0, fz], [fx, top, fz], 0.006, 5));
  const askew = new THREE.Matrix4().makeTranslation(0.165, H, 0.035).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.07, 0.22, -0.16)));
  iron.push(merge(support).applyMatrix4(askew));
  // Stub feet.
  for (const fx of [-0.25, 0.25]) for (const fz of [-0.24, 0.24]) iron.push(new THREE.CylinderGeometry(0.02, 0.016, 0.03, 8).translate(fx, 0.015, fz));

  const black = merge(iron);
  tint(black, '#ffffff');
  return { enamel: merge(enamel), iron: black, steel: merge(steel) };
})();

export default function makeCooker() {
  const obj = new THREE.Group();
  const pose = new THREE.Group();
  pose.add(new THREE.Mesh(COOKER.enamel, ENAMEL), new THREE.Mesh(COOKER.iron, IRON), new THREE.Mesh(COOKER.steel, STEEL));
  // Set down hard and left leaning toward the corner the door hangs from.
  pose.rotation.set(rand(0.02, 0.05), rand(-0.1, 0.1), rand(-0.06, -0.03));
  obj.add(settle(pose, 0.045));
  return finish(obj, { sinkDepth: 0.9, footprint: 0.75, hoverScale: 1.02 });
}
