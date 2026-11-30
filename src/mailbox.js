import * as THREE from 'three';
import { madeOf, weatheredMaterial, woodTexture } from './props/wear.js';
import { shadows, smoothstep } from './util.js';
import { weatherLayer } from './weather-layer.js';
import { NEW_WEATHER } from './weather-mode.js';

const W = 0.24; // body width
const HR = 0.13; // height of the straight part of the side walls
const HT = HR + W / 2; // total height
const L = 0.56; // body length (along z, door faces +z)
const T = 0.008; // wall thickness
const BASE = 1.08; // height of the underside of the body
const DOOR_DROOP = 0.15; // how far below level the open door hangs (radians)

// Cross-section of a classic tunnel-top mailbox.
function arch(width, inset = 0) {
  const r = width / 2 - inset;
  const s = new THREE.Shape();
  s.moveTo(-r, inset);
  s.lineTo(r, inset);
  s.lineTo(r, HR);
  s.absarc(0, HR, r, 0, Math.PI, false);
  s.lineTo(-r, inset);
  return s;
}

// Replace a geometry's UVs with a flat projection of its vertex positions.
function projectUV(geo, fn) {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const [u, v] = fn(pos.getX(i), pos.getY(i), pos.getZ(i));
    uv.setXY(i, u, v);
  }
  return geo;
}

// Split a non-indexed geometry in two: triangles with any corner passing test(x, y), and the rest.
function splitTriangles(geo, test) {
  if (geo.index) geo = geo.toNonIndexed();
  const names = ['position', 'normal', 'uv'];
  const out = [{}, {}];
  for (const part of out) for (const name of names) part[name] = [];
  const pos = geo.attributes.position;
  for (let t = 0; t < pos.count; t += 3) {
    let any = false;
    for (let k = 0; k < 3; k++) any ||= test(pos.getX(t + k), pos.getY(t + k));
    const part = out[any ? 0 : 1];
    for (const name of names) {
      const attr = geo.attributes[name];
      for (let k = 0; k < 3; k++) for (let c = 0; c < attr.itemSize; c++) part[name].push(attr.getComponent(t + k, c));
    }
  }
  return out.map((part) => {
    const g = new THREE.BufferGeometry();
    for (const name of names) {
      g.setAttribute(name, new THREE.Float32BufferAttribute(part[name], geo.attributes[name].itemSize));
    }
    return g;
  });
}

// How far a point of the cross-section lies in from the outer skin.
function depthIn(x, y) {
  return y <= HR ? Math.min(W / 2 - Math.abs(x), y) : W / 2 - Math.hypot(x, y - HR);
}

// Sun-bleached paint (in the old look; otherwise the weathering layer does it). Rust only takes hold where water sits and paint chips first:
// `weight` marks those places on each part's own texture.
const paint = (w, h, weight, density = 1) =>
  weatheredMaterial(
    {
      w,
      h,
      base: [50, 55, 62],
      rough: 0.58,
      metal: 0.3,
      density,
      size: 0.8,
      lo: 0.5,
      hi: 0.8,
      weight,
      streaks: 0.5,
      haze: 0.1,
      scratches: 40,
    },
    madeOf('paintedSteel'),
  );

// 1 at an edge, falling to 0 a short way in.
const near = (d, reach) => 1 - smoothstep(0, reach, d);

export function createMailbox() {
  const group = new THREE.Group();

  // Body texture runs back-to-front across the canvas and top-to-bottom down it:
  // rust creeps in from the door rim, the rear seam and along the bottom edge.
  const bodyMat = paint(
    512,
    256,
    (u, v) => Math.max(near(Math.min(u, 1 - u), 0.07), near(1 - v, 0.14) * 0.9, 0.012),
    2.2,
  );
  // Door and back plate: around the rim.
  const plateMat = paint(256, 256, (u, v) => Math.max(near(Math.min(u, 1 - u, v, 1 - v), 0.13), 0.01), 1.8);
  // The inside stays dry and out of the sun: plain paint, a little dust, no rust.
  const insideMat = weatheredMaterial({
    w: 128,
    h: 128,
    base: [62, 66, 72],
    rough: 0.6,
    metal: 0.3,
    density: 0,
    haze: 0.06,
    scratches: 30,
  });
  const wood = new THREE.MeshStandardMaterial({ ...madeOf('wood'), map: woodTexture(), roughness: 0.95 });
  const red = weatheredMaterial(
    {
      w: 128,
      h: 128,
      base: [178, 54, 40],
      rough: 0.6,
      metal: 0.25,
      density: 1,
      size: 0.6,
      lo: 0.5,
      hi: 0.8,
      weight: (u, v) => Math.max(near(Math.min(u, 1 - u, v, 1 - v), 0.2), 0.02),
      haze: 0.12,
      scratches: 6,
    },
    madeOf('paintedSteel'),
  );

  const sideUV = (x, y, z) => [z / L + 0.5, y / HT];
  const faceUV = (x, y) => [x / W + 0.5, y / HT];

  // Post, support board and brace.
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.06, 0.1), wood);
  post.position.set(0, 0.53, -0.05);
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.03, 0.46), wood);
  board.position.set(0, BASE - 0.015, 0);
  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 0.05), wood);
  brace.position.set(0, 0.9, 0.09);
  brace.rotation.x = 0.59;
  group.add(post, board, brace);

  // Hollow body: arch outline with an arch-shaped hole, extruded along z.
  const outline = arch(W);
  outline.holes.push(arch(W, T));
  const bodyGeo = new THREE.ExtrudeGeometry(outline, { depth: L, bevelEnabled: false, curveSegments: 24 });
  bodyGeo.translate(0, 0, -L / 2);
  // The inner walls and the lip of the opening come off as their own mesh so they can be clean.
  const [innerGeo, outerGeo] = splitTriangles(projectUV(bodyGeo, sideUV), (x, y) => depthIn(x, y) > T * 0.9);
  const body = new THREE.Mesh(outerGeo, bodyMat);
  const lining = new THREE.Mesh(innerGeo, insideMat);
  body.position.y = lining.position.y = BASE;
  group.add(body, lining);

  const backGeo = new THREE.ExtrudeGeometry(arch(W, T * 0.9), { depth: T, bevelEnabled: false, curveSegments: 24 });
  const back = new THREE.Mesh(projectUV(backGeo, faceUV), plateMat);
  back.position.set(0, BASE, -L / 2 + 0.002);
  const backLining = new THREE.Mesh(projectUV(new THREE.ShapeGeometry(arch(W, T + 0.0005), 24), faceUV), insideMat);
  backLining.position.set(0, BASE, -L / 2 + T + 0.003);
  group.add(back, backLining);

  // Door, hinged along the bottom front edge and hanging open.
  const doorPivot = new THREE.Group();
  doorPivot.position.set(0, BASE, L / 2 + 0.001);
  doorPivot.rotation.x = Math.PI / 2 + DOOR_DROOP;
  const doorGeo = new THREE.ExtrudeGeometry(arch(W + 0.008), { depth: T, bevelEnabled: false, curveSegments: 24 });
  const door = new THREE.Mesh(projectUV(doorGeo, faceUV), plateMat);
  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.02), plateMat);
  latch.position.set(0, HT - 0.03, T + 0.01);
  // The face of the door that shuts against the inside.
  const doorLining = new THREE.Mesh(
    projectUV(new THREE.ShapeGeometry(arch(W + 0.008, 0.005), 24).rotateY(Math.PI), faceUV),
    insideMat,
  );
  doorLining.position.z = -0.0012;
  doorPivot.add(door, latch, doorLining);
  group.add(doorPivot);

  // The inside stays dry: it keeps its plain paint.
  const age = (root, options) => {
    if (!NEW_WEATHER) return;
    const layer = weatherLayer(root, { kindOf: (m) => m.userData.weather ?? null, ...options });
    layer.age.value = 0.62;
    layer.place.set(0.35, 0.8, 0);
  };
  age(group, { seed: 9, span: 0.6 });

  // Flag on the right-hand side: up when there is mail inside.
  const flagPivot = new THREE.Group();
  flagPivot.position.set(W / 2 + 0.007, BASE + 0.09, 0.06);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.19, 0.022), red);
  arm.position.y = 0.095;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.065, 0.09), red);
  plate.position.set(0, 0.158, -0.034);
  const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 12).rotateZ(Math.PI / 2), plateMat);
  flagPivot.add(arm, plate, rivet);
  age(flagPivot, { seed: 23 }); // on its own, so its marks turn with it
  flagPivot.rotation.x = Math.PI / 2;
  group.add(flagPivot);

  shadows(group);

  let flagTarget = Math.PI / 2;

  return {
    group,
    baseY: BASE, // the hinge line; the open door slopes down from here
    floorY: BASE + T,
    doorZ: L / 2,
    doorDroop: DOOR_DROOP,
    // Inside cross-section, measured up from the floor: straight walls to `wallTop`,
    // then a half-round of `innerRadius`.
    wallTop: HR - T,
    innerRadius: W / 2 - T,
    setFlag(up) {
      flagTarget = up ? 0 : Math.PI / 2;
    },
    update(dt) {
      const k = Math.min(1, dt * 6);
      flagPivot.rotation.x += (flagTarget - flagPivot.rotation.x) * k;
    },
  };
}
