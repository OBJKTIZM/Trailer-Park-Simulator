import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, rand } from '../util.js';
import { bar, finish, grille } from './junk/kit.js';
import { madeOf, PAINT_WEAR, stains, weatheredMaterial, woodTexture } from './wear.js';

// Things people have driven out here to get rid of. Each is built standing the
// way it was made, then posed inside its group the way it ended up: on its side,
// leaning, half in the sand. The group itself only ever turns about the vertical.

// ---------------------------------------------------------------- tyre

const RUBBER = new THREE.MeshStandardMaterial({
  ...madeOf('rubber'),
  roughness: 0.92,
  map: canvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1d1d1e';
    ctx.fillRect(0, 0, w, h);
    // The tread runs round the middle band of the texture: blocks cut by grooves.
    const top = h * 0.36;
    const bottom = h * 0.64;
    ctx.fillStyle = '#0c0c0d';
    for (const y of [0.43, 0.5, 0.57]) ctx.fillRect(0, h * y - 1.5, w, 3);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0c0c0d';
    for (let x = 0; x < w; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + 7, (top + bottom) / 2);
      ctx.lineTo(x, bottom);
      ctx.stroke();
    }
    // Sidewalls: a raised ring and the ghost of some lettering, worn grey.
    ctx.strokeStyle = 'rgba(70, 70, 72, 0.9)';
    ctx.lineWidth = 2;
    for (const y of [0.2, 0.8]) {
      ctx.beginPath();
      ctx.moveTo(0, h * y);
      ctx.lineTo(w, h * y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(86, 86, 88, 0.8)';
    ctx.font = 'bold 13px sans-serif';
    for (const y of [0.14, 0.93]) ctx.fillText('DUNMORROW  185/65 R14', 40, h * y);
    // Bleached by the sun and dusted with sand.
    stains(ctx, w, h, { count: 30, size: 30, color: [196, 172, 128], alpha: 0.28 });
    stains(ctx, w, h, { count: 12, size: 46, color: [120, 112, 100], alpha: 0.25 });
  }),
});

// The section of a tyre, swept round: bead, sidewall, shoulder, tread and back.
const TYRE_GEO = (() => {
  const section = [
    [0.19, -0.075],
    [0.2, -0.092],
    [0.25, -0.102],
    [0.3, -0.098],
    [0.322, -0.08],
    [0.33, -0.05],
    [0.33, 0.05],
    [0.322, 0.08],
    [0.3, 0.098],
    [0.25, 0.102],
    [0.2, 0.092],
    [0.19, 0.075],
    [0.215, 0.07], // and the inside, seen through the middle
    [0.3, 0.06],
    [0.3, -0.06],
    [0.215, -0.07],
    [0.19, -0.075],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(section, 30).translate(0, 0.102, 0);
})();

export function makeTyre() {
  const obj = new THREE.Group();
  const tyre = new THREE.Mesh(TYRE_GEO, RUBBER);
  // Flat on its side, one edge worked down into the sand.
  tyre.rotation.set(rand(0.05, 0.12), rand(0, 6.28), 0);
  tyre.position.y = -0.03;
  obj.add(tyre);
  return finish(obj, { sinkDepth: 0.22, footprint: 0.36 });
}

// ---------------------------------------------------------------- television

const VENEER = new THREE.MeshStandardMaterial({ ...madeOf('wood'), map: woodTexture(128, 256), color: '#8a6a4c', roughness: 0.7 });
const BLACK_PLASTIC = new THREE.MeshStandardMaterial({ ...madeOf('plastic'), color: '#1c1c1d', roughness: 0.55 });
const CHROME = new THREE.MeshStandardMaterial({ ...madeOf('steel'), color: '#a9adb0', roughness: 0.35, metalness: 0.9 });

// The front of the set: every one is smashed differently.
function tvFace() {
  return new THREE.MeshStandardMaterial({
    ...madeOf('glass'),
    roughness: 0.3,
    map: canvasTexture(320, 256, (ctx, w, h) => {
      ctx.fillStyle = '#2a2623';
      ctx.fillRect(0, 0, w, h);
      // The tube: dark grey-green glass with the sky in it.
      const sx = 16;
      const sy = 16;
      const sw = 216;
      const sh = h - 32;
      const glass = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
      glass.addColorStop(0, '#59665f');
      glass.addColorStop(0.45, '#2f3833');
      glass.addColorStop(1, '#1b211e');
      ctx.fillStyle = glass;
      ctx.beginPath();
      ctx.roundRect(sx, sy, sw, sh, 26);
      ctx.fill();
      // Where the brick went in: a black hole with shards round it and cracks
      // running out to the edge of the glass.
      const cx = sx + sw * rand(0.3, 0.7);
      const cy = sy + sh * rand(0.35, 0.65);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(sx, sy, sw, sh, 26);
      ctx.clip();
      ctx.strokeStyle = 'rgba(214, 226, 220, 0.75)';
      for (let i = 0; i < 13; i++) {
        const a = (i / 13) * Math.PI * 2 + rand(-0.15, 0.15);
        ctx.lineWidth = rand(0.6, 1.8);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        let r = 0;
        let bend = a;
        while (r < 260) {
          r += rand(20, 46);
          bend += rand(-0.22, 0.22);
          ctx.lineTo(cx + Math.cos(bend) * r, cy + Math.sin(bend) * r);
        }
        ctx.stroke();
      }
      ctx.lineWidth = 0.8;
      for (const r of [44, 70]) {
        ctx.beginPath();
        for (let i = 0; i <= 13; i++) {
          const a = (i / 13) * Math.PI * 2;
          const rr = r * rand(0.85, 1.15);
          ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
        }
        ctx.stroke();
      }
      ctx.fillStyle = '#050505';
      ctx.beginPath();
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2;
        const rr = (i % 2 ? 16 : 34) * rand(0.8, 1.25);
        ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      ctx.fill();
      ctx.restore();
      // Beside it: the speaker slots, a brand, and the plate the knobs sit on.
      const px = sx + sw + 14;
      ctx.fillStyle = '#b7b2a6';
      ctx.fillRect(px, 20, w - px - 14, 108);
      ctx.fillStyle = '#16161a';
      for (let y = 146; y < h - 40; y += 7) ctx.fillRect(px, y, w - px - 14, 3);
      ctx.fillStyle = '#c9c4b6';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('VISTA', px + (w - px - 14) / 2, h - 18);
      stains(ctx, w, h, { count: 12, size: 40, color: [196, 172, 128], alpha: 0.3 });
    }),
  });
}

// A cabinet that narrows toward the back, the way a tube set does.
const TV = { w: 0.64, h: 0.5, d: 0.44 };
const TV_CABINET = (() => {
  const geo = new THREE.BoxGeometry(TV.w, TV.h, TV.d);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getZ(i) < 0) pos.setXY(i, pos.getX(i) * 0.7, pos.getY(i) * 0.74 - 0.02);
  }
  geo.computeVertexNormals();
  return geo.translate(0, TV.h / 2 + 0.03, 0);
})();
const TV_TRIM = mergeGeometries([
  // Feet, two knobs, and what is left of the aerial.
  ...[-1, 1].flatMap((x) => [-1, 1].map((z) => new THREE.CylinderGeometry(0.02, 0.016, 0.03, 8).translate(x * 0.25, 0.015, z * 0.14))),
  ...[0.4, 0.29].map((y) => new THREE.CylinderGeometry(0.028, 0.03, 0.03, 12).rotateX(Math.PI / 2).translate(0.245, y + 0.03, TV.d / 2 + 0.015)),
  new THREE.CylinderGeometry(0.04, 0.05, 0.02, 10).translate(-0.05, TV.h + 0.04, -0.06),
]);
const TV_AERIAL = mergeGeometries([
  bar([-0.05, TV.h + 0.04, -0.06], [-0.34, TV.h + 0.44, -0.1], 0.004, 5),
  // The other arm is bent over.
  bar([-0.05, TV.h + 0.04, -0.06], [0.1, TV.h + 0.24, -0.04], 0.004, 5),
  bar([0.1, TV.h + 0.24, -0.04], [0.33, TV.h + 0.16, 0.02], 0.004, 5),
]);

export function makeTelevision() {
  const obj = new THREE.Group();
  const set = new THREE.Group();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(TV.w - 0.04, TV.h - 0.04), tvFace());
  face.position.set(0, TV.h / 2 + 0.03, TV.d / 2 + 0.002);
  set.add(new THREE.Mesh(TV_CABINET, VENEER), face, new THREE.Mesh(TV_TRIM, BLACK_PLASTIC), new THREE.Mesh(TV_AERIAL, CHROME));
  // Dropped, not placed: tipped back, one corner dug in.
  set.rotation.set(-rand(0.1, 0.18), 0, rand(0.05, 0.11));
  set.position.y = -0.035;
  obj.add(set);
  return finish(obj, { sinkDepth: 0.6, footprint: 0.42 });
}

// ---------------------------------------------------------------- mattress

const MATTRESS = { l: 1.85, h: 0.88, d: 0.2 };

function ticking() {
  return canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d6cfbb';
    ctx.fillRect(0, 0, w, h);
    // Striped ticking.
    for (let x = 10; x < w; x += 30) {
      ctx.fillStyle = 'rgba(74, 92, 124, 0.75)';
      ctx.fillRect(x, 0, 5, h);
      ctx.fillRect(x + 8, 0, 1.5, h);
    }
    // Rows of buttons, each pulling the cover into a dimple.
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 8; col++) {
        const x = ((col + (row % 2 ? 1 : 0.5)) / 8) * w;
        const y = ((row + 0.5) / 4) * h;
        const dimple = ctx.createRadialGradient(x, y, 0, x, y, 26);
        dimple.addColorStop(0, 'rgba(50, 40, 28, 0.4)');
        dimple.addColorStop(1, 'rgba(50, 40, 28, 0)');
        ctx.fillStyle = dimple;
        ctx.fillRect(x - 26, y - 26, 52, 52);
        ctx.fillStyle = '#8f8876';
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // What happened to it: tide-marked water stains, rust from the springs, dirt.
    for (let i = 0; i < (PAINT_WEAR ? 6 : 0); i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = rand(28, 70);
      const mark = ctx.createRadialGradient(x, y, r * 0.55, x, y, r);
      mark.addColorStop(0, 'rgba(150, 118, 62, 0.22)');
      mark.addColorStop(0.86, 'rgba(120, 88, 40, 0.5)');
      mark.addColorStop(1, 'rgba(120, 88, 40, 0)');
      ctx.fillStyle = mark;
      ctx.beginPath();
      ctx.ellipse(x, y, r * rand(1, 1.6), r, rand(0, 3), 0, Math.PI * 2);
      ctx.fill();
    }
    stains(ctx, w, h, { count: 14, size: 34, color: [112, 70, 36], alpha: 0.4 });
    stains(ctx, w, h, { count: 10, size: 60, color: [70, 62, 50], alpha: 0.25 });
    // Filthy along the edge that sits in the sand.
    const foot = ctx.createLinearGradient(0, h * 0.6, 0, h);
    foot.addColorStop(0, 'rgba(110, 88, 56, 0)');
    foot.addColorStop(1, 'rgba(110, 88, 56, 0.75)');
    ctx.fillStyle = foot;
    if (PAINT_WEAR) ctx.fillRect(0, 0, w, h);
  });
}

// A slab that has lost its shape: pillowed between the buttons, soft at the
// edges, bowed along its length and slumping at one end.
function mattressGeometry() {
  const { l, h, d } = MATTRESS;
  const geo = new THREE.BoxGeometry(l, h, d, 16, 8, 2);
  const pos = geo.attributes.position;
  const bow = rand(0.05, 0.1) * (Math.random() < 0.5 ? -1 : 1);
  const slumpEnd = Math.random() < 0.5 ? -1 : 1;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const u = x / (l / 2);
    const v = y / (h / 2);
    const face = Math.abs(z) > d / 2 - 0.001;
    // Rounded off toward the edges, and dimpled where the buttons are.
    const edge = Math.max(Math.abs(u) ** 6, Math.abs(v) ** 6);
    if (face) {
      const buttons = Math.cos(u * Math.PI * 4) * Math.cos(v * Math.PI * 2);
      z *= 1 - 0.3 * edge + 0.1 * buttons * (1 - edge);
    } else {
      x *= 1 - 0.012 * (1 - Math.abs(v));
      y *= 1 + 0.02 * (1 - Math.abs(u) ** 2);
    }
    // Bowed, and one top corner folding forward under its own weight.
    z += bow * (1 - u * u);
    const slump = Math.max(0, u * slumpEnd) ** 2 * Math.max(0, v * 0.5 + 0.5) ** 2;
    z += 0.16 * slump;
    y -= 0.07 * slump;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo.translate(0, h / 2, 0);
}

const PIPING = new THREE.MeshStandardMaterial({ ...madeOf('fabric'), color: '#a9a391', roughness: 0.95 });

export function makeMattress() {
  const obj = new THREE.Group();
  const cover = new THREE.MeshStandardMaterial({ ...madeOf('fabric'), map: ticking(), roughness: 0.95 });
  const slab = new THREE.Mesh(mattressGeometry(), [PIPING, PIPING, PIPING, PIPING, cover, cover]);
  // Stood on its long edge and let fall back against whatever is behind it.
  slab.rotation.set(-rand(0.36, 0.42), 0, rand(-0.04, 0.04));
  slab.position.y = -0.02;
  obj.add(slab);
  return finish(obj, { sinkDepth: 0.8, footprint: 0.9, hoverScale: 1.02 });
}

// ---------------------------------------------------------------- shopping trolley

const TROLLEY_STEEL = weatheredMaterial({ w: 128, h: 128, base: [168, 172, 176], rough: 0.4, metal: 0.85, density: 3.2, size: 0.8, streaks: 0.2, haze: 0.15 }, madeOf('steel'));
const TROLLEY_RED = new THREE.MeshStandardMaterial({ ...madeOf('plastic'), color: '#a8261c', roughness: 0.6 });
const WHEEL = new THREE.MeshStandardMaterial({ ...madeOf('rubber'), color: '#2a2a2c', roughness: 0.85 });
// Built standing on its wheels: x runs from the handle (-) to the nose (+).
const TROLLEY = (() => {
  // Corners of the basket: [rear | front] x [bottom | top] x [right | left].
  const c = (x, y, z) => [x, y, z];
  const rb = [c(-0.4, 0.5, -0.25), c(-0.4, 0.5, 0.25)];
  const rt = [c(-0.45, 0.96, -0.26), c(-0.45, 0.96, 0.26)];
  const fb = [c(0.42, 0.53, -0.19), c(0.42, 0.53, 0.19)];
  const ft = [c(0.48, 0.9, -0.2), c(0.48, 0.9, 0.2)];
  const R = 0.011;
  const frame = [
    // Rims of the basket, top and bottom, and its corners.
    bar(rt[0], rt[1], R),
    bar(ft[0], ft[1], R),
    bar(rt[0], ft[0], R),
    bar(rt[1], ft[1], R),
    bar(rb[0], rb[1], R * 0.8),
    bar(fb[0], fb[1], R * 0.8),
    bar(rb[0], fb[0], R * 0.8),
    bar(rb[1], fb[1], R * 0.8),
    ...[0, 1].flatMap((s) => [bar(rb[s], rt[s], R * 0.8), bar(fb[s], ft[s], R * 0.8)]),
    // The chassis underneath, the legs up to the basket, the posts up to the handle.
    ...[-1, 1].flatMap((s) => [
      bar([-0.4, 0.13, s * 0.24], [0.42, 0.13, s * 0.17], 0.014),
      bar([-0.4, 0.13, s * 0.24], [-0.5, 1.02, s * 0.25], 0.014),
      bar([0.28, 0.13, s * 0.18], [0.3, 0.52, s * 0.2], 0.012),
      bar([-0.2, 0.13, s * 0.225], [-0.38, 0.5, s * 0.25], 0.012),
    ]),
    bar([0.42, 0.13, -0.17], [0.42, 0.13, 0.17], 0.014),
    bar([-0.4, 0.13, -0.24], [-0.4, 0.13, 0.24], 0.012),
    // Castor forks. One wheel went missing long ago.
    ...[[-0.4, -0.24], [-0.4, 0.24], [0.42, -0.17], [0.42, 0.17]].map(([x, z]) => bar([x, 0.13, z], [x - 0.03, 0.055, z], 0.009, 5)),
  ];
  const wire = [
    ...grille(rb[0], fb[0], ft[0], rt[0], 20, 2), // right side
    ...grille(rb[1], fb[1], ft[1], rt[1], 20, 2), // left side
    ...grille(fb[0], fb[1], ft[1], ft[0], 9, 2), // nose
    ...grille(rb[0], rb[1], rt[1], rt[0], 11, 2), // back
    ...grille(rb[0], fb[0], fb[1], rb[1], 20, 1), // floor
  ];
  const wheels = [[-0.43, -0.24], [-0.43, 0.24], [0.39, 0.17]].map(([x, z]) =>
    new THREE.CylinderGeometry(0.05, 0.05, 0.028, 12).rotateX(Math.PI / 2).translate(x, 0.05, z),
  );
  const red = [
    // The handle's plastic sleeve, and the flap of the child seat.
    bar([-0.5, 1.02, -0.2], [-0.5, 1.02, 0.2], 0.019, 8),
    new THREE.BoxGeometry(0.012, 0.2, 0.36).rotateZ(0.2).translate(-0.37, 0.8, 0),
  ];
  return {
    frame: mergeGeometries([...frame, ...wire, bar([-0.5, 1.02, -0.25], [-0.5, 1.02, 0.25], 0.012)]),
    wheels: mergeGeometries(wheels),
    red: mergeGeometries(red),
  };
})();

export function makeTrolley() {
  const obj = new THREE.Group();
  const cart = new THREE.Group();
  cart.add(new THREE.Mesh(TROLLEY.frame, TROLLEY_STEEL), new THREE.Mesh(TROLLEY.wheels, WHEEL), new THREE.Mesh(TROLLEY.red, TROLLEY_RED));
  // Over on its side, wheels in the air, the low side settled into the sand.
  cart.rotation.set(Math.PI / 2 + rand(-0.06, 0.1), 0, rand(-0.08, 0.08));
  cart.position.set(0, 0.215, -0.5);
  obj.add(cart);
  return finish(obj, { sinkDepth: 0.5, footprint: 0.62, hoverScale: 1.02 });
}
