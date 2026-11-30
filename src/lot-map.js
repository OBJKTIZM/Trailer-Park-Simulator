import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createWorld } from './world.js';
import { createMailbox } from './mailbox.js';
import { createTrashCan } from './trashcan.js';
import { createFence, createPoles } from './scenery.js';
import { createWaterMain } from './watermain.js';
import { createPackageSites } from './piles.js';
import { chainLinkTexture } from './textures.js';
import { makeFridge, makeWasher } from './props/appliances.js';
import { makeMattress, makeTelevision, makeTrolley, makeTyre } from './props/junk.js';
import { JUNK_ASSETS } from './props/junk/index.js';
import { deg, GATE_WIDTH, junkSpot, LID_ANGLE } from './layout.js';
import LAYOUT from './layout.json';

// A mock-up of the lot behind the gate, at /lot.html: a map to scale with the yard's
// real things on it, and the same plan stood up in the real world as plain blocks.
// It only reads the yard's files. The plan itself is kept in the browser; Copy
// gives it as text.
//
// The plan is in feet: x to the right, as in the yard, and y toward the camera from
// the fence line, so everything inside the lot has a negative y. That is also how the
// map is drawn.

const FT = 0.3048;
const FENCE_Z = LAYOUT.fence.z;
const GATE_X = LAYOUT.fence.gateX;
const GATE_FT = GATE_X / FT;
const FRONT_FENCE_FT = 0.92 / FT; // createFence's height
const TODAY_HALF = 16; // createFence's halfLength in the yard (m)
const KEY = 'entropy.lot';

// What the game covers as it stands. Mirrors world.js and main.js.
const LIVE_SAND = { x0: -7, x1: 6, z0: -5, z1: 5 };
const SHADOW_HALF = 6;
const CAMERA_REACH = 20;
const BOXES_AT_MOST = 46; // SINK.packages.softCap
const VIEW_Z = 0.2;
const VIEWS = { one: { left: -4.65, right: 3.35, front: 0 }, later: { left: -4.65, right: 7.4, front: 3.4 } };

const $ = (id) => document.getElementById(id);
const clamp = THREE.MathUtils.clamp;
const round = (v, step = 0.01) => Math.round(v / step) * step;
const worldX = (x) => x * FT;
const worldZ = (y) => FENCE_Z + y * FT;
const mapX = (x) => x / FT;
const mapY = (z) => (z - FENCE_Z) / FT;
const feet = (v) => {
  const inches = Math.round(Math.abs(v) * 12);
  const f = Math.floor(inches / 12);
  const i = inches % 12;
  return `${v < 0 && inches ? '−' : ''}${f}′${i ? ` ${i}″` : ''}`;
};

// ---------------------------------------------------------------- the plan

// w across, l deep, h high (for a house, to the eaves), in feet.
const KINDS = {
  house: { label: 'House', w: 24, l: 34, h: 9, color: '#c9b9a0' },
  trailer: { label: 'Trailer home', w: 14, l: 56, h: 11, color: '#b9c0bd' },
  porch: { label: 'Porch', w: 16, l: 6, h: 8.5, color: '#a98f6c' },
  shed: { label: 'Shed', w: 8, l: 10, h: 7, color: '#9c7d5b' },
  carport: { label: 'Carport', w: 12, l: 20, h: 8, color: '#8f979b' },
  car: { label: 'Car', w: 6, l: 15.5, h: 4.8, color: '#8c5a4a' },
  tree: { label: 'Tree', w: 14, l: 14, h: 18, color: '#77824f' },
  tank: { label: 'Water tank', w: 6, l: 6, h: 7, color: '#7d8c86' },
  line: { label: 'Clothesline', w: 16, l: 3, h: 6, color: '#6f6a60' },
  box: { label: 'Block', w: 10, l: 10, h: 8, color: '#b0a695' },
  person: { label: 'Person', w: 1.6, l: 1, h: 5.75, color: '#3f4c5c' },
};

let nextId = 1;
const block = (kind, x, y, more = {}) => ({ id: nextId++, kind, x, y, w: KINDS[kind].w, l: KINDS[kind].l, h: KINDS[kind].h, rot: 0, ...more });

// 40 by 100, centred on the gate (to the nearest inch), the house set back 28 feet.
function startingPlan() {
  const c = round(GATE_FT, 1 / 12);
  return {
    lot: { left: c - 20, right: c + 20, depth: 100, fence: 3 },
    blocks: [
      block('house', c, -45),
      block('porch', c, -25),
      block('shed', c - 14, -92),
      block('tree', c + 11, -82),
      block('line', c - 4, -76),
      block('person', c + 10, -9),
    ],
  };
}

const isPlan = (p) =>
  p?.lot && ['left', 'right', 'depth', 'fence'].every((k) => Number.isFinite(p.lot[k])) && Array.isArray(p.blocks) && p.blocks.every((b) => KINDS[b.kind] && ['x', 'y', 'w', 'l', 'h', 'rot'].every((k) => Number.isFinite(b[k])));

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (isPlan(saved)) {
      saved.blocks.forEach((b) => (b.id = nextId++));
      return saved;
    }
  } catch {
    /* nothing usable saved */
  }
  return startingPlan();
}

let plan = load();
let selected = null; // a block's id
let showLimits = false;
const undoStack = [];
const picked = () => plan.blocks.find((b) => b.id === selected);

function remember() {
  undoStack.push(JSON.stringify(plan));
  if (undoStack.length > 200) undoStack.shift();
}

// ---------------------------------------------------------------- the world

const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 400);
const controls = new OrbitControls(camera, canvas);
controls.maxPolarAngle = Math.PI / 2 - 0.02;
controls.maxDistance = 90;

const world = createWorld(scene, renderer, { gate: { x: GATE_X, z: FENCE_Z, width: GATE_WIDTH } });
world.update(9.5 / 24); // the light the yard is held at

// The yard's sun only casts shadows near the mailbox. Here it covers the lot.
const sun = scene.children.find((o) => o.isDirectionalLight);
const sunFrom = sun.position.clone().normalize();
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.normalBias = 0.04;
function aimSun() {
  const { left, right, depth } = plan.lot;
  const middle = new THREE.Vector3(worldX((left + right) / 2), 0, worldZ(-depth / 2 + 5));
  const r = Math.hypot(right - left, depth + 25) * 0.5 * FT + 2;
  sun.target.position.copy(middle);
  sun.position.copy(middle).addScaledVector(sunFrom, r + 25);
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 2 * r + 50 });
  sun.shadow.camera.updateProjectionMatrix();
}

// What already stands there, with the ground each covers, for the map.
const standing = []; // { name, x, y, rot, w, l, ox, oy } in feet
function stand(name, obj, spot, { turn = spot.rot ?? 0, round: isRound = false } = {}) {
  obj.position.set(0, 0, 0);
  obj.rotation.y = 0;
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  obj.position.set(spot.x, 0, spot.z);
  obj.rotation.y = deg(turn);
  obj.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
  scene.add(obj);
  standing.push({
    name, isRound, x: mapX(spot.x), y: mapY(spot.z), rot: -turn,
    w: (box.max.x - box.min.x) / FT, l: (box.max.z - box.min.z) / FT,
    ox: (box.max.x + box.min.x) / 2 / FT, oy: (box.max.z + box.min.z) / 2 / FT,
  });
}
const mailbox = createMailbox();
stand('mailbox', mailbox.group, LAYOUT.mailbox);
const can = createTrashCan({ scale: 1.3, lidAngle: LID_ANGLE });
stand('can', can.group, LAYOUT.can);
stand('fridge', makeFridge().obj, LAYOUT.fridge);
stand('washer', makeWasher().obj, LAYOUT.washer);
const JUNK = { tyre: makeTyre, trolley: makeTrolley, mattress: makeMattress, television: makeTelevision, ...Object.fromEntries(JUNK_ASSETS.map((a) => [a.meta.name, a.make])) };
for (const name of Object.keys(LAYOUT.junk)) {
  const spot = junkSpot(LAYOUT, name);
  if (spot && JUNK[name]) stand(name, JUNK[name]().obj, spot, { turn: THREE.MathUtils.radToDeg(spot.turn) });
}
const main = createWaterMain(LAYOUT.waterMain);
scene.add(main.group);
standing.push({ name: 'water main', x: mapX(LAYOUT.waterMain.x), y: mapY(LAYOUT.waterMain.z), rot: 0, w: 1.6, l: 1.6, ox: 0, oy: 0 });
{
  // The columns a full pile comes to use, filling it the way the yard does.
  const piles = createPackageSites();
  const pile = [];
  for (let i = 0; i < BOXES_AT_MOST; i++) {
    const item = { size: { w: 0.42, h: 0.3, d: 0.34 }, sink: 0, sunk: 0 };
    item.site = piles.choose(pile, item);
    pile.push(item);
  }
  const sites = pile.map((item) => item.site);
  const xs = sites.map((s) => s.x);
  const zs = sites.map((s) => s.z);
  const [x0, x1, z0, z1] = [Math.min(...xs) - 0.25, Math.max(...xs) + 0.25, Math.min(...zs) - 0.22, Math.max(...zs) + 0.22];
  standing.push({ name: 'boxes', x: mapX(LAYOUT.boxes.x), y: mapY(LAYOUT.boxes.z), rot: -LAYOUT.boxes.rot, w: (x1 - x0) / FT, l: (z1 - z0) / FT, ox: (x0 + x1) / 2 / FT, oy: (z0 + z1) / 2 / FT });
}
const poles = createPoles(LAYOUT.lampPost);
scene.add(poles.group);
const POLES = [-2, -1, 0, 1, 2].map((k) => ({ x: mapX(LAYOUT.lampPost.x + k * 13), y: mapY(LAYOUT.lampPost.z) }));

// --- fences: the real one along the front, plain chain link round the rest.

const plain = (color, more) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...more });
const steel = plain('#8b8f90', { roughness: 0.6, metalness: 0.5 });
const link = new THREE.MeshStandardMaterial({ map: chainLinkTexture(64), transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.6, metalness: 0.4 });
let fences = null;
let fencesFor = '';

// A run of fence from a to b ([x, z] in metres), h high.
function run(a, b, h) {
  const g = new THREE.Group();
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const bays = Math.max(1, Math.ceil(len / 2.4));
  const parts = [new THREE.CylinderGeometry(0.017, 0.017, len, 6).rotateZ(Math.PI / 2).translate(len / 2, h, 0)];
  for (let k = 0; k <= bays; k++) parts.push(new THREE.CylinderGeometry(0.026, 0.026, h + 0.08, 8).translate((len * k) / bays, (h + 0.08) / 2, 0));
  const frame = new THREE.Mesh(mergeGeometries(parts), steel);
  frame.castShadow = true;
  const geo = new THREE.PlaneGeometry(len, h - 0.05).translate(len / 2, h / 2, 0);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, geo.attributes.position.getX(i) / 0.06, geo.attributes.position.getY(i) / 0.06);
  g.add(frame, new THREE.Mesh(geo, link));
  g.position.set(a[0], 0, a[1]);
  g.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  return g;
}

function buildFences() {
  const { left, right, depth, fence } = plan.lot;
  const now = JSON.stringify([left, right, depth, fence]);
  if (now === fencesFor) return;
  fencesFor = now;
  if (fences) {
    scene.remove(fences);
    fences.traverse((o) => o.geometry?.dispose());
  }
  fences = new THREE.Group();
  const [x0, x1, z0, z1] = [worldX(left), worldX(right), worldZ(-depth), FENCE_Z];
  const centre = (x0 + x1) / 2;
  const front = createFence({ z: FENCE_Z, halfLength: (x1 - x0) / 2, gateCenter: GATE_X - centre, gateWidth: GATE_WIDTH });
  front.group.position.x = centre;
  front.setDecay?.(0.3);
  const h = fence * FT;
  fences.add(front.group, run([x0, z1], [x0, z0], h), run([x0, z0], [x1, z0], h), run([x1, z0], [x1, z1], h));
  scene.add(fences);
}

// --- blocks

const matCache = {};
const matOf = (color) => (matCache[color] ??= plain(color));
const DARK = '#3b3630';
const ROOF = '#7b6a5a';

function build(b) {
  const g = new THREE.Group();
  const [w, l, h] = [b.w * FT, b.l * FT, b.h * FT];
  const color = KINDS[b.kind].color;
  const add = (geo, c = color) => {
    const mesh = new THREE.Mesh(geo, matOf(c));
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  const cube = (cw, ch, cl, x, y, z, c) => add(new THREE.BoxGeometry(cw, ch, cl).translate(x, y + ch / 2, z), c); // y is its underside
  const tube = (r, len, x, z, c) => add(new THREE.CylinderGeometry(r, r, len, 10).translate(x, len / 2, z), c);
  // A door and windows, in real sizes, so the eye has something to judge by.
  const door = (x, y, z) => cube(0.91, 2.03, 0.06, x, y, z, DARK);
  // A roof with its ridge along z, or along x if `across`.
  const gable = (rw, rl, y, rise) => {
    const across = rw > rl;
    const span = across ? rl : rw;
    const len = across ? rw : rl;
    const shape = new THREE.Shape().moveTo(-span / 2, 0).lineTo(span / 2, 0).lineTo(0, rise).closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false }).translate(0, y, -len / 2);
    if (across) geo.rotateY(Math.PI / 2);
    add(geo, ROOF);
  };
  switch (b.kind) {
    case 'house': {
      const floor = 0.4;
      cube(w, h + floor, l, 0, 0, 0);
      const eave = 0.4;
      gable(w + eave * 2, l + eave * 2, h + floor, Math.min(w, l) * 0.26);
      door(0, floor, l / 2);
      for (const s of [-1, 1]) {
        if (w > 4.5) cube(1.1, 1.2, 0.06, s * w * 0.3, floor + 0.9, l / 2, DARK);
        for (const t of [-0.3, 0.05, 0.35]) cube(0.06, 1.2, 1.0, (s * w) / 2, floor + 0.9, l * t, DARK);
      }
      break;
    }
    case 'trailer': {
      cube(w - 0.1, 0.7, l - 0.1, 0, 0, 0, '#6f6a60');
      cube(w, h - 0.7, l, 0, 0.7, 0);
      for (const t of [-0.36, -0.08, 0.2, 0.4]) for (const s of [-1, 1]) cube(0.06, 0.8, 1.0, (s * w) / 2, 1.6, l * t, DARK);
      cube(0.06, 2.0, 0.85, w / 2, 0.75, l * 0.3, DARK);
      cube(1.4, 0.9, 0.06, 0, 1.6, l / 2, DARK);
      break;
    }
    case 'porch': {
      cube(w, 0.4, l, 0, 0, 0);
      cube(w + 0.3, 0.1, l + 0.3, 0, h, 0, ROOF);
      for (const s of [-1, 1]) tube(0.06, h, s * (w / 2 - 0.1), l / 2 - 0.1);
      cube(1.2, 0.2, 0.3, 0, 0, l / 2 + 0.15);
      break;
    }
    case 'shed':
      cube(w, h, l, 0, 0, 0);
      gable(w + 0.3, l + 0.3, h, Math.min(w, l) * 0.2);
      door(0, 0, l / 2);
      break;
    case 'carport':
      cube(w, 0.12, l, 0, h - 0.12, 0);
      for (const s of [-1, 1]) for (const t of [-1, 1]) tube(0.05, h, s * (w / 2 - 0.1), t * (l / 2 - 0.1), '#6d7376');
      break;
    case 'car':
      cube(w, h * 0.5, l, 0, h * 0.13, 0);
      cube(w * 0.86, h * 0.4, l * 0.5, 0, h * 0.6, -l * 0.04, DARK);
      for (const s of [-1, 1]) for (const t of [-0.32, 0.32]) add(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 16).rotateZ(Math.PI / 2).translate(s * (w / 2 - 0.08), 0.32, l * t), DARK);
      break;
    case 'tree': {
      tube(0.16, h * 0.6, 0, 0, '#6b5642');
      const crown = add(new THREE.IcosahedronGeometry(1, 1));
      crown.scale.set(w / 2, h * 0.34, l / 2);
      crown.position.y = h * 0.66;
      break;
    }
    case 'tank': {
      const body = add(new THREE.CylinderGeometry(0.5, 0.5, h, 24).translate(0, h / 2, 0));
      body.scale.set(w, 1, l);
      break;
    }
    case 'line':
      for (const s of [-1, 1]) {
        tube(0.04, h, (s * w) / 2, 0);
        cube(0.06, 0.06, l, (s * w) / 2, h - 0.06, 0);
      }
      for (const t of [-0.4, 0, 0.4]) cube(w, 0.01, 0.01, 0, h, l * t);
      break;
    case 'person': {
      const r = 0.2;
      add(new THREE.CapsuleGeometry(r, Math.max(0.1, h - 0.28 - r * 2), 6, 14).translate(0, (h - 0.28) / 2, 0));
      add(new THREE.SphereGeometry(0.12, 16, 12).translate(0, h - 0.12, 0), '#c79a78');
      break;
    }
    default:
      cube(w, h, l, 0, 0, 0);
  }
  g.position.set(worldX(b.x), 0, worldZ(b.y));
  g.rotation.y = -deg(b.rot);
  return g;
}

const massing = new THREE.Group();
scene.add(massing);
const built = new Map(); // id -> { shape, group }
function buildBlocks() {
  const seen = new Set();
  for (const b of plan.blocks) {
    seen.add(b.id);
    const shape = JSON.stringify([b.kind, b.w, b.l, b.h]);
    let was = built.get(b.id);
    if (was?.shape !== shape) {
      if (was) discard(b.id);
      was = { shape, group: build(b) };
      built.set(b.id, was);
      massing.add(was.group);
    }
    was.group.position.set(worldX(b.x), 0, worldZ(b.y));
    was.group.rotation.y = -deg(b.rot);
  }
  for (const id of [...built.keys()]) if (!seen.has(id)) discard(id);
}
function discard(id) {
  const { group } = built.get(id);
  massing.remove(group);
  group.traverse((o) => o.geometry?.dispose());
  built.delete(id);
}

// --- cameras

// Where the game stands in an ordinary wide window (frame() in main.js). The view here
// is another shape, so the lens is opened until the whole of the game's picture fits,
// and #shot marks where its edges are.
const GAME_ASPECT = 16 / 9;
function gameCamera({ left, right, front }) {
  const tilt = deg(15);
  const centreY = 0.95;
  const halfWidth = Math.tan(deg(20)) * GAME_ASPECT;
  const lowest = Math.tan(tilt + deg(20) * 0.82);
  const forDepth = (front - VIEW_Z + centreY / lowest) / (Math.cos(tilt) - Math.sin(tilt) / lowest);
  const distance = Math.max(4.8, (right - left) / 2 / halfWidth, forDepth);
  const target = new THREE.Vector3((left + right) / 2, centreY, VIEW_Z);
  const fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(deg(20)) * Math.max(1, GAME_ASPECT / camera.aspect)));
  return { target, fov, at: new THREE.Vector3(0.06 * Math.cos(tilt), Math.sin(tilt), Math.cos(tilt)).multiplyScalar(distance).add(target) };
}

const EYE = 1.62;
const CAMS = {
  one: ['Game, day 1', () => gameCamera(VIEWS.one)],
  later: ['Game, junk in', () => gameCamera(VIEWS.later)],
  gate: ['At the gate', () => ({ at: new THREE.Vector3(GATE_X, EYE, FENCE_Z + 0.6), target: new THREE.Vector3(GATE_X, EYE - 0.1, FENCE_Z - 5) })],
  back: ['From the back', () => {
    const { left, right, depth } = plan.lot;
    return { at: new THREE.Vector3(worldX(left + (right - left) * 0.5), EYE, worldZ(-depth + 1.5)), target: new THREE.Vector3(GATE_X, EYE - 0.3, FENCE_Z - 8) };
  }],
  above: ['Above', () => {
    const { left, right, depth } = plan.lot;
    const c = worldX((left + right) / 2);
    const r = Math.max(depth, (right - left) * 1.4) * FT;
    return { at: new THREE.Vector3(c + r * 0.55, r * 0.6, FENCE_Z + r * 0.5), target: new THREE.Vector3(c, 0, worldZ(-depth * 0.48)) };
  }],
};
const haze = { near: scene.fog.near, far: scene.fog.far };
let cam = 'later';
for (const [id, [label]] of Object.entries(CAMS)) {
  const button = document.createElement('button');
  button.textContent = label;
  button.dataset.cam = id;
  button.onclick = () => look(id);
  $('cams').append(button);
}
function look(id) {
  cam = id;
  const { at, target, fov } = CAMS[id][1]();
  camera.fov = fov ?? (id === 'above' ? 40 : 60); // an eye takes in more than the game's lens
  camera.updateProjectionMatrix();
  Object.assign(scene.fog, id === 'above' ? { near: 1000, far: 2000 } : haze); // no haze from up there
  controls.target.copy(target);
  camera.position.copy(at);
  controls.update();
  markCam();
  dirty = true;
  drawCone();
}
const markCam = () => {
  $('shot').hidden = cam !== 'one' && cam !== 'later';
  document.querySelectorAll('#cams button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cam === cam)));
};
controls.addEventListener('start', () => {
  cam = null;
  markCam();
});
controls.addEventListener('change', () => {
  dirty = true;
  drawCone();
});

let ready = false; // once there is a plan on the map to look over
let dirty = true;
const stage = $('stage');
new ResizeObserver(() => {
  const [w, h] = [stage.clientWidth, stage.clientHeight];
  if (!w || !h) return;
  const shot = Math.min(w, h * GAME_ASPECT);
  Object.assign($('shot').style, { width: `${shot}px`, height: `${shot / GAME_ASPECT}px` });
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  // Drawn at once: a resized canvas is blank until it is.
  if (cam && ready) look(cam); // keeps the game's picture whole
  renderer.render(scene, camera);
  drawCone();
}).observe(stage);
renderer.setAnimationLoop(() => {
  if (!dirty) return;
  dirty = false;
  renderer.render(scene, camera);
});

// ---------------------------------------------------------------- the map

const svg = $('map');
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent, text) => {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) node.setAttribute(k, v);
  if (text != null) node.textContent = text;
  parent?.append(node);
  return node;
};
const box = { x: 0, y: 0, k: 0.2 }; // top left of the map in feet, and feet per pixel
let fitted = true; // until it is panned or zoomed
const layers = {};

function fit() {
  const { left, right, depth } = plan.lot;
  const [w, h] = [svg.clientWidth, svg.clientHeight];
  if (!w || !h) return;
  const [x0, x1, y0, y1] = [left - 13, right + 9, -depth - 11, 23];
  box.k = Math.max((x1 - x0) / w, (y1 - y0) / h);
  box.x = (x0 + x1) / 2 - (w * box.k) / 2;
  box.y = (y0 + y1) / 2 - (h * box.k) / 2;
  fitted = true;
}

// A measurement between two points, with ticks and its length in the middle.
function dimension(parent, x0, y0, x1, y1, { color = '#2b2720', off = 0, size = 11, weight = 400 } = {}) {
  const k = box.k;
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 0.05) return;
  const up = Math.abs(y1 - y0) > Math.abs(x1 - x0);
  const g = el('g', { stroke: color, 'stroke-width': k }, parent);
  el('line', { x1: x0, y1: y0, x2: x1, y2: y1 }, g);
  for (const [x, y] of [[x0, y0], [x1, y1]]) el('line', up ? { x1: x - 4 * k, x2: x + 4 * k, y1: y, y2: y } : { x1: x, x2: x, y1: y - 4 * k, y2: y + 4 * k }, g);
  const t = el('text', { 'font-size': size * k, 'font-weight': weight, 'text-anchor': 'middle', 'dominant-baseline': 'central', style: `fill:${color};paint-order:stroke;stroke:#d9c396;stroke-width:${4 * k}px` }, parent, feet(len));
  const [mx, my] = [(x0 + x1) / 2 + (up ? off * k : 0), (y0 + y1) / 2 + (up ? 0 : off * k)];
  t.setAttribute('transform', `translate(${mx} ${my})${up ? ' rotate(-90)' : ''}`);
}

function draw() {
  const { left, right, depth } = plan.lot;
  const k = box.k;
  const [W, H] = [svg.clientWidth, svg.clientHeight];
  svg.setAttribute('viewBox', `${box.x} ${box.y} ${W * k} ${H * k}`);
  svg.replaceChildren();
  const words = (parent, x, y, text, more = {}) => el('text', { x, y, 'font-size': 11 * k, 'text-anchor': 'middle', 'dominant-baseline': 'central', ...more }, parent, text);

  // Ground: the lot, and a grid every five feet counted from its front left corner.
  el('rect', { x: left, y: -depth, width: right - left, height: depth, fill: '#e6d5ae' }, svg);
  const grid = el('g', { stroke: '#3a2c18', 'stroke-width': k }, svg);
  for (let x = 0; x <= right - left + 0.01; x += 5) el('line', { x1: left + x, x2: left + x, y1: -depth, y2: 0, opacity: x % 10 ? 0.06 : 0.16 }, grid);
  for (let y = 0; y <= depth + 0.01; y += 5) el('line', { x1: left, x2: right, y1: -y, y2: -y, opacity: y % 10 ? 0.06 : 0.16 }, grid);
  layers.cone = el('path', { fill: '#fff', opacity: 0.22, 'pointer-events': 'none' }, svg);

  // The trail through the gate, and the fence as it is in the yard today.
  el('line', { x1: GATE_FT, x2: GATE_FT, y1: 18, y2: -14, stroke: '#b4946a', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.45 }, svg);
  el('line', { x1: -TODAY_HALF / FT, x2: TODAY_HALF / FT, y1: 0, y2: 0, stroke: '#2b2720', 'stroke-width': 1.4 * k, 'stroke-dasharray': `${5 * k} ${4 * k}`, opacity: 0.45 }, svg);

  // What is there already.
  const there = el('g', { 'pointer-events': 'none' }, svg);
  for (const s of standing) {
    const g = el('g', { transform: `translate(${s.x} ${s.y}) rotate(${s.rot})` }, there);
    el('rect', { x: s.ox - s.w / 2, y: s.oy - s.l / 2, width: s.w, height: s.l, rx: 0.15, fill: '#8a7350', opacity: 0.62 }, g);
  }
  for (const p of POLES) el('circle', { cx: p.x, cy: p.y, r: Math.max(0.45, 3 * k), fill: '#4a3a26' }, there);

  // Blocks.
  const labels = [];
  for (const b of plan.blocks) {
    const kind = KINDS[b.kind];
    const on = b.id === selected;
    const g = el('g', { class: 'block', 'data-block': b.id, transform: `translate(${b.x} ${b.y}) rotate(${b.rot})` }, svg);
    const look = { fill: kind.color, 'fill-opacity': b.kind === 'tree' ? 0.7 : 0.93, stroke: on ? '#c97800' : '#2b2720', 'stroke-width': (on ? 2.2 : 1) * k };
    if (b.kind === 'tree' || b.kind === 'tank') el('ellipse', { rx: b.w / 2, ry: b.l / 2, ...look }, g);
    else el('rect', { x: -b.w / 2, y: -b.l / 2, width: b.w, height: b.l, ...look }, g);
    if (b.kind === 'house' || b.kind === 'shed') {
      const ridge = b.w > b.l ? { x1: -b.w / 2, x2: b.w / 2, y1: 0, y2: 0 } : { x1: 0, x2: 0, y1: -b.l / 2, y2: b.l / 2 };
      el('line', { ...ridge, stroke: '#2b2720', 'stroke-width': k, opacity: 0.3 }, g);
      el('line', { x1: -1.5, x2: 1.5, y1: b.l / 2, y2: b.l / 2, stroke: '#2b2720', 'stroke-width': 4 * k }, g); // door
    }
    // Small things are hard to grab at their true size.
    if (Math.min(b.w, b.l) < 18 * k) el('circle', { r: 10 * k, fill: 'transparent' }, g);
    labels.push([b, kind]);
  }
  for (const [b, kind] of labels) {
    const roomy = Math.min(b.w, b.l) > 46 * k;
    if (roomy) {
      words(svg, b.x, b.y - 7 * k, kind.label, { 'font-size': 12 * k, 'font-weight': 500 });
      words(svg, b.x, b.y + 8 * k, `${feet(b.w)} × ${feet(b.l)}`);
    } else {
      const reach = Math.abs((b.w / 2) * Math.cos(deg(b.rot))) + Math.abs((b.l / 2) * Math.sin(deg(b.rot)));
      const flip = b.x > (left + right) / 2; // toward the middle of the lot
      words(svg, b.x + (flip ? -1 : 1) * (reach + 6 * k), b.y, kind.label, { 'text-anchor': flip ? 'end' : 'start', style: `paint-order:stroke;stroke:#e6d5ae;stroke-width:${3 * k}px` });
    }
  }

  // Fence line with its posts, the gate, and the edges to drag.
  const halfGate = GATE_WIDTH / 2 / FT;
  const line = el('g', { stroke: '#2b2720', 'stroke-width': 2.2 * k, fill: 'none', 'pointer-events': 'none' }, svg);
  el('path', { d: `M${GATE_FT - halfGate} 0 H${left} V${-depth} H${right} V0 H${GATE_FT + halfGate}` }, line);
  const posts = el('g', { fill: '#2b2720', 'pointer-events': 'none' }, svg);
  const postsAlong = (x0, y0, x1, y1) => {
    const n = Math.max(1, Math.ceil((Math.hypot(x1 - x0, y1 - y0) * FT) / 2.4));
    for (let i = 0; i <= n; i++) el('circle', { cx: x0 + ((x1 - x0) * i) / n, cy: y0 + ((y1 - y0) * i) / n, r: 2.6 * k }, posts);
  };
  postsAlong(GATE_FT - halfGate, 0, left, 0);
  postsAlong(GATE_FT + halfGate, 0, right, 0);
  postsAlong(left, 0, left, -depth);
  postsAlong(left, -depth, right, -depth);
  postsAlong(right, -depth, right, 0);
  const swing = 2 * halfGate;
  el('path', { d: `M${GATE_FT + halfGate} 0 v${-swing} M${GATE_FT - halfGate} 0 A${swing} ${swing} 0 0 1 ${GATE_FT + halfGate} ${-swing}`, stroke: '#2b2720', 'stroke-width': 1.2 * k, fill: 'none', opacity: 0.7, 'pointer-events': 'none' }, svg);
  for (const [edge, x1, y1, x2, y2, cursor] of [
    ['left', left, -depth, left, 0, 'ew-resize'],
    ['right', right, -depth, right, 0, 'ew-resize'],
    ['depth', left, -depth, right, -depth, 'ns-resize'],
  ]) el('line', { class: 'edge', 'data-edge': edge, x1, y1, x2, y2, 'stroke-width': 11 * k, style: `cursor:${cursor}` }, svg);

  // Measurements.
  dimension(svg, left, -depth - 22 * k, right, -depth - 22 * k, { off: -11, size: 13, weight: 500 });
  dimension(svg, left - 26 * k, -depth, left - 26 * k, 0, { off: -11, size: 13, weight: 500 });
  words(svg, (left + right) / 2, box.y + (H - 16) * k, 'Gate side', { 'font-size': 12 * k });

  const b = picked();
  if (b) {
    const c = Math.abs(Math.cos(deg(b.rot)));
    const s = Math.abs(Math.sin(deg(b.rot)));
    const hx = (b.w / 2) * c + (b.l / 2) * s;
    const hy = (b.w / 2) * s + (b.l / 2) * c;
    const look = { color: '#8a4b00' };
    if (b.x - hx > left) dimension(svg, left, b.y, b.x - hx, b.y, look);
    if (b.x + hx < right) dimension(svg, b.x + hx, b.y, right, b.y, look);
    const x = b.x + Math.min(hx * 0.5, 3);
    if (b.y + hy < 0) dimension(svg, x, b.y + hy, x, 0, look);
    if (b.y - hy > -depth) dimension(svg, x, b.y - hy, x, -depth, look);
    if (b.kind !== 'person') {
      const g = el('g', { transform: `translate(${b.x} ${b.y}) rotate(${b.rot})` }, svg);
      const hp = 4.5 * k;
      for (const sx of [-1, 1]) for (const sy of [-1, 1])
        el('rect', { x: (sx * b.w) / 2 - hp, y: (sy * b.l) / 2 - hp, width: 2 * hp, height: 2 * hp, fill: '#fff', stroke: '#c97800', 'stroke-width': 1.5 * k, 'data-corner': `${sx},${sy}`, style: `cursor:${sx * sy > 0 ? 'nwse' : 'nesw'}-resize` }, g);
    }
  } else {
    // Where the gate falls along the front.
    dimension(svg, left, -15 * k, GATE_FT - halfGate, -15 * k, { off: -10 });
    dimension(svg, GATE_FT + halfGate, -15 * k, right, -15 * k, { off: -10 });
  }

  if (showLimits) {
    const g = el('g', { fill: 'none', 'stroke-width': 1.6 * k, 'stroke-dasharray': `${2 * k} ${3 * k}`, 'pointer-events': 'none' }, svg);
    const note = (x, y, text, color) => words(svg, x, y, text, { 'text-anchor': 'start', style: `fill:${color};paint-order:stroke;stroke:#e6d5ae;stroke-width:${3 * k}px` });
    const L = LIVE_SAND;
    el('rect', { x: mapX(L.x0), y: mapY(L.z0), width: (L.x1 - L.x0) / FT, height: (L.z1 - L.z0) / FT, stroke: '#1f5c99' }, g);
    note(left + 4 * k, mapY(L.z0) - 8 * k, 'sand that shifts', '#1f5c99');
    el('circle', { cx: 0, cy: mapY(0), r: SHADOW_HALF / FT, stroke: '#6a2c8a' }, g);
    note(6, mapY(-SHADOW_HALF) - 8 * k, 'shadows', '#6a2c8a');
    el('circle', { cx: mapX(-0.65), cy: mapY(VIEW_Z), r: CAMERA_REACH / FT, stroke: '#8a2a12' }, g);
    note(left + 4 * k, mapY(VIEW_Z - CAMERA_REACH) + 12 * k, 'farthest the camera can go', '#8a2a12');
  }
  drawCone();
}

// What the camera in the view is taking in.
function drawCone() {
  if (!layers.cone) return;
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const a = Math.atan2(dir.z, dir.x);
  const half = Math.atan(Math.tan(deg(camera.fov / 2)) * camera.aspect);
  const r = 260;
  const [x, y] = [mapX(camera.position.x), mapY(camera.position.z)];
  layers.cone.setAttribute('d', `M${x} ${y} L${x + r * Math.cos(a - half)} ${y + r * Math.sin(a - half)} L${x + r * Math.cos(a + half)} ${y + r * Math.sin(a + half)}Z`);
}

// ---------------------------------------------------------------- the panel

// Corners of a block, in feet.
function corners(b) {
  const [c, s] = [Math.cos(deg(b.rot)), Math.sin(deg(b.rot))];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [b.x + ((u * b.w) / 2) * c - ((v * b.l) / 2) * s, b.y + ((u * b.w) / 2) * s + ((v * b.l) / 2) * c]);
}
// How far something standing reaches to either side, in feet.
function reach(s) {
  const xs = corners({ ...s, x: 0, y: 0 }).map(([x]) => x);
  const c = Math.cos(deg(s.rot));
  const sn = Math.sin(deg(s.rot));
  const middle = s.x + s.ox * c - s.oy * sn;
  return [middle + Math.min(...xs), middle + Math.max(...xs)];
}

function facts() {
  const { left, right, depth } = plan.lot;
  const w = right - left;
  const rows = [];
  const row = (name, value, warn) => rows.push([name, value, warn]);
  const roofed = plan.blocks.filter((b) => ['house', 'trailer'].includes(b.kind));
  row('Lot', `${Math.round(w * depth).toLocaleString()} sq ft (${((w * depth) / 43560).toFixed(2)} acre)`);
  for (const b of roofed) {
    const at = corners(b);
    const xs = at.map(([x]) => x);
    const ys = at.map(([, y]) => y);
    const clear = [Math.min(...xs) - left, right - Math.max(...xs), -Math.max(...ys), depth + Math.min(...ys)];
    row(KINDS[b.kind].label, `${Math.round(b.w * b.l).toLocaleString()} sq ft on one floor, ${Math.round(((b.w * b.l) / (w * depth)) * 100)}% of the lot`);
    row('Yard round it', `front ${feet(clear[2])}, back ${feet(clear[3])}, left ${feet(clear[0])}, right ${feet(clear[1])}`);
  }
  row('Fence', `${Math.round(2 * (w + depth) - GATE_WIDTH / FT)} ft round, against ${Math.round((2 * TODAY_HALF) / FT)} ft in one straight line now`);
  row('Gate', `${feet(GATE_WIDTH / FT)} wide: people, not cars`);
  const ends = standing.map((s) => [s.name, ...reach(s)]);
  row('Trash frontage', `${feet(Math.max(...ends.map((e) => e[2])) - Math.min(...ends.map((e) => e[1])))} of things along the front, ${feet(w)} of lot`);
  const past = ends.map(([name, a, b]) => [name, Math.max(left - a, b - right)]).filter(([, by]) => by > 0.05);
  if (past.length) row('Past the corner', past.sort((a, b) => b[1] - a[1]).map(([name, by]) => `${name} by ${feet(by)}`).join(', '), true);
  const leaning = past.filter(([name]) => LAYOUT.junk[name]?.leans);
  if (leaning.length) row('', `${leaning.map(([name]) => name).join(', ')} needs fence behind to lean on`, true);
  const outside = plan.blocks.filter((b) => corners(b).some(([x, y]) => x < left - 0.01 || x > right + 0.01 || y > 0.01 || y < -depth - 0.01));
  if (outside.length) row('Over the line', outside.map((b) => KINDS[b.kind].label.toLowerCase()).join(', '), true);
  const list = $('facts');
  list.replaceChildren();
  for (const [name, value, warn] of rows) {
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = name;
    dd.textContent = value;
    if (warn) dd.className = 'warn';
    list.append(dt, dd);
  }
}

const show = (input, v) => {
  if (document.activeElement !== input) input.value = String(+v.toFixed(2));
};

function refresh({ fencesToo = true } = {}) {
  const { left, right, depth, fence } = plan.lot;
  const w = right - left;
  if (fitted) fit();
  draw();
  buildBlocks();
  if (fencesToo) {
    buildFences();
    aimSun();
  }
  const tidy = (v) => +v.toFixed(2);
  $('size').textContent = `${tidy(w)} × ${tidy(depth)} ft`;
  $('metric').textContent = `${(w * FT).toFixed(1)} × ${(depth * FT).toFixed(1)} m`;
  show($('inW'), w);
  show($('inD'), depth);
  show($('inG'), GATE_FT - left);
  show($('inF'), fence);
  const b = picked();
  $('picked').hidden = !b;
  if (b) {
    $('pickedName').textContent = KINDS[b.kind].label;
    show($('bW'), b.w);
    show($('bL'), b.l);
    show($('bH'), b.h);
    show($('bR'), b.rot);
  }
  $('undo').disabled = !undoStack.length;
  facts();
  localStorage.setItem(KEY, JSON.stringify(plan));
  dirty = true;
}

// Takes a change typed into a field once it is a number the field allows.
function field(id, set) {
  $(id).addEventListener('change', (ev) => {
    const v = ev.target.valueAsNumber;
    const ok = Number.isFinite(v) && (ev.target.min === '' || v >= +ev.target.min) && (ev.target.max === '' || v <= +ev.target.max);
    if (ok) {
      remember();
      set(v);
    }
    ev.target.blur(); // so that it shows what it now is, or still is
    refresh();
  });
}
// The gate stays put in the world, so the lot grows away from it on both sides alike.
const MIN_SIDE = 3; // feet of fence at least, either side of the gate's middle
field('inW', (v) => {
  const share = (GATE_FT - plan.lot.left) / (plan.lot.right - plan.lot.left);
  plan.lot.left = Math.min(GATE_FT - MIN_SIDE, GATE_FT - v * share);
  plan.lot.right = plan.lot.left + v;
});
field('inD', (v) => (plan.lot.depth = v));
field('inG', (v) => {
  const w = plan.lot.right - plan.lot.left;
  plan.lot.left = GATE_FT - clamp(v, MIN_SIDE, w - MIN_SIDE);
  plan.lot.right = plan.lot.left + w;
});
field('inF', (v) => (plan.lot.fence = v));
field('bW', (v) => (picked().w = v));
field('bL', (v) => (picked().l = v));
field('bH', (v) => (picked().h = v));
field('bR', (v) => (picked().rot = ((v % 360) + 360) % 360));

for (const [kind, { label, w, l }] of Object.entries(KINDS)) {
  const button = document.createElement('button');
  button.textContent = label;
  if (kind !== 'person') {
    const size = document.createElement('i');
    size.textContent = `${w}×${l}`;
    button.append(size);
  }
  button.onclick = () => {
    remember();
    const { left, right, depth } = plan.lot;
    const b = block(kind, round((left + right) / 2, 0.5), -round(Math.min(depth / 2, Math.max(l / 2 + 4, 12)), 0.5));
    plan.blocks.push(b);
    selected = b.id;
    refresh();
  };
  $('palette').append(button);
}

function remove() {
  if (!picked()) return;
  remember();
  plan.blocks = plan.blocks.filter((b) => b.id !== selected);
  selected = null;
  refresh();
}
function undo() {
  if (!undoStack.length) return;
  plan = JSON.parse(undoStack.pop());
  if (!picked()) selected = null;
  refresh();
}
$('del').onclick = remove;
$('dup').onclick = () => {
  const b = picked();
  remember();
  const copy = { ...b, id: nextId++, x: b.x + 3, y: b.y + 3 };
  plan.blocks.push(copy);
  selected = copy.id;
  refresh();
};
$('undo').onclick = undo;
$('reset').onclick = () => {
  remember();
  plan = startingPlan();
  selected = null;
  fitted = true;
  refresh();
};
$('limits').onclick = (ev) => {
  showLimits = !showLimits;
  ev.currentTarget.setAttribute('aria-pressed', String(showLimits));
  draw();
};
$('copy').onclick = async () => {
  const text = JSON.stringify({ units: 'feet; x right, y toward the camera from the fence line', gateX: +GATE_FT.toFixed(3), ...plan }, null, 1);
  try {
    await navigator.clipboard.writeText(text);
    $('copy').textContent = 'Copied';
  } catch {
    $('problems').textContent = text; // no clipboard here: show it to copy by hand
  }
  setTimeout(() => ($('copy').textContent = 'Copy'), 1500);
};

// ---------------------------------------------------------------- dragging

const at = (ev) => {
  const r = svg.getBoundingClientRect();
  return [box.x + (ev.clientX - r.left) * box.k, box.y + (ev.clientY - r.top) * box.k];
};
let drag = null;

svg.addEventListener('pointerdown', (ev) => {
  if (ev.button !== 0 && ev.button !== 2) return;
  document.activeElement?.blur?.();
  const [x, y] = at(ev);
  const data = ev.target.dataset ?? {};
  const id = ev.target.closest?.('[data-block]')?.dataset.block;
  const begin = { x, y, px: ev.clientX, py: ev.clientY, moved: false };
  if (ev.button === 0 && data.corner) {
    const [sx, sy] = data.corner.split(',').map(Number);
    drag = { ...begin, mode: 'corner', sx, sy, from: { ...picked() } };
  } else if (ev.button === 0 && id) {
    selected = +id;
    drag = { ...begin, mode: 'block', from: { ...picked() } };
    refresh({ fencesToo: false });
  } else if (ev.button === 0 && data.edge) {
    drag = { ...begin, mode: data.edge };
  } else {
    drag = { ...begin, mode: 'pan', from: { ...box } };
  }
  svg.setPointerCapture(ev.pointerId);
});

svg.addEventListener('pointermove', (ev) => {
  if (!drag) return;
  if (!drag.moved) {
    if (Math.hypot(ev.clientX - drag.px, ev.clientY - drag.py) < 3) return;
    drag.moved = true;
    if (drag.mode !== 'pan') {
      remember();
      fitted = false; // hold the map still under the pointer
    }
  }
  if (drag.mode === 'pan') {
    box.x = drag.from.x - (ev.clientX - drag.px) * box.k;
    box.y = drag.from.y - (ev.clientY - drag.py) * box.k;
    fitted = false;
    draw();
    return;
  }
  const [x, y] = at(ev);
  const step = ev.altKey ? 1 / 12 : 0.5;
  const lot = plan.lot;
  if (drag.mode === 'left') lot.left = Math.min(lot.right - Math.max(16, round(lot.right - x, ev.altKey ? 1 / 12 : 1)), GATE_FT - MIN_SIDE);
  else if (drag.mode === 'right') lot.right = Math.max(lot.left + Math.max(16, round(x - lot.left, ev.altKey ? 1 / 12 : 1)), GATE_FT + MIN_SIDE);
  else if (drag.mode === 'depth') lot.depth = clamp(round(-y, ev.altKey ? 1 / 12 : 1), 20, 300);
  else {
    const b = picked();
    if (!b) return;
    if (drag.mode === 'block') {
      // Snapped to the lot's own corner, so clearances come out in round numbers.
      const hx = b.w / 2;
      const hy = b.l / 2;
      b.x = lot.left + hx + round(drag.from.x + x - drag.x - hx - lot.left, step);
      b.y = hy + round(drag.from.y + y - drag.y - hy, step);
    } else {
      // The opposite corner stays where it is.
      const f = drag.from;
      const [c, s] = [Math.cos(deg(f.rot)), Math.sin(deg(f.rot))];
      const [ax, ay] = [f.x - ((drag.sx * f.w) / 2) * c + ((drag.sy * f.l) / 2) * s, f.y - ((drag.sx * f.w) / 2) * s - ((drag.sy * f.l) / 2) * c];
      const [dx, dy] = [x - ax, y - ay];
      b.w = Math.max(1, round((dx * c + dy * s) * drag.sx, step));
      b.l = Math.max(1, round((-dx * s + dy * c) * drag.sy, step));
      b.x = ax + ((drag.sx * b.w) / 2) * c - ((drag.sy * b.l) / 2) * s;
      b.y = ay + ((drag.sx * b.w) / 2) * s + ((drag.sy * b.l) / 2) * c;
    }
  }
  refresh({ fencesToo: false });
});

const drop = () => {
  if (!drag) return;
  if (!drag.moved && drag.mode === 'pan') selected = null; // a click on open ground
  drag = null;
  refresh();
};
svg.addEventListener('pointerup', drop);
svg.addEventListener('pointercancel', drop);
svg.addEventListener('contextmenu', (ev) => ev.preventDefault());
svg.addEventListener('dblclick', (ev) => {
  if (ev.target.closest?.('[data-block]')) return;
  fit();
  draw();
});
svg.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  const [x, y] = at(ev);
  const k = clamp(box.k * Math.exp(ev.deltaY * 0.0015), 0.015, 0.8);
  box.x = x - ((x - box.x) * k) / box.k;
  box.y = y - ((y - box.y) * k) / box.k;
  box.k = k;
  fitted = false;
  draw();
}, { passive: false });

window.addEventListener('keydown', (ev) => {
  if (ev.target.matches?.('input')) return;
  if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'z') {
    ev.preventDefault();
    undo();
    return;
  }
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const b = picked();
  if (ev.key === 'f') {
    fit();
    draw();
  }
  if (!b) return;
  if (ev.key === 'Delete' || ev.key === 'Backspace') remove();
  else if (ev.key === 'Escape') {
    selected = null;
    refresh();
  } else if (ev.key === 'q' || ev.key === 'e') {
    remember();
    b.rot = (b.rot + (ev.key === 'q' ? -15 : 15) + 360) % 360;
    refresh();
  } else if (ev.key.startsWith('Arrow')) {
    ev.preventDefault();
    remember();
    const step = ev.shiftKey ? 0.25 : 1;
    b.x += { ArrowLeft: -step, ArrowRight: step }[ev.key] ?? 0;
    b.y += { ArrowUp: -step, ArrowDown: step }[ev.key] ?? 0;
    refresh();
  }
});

new ResizeObserver(() => {
  if (fitted) fit();
  draw();
}).observe(svg);

refresh();
ready = true;
look(cam);

// ---------------------------------------------------------------- the map's width

const MAP_KEY = 'entropy.lot.map';
const usualWidth = () => Math.min(380, window.innerWidth * 0.26); // the view stays the main thing
const MAP_MIN = 200;
const VIEW_MIN = 240; // always this much of the view left
const sideWidth = () => $('side').offsetWidth;
let mapWidth = Number(localStorage.getItem(MAP_KEY)) || null; // as asked for, if it has been; a small window may not have it

function setMapWidth(w, keep = true) {
  const most = Math.max(MAP_MIN, window.innerWidth - sideWidth() - VIEW_MIN);
  const now = Math.round(clamp(w, MAP_MIN, most));
  document.documentElement.style.setProperty('--map', `${now}px`);
  const handle = $('handle');
  handle.setAttribute('aria-valuenow', now);
  handle.setAttribute('aria-valuemin', MAP_MIN);
  handle.setAttribute('aria-valuemax', most);
  if (!keep) return;
  mapWidth = now;
  localStorage.setItem(MAP_KEY, String(now));
}
const handle = $('handle');
let grip = null; // how far into the handle it was taken hold of
handle.addEventListener('pointerdown', (ev) => {
  if (ev.button !== 0) return;
  grip = $('mapPane').getBoundingClientRect().left - ev.clientX;
  handle.setPointerCapture(ev.pointerId);
  document.body.classList.add('resizing');
});
handle.addEventListener('pointermove', (ev) => {
  if (grip != null) setMapWidth(window.innerWidth - ev.clientX - grip);
});
const letGo = () => {
  grip = null;
  document.body.classList.remove('resizing');
};
handle.addEventListener('pointerup', letGo);
handle.addEventListener('pointercancel', letGo);
handle.addEventListener('dblclick', () => {
  mapWidth = null;
  localStorage.removeItem(MAP_KEY);
  setMapWidth(usualWidth(), false);
});
handle.addEventListener('keydown', (ev) => {
  const step = { ArrowLeft: 24, ArrowRight: -24 }[ev.key];
  if (!step) return;
  ev.preventDefault();
  ev.stopPropagation(); // not a nudge for whatever is selected
  setMapWidth($('mapPane').offsetWidth + step);
});
window.addEventListener('resize', () => setMapWidth(mapWidth ?? usualWidth(), false));
setMapWidth(mapWidth ?? usualWidth(), false);
