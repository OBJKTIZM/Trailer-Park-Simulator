import * as THREE from 'three';

export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];

// Roughly normal, standard deviation ~1.
export const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2;

export const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const easeIn = (e) => e * e;
export const easeOut = (e) => 1 - (1 - e) * (1 - e);

// Paint a texture. `draw(ctx, w, h)` works in a w x h space; the canvas behind it
// has `detail` times as many pixels each way, so lettering stays sharp up close.
export function canvasTexture(w, h, draw, detail = 2) {
  const canvas = document.createElement('canvas');
  canvas.width = w * detail;
  canvas.height = h * detail;
  const ctx = canvas.getContext('2d');
  ctx.scale(detail, detail);
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// A box is drawn once per face group. `slots[i]` says which material the i-th
// group should use; groups sharing a slot are merged, so a box whose sides all
// use one material costs one draw for them instead of four.
export function regroup(geo, slots) {
  if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
  const old = geo.index.array;
  const runs = [];
  geo.groups.forEach((g, i) => (runs[slots[i]] ??= []).push(old.slice(g.start, g.start + g.count)));
  const index = [];
  geo.clearGroups();
  runs.forEach((parts, slot) => {
    const start = index.length;
    for (const part of parts) index.push(...part);
    geo.addGroup(start, index.length - start, slot);
  });
  geo.setIndex(index);
  return geo;
}

export function randomQuat(q = new THREE.Quaternion()) {
  return q.set(gauss(), gauss(), gauss(), gauss()).normalize();
}

export function shadows(root) {
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return root;
}

export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;
