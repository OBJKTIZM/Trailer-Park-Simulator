// What a piece costs to draw and to keep in memory, for the library. Pieces are made
// in code, so there are no files to weigh: this measures what they come out as.

const geometryBytes = (geo) => Object.values(geo.attributes).reduce((sum, a) => sum + a.array.byteLength, geo.index?.array.byteLength ?? 0);

// In graphics memory: four bytes a pixel, and a third more for the smaller copies
// (mipmaps) used further away.
function textureBytes({ image, generateMipmaps }) {
  if (!image?.width) return 0;
  return image.width * image.height * 4 * (generateMipmaps ? 4 / 3 : 1);
}

// Everything under `roots`, counting shared shapes and textures once. `textures` is
// by source, as textures with the same one share its memory.
export function measure(...roots) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Map();
  let triangles = 0;
  let meshes = 0;
  let draws = 0;
  for (const root of roots) {
    root.traverseVisible((o) => {
      if (!o.isMesh) return;
      const geo = o.geometry;
      const copies = o.isInstancedMesh ? o.count : 1;
      triangles += Math.round((geo.index ?? geo.attributes.position).count / 3) * copies;
      meshes++;
      draws += Array.isArray(o.material) ? geo.groups.length : 1; // one for each group
      geometries.add(geo);
      for (const material of [o.material].flat()) {
        materials.add(material);
        for (const value of Object.values(material)) if (value?.isTexture) textures.set(value.source, value);
      }
    });
  }
  let points = 0;
  let shapeBytes = 0;
  for (const geo of geometries) {
    points += geo.attributes.position.count;
    shapeBytes += geometryBytes(geo);
  }
  const textureMemory = [...textures.values()].reduce((sum, t) => sum + textureBytes(t), 0);
  return { triangles, points, meshes, draws, geometries, materials, textures, shapeBytes, textureMemory };
}

// What a second copy of the same thing (`twin`) does not share with the first.
export function notShared(first, twin) {
  const textures = [...twin.textures].filter(([source]) => !first.textures.has(source)).map(([, t]) => t);
  const geometries = [...twin.geometries].filter((geo) => !first.geometries.has(geo));
  return {
    textures: textures.length,
    geometries: geometries.length,
    bytes: textures.reduce((sum, t) => sum + textureBytes(t), 0) + geometries.reduce((sum, geo) => sum + geometryBytes(geo), 0),
  };
}

// How big the painted textures would be saved as PNG files. Each is worked out once.
const pngs = new WeakMap();
export async function pngBytes({ textures }) {
  const sizes = [...textures].map(([source, { image }]) => {
    if (!image?.toBlob) return 0; // a single plain pixel
    if (!pngs.has(source)) pngs.set(source, new Promise((resolve) => image.toBlob((blob) => resolve(blob?.size ?? 0))));
    return pngs.get(source);
  });
  return (await Promise.all(sizes)).reduce((sum, n) => sum + n, 0);
}

// "512 × 512, 2 of 64 × 64", the biggest first.
export function textureSizes({ textures }) {
  const counts = new Map();
  for (const { image } of textures.values()) {
    const key = `${image?.width ?? 0} × ${image?.height ?? 0}`;
    const entry = counts.get(key) ?? { n: 0, area: (image?.width ?? 0) * (image?.height ?? 0) };
    entry.n++;
    counts.set(key, entry);
  }
  return [...counts]
    .sort((a, b) => b[1].area - a[1].area)
    .map(([key, { n }]) => (n === 1 ? key : `${n} of ${key}`))
    .join(', ');
}

export function bytes(n) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} MB`;
  if (n >= 1e3) return `${Math.round(n / 1e3)} KB`;
  return `${Math.round(n)} B`;
}
