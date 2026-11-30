import * as THREE from 'three';

// Stand-ins: plain blocks the right size for things that have no model yet, so the
// lot can be planned round them. They are for the map and the library; the yard
// leaves them out. A finished file in this folder with the same name takes over
// from its stand-in (see index.js).

const FT = 0.3048;
const feet = (...v) => v.map((n) => Math.round(n * FT * 1e4) / 1e4);

const mats = {};
const matOf = (color) => (mats[color] ??= new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
const DARK = '#3b3630';
const ROOF = '#7b6a5a';

// Each `build` is given the tools to add to its group and its width, height and
// depth in metres (for a house, the height is to the eaves).
function kit() {
  const group = new THREE.Group();
  const add = (geo, color) => {
    const mesh = new THREE.Mesh(geo, matOf(color));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  // y is its underside.
  const cube = (w, h, d, x, y, z, color) => add(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), color);
  const tube = (r, len, x, z, color) => add(new THREE.CylinderGeometry(r, r, len, 10).translate(x, len / 2, z), color);
  // A roof with its ridge along z, or along x if it is wider than it is deep.
  const gable = (w, d, y, rise) => {
    const across = w > d;
    const [span, len] = across ? [d, w] : [w, d];
    const shape = new THREE.Shape().moveTo(-span / 2, 0).lineTo(span / 2, 0).lineTo(0, rise).closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false }).translate(0, y, -len / 2);
    if (across) geo.rotateY(Math.PI / 2);
    add(geo, ROOF);
  };
  // A door in its real size, so the eye has something to judge by.
  const door = (x, y, z) => cube(0.91, 2.03, 0.06, x, y, z, DARK);
  return { group, add, cube, tube, gable, door };
}

// [name, width, height, depth in feet, colour, build]
const KINDS = [
  ['house', 24, 9, 34, '#c9b9a0', ({ cube, gable, door }, w, h, d, color) => {
    const floor = 0.4;
    cube(w, h + floor, d, 0, 0, 0, color);
    gable(w + 0.8, d + 0.8, h + floor, Math.min(w, d) * 0.26);
    door(0, floor, d / 2);
    for (const s of [-1, 1]) {
      if (w > 4.5) cube(1.1, 1.2, 0.06, s * w * 0.3, floor + 0.9, d / 2, DARK);
      for (const t of [-0.3, 0.05, 0.35]) cube(0.06, 1.2, 1.0, (s * w) / 2, floor + 0.9, d * t, DARK);
    }
  }],
  ['trailer home', 14, 11, 56, '#b9c0bd', ({ cube }, w, h, d, color) => {
    cube(w - 0.1, 0.7, d - 0.1, 0, 0, 0, '#6f6a60');
    cube(w, Math.max(0.1, h - 0.7), d, 0, 0.7, 0, color);
    for (const t of [-0.36, -0.08, 0.2, 0.4]) for (const s of [-1, 1]) cube(0.06, 0.8, 1.0, (s * w) / 2, 1.6, d * t, DARK);
    cube(0.06, 2.0, 0.85, w / 2, 0.75, d * 0.3, DARK);
    cube(1.4, 0.9, 0.06, 0, 1.6, d / 2, DARK);
  }],
  ['porch', 16, 8.5, 6, '#a98f6c', ({ cube, tube }, w, h, d, color) => {
    cube(w, 0.4, d, 0, 0, 0, color);
    cube(w + 0.3, 0.1, d + 0.3, 0, h, 0, ROOF);
    for (const s of [-1, 1]) tube(0.06, h, s * (w / 2 - 0.1), d / 2 - 0.1, color);
    cube(1.2, 0.2, 0.3, 0, 0, d / 2 + 0.15, color);
  }],
  ['shed', 8, 7, 10, '#9c7d5b', ({ cube, gable, door }, w, h, d, color) => {
    cube(w, h, d, 0, 0, 0, color);
    gable(w + 0.3, d + 0.3, h, Math.min(w, d) * 0.2);
    door(0, 0, d / 2);
  }],
  ['carport', 12, 8, 20, '#8f979b', ({ cube, tube }, w, h, d, color) => {
    cube(w, 0.12, d, 0, h - 0.12, 0, color);
    for (const s of [-1, 1]) for (const t of [-1, 1]) tube(0.05, h, s * (w / 2 - 0.1), t * (d / 2 - 0.1), '#6d7376');
  }],
  ['car', 6, 4.8, 15.5, '#8c5a4a', ({ add, cube }, w, h, d, color) => {
    cube(w, h * 0.5, d, 0, h * 0.13, 0, color);
    cube(w * 0.86, h * 0.4, d * 0.5, 0, h * 0.6, -d * 0.04, DARK);
    for (const s of [-1, 1]) for (const t of [-0.32, 0.32]) add(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 16).rotateZ(Math.PI / 2).translate(s * (w / 2 - 0.08), 0.32, d * t), DARK);
  }],
  ['tree', 14, 18, 14, '#77824f', ({ add, tube }, w, h, d, color) => {
    tube(0.16, h * 0.6, 0, 0, '#6b5642');
    const crown = add(new THREE.IcosahedronGeometry(1, 1), color);
    crown.scale.set(w / 2, h * 0.34, d / 2);
    crown.position.y = h * 0.66;
  }, { round: true }],
  ['water tank', 6, 7, 6, '#7d8c86', ({ add }, w, h, d, color) => {
    add(new THREE.CylinderGeometry(0.5, 0.5, h, 24).translate(0, h / 2, 0), color).scale.set(w, 1, d);
  }, { round: true }],
  ['clothesline', 16, 6, 3, '#6f6a60', ({ cube, tube }, w, h, d, color) => {
    for (const s of [-1, 1]) {
      tube(0.04, h, (s * w) / 2, 0, color);
      cube(0.06, 0.06, d, (s * w) / 2, h - 0.06, 0, color);
    }
    for (const t of [-0.4, 0, 0.4]) cube(w, 0.01, 0.01, 0, h, d * t, color);
  }],
  ['block', 10, 8, 10, '#b0a695', ({ cube }, w, h, d, color) => cube(w, h, d, 0, 0, 0, color)],
  // Only ever there for scale.
  ['person', 1.6, 5.75, 1, '#3f4c5c', ({ add }, w, h, d, color) => {
    const r = 0.2;
    add(new THREE.CapsuleGeometry(r, Math.max(0.1, h - 0.28 - r * 2), 6, 14).translate(0, (h - 0.28) / 2, 0), color);
    add(new THREE.SphereGeometry(0.12, 16, 12).translate(0, h - 0.12, 0), '#c79a78');
  }, { scaleOnly: true }],
];

// `make(size)` builds one to size, [w, h, d] in metres.
export const STAND_INS = KINDS.map(([name, w, h, d, color, build, more = {}]) => {
  const size = feet(w, h, d);
  return {
    name,
    size,
    ...more,
    make(to = size) {
      const tools = kit();
      build(tools, ...to, color);
      return { obj: tools.group, groundY: 0 };
    },
  };
});
