import * as THREE from 'three';
import { pick, rand, shadows, smoothstep, TAU } from '../util.js';
import { madeOf, tearTexture, weatheredMaterial } from './wear.js';

// Full-size rubbish bags that get dumped beside the can.

// Silhouette of a stuffed bag, bottom to top: flat base, belly, shoulders,
// cinched neck and the ruffle above the tie. Radius 0.5, height 1.
const PROFILE = new THREE.SplineCurve(
  [
    [0, 0], [0.3, 0], [0.43, 0.05], [0.5, 0.2], [0.5, 0.38], [0.45, 0.55], [0.32, 0.69],
    [0.14, 0.78], [0.07, 0.83], [0.08, 0.87], [0.15, 0.94], [0.13, 0.99], [0, 0.97],
  ].map(([x, y]) => new THREE.Vector2(x, y)),
)
  .getPoints(44)
  .map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));

// Radius of the plain silhouette at height y (used to lay the tear on the surface).
function profileRadius(y) {
  for (let i = 1; i < PROFILE.length; i++) {
    const a = PROFILE[i - 1];
    const b = PROFILE[i];
    if (y >= a.y && y <= b.y && b.y > a.y) return a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y);
  }
  return 0.5;
}

// One bag shape, plus the tear that fits it: a patch on the lower flank (centred
// on +x) that follows the same lumps, so it sits on the surface wherever they are.
function bagShape() {
  const ph = Array.from({ length: 8 }, () => rand(0, TAU));
  const lean = rand(0, 0.12);

  // Push a point of the plain silhouette out to where this bag's surface is.
  const bulge = (x, y, z, out) => {
    const ang = Math.atan2(z, x);
    // Lumps where the contents push out; whole-number angular frequencies keep the seam closed.
    const belly = smoothstep(0.02, 0.2, y) * (1 - smoothstep(0.6, 0.82, y));
    const lumps =
      0.08 * Math.sin(ang * 2 + ph[0] + y * 4) +
      0.06 * Math.sin(ang * 3 + ph[1]) * Math.sin(y * 9 + ph[2]) +
      0.035 * Math.sin(ang * 7 + ph[3] + y * 13) +
      0.02 * Math.sin(ang * 13 + ph[6] + y * 21);
    // Folds gathering toward the tie.
    const neck = smoothstep(0.45, 0.8, y);
    const folds = neck * (0.12 * Math.sin(ang * 9 + ph[4]) + 0.06 * Math.sin(ang * 17 + ph[5]));
    const k = 1 + lumps * belly + folds;
    // The top slumps to one side.
    return out.set(x * k + Math.cos(ph[7]) * lean * y * y, y, z * k + Math.sin(ph[7]) * lean * y * y);
  };

  const v = new THREE.Vector3();
  const geo = new THREE.LatheGeometry(PROFILE, 36);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    bulge(pos.getX(i), pos.getY(i), pos.getZ(i), v);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();

  const tear = new THREE.PlaneGeometry(1, 1, 12, 8);
  const tp = tear.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const ang = tp.getX(i) * 1.3; // spans about 75 degrees of the bag
    const y = 0.3 + tp.getY(i) * 0.42;
    const r = profileRadius(y) * 1.03; // a hair proud of the plastic
    bulge(Math.cos(ang) * r, y, Math.sin(ang) * r, v);
    tp.setXYZ(i, v.x, v.y, v.z);
  }
  tear.computeVertexNormals();
  return { geo, tear };
}

const BAG_SHAPES = [0, 1, 2, 3, 4].map(bagShape);
const TIE_GEO = new THREE.TorusGeometry(0.078, 0.014, 6, 16).rotateX(Math.PI / 2).translate(0, 0.835, 0);

// Glossy plastic with desert dust settled on it. The "patches" here are dust, not rust.
const plastic = (base, dustiness) =>
  weatheredMaterial({
    w: 256,
    h: 256,
    base,
    rough: 0.3,
    metal: 0,
    patchEdge: [196, 170, 128],
    patchMid: [172, 148, 110],
    patchDark: [150, 126, 92],
    patchRough: 0.9,
    patchMetal: 0,
    stain: [92, 80, 62],
    density: dustiness,
    size: 1.6,
    lo: 0.35,
    hi: 1.0,
    streaks: 0,
    dust: 0.5,
    haze: 0.04,
    scratches: 40,
  }, madeOf('bag'));

const BAGS = [
  { mat: plastic([22, 23, 26], 1.2), ties: ['#16171a', '#16171a', '#c8a21e'], weight: 5 },
  { mat: plastic([30, 34, 30], 1.6), ties: ['#16171a'], weight: 2 },
  { mat: plastic([206, 206, 200], 1.4), ties: ['#b8281e'], weight: 2 },
  { mat: plastic([38, 58, 96], 1.3), ties: ['#d8d8d2'], weight: 1 },
].flatMap((bag) => Array(bag.weight).fill(bag));
const TIE_MATS = new Map();

// The split: a ragged hole on the bag's flank, hidden until it gives way.
const TEAR_MATS = [0, 1, 2].map(
  () =>
    new THREE.MeshStandardMaterial({
      ...madeOf('bag'),
      map: tearTexture(),
      transparent: true,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.8,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
);

export function makeBag() {
  const bag = pick(BAGS);
  const tieColor = pick(bag.ties);
  if (!TIE_MATS.has(tieColor)) {
    TIE_MATS.set(tieColor, new THREE.MeshStandardMaterial({ ...madeOf('bag'), color: tieColor, roughness: 0.6 }));
  }
  const obj = new THREE.Group();
  const shape = pick(BAG_SHAPES);
  obj.add(new THREE.Mesh(shape.geo, bag.mat), new THREE.Mesh(TIE_GEO, TIE_MATS.get(tieColor)));
  // Wrap in a parent so the squashed proportions survive the uniform scaling the sim applies.
  const width = rand(0.54, 0.66);
  obj.scale.set(width, rand(0.48, 0.6), width * rand(0.9, 1.1));
  const root = new THREE.Group().add(obj);
  shadows(root);
  const tear = new THREE.Mesh(shape.tear, pick(TEAR_MATS));
  tear.visible = false;
  obj.add(tear);
  return { obj: root, groundY: 0, lie: 'flat', hoverScale: 1.05, sinkDepth: 0.68, parts: { body: obj, tear } };
}
