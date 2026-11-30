import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NO_WARP } from '../../aging.js';
import { shadows } from '../../util.js';
import { PAINT_WEAR } from '../wear.js';

// Shared by every piece of dumped junk. The contract each asset file follows is
// written out in README.md beside this file.

export const UP = new THREE.Vector3(0, 1, 0);

// A round bar from one point to another ([x, y, z] each).
export function bar(a, b, r, sides = 6) {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const along = to.clone().sub(from);
  const geo = new THREE.CylinderGeometry(r, r, along.length(), sides);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, along.clone().normalize()));
  const mid = from.add(to).multiplyScalar(0.5);
  return geo.translate(mid.x, mid.y, mid.z);
}

// A panel of wire across a four-cornered opening: `n` wires running from side a-b
// to side d-c, held by `m` wires across them. Returns a list of geometries.
export function grille(a, b, c, d, n, m, r = 0.0032) {
  const [A, B, C, D] = [a, b, c, d].map((p) => new THREE.Vector3(...p));
  const at = (P, Q, t) => P.clone().lerp(Q, t).toArray();
  const bars = [];
  for (let i = 1; i < n; i++) bars.push(bar(at(A, B, i / n), at(D, C, i / n), r, 4));
  for (let j = 1; j <= m; j++) bars.push(bar(at(A, D, j / (m + 1)), at(B, C, j / (m + 1)), r * 1.3, 4));
  return bars;
}

// Turn a posed group into what the scene expects of a factory. `extra` must give
// `sinkDepth` (metres the sand has to rise to swallow it) and `footprint` (radius
// in metres of the ground it covers).
export const finish = (obj, extra) => {
  shadows(obj);
  return { obj, groundY: 0, lie: 'flat', hoverScale: 1.03, ageWarp: NO_WARP, ...extra };
};

// ------------------------------------------------------------------------
// Helpers added for the pieces in this folder. Everything above is as it was.

// Merge parts that share a material, however they were made: lists may be nested,
// indexed and unindexed geometry can be mixed, and a part without vertex colours
// is given white when another part has them.
export function merge(...parts) {
  let list = parts.flat(Infinity).filter(Boolean);
  if (list.some((g) => !g.index)) list = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const coloured = list.some((g) => g.attributes.color);
  for (const g of list) {
    if (coloured && !g.attributes.color) tint(g, '#ffffff');
    for (const name of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
    }
  }
  const merged = mergeGeometries(list);
  if (!merged) throw new Error('merge: the parts do not share the same attributes');
  return merged;
}

// Turn (Euler x, y, z) and then move a geometry.
export function place(geo, at = [0, 0, 0], rot = null) {
  if (rot) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
  return geo.translate(...at);
}

export const box = (w, h, d, at, rot) => place(new THREE.BoxGeometry(w, h, d), at, rot);

// A box with its edges and corners rounded to radius `r`, smooth-shaded. `seg` is
// the number of facets rounding each edge; `mid` adds divisions across the flat of
// each axis, for bending it afterwards. UVs are in metres (see `fitUV`).
export function roundedBox(w, h, d, r, seg = 2, mid = [1, 1, 1]) {
  const half = [w / 2, h / 2, d / 2];
  r = Math.min(r, ...half.map((v) => v - 1e-4));
  const n = mid.map((m) => m + 2 * seg);
  const geo = new THREE.BoxGeometry(w, h, d, ...n);
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = geo.attributes.uv;
  // Grid lines crowd into the rounded zones, evenly spaced round the arc.
  const line = (v, axis) => {
    const flat = half[axis] - r;
    const i = Math.round(((v / half[axis] + 1) / 2) * n[axis]);
    if (i <= seg) return -flat - r * Math.tan(((Math.PI / 4) * (seg - i)) / seg);
    if (i >= n[axis] - seg) return flat + r * Math.tan(((Math.PI / 4) * (i - n[axis] + seg)) / seg);
    return -flat + ((i - seg) / mid[axis]) * 2 * flat;
  };
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const face = Math.abs(nor.getX(i)) > 0.5 ? 0 : Math.abs(nor.getY(i)) > 0.5 ? 1 : 2;
    p.set(line(pos.getX(i), 0), line(pos.getY(i), 1), line(pos.getZ(i), 2));
    q.set(
      THREE.MathUtils.clamp(p.x, -half[0] + r, half[0] - r),
      THREE.MathUtils.clamp(p.y, -half[1] + r, half[1] - r),
      THREE.MathUtils.clamp(p.z, -half[2] + r, half[2] - r),
    );
    p.sub(q).normalize();
    nor.setXYZ(i, p.x, p.y, p.z);
    q.addScaledVector(p, r);
    pos.setXYZ(i, q.x, q.y, q.z);
    uv.setXY(i, face === 0 ? q.z : q.x, face === 1 ? q.z : q.y);
  }
  return geo;
}

// Thin wire through a list of points: open-ended segments, cheap enough for
// springs, spokes and chains.
export function wire(points, r, sides = 4, closed = false) {
  const pts = (closed ? [...points, points[0]] : points).map((p) => new THREE.Vector3(...p));
  const parts = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const along = pts[i + 1].clone().sub(pts[i]);
    const length = along.length();
    if (length < 1e-5) continue;
    const geo = new THREE.CylinderGeometry(r, r, length + r, sides, 1, true);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, along.normalize()));
    const midpoint = pts[i].clone().add(pts[i + 1]).multiplyScalar(0.5);
    parts.push(geo.translate(midpoint.x, midpoint.y, midpoint.z));
  }
  return mergeGeometries(parts);
}

// A round bar that tapers from radius `ra` at `a` to `rb` at `b`.
export function taper(a, b, ra, rb, sides = 6) {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const along = to.clone().sub(from);
  const geo = new THREE.CylinderGeometry(rb, ra, along.length(), sides);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, along.clone().normalize()));
  const mid = from.add(to).multiplyScalar(0.5);
  return geo.translate(mid.x, mid.y, mid.z);
}

// A tube bent smoothly through a list of points, its ends closed off.
export function tube(points, r, { sides = 6, steps = points.length * 4, closed = false, tension = 0.5 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, 'catmullrom', tension);
  const geo = new THREE.TubeGeometry(curve, steps, r, sides, closed);
  if (closed) return geo;
  const caps = [0, 1].map((t) => {
    const out = curve.getTangentAt(t).multiplyScalar(t ? 1 : -1);
    const cap = new THREE.CircleGeometry(r, sides);
    cap.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), out));
    const end = curve.getPointAt(t);
    return cap.translate(end.x, end.y, end.z);
  });
  return mergeGeometries([geo, ...caps]);
}

// A skin over a stack of rings, each a list of [x, y, z] and all the same length.
// The rings are closed loops unless `open`. Smooth-shaded; u runs round the ring
// and v from the first ring to the last. Rings that run from +x toward +z and are
// stacked upward face outward; `flip` turns the skin inside out. `capStart` and
// `capEnd` close the first and last ring with a flat fan, coloured from that end
// of the texture.
export function loft(rings, { open = false, flip = false, capStart = false, capEnd = false } = {}) {
  const m = rings.length;
  const n = rings[0].length;
  const cols = open ? n : n + 1;
  const position = [];
  const uv = [];
  const index = [];
  rings.forEach((ring, j) => {
    for (let i = 0; i < cols; i++) {
      position.push(...ring[i % n]);
      uv.push(i / (cols - 1), j / (m - 1));
    }
  });
  for (let j = 0; j < m - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      if (flip) index.push(a, b, c, b, d, c);
      else index.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  if (!open) {
    // The seam is two columns of vertices in the same place: make them agree.
    const nor = geo.attributes.normal;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    for (let j = 0; j < m; j++) {
      a.fromBufferAttribute(nor, j * cols);
      b.fromBufferAttribute(nor, j * cols + n);
      a.add(b).normalize();
      nor.setXYZ(j * cols, a.x, a.y, a.z);
      nor.setXYZ(j * cols + n, a.x, a.y, a.z);
    }
  }
  const caps = [capStart && [rings[0], !flip], capEnd && [rings[m - 1], flip]].filter(Boolean).map(([ring, down]) => {
    const centre = ring.reduce((sum, p) => sum.add(new THREE.Vector3(...p)), new THREE.Vector3()).divideScalar(n);
    const capPosition = [...centre.toArray()];
    const capUV = [0.5, ring === rings[0] ? 0 : 1];
    const capIndex = [];
    for (let i = 0; i <= n; i++) {
      capPosition.push(...ring[i % n]);
      capUV.push(0.5, ring === rings[0] ? 0 : 1);
      if (i < n) capIndex.push(0, down ? i + 1 : i + 2, down ? i + 2 : i + 1);
    }
    const cap = new THREE.BufferGeometry();
    cap.setAttribute('position', new THREE.Float32BufferAttribute(capPosition, 3));
    cap.setAttribute('uv', new THREE.Float32BufferAttribute(capUV, 2));
    cap.setIndex(capIndex);
    cap.computeVertexNormals();
    return cap;
  });
  return caps.length ? mergeGeometries([geo, ...caps]) : geo;
}

// Move every vertex with `fn(v)` (a Vector3, changed in place) and carry the
// normals along with it, so smooth and hard edges both survive the bending.
export function warp(geo, fn) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const X = new THREE.Vector3(1, 0, 0);
  const n = new THREE.Vector3();
  const t1 = new THREE.Vector3();
  const t2 = new THREE.Vector3();
  const move = (v) => fn(v) ?? v;
  for (let i = 0; i < pos.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    t1.crossVectors(Math.abs(n.y) < 0.9 ? UP : X, n).normalize();
    t2.crossVectors(n, t1);
    const a = move(p.clone());
    const b = move(p.clone().addScaledVector(t1, 1e-3)).sub(a);
    const c = move(p.clone().addScaledVector(t2, 1e-3)).sub(a);
    n.crossVectors(b, c).normalize();
    pos.setXYZ(i, a.x, a.y, a.z);
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  geo.boundingBox = geo.boundingSphere = null;
  return geo;
}

// A knock: for `warp`. Pushes the surface within `radius` of `at` along `push`
// ([x, y, z], its length the depth of the dent).
export function dent(at, radius, push) {
  const centre = new THREE.Vector3(...at);
  const shove = new THREE.Vector3(...push);
  return (v) => {
    const d = v.distanceTo(centre) / radius;
    return d < 1 ? v.addScaledVector(shove, (1 + Math.cos(Math.PI * d)) / 2) : v;
  };
}

// One colour for a whole part, as vertex colours (the material needs `vertexColors`).
export function tint(geo, color) {
  const c = new THREE.Color(color);
  const data = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < data.length; i += 3) c.toArray(data, i);
  geo.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return geo;
}

// Vertex colours from where each point is and which way it faces: `fn(position,
// normal)` returns a brightness or a THREE.Color, multiplied onto any tint already
// there. For sun on the top, dirt at the foot, soot round an opening.
export function shade(geo, fn) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const old = geo.attributes.color;
  const data = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    if (old) c.fromBufferAttribute(old, i);
    else c.setRGB(1, 1, 1);
    const k = fn(p, n);
    if (typeof k === 'number') c.multiplyScalar(k);
    else c.multiply(k);
    c.toArray(data, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return geo;
}

// Squeeze a part's UVs, whatever range they cover, into one rectangle of a
// texture, so several parts can share a painted sheet.
export function fitUV(geo, u0, v0, u1, v1) {
  const uv = geo.attributes.uv;
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < uv.count; i++) {
    minU = Math.min(minU, uv.getX(i));
    maxU = Math.max(maxU, uv.getX(i));
    minV = Math.min(minV, uv.getY(i));
    maxV = Math.max(maxV, uv.getY(i));
  }
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, u0 + ((uv.getX(i) - minU) / (maxU - minU || 1)) * (u1 - u0), v0 + ((uv.getY(i) - minV) / (maxV - minV || 1)) * (v1 - v0));
  }
  return geo;
}

// Lay the faces of a plain box, before it is turned, onto rectangles [u0, v0, u1,
// v1] of a painted sheet. `faces` names them px, nx, py, ny, pz, nz; `rest` is for
// any not named.
export function boxSheet(geo, faces) {
  const nor = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const [x, y, z] = [nor.getX(i), nor.getY(i), nor.getZ(i)];
    const name = x > 0.5 ? 'px' : x < -0.5 ? 'nx' : y > 0.5 ? 'py' : y < -0.5 ? 'ny' : z > 0.5 ? 'pz' : 'nz';
    const r = faces[name] ?? faces.rest;
    if (r) uv.setXY(i, r[0] + uv.getX(i) * (r[2] - r[0]), r[1] + uv.getY(i) * (r[3] - r[1]));
  }
  return geo;
}

// UVs in metres, laid flat along two axes ('x', 'y' or 'z'): for painting a
// surface as it is seen from one side. Follow with `fitUV` for a painted sheet.
export function flatUV(geo, u = 'x', v = 'y', size = 1) {
  const pos = geo.attributes.position;
  const get = { x: 'getX', y: 'getY', z: 'getZ' };
  const data = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    data[i * 2] = pos[get[u]](i) / size;
    data[i * 2 + 1] = pos[get[v]](i) / size;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(data, 2));
  return geo;
}

// UVs in metres from whichever side each face mostly looks toward, so a tiling
// texture keeps one scale over a part built from many boxes. `size` is the width
// of one tile.
export function boxUV(geo, size = 1, shift = [0, 0]) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const data = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i));
    const ay = Math.abs(nor.getY(i));
    const az = Math.abs(nor.getZ(i));
    const face = ax > ay && ax > az ? 0 : ay > az ? 1 : 2;
    data[i * 2] = (face === 0 ? pos.getZ(i) : pos.getX(i)) / size + shift[0];
    data[i * 2 + 1] = (face === 1 ? pos.getZ(i) : pos.getY(i)) / size + shift[1];
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(data, 2));
  return geo;
}

// Remove the triangles whose middle `hit(centre, uv)` says yes to (`centre` a
// Vector3, `uv` a Vector2 at the same spot): holes rusted or torn right through.
// Pair with `lining` so the hole shows an inside.
export function punch(geo, hit) {
  if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const old = geo.index.array;
  const keep = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const st = new THREE.Vector2();
  for (let i = 0; i < old.length; i += 3) {
    const [i0, i1, i2] = [old[i], old[i + 1], old[i + 2]];
    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i1);
    c.fromBufferAttribute(pos, i2);
    if (uv) st.set((uv.getX(i0) + uv.getX(i1) + uv.getX(i2)) / 3, (uv.getY(i0) + uv.getY(i1) + uv.getY(i2)) / 3);
    if (!hit(a.add(b).add(c).divideScalar(3), st)) keep.push(i0, i1, i2);
  }
  geo.setIndex(keep);
  return geo;
}

// The other side of a thin skin: a copy facing the opposite way, set back by
// `gap` metres. Sheet metal and plastic get an inside without a two-sided material.
export function lining(geo, gap = 0.003) {
  const inner = geo.clone();
  if (!inner.index) inner.setIndex([...Array(inner.attributes.position.count).keys()]);
  const pos = inner.attributes.position;
  const nor = inner.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i, pos.getX(i) - nor.getX(i) * gap, pos.getY(i) - nor.getY(i) * gap, pos.getZ(i) - nor.getZ(i) * gap);
    nor.setXYZ(i, -nor.getX(i), -nor.getY(i), -nor.getZ(i));
  }
  const index = inner.index.array;
  for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  return inner;
}

// A flat, ragged-edged patch in the xy plane, facing +z: a tear, a chip, a scrap.
export function scrap(rx, ry, points = 9, jag = 0.35) {
  const geo = new THREE.CircleGeometry(1, points);
  const pos = geo.attributes.position;
  for (let i = 1; i <= points; i++) {
    const k = 1 + (Math.random() * 2 - 1) * jag;
    pos.setXY(i, pos.getX(i) * rx * k, pos.getY(i) * ry * k);
  }
  pos.setXY(points + 1, pos.getX(1), pos.getY(1));
  return geo;
}

// Soft, uneven blotches that wrap round the edges of the canvas, so a texture
// painted with them tiles. `ring` (0..1) hollows them into tide marks.
export function blotches(ctx, w, h, { count = 8, size = 40, color = [90, 62, 38], alpha = 0.3, ring = 0 } = {}) {
  if (!PAINT_WEAR) return;
  const spread = () => Math.random() + Math.random() - 1;
  for (let i = 0; i < count; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const reach = size * (0.5 + Math.random());
    // A stain is a huddle of smaller ones; a tide mark is one ragged ring.
    const parts = ring ? 1 : 3 + ((Math.random() * 4) | 0);
    for (let k = 0; k < parts; k++) {
      const px = x + (ring ? 0 : spread() * reach * 0.7);
      const py = y + (ring ? 0 : spread() * reach * 0.7);
      const r = ring ? reach : reach * (0.3 + 0.45 * Math.random());
      const a = alpha * (0.4 + 0.6 * Math.random());
      const squash = 0.65 + 0.7 * Math.random();
      const turn = Math.random() * Math.PI;
      for (const ox of [-w, 0, w]) {
        for (const oy of [-h, 0, h]) {
          if (px + ox + r * 1.6 < 0 || px + ox - r * 1.6 > w || py + oy + r * 1.6 < 0 || py + oy - r * 1.6 > h) continue;
          ctx.save();
          ctx.translate(px + ox, py + oy);
          ctx.rotate(turn);
          ctx.scale(squash, 1 / squash);
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
          g.addColorStop(0, `rgba(${color}, ${a * (1 - ring)})`);
          if (ring) {
            g.addColorStop(0.7, `rgba(${color}, ${a * (1 - ring * 0.6)})`);
            g.addColorStop(0.9, `rgba(${color}, ${a})`);
          }
          g.addColorStop(1, `rgba(${color}, 0)`);
          ctx.fillStyle = g;
          ctx.fillRect(-r, -r, r * 2, r * 2);
          ctx.restore();
        }
      }
    }
  }
}

// Paint onto a `weathered()` surface before it is first drawn: a band of another
// colour, lettering, a scorch. `draw(ctx, w, h)` paints on a clear canvas; where
// it leaves paint the sound surface takes that colour, and the rust that was
// there still shows through it. `base` and `rough` are what the surface was made
// with (`rough` no more than about 0.55, or rust and paint cannot be told apart).
export function overpaint(surface, { base, rough }, draw) {
  const { width: w, height: h } = surface.map.image;
  const layer = document.createElement('canvas');
  layer.width = w;
  layer.height = h;
  const layerCtx = layer.getContext('2d', { willReadFrequently: true });
  draw(layerCtx, w, h);
  const paint = layerCtx.getImageData(0, 0, w, h).data;
  const orm = surface.orm.image.getContext('2d').getImageData(0, 0, w, h).data;
  const ctx = surface.map.image.getContext('2d');
  const img = ctx.getImageData(0, 0, w, h);
  const lo = Math.min(0.9, rough + 0.34);
  for (let i = 0; i < w * h * 4; i += 4) {
    if (!paint[i + 3]) continue;
    // Roughness tells sound surface from rust.
    const t = THREE.MathUtils.clamp((orm[i + 1] / 255 - lo) / (0.94 - lo), 0, 1);
    const k = (1 - t * t * (3 - 2 * t)) * (paint[i + 3] / 255);
    for (let c = 0; c < 3; c++) {
      img.data[i + c] = Math.min(255, img.data[i + c] * (1 + k * (paint[i + c] / base[c] - 1)));
    }
  }
  ctx.putImageData(img, 0, 0);
  surface.map.needsUpdate = true;
  return surface;
}

// Rust a `weathered()` surface right through at chosen spots, before it is first
// drawn. Each spot is [u, v, radius]: where it is on the part's UVs, and how far
// the rot reaches as a fraction of the texture's width.
export function corrode(surface, spots) {
  if (!PAINT_WEAR) return surface;
  const { width: w, height: h } = surface.map.image;
  const color = surface.map.image.getContext('2d');
  const orm = surface.orm.image.getContext('2d');
  const spread = () => Math.random() + Math.random() - 1;
  for (const [u, v, radius] of spots) {
    for (let k = 0; k < 7; k++) {
      const r = radius * w * (k ? 0.3 + 0.4 * Math.random() : 0.8);
      const x = u * w + (k ? spread() * radius * w * 0.7 : 0);
      const y = (1 - v) * h + (k ? spread() * radius * w * 0.7 : 0);
      for (const ox of [-w, 0, w]) {
        const rot = color.createRadialGradient(x + ox, y, 0, x + ox, y, r);
        rot.addColorStop(0, 'rgba(50, 28, 20, 0.95)');
        rot.addColorStop(0.5, 'rgba(96, 48, 26, 0.9)');
        rot.addColorStop(0.8, 'rgba(150, 82, 40, 0.5)');
        rot.addColorStop(1, 'rgba(150, 82, 40, 0)');
        color.fillStyle = rot;
        color.fillRect(x + ox - r, y - r, r * 2, r * 2);
        // Rough and no longer metal.
        const matte = orm.createRadialGradient(x + ox, y, 0, x + ox, y, r);
        matte.addColorStop(0, 'rgba(255, 244, 12, 0.95)');
        matte.addColorStop(0.7, 'rgba(255, 244, 12, 0.7)');
        matte.addColorStop(1, 'rgba(255, 244, 12, 0)');
        orm.fillStyle = matte;
        orm.fillRect(x + ox - r, y - r, r * 2, r * 2);
      }
    }
  }
  surface.map.needsUpdate = surface.orm.needsUpdate = true;
  return surface;
}

// A material from a `weathered()` surface, as `weatheredMaterial` makes one.
export const surfaceMaterial = ({ map, orm }, extra = {}) =>
  new THREE.MeshStandardMaterial({ map, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, ...extra });

// Put a posed group down: lowest point `sink` metres under the sand, middle over
// the origin. Call it once the pose is set, on the group that carries the pose.
const BOX = new THREE.Box3();
export function settle(pose, sink = 0.03, centre = true) {
  pose.position.set(0, 0, 0);
  pose.updateMatrixWorld(true);
  BOX.setFromObject(pose, true);
  if (centre) {
    pose.position.x = -(BOX.min.x + BOX.max.x) / 2;
    pose.position.z = -(BOX.min.z + BOX.max.z) / 2;
  }
  pose.position.y = -BOX.min.y - sink;
  return pose;
}
