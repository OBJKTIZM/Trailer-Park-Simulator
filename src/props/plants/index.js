// The plants that grow on the ground. Each is one file here (see README.md); this
// list is what the yard uses, and only pieces marked ready are in it.
import * as THREE from 'three';
import { litFromAbove } from './kit.js';
import * as redFescue from './red-fescue.js';
import * as commonBent from './common-bent.js';
import * as meadowGrass from './smooth-meadow-grass.js';
import * as sweetVernal from './sweet-vernal-grass.js';
import * as dogsTail from './crested-dogs-tail.js';
import * as quakingGrass from './quaking-grass.js';
import * as cocksfoot from './cocks-foot.js';
import * as yorkshireFog from './yorkshire-fog.js';
import * as sedge from './glaucous-sedge.js';

export const PLANTS = Object.fromEntries(
  Object.entries({ redFescue, commonBent, meadowGrass, sweetVernal, dogsTail, quakingGrass, cocksfoot, yorkshireFog, sedge })
    .filter(([, piece]) => piece.meta.ready)
    .map(([key, piece]) => [key, { meta: piece.meta, make: piece.default }]),
);

// For the Library: name -> a function giving { obj, groundY } like every other piece. Each
// call makes a new specimen from the numbers the Library hands out (Math.random).
export const PLANT_LIBRARY = Object.fromEntries(
  Object.values(PLANTS).map(({ meta, make }) => [
    meta.name,
    () => {
      const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
      material.onBeforeCompile = litFromAbove;
      return { obj: new THREE.Mesh(make(Math.random), material), groundY: 0 };
    },
  ]),
);
