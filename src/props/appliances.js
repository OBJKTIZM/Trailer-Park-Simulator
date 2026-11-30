import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { woodTexture } from '../textures.js';
import { canvasTexture, rand, regroup, shadows } from '../util.js';
import { cardboard, wear } from './packages.js';
import { madeOf } from './wear.js';

// Big appliances, boxed and strapped to a pallet. They arrive by air.

const BOARD = '#b98c58';
const INK = 'rgba(40, 28, 16, 0.8)';
const PALLET_H = 0.13;
const PALLET_MAT = new THREE.MeshStandardMaterial({ ...madeOf('wood'), map: woodTexture(64, 256), roughness: 0.95 });
const STRAP_MATS = {
  blue: new THREE.MeshStandardMaterial({ ...madeOf('bag'), color: '#1d3d6b', roughness: 0.45 }),
  black: new THREE.MeshStandardMaterial({ ...madeOf('bag'), color: '#17181a', roughness: 0.45 }),
};

function palletGeometry(w, d) {
  const parts = [];
  // Top deck boards, then the three stringers they sit on, then the bottom boards.
  const boards = Math.round(d / 0.16);
  for (let i = 0; i < boards; i++) {
    const z = -d / 2 + 0.06 + (i * (d - 0.12)) / (boards - 1);
    parts.push(new THREE.BoxGeometry(w, 0.02, 0.11).translate(0, PALLET_H - 0.01, z));
  }
  for (const x of [-w / 2 + 0.04, 0, w / 2 - 0.04]) {
    parts.push(new THREE.BoxGeometry(0.08, 0.09, d).translate(x, 0.065, 0));
  }
  for (const z of [-d / 2 + 0.06, 0, d / 2 - 0.06]) {
    parts.push(new THREE.BoxGeometry(w, 0.02, 0.11).translate(0, 0.01, z));
  }
  return mergeGeometries(parts);
}

// Marks common to the sides of any big carton: arrows, warnings, a shipping label.
function handling(ctx, w, h, lines) {
  const top = h * 0.16;
  ctx.lineWidth = 9;
  for (const x of [w / 2 - 36, w / 2 + 36]) {
    ctx.beginPath();
    ctx.moveTo(x, top + 110);
    ctx.lineTo(x, top + 30);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 24, top + 36);
    ctx.lineTo(x, top);
    ctx.lineTo(x + 24, top + 36);
    ctx.fill();
  }
  ctx.fillRect(w / 2 - 68, top + 120, 136, 9);
  ctx.textAlign = 'center';
  ctx.font = 'bold 19px sans-serif';
  lines.forEach((text, i) => ctx.fillText(text, w / 2, top + 164 + i * 30));
  ctx.fillStyle = '#f4f2ea';
  ctx.fillRect(58, h - 124, 140, 84);
  ctx.fillStyle = '#242424';
  ctx.fillRect(66, h - 116, 60, 6);
  ctx.fillRect(66, h - 104, 84, 4);
  ctx.fillRect(66, h - 95, 70, 4);
  for (let x = 66; x < 190; x += rand(2, 6)) ctx.fillRect(x, h - 80, rand(1, 3.5), 32);
}

const face = (w, h, draw) =>
  new THREE.MeshStandardMaterial({
    ...madeOf('card'),
    roughness: 0.93,
    map: canvasTexture(w, h, (ctx) => {
      cardboard(ctx, w, h, BOARD);
      ctx.strokeStyle = INK;
      ctx.fillStyle = INK;
      draw(ctx, w, h);
      ctx.textAlign = 'left';
      wear(ctx, w, h);
    }),
  });

// Build a factory for one kind of crated appliance.
function crate({ pallet, box, canvas, front, sideLines, strap, strapHeights }) {
  const palletGeo = palletGeometry(pallet.w, pallet.d);
  const boxGeo = regroup(new RoundedBoxGeometry(box.w, box.h, box.d, 3, 0.022), [0, 0, 1, 1, 2, 2]).translate(0, PALLET_H + box.h / 2, 0);
  const frontMat = face(canvas[0], canvas[1], front);
  const sideMat = face(canvas[0], canvas[1], (ctx, w, h) => handling(ctx, w, h, sideLines));
  const topMat = face(256, 256, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(214, 190, 138, 0.9)';
    ctx.fillRect(0, h / 2 - 20, w, 40);
  });
  const boxMats = [sideMat, topMat, frontMat]; // sides, top and bottom, front and back
  // Plastic strapping round the box and down through the pallet.
  const strapGeo = mergeGeometries([
    ...strapHeights.map((y) => new THREE.BoxGeometry(box.w + 0.012, 0.03, box.d + 0.012).translate(0, PALLET_H + y, 0)),
    // The upright ones go right over the lid, standing a few millimetres proud of it.
    ...[-box.w * 0.26, box.w * 0.26].map((x) =>
      new THREE.BoxGeometry(0.03, box.h + PALLET_H * 0.6 + 0.008, box.d + 0.014).translate(x, PALLET_H * 0.7 + box.h / 2 + 0.004, 0),
    ),
  ]);
  const height = PALLET_H + box.h;

  return () => {
    const obj = new THREE.Group();
    obj.add(new THREE.Mesh(palletGeo, PALLET_MAT), new THREE.Mesh(boxGeo, boxMats), new THREE.Mesh(strapGeo, STRAP_MATS[strap]));
    shadows(obj);
    return { obj, groundY: 0, lie: 'flat', hoverScale: 1.02, sinkDepth: height, footprint: Math.max(pallet.w, pallet.d) * 0.6 };
  };
}

export const makeFridge = crate({
  pallet: { w: 1.0, d: 0.92 },
  box: { w: 0.78, h: 1.74, d: 0.74 },
  canvas: [256, 512],
  strap: 'blue',
  strapHeights: [0.45, 1.3],
  sideLines: ['THIS SIDE UP', 'DO NOT LAY FLAT', 'HEAVY · TEAM LIFT · 78 kg'],
  front(ctx, w) {
    // Line drawing of what's inside.
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(74, 96, 108, 220, 10);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(74, 176);
    ctx.lineTo(182, 176);
    ctx.stroke();
    ctx.fillRect(160, 124, 6, 34);
    ctx.fillRect(160, 196, 6, 60);
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('POLAR', w / 2, 64);
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('REFRIGERATOR', w / 2, 368);
    ctx.font = '15px sans-serif';
    ctx.fillText('FROST-FREE  ·  420 L', w / 2, 392);
  },
});

export const makeWasher = crate({
  pallet: { w: 0.86, d: 0.82 },
  box: { w: 0.68, h: 0.94, d: 0.66 },
  canvas: [256, 352],
  strap: 'black',
  strapHeights: [0.28, 0.7],
  sideLines: ['THIS SIDE UP', 'REMOVE TRANSIT BOLTS', 'HEAVY · 64 kg'],
  front(ctx, w) {
    // Cabinet, control strip, and the round door.
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(66, 70, 124, 150, 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(66, 100);
    ctx.lineTo(190, 100);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(170, 85, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(78, 81, 46, 8);
    ctx.beginPath();
    ctx.arc(128, 160, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(128, 160, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('BROOK', w / 2, 50);
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText('WASHING MACHINE', w / 2, 262);
    ctx.font = '14px sans-serif';
    ctx.fillText('8 kg  ·  1400 rpm', w / 2, 284);
  },
});
