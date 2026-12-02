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

// Something with several materials is drawn once for each of them in the shadow pass.
// Shadows are drawn with a plain stand-in material anyway (none of the things' own
// shader changes reach them), so a copy that only the lights' shadow cameras see, sharing
// the shape but with one material, casts the same shadow in one draw. The copy rides
// along as a child, so it moves, hides and goes with its thing. See the performance
// report, item 2.
export const SHADOW_ONLY = 1; // the layer only the shadow cameras see
const shadowShapes = new WeakMap(); // a shape -> its one-material copy, made once
const shadowMaterials = {};
function shadowShape(geometry) {
  let copy = shadowShapes.get(geometry);
  if (!copy) {
    copy = new THREE.BufferGeometry();
    copy.setAttribute('position', geometry.attributes.position);
    if (geometry.index) copy.setIndex(geometry.index);
    copy.boundingSphere = geometry.boundingSphere;
    copy.boundingBox = geometry.boundingBox;
    geometry.addEventListener('dispose', () => copy.dispose());
    shadowShapes.set(geometry, copy);
  }
  return copy;
}
export function oneShadowDraw(root) {
  root.traverse((o) => {
    if (!o.isMesh || !o.castShadow || !Array.isArray(o.material) || o.userData.shadowCopy) return;
    const materials = o.material;
    const { geometry } = o;
    // Cut-outs and see-through parts keep their own shadows, and so does a shape whose
    // parts do not cover all of it.
    if (materials.some((m) => m.alphaTest > 0 || m.alphaMap || m.transparent || m.displacementMap)) return;
    const covered = geometry.groups.reduce((n, g) => n + g.count, 0);
    const whole = geometry.index ? geometry.index.count : geometry.attributes.position.count;
    if (covered !== whole) return;
    const sides = new Set(materials.map((m) => (m.shadowSide ?? null) === null ? m.side : m.shadowSide));
    const side = sides.size === 1 ? [...sides][0] : THREE.DoubleSide;
    const material = (shadowMaterials[side] ??= new THREE.MeshBasicMaterial({ side, colorWrite: false }));
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const copy = new THREE.Mesh(shadowShape(geometry), material);
    copy.castShadow = true;
    copy.frustumCulled = o.frustumCulled;
    copy.layers.set(SHADOW_ONLY);
    copy.userData.shadowCopy = true;
    copy.name = 'shadow';
    o.add(copy);
    o.castShadow = false;
    o.userData.shadowCopy = copy;
  });
  return root;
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
