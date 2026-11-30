import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { madeOf, stains, weatheredMaterial } from './wear.js';
import { canvasTexture, pick, rand, regroup, TAU } from '../util.js';
import { crumple, grimy, group } from './common.js';

// The second batch of rubbish. Same contract as props/trash.js.

// ---------------------------------------------------------------- glass bottle

const GLASS_PROFILE = [
  [0, 0], [0.03, 0], [0.032, 0.008], [0.032, 0.12], [0.026, 0.15], [0.013, 0.185],
  [0.012, 0.235], [0.015, 0.238], [0.015, 0.246], [0, 0.246],
].map(([x, y]) => new THREE.Vector2(x, y - 0.123));
const GLASS_GEO = new THREE.LatheGeometry(GLASS_PROFILE, 18);
const GLASS_LABEL_GEO = new THREE.CylinderGeometry(0.0328, 0.0328, 0.06, 18, 1, true).translate(0, -0.05, 0);
const GLASS_MATS = ['#4a2c12', '#1f4a2a', '#2c3a22'].map(
  (c) => new THREE.MeshStandardMaterial({ ...madeOf('glass'), color: c, roughness: 0.12, metalness: 0.1 }),
);
const GLASS_LABELS = ['#e8dcc0', '#b8322a', '#d9a62e'].map((color) => {
  const map = canvasTexture(128, 48, (ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(20, 16, 10, 0.75)';
    ctx.beginPath();
    ctx.ellipse(w * 0.25, h / 2, 22, 15, 0, 0, TAU);
    ctx.fill();
    ctx.fillRect(w * 0.5, 14, 44, 4);
    ctx.fillRect(w * 0.5, 24, 34, 3);
    // Half peeled and water-stained.
    stains(ctx, w, h, { count: 5, size: 14, color: [80, 60, 40], alpha: 0.5 });
  });
  return new THREE.MeshStandardMaterial({ ...madeOf('paper'), map, roughness: 0.85 });
});

function makeGlassBottle() {
  const obj = group(new THREE.Mesh(GLASS_GEO, pick(GLASS_MATS)));
  if (Math.random() < 0.75) obj.add(new THREE.Mesh(GLASS_LABEL_GEO, pick(GLASS_LABELS)));
  return { obj, groundY: 0.032, lie: 'side' };
}

// ---------------------------------------------------------------- cardboard tube

const TUBE_GEO = new THREE.CylinderGeometry(0.022, 0.022, 0.1, 14, 1, true);
const TUBE_MATS = ['#b39a78', '#a58a66'].map((c) => grimy(c, { ...madeOf('card'), roughness: 1, side: THREE.DoubleSide }));

function makeTube() {
  const obj = new THREE.Mesh(TUBE_GEO, pick(TUBE_MATS));
  if (Math.random() < 0.4) obj.scale.set(1, 1, 0.55); // trodden on
  return { obj: group(obj), groundY: 0.022, lie: 'side' };
}

// ---------------------------------------------------------------- egg shells

const SHELL_GEOS = [0.55, 0.42].map((cut) => {
  // Bottom part of an egg, with a jagged broken edge.
  const geo = new THREE.SphereGeometry(0.024, 14, 8, 0, TAU, Math.PI * cut, Math.PI * (1 - cut));
  const pos = geo.attributes.position;
  const top = Math.cos(Math.PI * cut) * 0.024;
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(pos.getY(i) - top) < 1e-4) {
      const a = Math.atan2(pos.getZ(i), pos.getX(i));
      pos.setY(i, top + 0.006 * Math.sin(a * 5) + 0.003 * Math.sin(a * 11));
    }
  }
  geo.scale(1, 1.25, 1);
  geo.computeVertexNormals();
  return geo;
});
const SHELL_MATS = ['#efe6d6', '#c99a70'].map((c) => grimy(c, { ...madeOf('food'), roughness: 0.6, side: THREE.DoubleSide }));

function makeEggShells() {
  const mat = pick(SHELL_MATS);
  const obj = new THREE.Group();
  const count = 1 + ((Math.random() * 2) | 0);
  for (let i = 0; i < count; i++) {
    const shell = new THREE.Mesh(pick(SHELL_GEOS), mat);
    shell.position.set(i * 0.035, 0, rand(-0.01, 0.01));
    shell.rotation.set(rand(-1, 1), rand(0, TAU), rand(-1, 1));
    obj.add(shell);
  }
  return { obj, groundY: 0.022, lie: 'any' };
}

// ---------------------------------------------------------------- chicken bone

const BONE_GEO = mergeGeometries([
  new THREE.CylinderGeometry(0.006, 0.0075, 0.1, 8),
  new THREE.SphereGeometry(0.011, 8, 6).translate(0.007, 0.052, 0),
  new THREE.SphereGeometry(0.011, 8, 6).translate(-0.007, 0.052, 0),
  new THREE.SphereGeometry(0.014, 8, 6).scale(1.2, 0.8, 1).translate(0, -0.052, 0),
]);
const BONE_MAT = grimy('#e3d8bd', { ...madeOf('food'), roughness: 0.7 });
const MEAT_GEO = crumple(new THREE.SphereGeometry(0.02, 8, 6).scale(1, 1.5, 0.9).translate(0, -0.035, 0), 0.3);
const MEAT_MAT = grimy('#8a4a2a', { ...madeOf('food'), roughness: 0.6 });

function makeBone() {
  const obj = group(new THREE.Mesh(BONE_GEO, BONE_MAT));
  if (Math.random() < 0.5) obj.add(new THREE.Mesh(MEAT_GEO, MEAT_MAT)); // not quite finished
  return { obj, groundY: 0.014, lie: 'side' };
}

// ---------------------------------------------------------------- melon rind

// A half-moon slice lying flat: rind round the curve, bitten flesh on the faces.
const MELON_GEO = new THREE.CylinderGeometry(0.085, 0.085, 0.028, 18, 1, false, 0, Math.PI);
const MELON_CUT_GEO = new THREE.PlaneGeometry(0.17, 0.028).rotateY(-Math.PI / 2);
const MELON_RIND = new THREE.MeshStandardMaterial({
  ...madeOf('food'),
  roughness: 0.5,
  map: canvasTexture(128, 16, (ctx, w, h) => {
    ctx.fillStyle = '#2f6b2c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#16401a';
    for (let x = 0; x < w; x += 16) ctx.fillRect(x + rand(-2, 2), 0, rand(4, 8), h);
  }),
});
const MELON_FLESH = new THREE.MeshStandardMaterial({
  ...madeOf('food'),
  roughness: 0.55,
  side: THREE.DoubleSide,
  map: canvasTexture(128, 128, (ctx, w, h) => {
    // The caps of a cylinder map the disc onto the whole canvas.
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, '#d9c9a0'); // eaten down to the pale part
    g.addColorStop(0.55, '#d9c9a0');
    g.addColorStop(0.72, '#d9574a');
    g.addColorStop(0.86, '#e8e2c0');
    g.addColorStop(0.93, '#2f6b2c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1c1410';
    for (let i = 0; i < 16; i++) {
      const a = rand(0, TAU);
      const r = rand(0.36, 0.42) * w;
      ctx.beginPath();
      ctx.ellipse(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 2.2, 1.2, a, 0, TAU);
      ctx.fill();
    }
    stains(ctx, w, h, { count: 6, size: 16, color: [90, 60, 30], alpha: 0.4 });
  }),
});

function makeMelonRind() {
  const cut = new THREE.Mesh(MELON_CUT_GEO, MELON_FLESH);
  const obj = group(new THREE.Mesh(MELON_GEO, [MELON_RIND, MELON_FLESH, MELON_FLESH]), cut);
  return { obj, groundY: 0.014, lie: 'flat' };
}

// ---------------------------------------------------------------- sardine tin

const SARDINE_GEO = regroup(new THREE.BoxGeometry(0.105, 0.022, 0.06), [0, 0, 1, 0, 0, 0]); // metal, top
// Lid rolled back on its key.
const SARDINE_LID_GEO = new THREE.CylinderGeometry(0.009, 0.009, 0.058, 10).rotateX(Math.PI / 2).translate(0.04, 0.018, 0);
const SARDINE_METAL = weatheredMaterial({ w: 128, h: 128, base: [176, 178, 176], rough: 0.38, metal: 0.85, density: 2.4, size: 1.4, scratches: 10 }, madeOf('tinplate'));
const SARDINE_TOPS = ['#1f4f8a', '#b8322a', '#d9a62e'].map((color) => {
  const map = canvasTexture(128, 72, (ctx, w, h) => {
    ctx.fillStyle = '#2a211a'; // oily inside
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w * 0.34, h); // what is left of the printed lid
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('FISH', 6, h / 2 + 4);
    // A couple of leftovers.
    ctx.fillStyle = '#8f8e86';
    for (const y of [22, 44]) {
      ctx.beginPath();
      ctx.ellipse(w * 0.66, y, 30, 6, 0.05, 0, TAU);
      ctx.fill();
    }
    stains(ctx, w, h, { count: 6, size: 14, color: [110, 70, 30], alpha: 0.6 });
  });
  return new THREE.MeshStandardMaterial({ ...madeOf('tinplate'), map, roughness: 0.4, metalness: 0.4 });
});

function makeSardineTin() {
  const m = SARDINE_METAL;
  const obj = group(
    new THREE.Mesh(SARDINE_GEO, [m, pick(SARDINE_TOPS)]),
    new THREE.Mesh(SARDINE_LID_GEO, m),
  );
  return { obj, groundY: 0.011, lie: 'flat' };
}

// ---------------------------------------------------------------- light bulb

const BULB_PROFILE = [
  [0, 0.062], [0.016, 0.058], [0.028, 0.044], [0.031, 0.026], [0.026, 0.008], [0.016, -0.01], [0.013, -0.022],
].map(([x, y]) => new THREE.Vector2(x, y));
const BULB_GEO = new THREE.LatheGeometry(BULB_PROFILE, 16);
const BULB_BASE_GEO = mergeGeometries([
  new THREE.CylinderGeometry(0.013, 0.012, 0.022, 12).translate(0, -0.033, 0),
  new THREE.CylinderGeometry(0.006, 0.004, 0.006, 8).translate(0, -0.047, 0),
]);
const BULB_GLASS = [
  new THREE.MeshStandardMaterial({ ...madeOf('glass'), color: '#e9e6da', roughness: 0.25 }),
  new THREE.MeshStandardMaterial({ ...madeOf('glass'), color: '#5a554c', roughness: 0.3 }), // blown: smoked inside
];
const BULB_BASE_MAT = weatheredMaterial({ w: 64, h: 64, base: [170, 160, 130], rough: 0.4, metal: 0.8, density: 2, size: 1.5, scratches: 4 }, madeOf('steel'));

function makeLightBulb() {
  const obj = group(new THREE.Mesh(BULB_GEO, pick(BULB_GLASS)), new THREE.Mesh(BULB_BASE_GEO, BULB_BASE_MAT));
  return { obj, groundY: 0.03, lie: 'side' };
}

// ---------------------------------------------------------------- scratched disc

const DISC_GEO = new THREE.RingGeometry(0.0075, 0.06, 28).rotateX(-Math.PI / 2);
const DISC_MATS = [0, 1].map(() => {
  const map = canvasTexture(128, 128, (ctx, w, h) => {
    // Rainbow sheen sweeping round the disc.
    const g = ctx.createConicGradient(rand(0, TAU), w / 2, h / 2);
    ['#c9ccd2', '#b8d8e8', '#d9c6e8', '#e8d9b8', '#c2e0c9', '#c9ccd2'].forEach((c, i) => g.addColorStop(i / 5, c));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    for (let i = 0; i < 26; i++) {
      ctx.lineWidth = rand(0.4, 1.4);
      ctx.beginPath();
      ctx.moveTo(rand(0, w), rand(0, h));
      ctx.lineTo(rand(0, w), rand(0, h));
      ctx.stroke();
    }
    stains(ctx, w, h, { count: 5, size: 18, color: [90, 70, 50], alpha: 0.4 });
  });
  return new THREE.MeshStandardMaterial({ ...madeOf('plastic'), map, metalness: 0.9, roughness: 0.22, side: THREE.DoubleSide });
});

function makeDisc() {
  return { obj: new THREE.Mesh(DISC_GEO, pick(DISC_MATS)), groundY: 0.003, lie: 'flat' };
}

// ---------------------------------------------------------------- drinks cup with straw

const SODA_GEO = regroup(new THREE.CylinderGeometry(0.043, 0.03, 0.14, 18), [0, 1, 1]); // side, both ends
const SODA_LID_GEO = new THREE.CylinderGeometry(0.04, 0.046, 0.012, 18).translate(0, 0.076, 0);
const SODA_STRAW_GEO = new THREE.CylinderGeometry(0.0035, 0.0035, 0.11, 6).rotateZ(0.18).translate(0.012, 0.125, 0);
const SODA_LID_MAT = grimy('#e9e9e4', { ...madeOf('plastic'), roughness: 0.35 });
const SODA_STRAWS = ['#c8372d', '#2f6fb5', '#e9e9e4'].map((c) => new THREE.MeshStandardMaterial({ ...madeOf('plastic'), color: c, roughness: 0.5 }));
const SODA_SIDES = [['#c8372d', '#f2efe6'], ['#2f6fb5', '#f2efe6'], ['#e0b62e', '#b8322a']].map(([a, b]) => {
  const map = canvasTexture(128, 64, (ctx, w, h) => {
    ctx.fillStyle = b;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = a;
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 8, h);
    stains(ctx, w, h, { count: 5, size: 18, color: [84, 60, 38], alpha: 0.4 });
  });
  return new THREE.MeshStandardMaterial({ ...madeOf('card'), map, roughness: 0.6 });
});

function makeSodaCup() {
  const side = pick(SODA_SIDES);
  const obj = group(
    new THREE.Mesh(SODA_GEO, [side, SODA_LID_MAT]),
    new THREE.Mesh(SODA_LID_GEO, SODA_LID_MAT),
    new THREE.Mesh(SODA_STRAW_GEO, pick(SODA_STRAWS)),
  );
  return { obj, groundY: 0.043, lie: 'side' };
}

// ---------------------------------------------------------------- rotten fruit

const FRUIT_GEOS = [0, 1, 2].map(() => crumple(new THREE.SphereGeometry(0.036, 12, 9), 0.16).scale(1, rand(0.7, 0.9), 1));
const FRUIT_STALK_GEO = new THREE.CylinderGeometry(0.003, 0.002, 0.012, 5).translate(0, 0.03, 0);
const FRUIT_STALK_MAT = new THREE.MeshStandardMaterial({ ...madeOf('food'), color: '#3d3a1f', roughness: 0.9 });
const FRUIT_MATS = ['#c0342a', '#d98a26', '#c9b83a'].map((color) => {
  const map = canvasTexture(128, 64, (ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    // Bruises, then the blue-grey fuzz that follows.
    stains(ctx, w, h, { count: 5, size: 20, color: [70, 40, 22], alpha: 0.8 });
    stains(ctx, w, h, { count: 3, size: 14, color: [172, 190, 176], alpha: 0.85 });
    stains(ctx, w, h, { count: 2, size: 8, color: [236, 240, 232], alpha: 0.9 });
  });
  return new THREE.MeshStandardMaterial({ ...madeOf('food'), map, roughness: 0.5 });
});

function makeRottenFruit() {
  const obj = group(new THREE.Mesh(pick(FRUIT_GEOS), pick(FRUIT_MATS)), new THREE.Mesh(FRUIT_STALK_GEO, FRUIT_STALK_MAT));
  return { obj, groundY: 0.028, lie: 'any' };
}

// ---------------------------------------------------------------- mix

// Each kind once, by name, for the asset library (/library.html).
export const MORE_TRASH_KINDS = {
  'glass bottle': makeGlassBottle,
  'cardboard tube': makeTube,
  'egg shells': makeEggShells,
  'chicken bone': makeBone,
  'melon rind': makeMelonRind,
  'sardine tin': makeSardineTin,
  'light bulb': makeLightBulb,
  'scratched disc': makeDisc,
  'drinks cup': makeSodaCup,
  'rotten fruit': makeRottenFruit,
};

export const MORE_TRASH = [
  makeGlassBottle, makeGlassBottle,
  makeTube,
  makeEggShells, makeEggShells,
  makeBone, makeBone,
  makeMelonRind,
  makeSardineTin,
  makeLightBulb,
  makeDisc,
  makeSodaCup, makeSodaCup,
  makeRottenFruit, makeRottenFruit,
];
