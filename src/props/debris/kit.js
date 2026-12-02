import * as THREE from 'three';

// One piece on its own, for the Library: { obj, groundY } as every other piece gives it.
// In the yard they are drawn many at a time instead (src/debris.js), from shape().
export function piece(meta, geometry, scale) {
  const colour = meta.colours[(Math.random() * meta.colours.length) | 0];
  const obj = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: colour, roughness: 0.8, side: THREE.DoubleSide }));
  if (scale) obj.scale.copy(scale);
  return { obj, groundY: meta.lift };
}
