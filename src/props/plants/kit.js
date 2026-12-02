import * as THREE from 'three';

// Plants are drawn many at a time, one InstancedMesh for each kind, so a plant is a
// single geometry with its colours in it rather than a group of meshes. It is drawn
// as parts added to a sketch, then made into a geometry with build().
//
// Besides position, normal and colour, each vertex has
//   aBend  0 at the root .. 1 at the tip: how far the wind moves it
//   aPart  what it belongs to, so a part can come and go as the plant ages (see PART)
//   aSide  from the middle of its blade, leaf or head out to this vertex, so a thin part
//          can be kept a pixel wide on screen (see keepThin)

export const PART = { plant: 0, stalk: 1, flower: 2, seed: 3 };

const UP = new THREE.Vector3(0, 1, 0);
const ACROSS = new THREE.Vector3(1, 0, 0);
const ZERO = new THREE.Vector3();

export function sketch() {
  return { position: [], normal: [], color: [], bend: [], part: [], side: [], index: [] };
}

function vertex(s, p, n, c, bend, part, side = ZERO) {
  s.side.push(side.x, side.y, side.z);
  s.position.push(p.x, p.y, p.z);
  s.normal.push(n.x, n.y, n.z);
  s.color.push(c.r, c.g, c.b);
  s.bend.push(bend);
  s.part.push(part);
  return s.position.length / 3 - 1;
}

// A colour from a hex string, or a blend between two along t.
export const colour = (hex) => new THREE.Color(hex);
export const along = (from, to) => {
  const a = colour(from);
  const b = colour(to);
  return (t) => a.clone().lerp(b, t);
};

// A blade, leaf or stem: a strip that rises from (x, y, z), leaning toward `yaw`
// (radians round from +x) by `lean` (radians from upright) at the root and by
// `lean + curl` at the tip. `width(t)` is its half-width at t (0 root .. 1 tip),
// `tint(t)` its colour. Normals are swung toward the sky by `up`, so thin strips
// do not flicker dark and light as they turn. `twist` turns the strip round its own
// length: two strips a quarter turn apart make a stem with body from every side.
export function strip(s, o) {
  const { segments = 4, part = PART.plant, up = 0.6, y = 0, twist = 0 } = o;
  const dir = new THREE.Vector3(Math.cos(o.yaw), 0, Math.sin(o.yaw));
  const flat = new THREE.Vector3(-dir.z, 0, dir.x);
  const p = new THREE.Vector3(o.x, y, o.z);
  const step = o.length / segments;
  const line = []; // where its middle runs, root to tip
  for (let k = 0; k <= segments; k++) {
    line.push(p.clone());
    const t = k / segments;
    const angle = o.lean + o.curl * t;
    const tangent = dir.clone().multiplyScalar(Math.sin(angle)).setY(Math.cos(angle));
    const face = flat.clone().cross(tangent).normalize();
    const side = flat.clone().multiplyScalar(Math.cos(twist)).addScaledVector(face, Math.sin(twist));
    const normal = side.clone().cross(tangent).normalize();
    if (normal.y < 0) normal.negate();
    normal.lerp(UP, up).normalize();
    const w = o.width(t);
    const c = o.tint(t);
    const bend = o.bend ? o.bend(t) : t;
    // At a point the width is nothing, but the way across is still wanted.
    const across = side.clone().multiplyScalar(Math.max(w, 1e-5));
    const a = vertex(s, p.clone().addScaledVector(side, -w), normal, c, bend, part, across.clone().negate());
    vertex(s, p.clone().addScaledVector(side, w), normal, c, bend, part, across);
    if (k > 0) s.index.push(a - 2, a - 1, a, a - 1, a + 1, a);
    p.addScaledVector(tangent, step);
  }
  return line; // the last point is the tip
}

// A flat disc of `count` triangles round (x, y, z), facing `facing`: a flower head,
// or a leaflet. `shape(a)` scales the radius at angle a (0 points along `pointing`).
export function fan(s, o) {
  const n = (o.facing ?? UP).clone().normalize();
  const u = (o.pointing ?? (Math.abs(n.y) > 0.9 ? ACROSS : UP)).clone();
  u.addScaledVector(n, -u.dot(n)).normalize();
  const v = new THREE.Vector3().crossVectors(n, u);
  const { count = 6, part = PART.plant, bend = 1 } = o;
  const centre = new THREE.Vector3(o.x, o.y, o.z);
  const c0 = vertex(s, centre, n, o.middle ?? o.tint, bend, part);
  for (let k = 0; k <= count; k++) {
    const a = (k / count) * Math.PI * 2;
    const r = o.radius * (o.shape ? o.shape(a) : 1);
    const p = centre.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r);
    vertex(s, p, n, o.tint, bend, part, p.clone().sub(centre));
    if (k > 0) s.index.push(c0, c0 + k, c0 + k + 1);
  }
}

// A small ball: a seed head or a clover flower.
export function ball(s, o) {
  const geo = new THREE.IcosahedronGeometry(o.radius, 0);
  const pos = geo.attributes.position;
  const { part = PART.plant, bend = 1 } = o;
  const first = s.position.length / 3;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const n = p.clone().normalize();
    const out = p.clone();
    vertex(s, p.add(new THREE.Vector3(o.x, o.y, o.z)), n, o.tint, bend, part, out);
    s.index.push(first + i);
  }
  geo.dispose();
}

// Plants are thin strips seen from both sides. Lit the usual way, the back of every
// leaf faces the ground and goes dark; this has both sides lit as the side facing
// the sky is. Call it from a material's onBeforeCompile.
export function litFromAbove(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <normal_fragment_begin>',
    `#include <normal_fragment_begin>
if (dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) < 0.0) normal = -normal;`,
  );
}

// Grass blades are far thinner than a pixel once they are a few metres off. Drawn as
// they are, they break up into dots that come and go as they sway. So nothing is drawn
// thinner than about a pixel: what would be is widened to a pixel. Up close nothing
// changes. (Making the widened part see-through as well made no difference.)
//
// It also marks the grass's pixels, so the shading in crevices leaves them alone: that
// is worked out from depth at half resolution, and on blades this thin it speckles as
// they move (see post.js). The mark is the picture's alpha, which nothing else uses:
// 0 where grass is.
//
// The shader must set `vec3 thinSide` before the vertex is placed: aSide, scaled as the
// vertex has been. THIN.uThinScreen is the height of what is drawn, in pixels; the yard
// keeps it up to date.
export const THIN = { uThinScreen: { value: 1000 }, uThinPixels: { value: 1 } };

// How far grass sways in the wind (plants.sway), shared by everything that grows.
// Thin blades that move faster than they are wide flicker, so it is kept gentle.
export const SWAY = { value: 0.35 };

export function keepThin(shader) {
  Object.assign(shader.uniforms, THIN);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uThinScreen;\nuniform float uThinPixels;\nattribute vec3 aSide;')
    .replace(
      '#include <project_vertex>',
      `float thinLength = length(thinSide);
if (thinLength > 1e-9) {
  vec4 thinAt = modelViewMatrix * instanceMatrix * vec4(transformed, 1.0);
  float thinAcross = length(mat3(modelViewMatrix) * mat3(instanceMatrix) * thinSide);
  // How far one pixel is, at this depth; the strip is two of thinSide wide.
  float thinPixel = max(0.01, -thinAt.z) / (projectionMatrix[1][1] * 0.5 * uThinScreen);
  float thinLeast = 0.5 * uThinPixels * thinPixel;
  if (thinAcross < thinLeast) transformed += thinSide * (thinLeast / thinAcross - 1.0);
}
#include <project_vertex>`,
    );
  shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = 0.0; // grass: no shading in crevices');
}

export function build(s) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(s.position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(s.normal, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(s.color, 3));
  geo.setAttribute('aBend', new THREE.Float32BufferAttribute(s.bend, 1));
  geo.setAttribute('aPart', new THREE.Float32BufferAttribute(s.part, 1));
  geo.setAttribute('aSide', new THREE.Float32BufferAttribute(s.side, 3));
  geo.setIndex(s.index);
  geo.computeBoundingSphere();
  return geo;
}
