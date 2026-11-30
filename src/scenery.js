import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { chainLinkTexture, madeOf, PAINT_WEAR, softDotTexture, stains, weatheredMaterial, woodTexture } from './props/wear.js';
import { canvasTexture, pick, rand, smoothstep } from './util.js';
import { weatherLayer } from './weather-layer.js';
import { masked, unmasked } from './weather-masks.js';
import { NEW_WEATHER } from './weather-mode.js';

// Things that just stand there: the fence along the back and the line of poles.

// With the shared weathering layer on, it does the wear here (weather-layer.js).
const masks = NEW_WEATHER ? masked : (geo) => geo;
const noMasks = NEW_WEATHER ? unmasked : (geo) => geo;
const worn = (root, age, place, options) => {
  if (!NEW_WEATHER) return null;
  const layer = weatherLayer(root, options);
  layer.age.value = age;
  layer.place.set(...place);
  return layer;
};

// --- Rust that spreads, in the old look. Patches a material so that, as `amount` goes 0..1, rust
// climbs from the ground up and breaks out in spots above. `reach` is how high
// (metres) it has climbed by the end, `cover` how completely it hides the metal.
// Positions are the mesh's own, so nothing swims when the mesh moves.
const RUST_PARS = /* glsl */ `
uniform float uRust;
uniform float uRustReach;
uniform float uRustCover;
varying vec3 vRustPos;
float rustHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float rustNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(rustHash(i), rustHash(i + vec3(1, 0, 0)), f.x), mix(rustHash(i + vec3(0, 1, 0)), rustHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(rustHash(i + vec3(0, 0, 1)), rustHash(i + vec3(1, 0, 1)), f.x), mix(rustHash(i + vec3(0, 1, 1)), rustHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
`;
const RUST_MAIN = /* glsl */ `
float rustAmount = 0.0;
if (uRust > 0.001) {
  float rustBroad = rustNoise(vRustPos * vec3(6.0, 2.5, 6.0));
  float rustFine = rustNoise(vRustPos * 46.0);
  // It starts where the steel stands in the sand, and climbs raggedly.
  float rustLine = uRust * uRustReach * (0.55 + 0.9 * rustBroad);
  rustAmount = 1.0 - smoothstep(rustLine - 0.1, rustLine + 0.05, vRustPos.y);
  // Higher up it breaks out in spots.
  float rustSpot = rustBroad * 0.55 + rustFine * 0.5;
  rustAmount = max(rustAmount, smoothstep(1.02 - 0.42 * uRust, 1.12 - 0.42 * uRust, rustSpot));
  rustAmount *= smoothstep(0.0, 0.1, uRust) * (0.7 + 0.3 * rustFine) * uRustCover;
  vec3 rustTint = mix(vec3(0.15, 0.055, 0.022), vec3(0.36, 0.16, 0.055), rustFine);
  diffuseColor.rgb = mix(diffuseColor.rgb, rustTint, rustAmount);
}
`;
function rustPatch(shader) {
  Object.assign(shader.uniforms, this.userData.rust);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vRustPos;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRustPos = position;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${RUST_PARS}`)
    .replace('#include <map_fragment>', `#include <map_fragment>\n${RUST_MAIN}`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.95, rustAmount);')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor *= 1.0 - 0.9 * rustAmount;');
}
function rusting(material, amount, reach, cover) {
  if (NEW_WEATHER) return material;
  material.userData.rust = { uRust: amount, uRustReach: { value: reach }, uRustCover: { value: cover } };
  material.onBeforeCompile = rustPatch;
  return material;
}

const castsShadow = (mesh) => {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
};

// ---------------------------------------------------------------- fence

const NEW_FENCE = 0.3; // its age before any decay: it was no new fence to start with

// A low chain-link yard fence running along x from `from` to `to`, about three feet
// high, with one walk gate. `round`, { depth, height }, carries it on round the sides
// and back of the lot behind. The gate hangs on its right-hand post, closes against a fork latch on
// the left, and stands open into the yard (toward -z, away from the camera).
export function createFence({ z = -1.9, from: start = -16, to: end = 16, round = null, gateCenter = 0, gateWidth = 1.0, height = 0.92, open = 1.25 } = {}) {
  const group = new THREE.Group();
  group.position.z = z;

  const steel = weatheredMaterial(
    {
      w: 256,
      h: 256,
      base: [150, 156, 160],
      rough: 0.5,
      metal: 0.8,
      density: 2.4,
      size: 0.9,
      streaks: 0.5,
      haze: 0.1,
    },
    madeOf('steel'),
  );
  // The mesh is blended rather than cut out, so in the distance it thins to a grey
  // veil instead of flickering away.
  const mesh = new THREE.MeshStandardMaterial({
    ...madeOf('steel'),
    map: chainLinkTexture(64, PAINT_WEAR),
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    roughness: 0.6,
    metalness: 0.4,
  });

  // How far gone the fence is, 0..1. Everything that decays reads this.
  const rust = { value: 0 };
  rusting(steel, rust, 0.8, 0.92);
  rusting(mesh, rust, 0.62, 0.7);

  const DIAMOND = 0.06; // metres per diamond of mesh
  // A sheet of mesh standing on the fence line from x0 to x1 and y0 to y1. The
  // pattern is laid on by position, so neighbouring sheets join without a seam.
  const sheet = (x0, x1, y0, y1, segX = 1, segY = 1) => {
    const geo = new THREE.PlaneGeometry(x1 - x0, y1 - y0, segX, segY).translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / DIAMOND, pos.getY(i) / DIAMOND);
    return noMasks(geo);
  };
  const MESH_Y0 = 0.03;
  const MESH_Y1 = height - 0.02;
  const tube = (r, len) => new THREE.CylinderGeometry(r, r, len, 8);
  const rail = (r, len) => tube(r, len).rotateZ(Math.PI / 2);
  // A post with a domed cap.
  const [thin, stout] = [0.024, 0.034].map((r) =>
    masks(mergeGeometries([tube(r, height + 0.08).translate(0, (height + 0.08) / 2, 0), new THREE.SphereGeometry(r * 1.25, 8, 6).translate(0, height + 0.08, 0)])),
  );

  const latchX = gateCenter - gateWidth / 2;
  const hingeX = gateCenter + gateWidth / 2;
  const frame = [];
  const posts = [];
  for (const [from, to] of [[latchX, start], [hingeX, end]]) {
    const len = Math.abs(to - from);
    const bays = Math.max(2, Math.ceil(len / 2.4)); // at least one bay is free to sag
    for (let k = 0; k <= bays; k++) {
      const x = from + ((to - from) * k) / bays;
      frame.push((k === 0 ? stout : thin).clone().translate(x, 0, 0)); // the gate posts are stouter
      posts.push({ x, z });
    }
    frame.push(masks(rail(0.017, len)).translate((from + to) / 2, height, 0));
  }
  // The mesh. Most of it is one plain run each side of the gate, but to the right
  // one bay is its own sheet, finely divided, so it can sag; and by the gate post a
  // door-sized piece is separate, so it can be cut and peeled back.
  const rightPosts = posts.filter((post) => post.x > gateCenter).map((post) => post.x);
  const SAG = { from: rightPosts[1], to: rightPosts[2] };
  const HOLE = { x0: hingeX + 0.1, x1: hingeX + 0.5, top: 0.6 };
  group.add(
    new THREE.Mesh(
      mergeGeometries([
        sheet(start, latchX, MESH_Y0, MESH_Y1),
        sheet(hingeX, HOLE.x0, MESH_Y0, MESH_Y1),
        sheet(HOLE.x0, HOLE.x1, HOLE.top, MESH_Y1),
        sheet(HOLE.x1, SAG.from, MESH_Y0, MESH_Y1),
        ...(end - SAG.to > 0.01 ? [sheet(SAG.to, end, MESH_Y0, MESH_Y1)] : []),
      ]),
      mesh,
    ),
  );

  // --- The rest of the way round: plain runs down both sides and along the back.
  if (round) {
    const post = masks(mergeGeometries([tube(0.024, round.height + 0.08).translate(0, (round.height + 0.08) / 2, 0), new THREE.SphereGeometry(0.03, 8, 6).translate(0, round.height + 0.08, 0)]));
    const along = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const turn = -Math.atan2(z1 - z0, x1 - x0);
      const bays = Math.max(1, Math.ceil(len / 2.4));
      for (let k = 1; k <= bays; k++) frame.push(post.clone().translate(x0 + ((x1 - x0) * k) / bays, 0, z0 + ((z1 - z0) * k) / bays));
      frame.push(masks(rail(0.017, len)).translate(len / 2, round.height, 0).rotateY(turn).translate(x0, 0, z0));
      group.add(new THREE.Mesh(sheet(0, len, MESH_Y0, round.height - 0.02).rotateY(turn).translate(x0, 0, z0), mesh));
    };
    along(start, 0, start, -round.depth);
    along(start, -round.depth, end, -round.depth);
    along(end, -round.depth, end, 0);
  }

  // --- The sagging bay: its ties to the top rail have gone, and the mesh has
  // slumped and bellied out the far side, the way the wind and the bags push it.
  const sagGeo = sheet(SAG.from, SAG.to, MESH_Y0, MESH_Y1, 24, 8);
  const sagRest = sagGeo.attributes.position.array.slice();
  if (NEW_WEATHER) sagGeo.setAttribute('wxRest', new THREE.BufferAttribute(sagRest, 3));
  group.add(new THREE.Mesh(sagGeo, mesh));
  // Where a point of that bay ends up when it has sagged by `sag` metres: [dy, dz].
  const slump = (x, y, sag) => {
    const u = THREE.MathUtils.clamp((x - SAG.from) / (SAG.to - SAG.from), 0, 1);
    const v = THREE.MathUtils.clamp((y - MESH_Y0) / (MESH_Y1 - MESH_Y0), 0, 1);
    // Deepest a little off the middle; nothing at the posts or along the ground.
    const across = Math.sin(Math.PI * u ** 0.8) ** 0.9;
    return [-sag * across * v ** 1.6, -sag * across * (1.1 * Math.sin(Math.PI * v ** 0.85) + 0.55 * v)];
  };
  const riders = []; // things hanging on that bay, which go with it: { obj, x, y, z }
  let sagNow = -1;
  function setSag(sag) {
    if (Math.abs(sag - sagNow) < 0.002) return;
    sagNow = sag;
    const pos = sagGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = sagRest[i * 3];
      const y = sagRest[i * 3 + 1];
      const [dy, dz] = slump(x, y, sag);
      pos.setXYZ(i, x, y + dy, dz);
    }
    pos.needsUpdate = true;
    sagGeo.computeVertexNormals();
    for (const rider of riders) {
      const [dy, dz] = slump(rider.x, rider.y, sag);
      rider.obj.position.set(rider.x, rider.y + dy, rider.z + dz);
    }
  }
  const rides = (obj) => {
    const { x, y, z } = obj.position;
    if (x > SAG.from && x < SAG.to) riders.push({ obj, x, y, z });
  };

  // --- The cut. Someone has been through with bolt cutters: down beside the gate
  // post and across, leaving a flap that hangs from its far edge and gets pushed
  // further back every time something goes through.
  const FLAP = { w: HOLE.x1 - HOLE.x0, h: HOLE.top - MESH_Y0, cols: 7, rows: 3 };
  const flapGeo = new THREE.PlaneGeometry(FLAP.w, FLAP.h, FLAP.cols, FLAP.rows);
  {
    // Its pattern is the fence's, so before the cut it is just more fence.
    const pos = flapGeo.attributes.position;
    const uv = flapGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (HOLE.x0 + FLAP.w / 2 + pos.getX(i)) / DIAMOND, (MESH_Y0 + FLAP.h / 2 + pos.getY(i)) / DIAMOND);
    }
    if (NEW_WEATHER) {
      noMasks(flapGeo).setAttribute('wxRest', pos.clone().applyMatrix4(new THREE.Matrix4().makeTranslation(HOLE.x0 + FLAP.w / 2, MESH_Y0 + FLAP.h / 2, 0)));
    }
  }
  const flap = new THREE.Mesh(flapGeo, mesh);
  flap.frustumCulled = false;
  group.add(flap);
  // `open` (radians) is how far the free edge has been bent back.
  function setFlap(open) {
    const pos = flapGeo.attributes.position;
    const step = FLAP.w / FLAP.cols;
    for (let row = 0; row <= FLAP.rows; row++) {
      const v = 1 - row / FLAP.rows; // PlaneGeometry lists its top row first
      // Walk out from the hinge toward the post, bending as we go. The bottom,
      // which nothing holds, curls further than the top.
      let x = HOLE.x1;
      let z = 0;
      for (let k = 0; k <= FLAP.cols; k++) {
        const col = FLAP.cols - k; // column 0 is at the post
        const s = k / FLAP.cols;
        if (k) {
          const bend = open * s ** 0.7 * (1.15 - 0.3 * v);
          x -= step * Math.cos(bend);
          z -= step * Math.sin(bend);
        }
        // The cut top corner droops.
        const y = MESH_Y0 + FLAP.h * v - 0.09 * Math.min(1, open) * s * s * v;
        pos.setXYZ(row * (FLAP.cols + 1) + col, x, y, z);
      }
    }
    pos.needsUpdate = true;
    flapGeo.computeVertexNormals();
  }
  setFlap(0);
  // Hinges, and the pin the latch drops over.
  for (const y of [0.2, height - 0.14]) frame.push(masks(tube(0.012, 0.07)).translate(hingeX - 0.04, y, 0));
  frame.push(masks(rail(0.008, 0.07)).translate(latchX + 0.04, height - 0.2, 0));
  group.add(castsShadow(new THREE.Mesh(mergeGeometries(frame), steel)));
  // The steel, then the things hung on it; each ages with the fence (see setDecay).
  const layers = [worn(group, NEW_FENCE, [0.45, 0.6, 0], { seed: 3, span: 0.9 })];

  // The gate: a tube frame hinged at its origin and reaching along +x, with a fork
  // latch on its free end.
  const leafWidth = gateWidth - 0.09;
  const h = height - 0.1;
  const leafParts = [
    tube(0.016, h).translate(0.02, h / 2 + 0.06, 0),
    tube(0.016, h).translate(leafWidth, h / 2 + 0.06, 0),
    rail(0.016, leafWidth).translate(leafWidth / 2, 0.06, 0),
    rail(0.016, leafWidth).translate(leafWidth / 2, h + 0.06, 0),
    new THREE.TorusGeometry(0.03, 0.006, 6, 12, Math.PI).rotateZ(-Math.PI / 2).translate(leafWidth + 0.03, height - 0.2, 0),
    new THREE.BoxGeometry(0.05, 0.035, 0.012).translate(leafWidth, height - 0.2, 0.012),
  ];
  const leaf = new THREE.Group();
  const fill = new THREE.Mesh(sheet(0, leafWidth, 0.06, h + 0.06), mesh);
  leaf.add(castsShadow(new THREE.Mesh(mergeGeometries(leafParts), steel)), fill);
  leaf.position.x = hingeX - 0.04;
  // Turned right round it would lie shut across the opening; a bit less and it
  // stands open, swung back into the yard.
  leaf.rotation.set(0, Math.PI - open, 0.012);
  group.add(leaf);

  // --- Signs. Each is a tin plate with its own lettering.
  const plate = (w, h, draw) =>
    new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({
        ...madeOf('paintedSteel'),
        roughness: 0.6,
        metalness: 0.3,
        side: THREE.DoubleSide,
        map: canvasTexture(256, Math.round((256 * h) / w), (ctx, cw, ch) => {
          ctx.textAlign = 'center';
          draw(ctx, cw, ch);
          stains(ctx, cw, ch, { count: 9, size: 26, color: [120, 62, 28], alpha: 0.6 });
          stains(ctx, cw, ch, { count: 5, size: 40, color: [206, 178, 134], alpha: 0.5 });
        }),
      }),
    );
  const paint = (ctx, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
  };
  const border = (ctx, w, h, color, inset = 8) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 8;
    ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  };
  const text = (ctx, words, x, y, size, color) => {
    ctx.fillStyle = color;
    ctx.font = `bold ${size}px sans-serif`;
    ctx.fillText(words, x, y);
  };

  // The one nobody reads, wired to the gate facing out.
  const noDumping = plate(0.5, 0.34, (ctx, w, h) => {
    paint(ctx, w, h, '#ece8dc');
    border(ctx, w, h, '#b3261c');
    text(ctx, 'NO', w / 2, 62, 44, '#b3261c');
    text(ctx, 'DUMPING', w / 2, 108, 44, '#b3261c');
    text(ctx, 'VIOLATORS WILL BE FINED', w / 2, 142, 13, '#2a2a2a');
  });
  noDumping.position.set(leafWidth / 2, 0.52, -0.03);
  noDumping.rotation.set(0, Math.PI, 0.05);
  leaf.add(noDumping);
  layers.push(worn(leaf, NEW_FENCE, [0.4, 0.6, 0], { seed: 11 }));

  // The rest hang along the fence: [x, height, lean, plate].
  const hung = [
    [
      gateCenter + gateWidth / 2 + 0.75,
      0.62,
      -0.04,
      plate(0.46, 0.3, (ctx, w, h) => {
        paint(ctx, w, h, '#b3261c');
        border(ctx, w, h, '#f2efe6');
        text(ctx, 'KEEP', w / 2, 78, 62, '#f2efe6');
        text(ctx, 'OUT', w / 2, 142, 62, '#f2efe6');
      }),
    ],
    [
      gateCenter - gateWidth / 2 - 1.9,
      0.66,
      0.03,
      plate(0.5, 0.36, (ctx, w, h) => {
        paint(ctx, w, h, '#f2efe6');
        ctx.fillStyle = '#b3261c';
        ctx.fillRect(0, 0, w, 62);
        text(ctx, 'DANGER', w / 2, 46, 42, '#f2efe6');
        text(ctx, 'SOFT', w / 2, 112, 44, '#1e1e1e');
        text(ctx, 'GROUND', w / 2, 158, 44, '#1e1e1e');
      }),
    ],
    [
      gateCenter - gateWidth / 2 - 3.6,
      0.6,
      -0.06,
      plate(0.52, 0.34, (ctx, w, h) => {
        paint(ctx, w, h, '#f2efe6');
        border(ctx, w, h, '#1e1e1e', 6);
        text(ctx, 'PRIVATE', w / 2, 58, 38, '#1e1e1e');
        text(ctx, 'PROPERTY', w / 2, 98, 38, '#1e1e1e');
        ctx.fillStyle = '#b3261c';
        ctx.fillRect(20, 112, w - 40, 36);
        text(ctx, 'NO TRESPASSING', w / 2, 138, 22, '#f2efe6');
      }),
    ],
    [
      gateCenter + gateWidth / 2 + 3.5,
      0.64,
      0.05,
      plate(0.46, 0.32, (ctx, w, h) => {
        paint(ctx, w, h, '#e8c62e');
        border(ctx, w, h, '#1e1e1e');
        text(ctx, 'BEWARE', w / 2, 70, 46, '#1e1e1e');
        text(ctx, 'OF THE DOG', w / 2, 124, 34, '#1e1e1e');
      }),
    ],
    [
      // One has lost a fixing and hangs by a corner.
      gateCenter + gateWidth / 2 + 5.3,
      0.5,
      0.62,
      plate(0.44, 0.28, (ctx, w, h) => {
        paint(ctx, w, h, '#b3261c');
        border(ctx, w, h, '#f2efe6');
        text(ctx, 'KEEP OUT', w / 2, 96, 44, '#f2efe6');
      }),
    ],
    [
      gateCenter - gateWidth / 2 - 5.6,
      0.6,
      0.02,
      plate(0.5, 0.26, (ctx, w, h) => {
        paint(ctx, w, h, '#f2efe6');
        text(ctx, 'POST NO BILLS', w / 2, 82, 30, '#1e1e1e');
      }),
    ],
  ];
  // Only those there is fence for.
  hung.splice(0, hung.length, ...hung.filter(([x]) => x > start + 0.3 && x < end - 0.3));
  for (const [x, y, lean, sign] of hung) {
    sign.position.set(x, y, 0.03);
    sign.rotation.z = lean;
    group.add(sign);
    rides(sign);
    layers.push(worn(sign, NEW_FENCE, [0.4, 0.9, 0]));
  }
  const gateRest = leaf.rotation.y;

  // --- Litter the wind has pinned against the mesh: scraps of paper and a couple of
  // carrier bags, each caught by its top edge and free to flap below it.
  const paperMats = ['#e9e4d4', '#d9d0b8', '#c9b48a', '#dfe6ea', '#e6c9c2'].map(
    (color) => new THREE.MeshStandardMaterial({ ...madeOf('paper'), color, roughness: 0.95, side: THREE.DoubleSide }),
  );
  const bagMat = new THREE.MeshStandardMaterial({ ...madeOf('bag'), color: '#eef0ee', roughness: 0.5, transparent: true, opacity: 0.82, side: THREE.DoubleSide });
  // A sheet hanging down from its top edge, curled a little.
  const scrapGeo = (w, h) => {
    const geo = new THREE.PlaneGeometry(w, h, 3, 4).translate(0, -h / 2, 0);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = -pos.getY(i) / h;
      pos.setZ(i, 0.03 * t * t + rand(-0.006, 0.006) + 0.015 * Math.sin((pos.getX(i) / w) * 5));
    }
    geo.computeVertexNormals();
    return geo;
  };
  const snagged = [];
  for (let i = 0; i < 9; i++) {
    let x;
    do x = rand(Math.max(-6.5, start + 0.2), Math.min(5.6, end - 0.2));
    while (Math.abs(x - gateCenter) < gateWidth / 2 + 0.3);
    const isBag = i < 2;
    const mesh = isBag
      ? new THREE.Mesh(scrapGeo(rand(0.22, 0.3), rand(0.26, 0.36)), bagMat)
      : new THREE.Mesh(scrapGeo(rand(0.1, 0.2), rand(0.1, 0.24)), pick(paperMats));
    mesh.castShadow = true;
    const pivot = new THREE.Group();
    // Most of it is on the near side, where the wind blows it against the fence.
    const side = Math.random() < 0.8 ? 1 : -1;
    pivot.position.set(x, rand(0.25, height - 0.08), side * 0.012);
    pivot.rotation.set(0, side < 0 ? Math.PI : 0, rand(-0.5, 0.5));
    pivot.add(mesh);
    group.add(pivot);
    rides(pivot);
    worn(mesh, rand(0.4, 0.75), [0.35, 0.9, 0]);
    snagged.push({ mesh, speed: rand(3, 7), phase: rand(0, 6.28), loose: isBag ? 0.5 : 0.28 });
  }

  // --- Christmas lights, put up one December and never taken down. Two strings on
  // the yard side, hooked over the top rail wherever was easiest: the hooks are
  // unevenly spaced, some have slipped down the mesh, one stretch has come off
  // altogether, and the far end lies on the ground with half its bulbs dead.
  const LIGHTS_Z = 0.05;
  const GROUND = 0.055; // the drift along the foot of the fence
  const BULB_COLORS = ['#ff2412', '#12c93a', '#1c56ff', '#ff8a0c', '#ffd018'].map((c) => new THREE.Color(c));
  const DEAD = new THREE.Color(0.1, 0.1, 0.09);
  const bulbs = []; // { at, tilt, color, dead, faulty }
  const wires = [];

  // One string through a list of hooks [x, y]; `tail` adds a loose end lying on the
  // ground beyond the last hook, toward +x or -x.
  const lightString = (hooks, { tail = 0, deadTail = true, faulty = null } = {}) => {
    const pts = [];
    for (let i = 0; i < hooks.length - 1; i++) {
      const [ax, ay] = hooks[i];
      const [bx, by] = hooks[i + 1];
      const span = Math.abs(bx - ax);
      // Slack is whatever was left over: sometimes taut, sometimes a deep loop.
      const sag = span * (Math.random() < 0.3 ? rand(0.3, 0.55) : rand(0.05, 0.2));
      const steps = Math.max(3, Math.round(span / 0.14));
      for (let k = 0; k < steps; k++) {
        const t = k / steps;
        const y = ay + (by - ay) * t - 4 * sag * t * (1 - t);
        // Where it reaches the ground it lies out in the sand, away from the fence.
        const onGround = Math.max(0, GROUND - y);
        pts.push(new THREE.Vector3(ax + (bx - ax) * t, Math.max(y, GROUND), LIGHTS_Z + Math.min(0.3, onGround * 0.9) + rand(-0.006, 0.006)));
      }
    }
    const [lx, ly] = hooks[hooks.length - 1];
    pts.push(new THREE.Vector3(lx, ly, LIGHTS_Z));
    const hung = pts.length;
    if (tail) {
      // Off the last hook, down to the ground, and away in lazy loops.
      const dir = Math.sign(tail);
      const length = Math.abs(tail);
      for (let d = 0.12; d < length; d += 0.12) {
        const drop = Math.min(1, d / 0.5);
        pts.push(
          new THREE.Vector3(
            lx + dir * d * 0.8,
            Math.max(GROUND - 0.02, ly * (1 - drop) ** 2),
            LIGHTS_Z + 0.04 + drop * (0.16 + 0.12 * Math.sin(d * 4.5)) + (d / length) * 0.12,
          ),
        );
      }
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    wires.push(new THREE.TubeGeometry(curve, pts.length * 3, 0.0032, 5));
    const count = Math.floor(curve.getLength() / 0.105);
    const hungShare = (hung - 1) / (pts.length - 1);
    for (let i = 1; i < count; i++) {
      const u = i / count;
      const at = curve.getPointAt(u);
      const lying = at.y < GROUND + 0.03;
      bulbs.push({
        at,
        // Hanging ones point roughly down; ones on the ground lie flat.
        tilt: lying ? [rand(1.2, 1.7) * pick([-1, 1]), rand(0, 6.28)] : [rand(-1.1, 1.1), rand(0, 6.28)],
        color: BULB_COLORS[(i + ((Math.random() * 1.3) | 0)) % BULB_COLORS.length],
        dead: (deadTail && u > hungShare - 0.04) || Math.random() < 0.07,
        faulty: faulty !== null && Math.abs(at.x - faulty) < 0.75,
      });
    }
  };

  // Hooks along a run of fence from `from` to `to`, with one stretch that has dropped.
  const hooksAlong = (from, to, dropped) => {
    const dir = Math.sign(to - from);
    const hooks = [];
    for (let x = from; (to - x) * dir > 0.35; x += dir * rand(0.5, 1.25)) {
      const fallen = Math.abs(x - dropped) < 0.7;
      if (fallen && hooks.length) continue; // no hook here: the string hangs to the ground
      const slipped = Math.random() < 0.22;
      hooks.push([x, slipped ? rand(0.42, 0.72) : height + 0.022]);
    }
    hooks.push([to, height + 0.04]);
    return hooks;
  };
  // Each starts with a bit hanging down the gate post, and wanders off along the rail.
  lightString([[latchX - 0.045, 0.34], [latchX - 0.04, height + 0.05], ...hooksAlong(latchX - 0.5, Math.max(-6.9, start + 0.1), -3.2)], { deadTail: false, faulty: -4.9 });
  lightString([[hingeX + 0.045, 0.5], [hingeX + 0.04, height + 0.05], ...hooksAlong(hingeX + 0.45, Math.min(3.5, end - 0.1), 99)], { tail: 1.5 });

  const glow = { value: 0 };
  const bulbMat = new THREE.MeshStandardMaterial({ roughness: 0.22 });
  bulbMat.onBeforeCompile = (shader) => {
    shader.uniforms.uBulbGlow = glow;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uBulbGlow;')
      // Each bulb shines in its own colour.
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += max(vColor.rgb - 0.12, 0.0) * uBulbGlow; // dead bulbs stay dark');
  };
  // A bulb hangs from the origin: a stubby socket, then the glass.
  const glassGeo = new THREE.SphereGeometry(1, 8, 6).scale(0.0115, 0.02, 0.0115).translate(0, -0.03, 0);
  const socketGeo = new THREE.CylinderGeometry(0.0062, 0.0062, 0.016, 6).translate(0, -0.008, 0);
  const glass = new THREE.InstancedMesh(glassGeo, bulbMat, bulbs.length);
  const sockets = new THREE.InstancedMesh(socketGeo, new THREE.MeshStandardMaterial({ color: '#1b3a22', roughness: 0.6 }), bulbs.length);
  // The soft halo round each lit bulb.
  const haloColor = new THREE.Float32BufferAttribute(new Float32Array(bulbs.length * 3), 3);
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(bulbs.length * 3), 3));
  haloGeo.setAttribute('color', haloColor);
  const haloMat = new THREE.PointsMaterial({
    map: softDotTexture(),
    size: 0.2,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const halos = new THREE.Points(haloGeo, haloMat);
  halos.frustumCulled = false;
  halos.visible = false;
  {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const one = new THREE.Vector3(1, 1, 1);
    const tip = new THREE.Vector3();
    bulbs.forEach((bulb, i) => {
      q.setFromEuler(e.set(bulb.tilt[0], bulb.tilt[1], 0, 'YXZ'));
      m.compose(bulb.at, q, one);
      glass.setMatrixAt(i, m);
      sockets.setMatrixAt(i, m);
      glass.setColorAt(i, bulb.dead ? DEAD : bulb.color);
      tip.set(0, -0.03, 0).applyQuaternion(q).add(bulb.at);
      haloGeo.attributes.position.setXYZ(i, tip.x, tip.y, tip.z);
      if (!bulb.dead) haloColor.setXYZ(i, bulb.color.r, bulb.color.g, bulb.color.b);
    });
  }
  const faulty = bulbs.map((bulb, i) => (bulb.faulty && !bulb.dead ? i : -1)).filter((i) => i >= 0);
  glass.frustumCulled = sockets.frustumCulled = false;
  const wire = new THREE.Mesh(mergeGeometries(wires), new THREE.MeshStandardMaterial({ color: '#17301d', roughness: 0.7 }));
  group.add(wire, sockets, glass, halos);

  // What the bulbs throw on the sand. These stay in the scene, dark, all day.
  const pools = [
    [-4.4, '#ff9a5a'],
    [-1.6, '#ffb070'],
    [2.2, '#ff8f6a'],
  ].map(([x, color]) => {
    const light = new THREE.PointLight(color, 0, 3.4, 2);
    light.position.set(x, 0.55, 0.3);
    group.add(light);
    return light;
  });
  const POOL_POWER = 0.55;
  const scratch = new THREE.Color();

  // --- The gate's swing. Left alone it stands open and stirs in the wind. Pushed
  // shut it drops against the latch post, but the latch no longer catches: after a
  // while a gust gets behind it and throws it open again.
  const SHUT = Math.PI;
  const gate = { state: 'open', angle: gateRest, speed: 0, hold: 0 };
  let lastTime = null;

  function swingGate(time, dt, gust) {
    if (gate.state === 'closing') {
      gate.speed = Math.min(3.4, gate.speed + 10 * dt);
      gate.angle += gate.speed * dt;
      if (gate.angle >= SHUT) {
        gate.angle = SHUT;
        if (gate.speed > 0.7) gate.speed *= -0.32; // it bounces off the post
        else {
          gate.state = 'closed';
          gate.speed = 0;
          gate.hold = rand(7, 11);
        }
      }
    } else if (gate.state === 'closed') {
      gate.hold -= dt;
      // It rattles against the post while the wind works on it.
      gate.angle = SHUT - Math.max(0, gust - 0.3) * 0.022 * (0.5 + 0.5 * Math.sin(time * 12));
      if ((gate.hold < 0 && gust > 0.55) || gate.hold < -9) {
        gate.state = 'open';
        gate.speed = -(1.6 + 1.6 * gust); // the gust that does it
      }
    } else {
      // On its hinges: pulled back to where it hangs, pushed about by the wind.
      const target = gateRest + gust * (0.07 * Math.sin(time * 0.9) + 0.025 * Math.sin(time * 2.3));
      gate.speed += (-13 * (gate.angle - target) - 1.9 * gate.speed) * dt;
      gate.angle = Math.min(SHUT, gate.angle + gate.speed * dt);
    }
    leaf.rotation.y = gate.angle;
  }

  return {
    group,
    posts,
    z,
    gate: leaf,
    get gateShut() {
      return gate.state !== 'open' || gate.angle > SHUT - 0.5;
    },
    // Push the gate shut. Returns false if it already is, or is on its way.
    // 0..1: how far the fence has decayed. Rust climbs the steel, one bay sags, and
    // the cut beside the gate is made and then worked wider.
    setDecay(amount) {
      rust.value = THREE.MathUtils.clamp(amount, 0, 1);
      for (const layer of layers) if (layer) layer.age.value = NEW_FENCE + 0.28 * rust.value;
    },
    closeGate() {
      if (gate.state !== 'open') return false;
      gate.state = 'closing';
      gate.speed = Math.max(gate.speed, 0.4);
      return true;
    },
    // `gust` 0..1: how hard the wind is tugging at what is caught on the mesh.
    // `dayness` 0 (night) .. 1 (day): the lights come on as it gets dark.
    update(time, gust, dayness = 1) {
      const dt = lastTime === null ? 0 : Math.min(0.1, Math.max(0, time - lastTime));
      lastTime = time;
      swingGate(time, dt, gust);

      setSag(0.2 * smoothstep(0.15, 1, rust.value));
      // The flap is cut about a third of the way in, and stirs in the wind after that.
      const cut = smoothstep(0.3, 0.8, rust.value);
      setFlap(cut * (1.25 + gust * (0.14 * Math.sin(time * 4.3) + 0.08 * Math.sin(time * 9.7))));

      const lit = 1 - smoothstep(0.2, 0.5, dayness);
      glow.value = lit * 5;
      haloMat.opacity = lit * 0.5;
      halos.visible = lit > 0.01;
      pools.forEach((light, i) => (light.intensity = lit * POOL_POWER * (0.92 + 0.08 * Math.sin(time * 3.1 + i * 2))));
      if (lit > 0.01 && faulty.length) {
        // A bad joint: a run of bulbs that cuts out, worse when the wind shakes it.
        const on = Math.sin(time * 9.1) + Math.sin(time * 23.7 + 1.3) + Math.sin(time * 2.3) > -1.1 + 1.4 * gust ? 1 : 0.04;
        for (const i of faulty) {
          scratch.copy(bulbs[i].color).multiplyScalar(on);
          glass.setColorAt(i, on === 1 ? bulbs[i].color : scratch.lerp(DEAD, 0.5));
          haloColor.setXYZ(i, scratch.r * (on === 1 ? 1 : 0), scratch.g * (on === 1 ? 1 : 0), scratch.b * (on === 1 ? 1 : 0));
        }
        glass.instanceColor.needsUpdate = true;
        haloColor.needsUpdate = true;
      }
      for (const scrap of snagged) {
        scrap.mesh.rotation.x = (0.1 + Math.sin(time * scrap.speed + scrap.phase) * scrap.loose) * (0.25 + gust);
      }
      // Signs rattle on their wires; the one hanging by a corner swings freely.
      hung.forEach(([, , lean, sign], i) => {
        const hanging = lean > 0.5;
        sign.rotation.z = lean + gust * (hanging ? 0.22 * Math.sin(time * 2.1) : 0.02 * Math.sin(time * 9 + i));
      });
    },
  };
}

// ---------------------------------------------------------------- poles

const POLE_HEIGHT = 5.0;
const ARM_Y = POLE_HEIGHT - 0.45;
const WIRE_OFFSETS = [-0.75, 0, 0.75]; // along the crossarm

function poleParts() {
  const timber = [
    new THREE.CylinderGeometry(0.095, 0.14, POLE_HEIGHT, 12).translate(0, POLE_HEIGHT / 2, 0),
    // The line runs along x, so the crossarm lies along z.
    new THREE.BoxGeometry(0.11, 0.09, 1.8).translate(0.1, ARM_Y, 0),
    new THREE.BoxGeometry(0.03, 0.62, 0.03).rotateX(0.95).translate(0.12, ARM_Y - 0.25, 0.3),
    new THREE.BoxGeometry(0.03, 0.62, 0.03).rotateX(-0.95).translate(0.12, ARM_Y - 0.25, -0.3),
  ];
  const insulators = WIRE_OFFSETS.map((z) =>
    new THREE.CylinderGeometry(0.03, 0.045, 0.1, 8).translate(0.1, ARM_Y + 0.095, z),
  );
  return [mergeGeometries(timber), mergeGeometries(insulators)];
}

function flyer(draw) {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 0.27),
    new THREE.MeshStandardMaterial({
      ...madeOf('paper'),
      roughness: 0.95,
      map: canvasTexture(128, 172, (ctx, w, h) => {
        ctx.fillStyle = '#e6dfc8';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#2a2a2a';
        ctx.textAlign = 'center';
        draw(ctx, w, h);
        // Tear-off tabs along the bottom, some already gone.
        for (let x = 4; x < w; x += 14) if (Math.random() < 0.65) ctx.fillRect(x, h - 26, 1, 26);
        stains(ctx, w, h, { count: 6, size: 30, color: [150, 120, 70], alpha: 0.45 });
      }),
    }),
  );
}

// A line of utility poles along x. The one at `x` carries a yard lamp that comes
// on as it gets dark.
export function createPoles({ x = -4.6, z = -1.3, spacing = 13, before = 2, after = 2 } = {}) {
  const group = new THREE.Group();
  const woodMap = woodTexture(128, 512);
  woodMap.wrapT = THREE.RepeatWrapping;
  woodMap.repeat.set(1, 2);
  const wood = new THREE.MeshStandardMaterial({ ...madeOf('wood'), map: woodMap, roughness: 0.95 });
  const ceramic = new THREE.MeshStandardMaterial({ ...madeOf('ceramic'), color: '#3a2a22', roughness: 0.25 });

  const xs = [];
  const parts = poleParts();
  for (let k = -before; k <= after; k++) {
    const pole = new THREE.Group();
    pole.add(castsShadow(new THREE.Mesh(parts[0], wood)), castsShadow(new THREE.Mesh(parts[1], ceramic)));
    worn(pole, 0.42, [0.3, 0.8, 0]);
    pole.position.set(x + k * spacing, 0, z);
    pole.rotation.y = rand(-0.06, 0.06);
    group.add(pole);
    xs.push(x + k * spacing);
  }

  // Wires sag between each pair of poles.
  const wire = new THREE.LineBasicMaterial({ color: 0x141414 });
  for (let k = 0; k < xs.length - 1; k++) {
    for (const dz of WIRE_OFFSETS) {
      const points = [];
      for (let i = 0; i <= 20; i++) {
        const t = i / 20;
        points.push(new THREE.Vector3(xs[k] + 0.1 + (xs[k + 1] - xs[k]) * t, ARM_Y + 0.15 - 0.75 * 4 * t * (1 - t), z + dz));
      }
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), wire));
    }
  }

  // --- The lamp: an arm reaching out over the yard, an enamel shade, a bare bulb.
  const lamp = new THREE.Group();
  lamp.position.set(x, 0, z);
  const arm = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0.09, 3.0, 0),
    new THREE.Vector3(0.75, 3.5, 0.18),
    new THREE.Vector3(1.3, 3.3, 0.4),
  );
  const metal = weatheredMaterial(
    { w: 128, h: 128, base: [58, 82, 70], rough: 0.5, metal: 0.4, density: 2, size: 1.2, haze: 0.1, scratches: 10 },
    { ...madeOf('paintedSteel'), side: THREE.DoubleSide },
  );
  const head = new THREE.Vector3(1.3, 3.3, 0.4);
  const shade = new THREE.LatheGeometry(
    [[0.025, 0.11], [0.05, 0.1], [0.09, 0.06], [0.21, 0.0], [0.225, -0.02]].map(([r, y]) => new THREE.Vector2(r, y)),
    20,
  ).translate(head.x, head.y - 0.06, head.z);
  const fitting = new THREE.Group();
  fitting.add(
    castsShadow(new THREE.Mesh(mergeGeometries([new THREE.TubeGeometry(arm, 14, 0.02, 6), new THREE.CylinderGeometry(0.11, 0.11, 0.05, 10).translate(0, 3.0, 0)]), metal)),
    new THREE.Mesh(shade, metal),
  );
  worn(fitting, 0.65, [0.35, 0.8, 0], { seed: 5, span: 0.6 });
  lamp.add(fitting);
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: '#ffcf8a', emissiveIntensity: 0.1, roughness: 0.3 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), bulbMat);
  bulb.position.set(head.x, head.y - 0.1, head.z);
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: softDotTexture(64),
      color: '#ffd9a0',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  glow.position.copy(bulb.position);
  glow.scale.setScalar(1.1);
  const light = new THREE.SpotLight('#ffd6a0', 0, 0, 1.05, 0.75, 1.7);
  light.position.copy(bulb.position);
  light.target.position.set(head.x + 0.9, 0, head.z + 1.1);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.camera.near = 0.4;
  light.shadow.camera.far = 14;
  light.shadow.bias = -0.0006;
  light.visible = false;
  lamp.add(bulb, glow, light, light.target);

  // The light itself, made visible by the dust in the air: a faint cone from the
  // bulb to the ground, brightest at the top.
  const beamHeight = bulb.position.y;
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(1.9, beamHeight, 40, 1, true).translate(0, -beamHeight / 2, 0),
    new THREE.MeshBasicMaterial({
      color: '#ffd9a0',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
      // Clear at the bottom, with uneven streaks down it.
      map: canvasTexture(128, 128, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        for (let x = 0; x < w; x += 2) {
          const g = ctx.createLinearGradient(0, 0, 0, h);
          const strength = 0.35 + 0.65 * Math.random();
          g.addColorStop(0, `rgba(255, 255, 255, ${0.5 * strength})`);
          g.addColorStop(0.5, `rgba(255, 255, 255, ${0.14 * strength})`);
          g.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(x, 0, 2, h);
        }
      }),
    }),
  );
  beam.position.copy(bulb.position);
  // Point it the way the lamp is aimed.
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), light.target.position.clone().sub(bulb.position).normalize());
  beam.renderOrder = 3;
  lamp.add(beam);

  // Motes drifting through the beam, and moths that cannot leave the bulb alone.
  const spark = softDotTexture(32, 0.3);
  const MOTES = 50;
  const moteSeeds = Array.from({ length: MOTES }, () => ({ a: rand(0, 6.28), r: Math.sqrt(Math.random()), y: Math.random(), speed: rand(0.02, 0.07), sway: rand(0.5, 1.5) }));
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3));
  const lampMotes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({ color: '#ffe2b4', size: 0.022, map: spark, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  lampMotes.frustumCulled = false;
  const MOTHS = 6;
  const mothSeeds = Array.from({ length: MOTHS }, () => ({ r: rand(0.12, 0.42), f: [rand(3, 7), rand(3, 7), rand(3, 7)], p: [rand(0, 6.28), rand(0, 6.28), rand(0, 6.28)] }));
  const mothGeo = new THREE.BufferGeometry();
  mothGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTHS * 3), 3));
  const moths = new THREE.Points(
    mothGeo,
    new THREE.PointsMaterial({ color: '#f3e9d2', size: 0.04, map: spark, transparent: true, opacity: 0, depthWrite: false }),
  );
  moths.frustumCulled = false;
  lamp.add(lampMotes, moths);
  const aim = light.target.position.clone().sub(bulb.position).normalize();

  // Notices stapled to the pole at eye level.
  const lost = flyer((ctx, w) => {
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('LOST', w / 2, 30);
    ctx.fillStyle = '#8f8a7c';
    ctx.fillRect(24, 40, w - 48, 62);
    ctx.fillStyle = '#2a2a2a';
    ctx.font = '10px sans-serif';
    ctx.fillText('GREY CAT · ANSWERS TO', w / 2, 118);
    ctx.fillText('"PARCEL"', w / 2, 131);
  });
  lost.position.set(-0.02, 1.55, 0.128);
  lost.rotation.z = 0.06;
  const sale = flyer((ctx, w) => {
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('YARD', w / 2, 34);
    ctx.fillText('SALE', w / 2, 60);
    ctx.font = '11px sans-serif';
    ctx.fillText('EVERYTHING', w / 2, 86);
    ctx.fillText('MUST GO', w / 2, 100);
  });
  sale.position.set(0.03, 1.22, 0.132);
  sale.rotation.z = -0.09;
  worn(lost, 0.75, [0.4, 0.9, 0]);
  worn(sale, 0.6, [0.4, 0.9, 0]);
  lamp.add(lost, sale);
  group.add(lamp);

  const LAMP_POWER = 34;

  return {
    group,
    base: { x, z },
    // `dayness` 0 (night) .. 1 (day), `time` in seconds for the flicker.
    update(dayness, time) {
      const on = 1 - smoothstep(0.2, 0.5, dayness);
      // An old fitting: mostly steady, with the odd stutter.
      const stutter = Math.sin(time * 1.3) * Math.sin(time * 0.37) > 0.93 ? 0.5 + 0.5 * Math.sin(time * 70) : 1;
      const level = on * (0.95 + 0.05 * Math.sin(time * 23)) * stutter;
      light.visible = level > 0.01;
      light.intensity = level * LAMP_POWER;
      bulbMat.emissiveIntensity = 0.1 + level * 6;
      glow.material.opacity = level * 0.55;

      beam.visible = lampMotes.visible = moths.visible = level > 0.01;
      if (!beam.visible) return;
      beam.material.opacity = level * 0.34;
      lampMotes.material.opacity = level * 0.8;
      moths.material.opacity = level;
      // Motes sink slowly down the beam and start again at the top.
      const motePos = moteGeo.attributes.position;
      moteSeeds.forEach((mote, i) => {
        const down = (mote.y + time * mote.speed) % 1;
        const along = down * beamHeight * 0.92;
        const wide = down * 1.6 * mote.r;
        const a = mote.a + Math.sin(time * 0.3 * mote.sway) * 0.6;
        motePos.setXYZ(i, bulb.position.x + aim.x * along + Math.cos(a) * wide, bulb.position.y + aim.y * along, bulb.position.z + aim.z * along + Math.sin(a) * wide);
      });
      motePos.needsUpdate = true;
      // Moths: tight, erratic loops round the bulb.
      const mothPos = mothGeo.attributes.position;
      mothSeeds.forEach((moth, i) => {
        mothPos.setXYZ(
          i,
          bulb.position.x + Math.sin(time * moth.f[0] + moth.p[0]) * moth.r,
          bulb.position.y - 0.05 + Math.sin(time * moth.f[1] * 1.3 + moth.p[1]) * moth.r * 0.6,
          bulb.position.z + Math.cos(time * moth.f[2] + moth.p[2]) * moth.r,
        );
      });
      mothPos.needsUpdate = true;
    },
  };
}
