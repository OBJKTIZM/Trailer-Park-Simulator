import * as THREE from 'three';

// Where a piece weathers, worked out from its shape alone (see weather-layer.js).
// Adds two attributes to each geometry under `root`:
//   wxEdge  metres to each of the four nearest sharp outward edges. Kept per
//           triangle, so a twelve-triangle box still gets a crisp worn edge.
//   wxMask  x: how sharply the surface bends outward here, y: how hidden it is
//           (cracks, the inside of things), z: a hint set by hand (0 unless the
//           geometry already has a `wxHint` attribute), w: unused.

const FAR = 100;
const SHARP = Math.cos((32 * Math.PI) / 180);
const GRID = 32;
const RAYS = Array.from({ length: 16 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 16;
  const r = Math.sqrt(1 - y * y);
  return [r * Math.cos(i * 2.39996), y, r * Math.sin(i * 2.39996)];
});

// One set of masks per geometry: copies of a piece share theirs.
const baked = new WeakMap();

// A piece that will be merged into something bigger: masked on its own first, at its
// own size, so that a post is not lost in thirty metres of fence. Returns a new geometry.
export function masked(geometry) {
  const mesh = new THREE.Mesh(geometry);
  bakeMasks(mesh);
  return mesh.geometry;
}

// Masks for a shape with nothing to find: no edges, nothing hidden. The geometry is
// marked in place, so one whose corners are moved about later stays the same object.
export function unmasked(geometry) {
  const count = geometry.attributes.position.count;
  geometry.setAttribute('wxEdge', new THREE.BufferAttribute(new Float32Array(count * 4).fill(FAR), 4));
  geometry.setAttribute('wxMask', new THREE.BufferAttribute(new Uint8Array(count * 4), 4, true));
  return geometry;
}

// Geometries that come with their masks are left alone.
export function bakeMasks(root) {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const meshes = [];
  root.traverse((o) => o.isMesh && meshes.push(o));
  for (const { geometry } of meshes) if (geometry.attributes.wxMask) baked.set(geometry, geometry);
  if (meshes.some((m) => !baked.has(m.geometry))) {
    const solid = voxels(meshes, toRoot);
    for (const m of meshes) {
      if (baked.has(m.geometry)) continue;
      const geo = bake(m, toRoot, solid);
      baked.set(m.geometry, geo).set(geo, geo);
    }
  }
  for (const m of meshes) m.geometry = baked.get(m.geometry);
}

// The space the piece takes up, as a coarse grid.
function voxels(meshes, toRoot) {
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  const parts = meshes.map((m) => {
    const mat = new THREE.Matrix4().multiplyMatrices(toRoot, m.matrixWorld);
    const p = m.geometry.attributes.position;
    const at = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mat);
      box.expandByPoint(v);
      at[i * 3] = v.x;
      at[i * 3 + 1] = v.y;
      at[i * 3 + 2] = v.z;
    }
    return { at, index: m.geometry.index?.array, count: m.geometry.index?.count ?? p.count };
  });
  const span = Math.max(...box.getSize(new THREE.Vector3()).toArray());
  const k = (GRID - 4) / span;
  const full = new Uint8Array(GRID ** 3);
  const cell = (x, y, z) => {
    const i = ((x - box.min.x) * k + 2) | 0;
    const j = ((y - box.min.y) * k + 2) | 0;
    const l = ((z - box.min.z) * k + 2) | 0;
    return i < 0 || j < 0 || l < 0 || i >= GRID || j >= GRID || l >= GRID ? -1 : i + GRID * (j + GRID * l);
  };
  for (const { at, index, count } of parts) {
    for (let f = 0; f < count; f += 3) {
      const a = (index ? index[f] : f) * 3, b = (index ? index[f + 1] : f + 1) * 3, c = (index ? index[f + 2] : f + 2) * 3;
      const ax = at[a], ay = at[a + 1], az = at[a + 2];
      const ux = at[b] - ax, uy = at[b + 1] - ay, uz = at[b + 2] - az;
      const vx = at[c] - ax, vy = at[c + 1] - ay, vz = at[c + 2] - az;
      // Samples a cell apart across the triangle, and one in the middle of small ones.
      const n = Math.ceil(Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz)) * k * 1.1);
      if (n <= 1) {
        full[cell(ax + (ux + vx) / 3, ay + (uy + vy) / 3, az + (uz + vz) / 3)] = 1;
        full[cell(ax, ay, az)] = 1;
        continue;
      }
      for (let i = 0; i <= n; i++) {
        for (let j = 0; j <= n - i; j++) {
          const s = i / n;
          const t = j / n;
          full[cell(ax + ux * s + vx * t, ay + uy * s + vy * t, az + uz * s + vz * t)] = 1;
        }
      }
    }
  }
  return { full, min: box.min, step: 1 / k, span };
}

function bake(mesh, toRoot, solid) {
  const src = mesh.geometry;
  const geo = src.index ? src.toNonIndexed() : src.clone();
  geo.userData = { ...src.userData };
  const pos = geo.attributes.position.array;
  const nor = geo.attributes.normal.array;
  const verts = pos.length / 3;
  const tris = verts / 3;
  const { span } = solid;

  // Corners in the same place are one corner, whatever their UVs and normals.
  const ids = new Map();
  const id = new Int32Array(verts);
  const q = 1 / (span * 2e-4);
  for (let i = 0; i < verts; i++) {
    // Within a piece no coordinate is more than a few spans out: 17 bits each is plenty.
    const key = ((Math.round(pos[i * 3] * q) + 65536) * 131072 + Math.round(pos[i * 3 + 1] * q) + 65536) * 131072 + Math.round(pos[i * 3 + 2] * q) + 65536;
    let n = ids.get(key);
    if (n === undefined) ids.set(key, (n = ids.size));
    id[i] = n;
  }

  // Face normals and middles, and which faces meet at each edge.
  const fn = new Float32Array(verts);
  const mid = new Float32Array(verts);
  const edges = new Map();
  for (let f = 0; f < tris; f++) {
    const o = f * 9;
    const ux = pos[o + 3] - pos[o], uy = pos[o + 4] - pos[o + 1], uz = pos[o + 5] - pos[o + 2];
    const vx = pos[o + 6] - pos[o], vy = pos[o + 7] - pos[o + 1], vz = pos[o + 8] - pos[o + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-14) continue;
    const t = f * 3;
    fn[t] = nx / l; fn[t + 1] = ny / l; fn[t + 2] = nz / l;
    for (let a = 0; a < 3; a++) mid[t + a] = (pos[o + a] + pos[o + 3 + a] + pos[o + 6 + a]) / 3;
    for (let e = 0; e < 3; e++) {
      const a = f * 3 + e;
      const b = f * 3 + ((e + 1) % 3);
      if (id[a] === id[b]) continue;
      const key = id[a] < id[b] ? id[a] * 1048576 + id[b] : id[b] * 1048576 + id[a];
      const seen = edges.get(key);
      if (seen) seen.faces.push(f);
      else edges.set(key, { a, b, faces: [f] });
    }
  }

  // Sharp outward edges, and how far each corner sticks out or in overall.
  const sharp = [];
  const bend = new Float32Array(ids.size);
  const weight = new Float32Array(ids.size);
  for (const { a, b, faces } of edges.values()) {
    const A = a * 3;
    const B = b * 3;
    const [f, g] = faces;
    let out = 0;
    if (g === undefined) {
      out = 1; // the rim of a sheet
    } else {
      const cos = fn[f * 3] * fn[g * 3] + fn[f * 3 + 1] * fn[g * 3 + 1] + fn[f * 3 + 2] * fn[g * 3 + 2];
      // Outward if the other face falls away below this one.
      const below = fn[f * 3] * (mid[g * 3] - mid[f * 3]) + fn[f * 3 + 1] * (mid[g * 3 + 1] - mid[f * 3 + 1]) + fn[f * 3 + 2] * (mid[g * 3 + 2] - mid[f * 3 + 2]);
      out = ((below < 0 ? 1 : -1) * Math.acos(Math.min(1, Math.max(-1, cos)))) / (Math.PI / 2);
      if (cos > SHARP) {
        // Not sharp, but it still counts toward the roundness.
        bend[id[a]] += out; bend[id[b]] += out; weight[id[a]]++; weight[id[b]]++;
        continue;
      }
    }
    bend[id[a]] += out; bend[id[b]] += out; weight[id[a]]++; weight[id[b]]++;
    if (out > 0) sharp.push([pos[A], pos[A + 1], pos[A + 2], pos[B], pos[B + 1], pos[B + 2]]);
  }

  geo.setAttribute('wxEdge', new THREE.BufferAttribute(nearestEdges(pos, tris, sharp, span), 4));

  // Hidden from the sky in how many directions, looking out from each corner.
  const mat = new THREE.Matrix4().multiplyMatrices(toRoot, mesh.matrixWorld);
  const turn = new THREE.Matrix3().getNormalMatrix(mat);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const hidden = new Map();
  const mask = new Uint8Array(verts * 4);
  const hint = geo.attributes.wxHint;
  for (let i = 0; i < verts; i++) {
    n.fromArray(nor, i * 3);
    // Corners that share a place but face different ways are looked at separately.
    const key = ((id[i] * 8 + Math.round(n.x * 2) + 2) * 8 + Math.round(n.y * 2) + 2) * 8 + Math.round(n.z * 2) + 2;
    let h = hidden.get(key);
    if (h === undefined) {
      p.fromArray(pos, i * 3).applyMatrix4(mat);
      n.applyMatrix3(turn).normalize();
      h = shut(solid, p, n);
      hidden.set(key, h);
    }
    const round = weight[id[i]] ? bend[id[i]] / weight[id[i]] : 0;
    mask[i * 4] = 255 * Math.min(1, Math.max(0, round * 1.6));
    mask[i * 4 + 1] = 255 * Math.min(1, Math.max(h, -round));
    mask[i * 4 + 2] = hint ? 255 * hint.getX(i) : 0;
    mask[i * 4 + 3] = 255;
  }
  geo.setAttribute('wxMask', new THREE.BufferAttribute(mask, 4, true));
  return geo;
}

function shut({ full, min, step }, p, n) {
  // In grid cells from here on.
  const ox = (p.x - min.x) / step + 2 + n.x * 1.6, oy = (p.y - min.y) / step + 2 + n.y * 1.6, oz = (p.z - min.z) / step + 2 + n.z * 1.6;
  let blocked = 0;
  let total = 0;
  for (let r = 0; r < RAYS.length; r++) {
    const ray = RAYS[r];
    const facing = ray[0] * n.x + ray[1] * n.y + ray[2] * n.z;
    if (facing < 0.1) continue;
    total += facing;
    for (let s = 1; s < 10; s++) {
      const x = (ox + ray[0] * s) | 0, y = (oy + ray[1] * s) | 0, z = (oz + ray[2] * s) | 0;
      if (x < 0 || y < 0 || z < 0 || x >= GRID || y >= GRID || z >= GRID) break;
      if (full[x + GRID * (y + GRID * z)]) {
        blocked += facing * (1 - s / 11);
        break;
      }
    }
  }
  return total ? blocked / total : 0;
}

// For each triangle, the distance from each of its corners to the four sharp
// edges nearest its middle. Between corners the distances blend in a straight
// line, which on flat faces is exact.
function nearestEdges(pos, tris, sharp, span) {
  const out = new Float32Array(tris * 12).fill(FAR);
  const count = sharp.length;
  if (!count) return out;
  const seg = new Float32Array(sharp.flat());
  const N = 16;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) {
    const a = i % 3;
    if (pos[i] < lo[a]) lo[a] = pos[i];
    if (pos[i] > hi[a]) hi[a] = pos[i];
  }
  const [lx, ly, lz] = lo;
  const k = N / (Math.max(hi[0] - lx, hi[1] - ly, hi[2] - lz) * 1.001);
  const clampCell = (x) => (x < 0 ? 0 : x >= N ? N - 1 : x | 0);
  // Edges by cell, stepping along each one.
  const cells = new Array(N ** 3).fill(null);
  for (let n = 0; n < count; n++) {
    const o = n * 6;
    const steps = Math.ceil(Math.hypot(seg[o + 3] - seg[o], seg[o + 4] - seg[o + 1], seg[o + 5] - seg[o + 2]) * k * 2) + 1;
    let last = -1;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const c = clampCell((seg[o] + (seg[o + 3] - seg[o]) * t - lx) * k) + N * (clampCell((seg[o + 1] + (seg[o + 4] - seg[o + 1]) * t - ly) * k) + N * clampCell((seg[o + 2] + (seg[o + 5] - seg[o + 2]) * t - lz) * k));
      if (c !== last) (cells[c] ??= []).push(n);
      last = c;
    }
  }
  const stamp = new Int32Array(count).fill(-1);
  const best = new Int32Array(4);
  const dist = new Float64Array(4);
  // First close by; further out only if that was not enough.
  const reaches = [span * 0.012, span * 0.07];
  for (let f = 0; f < tris; f++) {
    const o = f * 9;
    const ax = pos[o], ay = pos[o + 1], az = pos[o + 2];
    const bx = pos[o + 3], by = pos[o + 4], bz = pos[o + 5];
    const dx = pos[o + 6], dy = pos[o + 7], dz = pos[o + 8];
    const cx = (ax + bx + dx) / 3, cy = (ay + by + dy) / 3, cz = (az + bz + dz) / 3;
    best.fill(-1);
    dist.fill(Infinity);
    for (const reach of reaches) {
      const x0 = clampCell((Math.min(ax, bx, dx) - reach - lx) * k), x1 = clampCell((Math.max(ax, bx, dx) + reach - lx) * k);
      const y0 = clampCell((Math.min(ay, by, dy) - reach - ly) * k), y1 = clampCell((Math.max(ay, by, dy) + reach - ly) * k);
      const z0 = clampCell((Math.min(az, bz, dz) - reach - lz) * k), z1 = clampCell((Math.max(az, bz, dz) + reach - lz) * k);
      for (let z = z0; z <= z1; z++) {
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const list = cells[x + N * (y + N * z)];
            if (!list) continue;
            for (let l = 0; l < list.length; l++) {
              const n = list[l];
              if (stamp[n] === f) continue;
              stamp[n] = f;
              const d = toSegment(seg, n * 6, cx, cy, cz);
              if (d >= dist[3]) continue;
              let s = 3;
              while (s > 0 && dist[s - 1] > d) {
                dist[s] = dist[s - 1];
                best[s] = best[s - 1];
                s--;
              }
              dist[s] = d;
              best[s] = n;
            }
          }
        }
      }
      if (best[3] >= 0) break;
    }
    for (let j = 0; j < 3; j++) {
      const p = o + j * 3;
      for (let s = 0; s < 4; s++) {
        if (best[s] >= 0) out[f * 12 + j * 4 + s] = Math.sqrt(toSegment(seg, best[s] * 6, pos[p], pos[p + 1], pos[p + 2]));
      }
    }
  }
  return out;
}

// Squared distance from a point to the edge that starts at `o`.
function toSegment(e, o, x, y, z) {
  const ex = e[o], ey = e[o + 1], ez = e[o + 2];
  const dx = e[o + 3] - ex, dy = e[o + 4] - ey, dz = e[o + 5] - ez;
  let t = ((x - ex) * dx + (y - ey) * dy + (z - ez) * dz) / (dx * dx + dy * dy + dz * dz || 1);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const px = x - ex - dx * t, py = y - ey - dy * t, pz = z - ez - dz * t;
  return px * px + py * py + pz * pz;
}
