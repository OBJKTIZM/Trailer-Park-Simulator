import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GROUND } from './ground.js';
import { createWorld } from './world.js';
import { createMailbox } from './mailbox.js';
import { createTrashCan } from './trashcan.js';
import { createFence, createPoles } from './scenery.js';
import { createWaterMain } from './watermain.js';
import { createBagSites, createPackageSites } from './piles.js';
import { MOUND_MAX_RADIUS } from './mailpile.js';
import { makePackage } from './props/packages.js';
import { makeBag } from './props/bags.js';
import { ASSETS, assetNamed, SECTIONS } from './assets.js';
import { follow, mountSwitcher, openTool } from './tools.js';
import {
  BAG_ARC, BOX_CENTRE, bagAllowed, CAMERA_REACH, deg, FENCE_RANGE, fenceOptions, GATE_WIDTH, LID_ANGLE, liveSand, MIN_SIDE, shadowGround, SPILL_ARC, spotOf, toYard, VIEW_Z, worldOptions, YARD_VIEW,
} from './layout.js';

// The map, at /map.html: the yard and the lot behind it seen from straight above, with
// the real models, where everything can be placed and moved. Save writes
// src/layout.json through the dev server (see vite.config.js), and any open tab of the
// yard reloads with the new layout.
//
// One scene, two ways of looking at it: the plan, which is where things are moved, and
// a camera standing where the game's does (or at the gate, and so on). They are side
// by side, with an edge to drag between them, and either can be put away.
//
// What has no model yet is a stand-in (see props/structures/), which has a size of its
// own. The yard leaves stand-ins out.
//
// The faint shapes ("Growth") are how far each pile can spread once the yard has been
// running a while, worked out the same way the yard does it.

const FT = 0.3048;
const HALF_HEIGHT = 6.5; // metres from the middle of the plan to its top, at zoom 1
const ZOOM = [0.1, 8];
const TILT = deg(35); // how far the plan leans over when tilted
const THUMB = 192; // px drawn per thumbnail
const LOT_LEAST = { width: 16 * FT, depth: 20 * FT };
const LOT_MOST = { width: 200 * FT, depth: 300 * FT };
const CLICK_SLOP = 4; // px
const GAME_ASPECT = 16 / 9;
const EYE = 1.62; // how high a person's eyes are

// Mirrors of numbers in main.js, for the growth shapes.
const SPILL_REACH = 1.0; // beyond the rim, in the can's own units (main.js: spill)
const STRAY_REACH = 1.7; // how far past the mound stray mail lands (main.js: straySpot)
const BAG_CLAIMS = 36; // bags in a heap that has been through a few rounds of sinking
// The fullest the puddles get (main.js: shapeSand).
const { landingReach, landingGrow, boxReach, betweenReach, mailReach } = GROUND.wetness;
const PUDDLES = { landing: landingReach + landingGrow, boxes: boxReach, between: betweenReach, mail: mailReach };

// What each camera can see besides the scene itself.
const LAYER = { plan: 1, marks: 2, standIns: 3 };

const $ = (id) => document.getElementById(id);
const clamp = THREE.MathUtils.clamp;
const tidy = (v, places = 4) => Math.round(v * 10 ** places) / 10 ** places;
const snapTo = (v, step) => Math.round(v / step) * step;
const halfTurn = (a) => ((((a + 180) % 360) + 360) % 360) - 180; // -180 up to 180
const copyOf = (value) => JSON.parse(JSON.stringify(value));

// ---------------------------------------------------------------- units

const UNITS_KEY = 'entropy.map.units';
let unit = localStorage.getItem(UNITS_KEY) === 'm' ? 'm' : 'ft';
const perUnit = () => (unit === 'ft' ? FT : 1);
// How finely things snap, in metres: the lot's edges, what stands on it, and the
// steps for Alt and for the arrow keys.
const STEPS = {
  ft: { lot: FT, thing: FT / 2, fine: FT / 12, nudge: [FT, FT / 4], grid: [5 * FT, 2], field: 0.5 },
  m: { lot: 0.25, thing: 0.1, fine: 0.01, nudge: [0.25, 0.05], grid: [1, 5], field: 0.1 },
};
const steps = () => STEPS[unit];

function length(metres) {
  if (unit === 'm') return `${metres.toFixed(2)} m`;
  const inches = Math.round((Math.abs(metres) / FT) * 12);
  const sign = metres < 0 && inches ? '−' : '';
  return `${sign}${Math.floor(inches / 12)}′${inches % 12 ? ` ${inches % 12}″` : ''}`;
}
const area = (sq) => (unit === 'm' ? `${Math.round(sq).toLocaleString()} m²` : `${Math.round(sq / FT / FT).toLocaleString()} sq ft`);

// ---------------------------------------------------------------- the layout

const problem = (text) => ($('problems').textContent = text);
const fetchLayout = async () => {
  const res = await fetch('/__layout');
  if (!res.ok) throw new Error(await res.text());
  return res.json();
};

let layout = await fetchLayout();
let saved = JSON.stringify(layout);
const undoStack = [];
const redoStack = [];

// The fixed things: one of each, always there. `rot` says whether it can be turned.
const FIXED = [
  { key: 'fence', label: 'Fence', handle: true },
  { key: 'gate', label: 'Gate', handle: true },
  { key: 'mailbox', label: 'Mailbox', rot: true },
  { key: 'boxes', label: 'Box pile', rot: true, shows: 'parcel' },
  { key: 'can', label: 'Trash can' },
  { key: 'waterMain', label: 'Water main' },
  { key: 'lampPost', label: 'Lamp post' },
];
const fixed = Object.fromEntries(FIXED.map((e) => [e.key, e]));

// Everything else, by id. An entry is kept for as long as its thing is there.
const thingEntries = new Map();
function entryOf(thing) {
  let e = thingEntries.get(thing.id);
  if (!e) thingEntries.set(thing.id, (e = { key: thing.id, thing: true, rot: true }));
  e.assetName = thing.asset;
  e.asset = assetNamed(thing.asset);
  e.standIn = !!e.asset?.standIn;
  e.structure = e.asset?.section === 'structures';
  const alike = layout.things.filter((t) => t.asset === thing.asset);
  e.label = alike.length > 1 ? `${thing.asset} ${alike.indexOf(thing) + 1}` : thing.asset;
  return e;
}
const things = () => layout.things.map(entryOf);
const entries = () => [...FIXED, ...things()];
const entryNamed = (key) => fixed[key] ?? (layout.things.some((t) => t.id === key) ? entryOf(layout.things.find((t) => t.id === key)) : null);

// The part of the layout an entry is about.
const dataOf = (e, from = layout) => (e.thing ? from.things.find((t) => t.id === e.key) : from[e.key === 'gate' ? 'fence' : e.key]);
const sizeOf = (e) => dataOf(e)?.size ?? e.asset?.size;

// What can be edited about an entry: null for a value that is fixed or follows
// something else (the fence only goes back and forth, the gate only along it, and
// what leans on the fence stays against it).
function read(e) {
  const s = dataOf(e);
  if (e.key === 'fence') return { x: null, z: s.z, rot: null };
  if (e.key === 'gate') return { x: s.gateX, z: null, rot: null };
  if (s.leans) return { x: spotOf(layout, s).x, z: null, rot: s.rot ?? 0 };
  return { x: s.x, z: s.z, rot: e.rot ? (s.rot ?? 0) : null };
}

function write(e, { x, z, rot }) {
  const s = dataOf(e);
  if (e.key === 'fence') {
    if (z == null) return;
    // The lot is behind the fence, so what stands on it goes with it.
    const to = tidy(clamp(z, ...FENCE_RANGE));
    const by = to - s.z;
    for (const t of things()) if (t.structure && dataOf(t).z < s.z) dataOf(t).z = tidy(dataOf(t).z + by);
    s.z = to;
    return;
  }
  if (e.key === 'gate') {
    if (x != null) s.gateX = tidy(clamp(x, layout.lot.left + MIN_SIDE, layout.lot.right - MIN_SIDE));
    return;
  }
  if (x != null) s.x = tidy(x);
  if (s.leans) s.x = tidy(spotOf(layout, s).x); // never past the end of the fence
  else if (z != null) s.z = tidy(z);
  if (rot != null && e.rot) s.rot = tidy(halfTurn(rot));
}

// Where an entry is, on the ground, for its label and for zooming to it.
function placeOf(e) {
  const f = layout.fence;
  if (e.key === 'fence') return { x: Math.max(layout.lot.left + 0.6, f.gateX - 2.6), z: f.z };
  if (e.key === 'gate') return { x: f.gateX, z: f.z + 0.42 };
  const s = dataOf(e);
  return e.thing ? spotOf(layout, s) : { x: s.x, z: s.z };
}

// The lot's edges, kept clear of the gate. The gate stays where it is in the yard.
function setEdge(edge, at) {
  const { lot, fence } = layout;
  if (edge === 'left') lot.left = tidy(clamp(at, lot.right - LOT_MOST.width, Math.min(fence.gateX - MIN_SIDE, lot.right - LOT_LEAST.width)));
  if (edge === 'right') lot.right = tidy(clamp(at, Math.max(fence.gateX + MIN_SIDE, lot.left + LOT_LEAST.width), lot.left + LOT_MOST.width));
  if (edge === 'back') lot.depth = tidy(clamp(layout.fence.z - at, LOT_LEAST.depth, LOT_MOST.depth));
}
// Wider or narrower on both sides alike, as far as the gate allows.
function setWidth(width) {
  const { lot, fence } = layout;
  const share = (fence.gateX - lot.left) / (lot.right - lot.left);
  lot.left = tidy(Math.min(fence.gateX - MIN_SIDE, fence.gateX - width * share));
  lot.right = tidy(Math.max(fence.gateX + MIN_SIDE, lot.left + width));
}

function remember() {
  undoStack.push(JSON.stringify(layout));
  if (undoStack.length > 200) undoStack.shift();
  redoStack.length = 0;
}

// ---------------------------------------------------------------- scene

const stage = $('stage');
const canvas = $('view'); // behind both views; each has a surface over its part to take the pointer
const hits = { plan: $('planHit'), camera: $('cameraHit') };
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
const world = createWorld(scene, renderer, worldOptions(layout));
world.update(9.5 / 24); // the light the yard is held at
const haze = { near: scene.fog.near, far: scene.fog.far };

const growth = []; // everything drawn only for the Growth view
const ghostMat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
const MAT = {
  boxes: ghostMat('#6b4210', 0.3),
  bags: ghostMat('#141414', 0.24),
  spill: ghostMat('#8a3412', 0.2),
  mail: ghostMat('#ffffff', 0.4),
  strays: ghostMat('#ffffff', 0.13),
  water: ghostMat('#2f74c0', 0.26),
  footprint: ghostMat('#4a2f0c', 0.3),
  select: new THREE.MeshBasicMaterial({ color: '#ffb23f', depthTest: false, transparent: true }),
};
const flat = (geo, mat, y = 0.012, layer = LAYER.plan) => {
  const mesh = new THREE.Mesh(geo.rotateX(-Math.PI / 2), mat);
  mesh.position.y = y;
  mesh.renderOrder = 2;
  mesh.layers.set(layer);
  return mesh;
};
const disc = (r, mat) => flat(new THREE.CircleGeometry(r, 40), mat);
const ring = (r, mat, w = 0.02) => flat(new THREE.RingGeometry(r - w, r, 48), mat, 0.014);
const asGrowth = (mesh) => (growth.push(mesh), mesh);

// Fence: built for the lot as it is, and built again when that changes shape. It is
// only slid about while it is being dragged.
const fenceRig = new THREE.Group();
const gateRig = new THREE.Group();
let fence = null;
let fenceFor = '';
let fenceZ = 0;
function buildFence() {
  const { z, ...shape } = fenceOptions(layout);
  const now = JSON.stringify(shape);
  if (now !== fenceFor) {
    if (fence) {
      fenceRig.remove(fence.group);
      fence.group.traverse((o) => o.geometry?.dispose());
    }
    fenceFor = now;
    fenceZ = z;
    fence = createFence({ z, ...shape });
    fence.gate.userData.entry = fixed.gate; // grabbing the gate itself slides it along
    fenceRig.add(fence.group);
  }
  fenceRig.position.z = z - fenceZ;
}
const gateDisc = flat(new THREE.CircleGeometry(0.2, 32), MAT.select.clone(), 0.03);
gateDisc.material.opacity = 0.85;
gateRig.add(gateDisc);
fixed.fence.group = fenceRig;
fixed.gate.group = gateRig;
scene.add(fenceRig, gateRig);
buildFence();

// Mailbox, with the heap of mail under its door and where stray letters end up.
const mailbox = createMailbox();
fixed.mailbox.group = mailbox.group;
scene.add(mailbox.group);
const mailMound = asGrowth(disc(MOUND_MAX_RADIUS, MAT.mail));
const mailStrays = asGrowth(flat(new THREE.RingGeometry(MOUND_MAX_RADIUS + 0.15, MOUND_MAX_RADIUS + STRAY_REACH, 48), MAT.strays, 0.01));
scene.add(mailMound, mailStrays);

// Box pile: every column it can use, darker for the ones it fills first, and a few
// real boxes in the first of them.
const boxes = new THREE.Group();
const boxSites = createPackageSites().sites;
boxSites.forEach((site, rank) => {
  const tile = asGrowth(flat(new THREE.PlaneGeometry(0.5, 0.44), MAT.boxes.clone()));
  tile.material.opacity = 0.42 - (0.3 * rank) / boxSites.length;
  tile.position.set(site.x, 0.012, site.z);
  boxes.add(tile);
});
boxSites.slice(0, 7).forEach((site, rank) => {
  let y = 0;
  for (let k = 0; k < (rank < 3 ? 2 : 1); k++) {
    const box = makePackage();
    box.obj.position.set(site.x, y + box.size.h / 2, site.z);
    box.obj.rotation.y = Math.random() < 0.5 ? Math.PI : 0;
    y += box.size.h;
    boxes.add(box.obj);
  }
});
fixed.boxes.group = boxes;
scene.add(boxes);

// Trash can, where its loose trash spills, and the bag heap round it.
const can = createTrashCan({ scale: 1.3, lidAngle: LID_ANGLE });
can.setFill(0.5); // shown full, as it soon is
for (let i = 0; i < 12; i++) can.update(1);
const spill = asGrowth(
  flat(new THREE.RingGeometry(can.rimRadius + 0.14, can.rimRadius + 0.14 + SPILL_REACH, 40, 1, -SPILL_ARC[1], SPILL_ARC[1] - SPILL_ARC[0]), MAT.spill),
);
spill.position.y = 0.012 / can.scale;
can.group.add(spill);
fixed.can.group = can.group;
scene.add(can.group);
const bagGhosts = new THREE.Group();
const bagSample = Array.from({ length: 6 }, () => makeBag().obj);
const bagGeo = new THREE.CircleGeometry(0.26, 24).rotateX(-Math.PI / 2);
scene.add(bagGhosts, ...bagSample);

// Water main, and the puddles its leak makes at its worst.
const mainFrom = { ...layout.waterMain };
const waterMain = createWaterMain(mainFrom);
const waterRig = new THREE.Group().add(waterMain.group);
const landingOffset = { x: waterMain.landing.x - mainFrom.x, z: waterMain.landing.z - mainFrom.z };
fixed.waterMain.group = waterRig;
const puddles = Object.fromEntries(Object.entries(PUDDLES).map(([key, r]) => [key, asGrowth(disc(r, MAT.water))]));
scene.add(waterRig, ...Object.values(puddles));

const lampFrom = { ...layout.lampPost };
const poleRig = new THREE.Group().add(createPoles(lampFrom).group);
fixed.lampPost.group = poleRig;
scene.add(poleRig);
for (const e of FIXED) e.group.userData.entry ??= e;

// --- The things: each has a model of its own, built when it first turns up and again
// if its size changes.

const casts = (root) =>
  root.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });

// A model and the ground it covers, as if it stood at the origin.
function buildBody(asset, size) {
  const group = new THREE.Group();
  let box;
  let footprint = null;
  if (asset) {
    const made = asset.make(asset.standIn ? size : undefined);
    casts(made.obj);
    if (asset.standIn) made.obj.traverse((o) => o.layers.set(LAYER.standIns));
    group.add(made.obj);
    footprint = made.footprint;
    box = new THREE.Box3().setFromObject(made.obj);
    if (asset.standIn) {
      const [w, h, d] = size; // the walls, not the eaves
      box.set(new THREE.Vector3(-w / 2, 0, -d / 2), new THREE.Vector3(w / 2, h, d / 2));
    }
  } else {
    // Nothing by that name any more: a marker, so that it can be found and taken away.
    const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 20), new THREE.MeshStandardMaterial({ color: '#8c8f93' }));
    stub.position.y = 0.15;
    group.add(stub);
    box = new THREE.Box3().setFromObject(stub);
  }
  return { group, box, footprint };
}

function syncThings() {
  const there = new Set();
  for (const e of things()) {
    there.add(e.key);
    const shape = JSON.stringify([e.assetName, e.standIn ? sizeOf(e) : null]);
    if (e.shape !== shape) {
      if (e.group) discard(e);
      const body = buildBody(e.asset, sizeOf(e));
      Object.assign(e, { shape, group: body.group, box: body.box });
      if (body.footprint) {
        e.ring = asGrowth(ring(body.footprint, MAT.footprint));
        e.ring.visible = showing.growth;
        e.group.add(e.ring);
      }
      e.group.userData.entry = e;
      scene.add(e.group);
    }
    const at = spotOf(layout, dataOf(e));
    e.group.position.set(at.x, 0, at.z);
    e.group.rotation.y = at.turn;
  }
  for (const [key, e] of thingEntries) {
    if (there.has(key)) continue;
    if (e.group) discard(e);
    thingEntries.delete(key);
  }
}
function discard(e) {
  scene.remove(e.group);
  if (e.ring) growth.splice(growth.indexOf(e.ring), 1);
  e.ring = null;
  if (e.standIn) e.group.traverse((o) => o.geometry?.dispose());
}

// Corners of the ground a thing covers.
function corners(e) {
  const at = placeOf(e);
  const spot = { x: at.x, z: at.z, rot: dataOf(e).rot ?? 0 };
  const { min, max } = e.box;
  return [[min.x, min.z], [max.x, min.z], [max.x, max.z], [min.x, max.z]].map(([x, z]) => toYard(spot, x, z));
}
function extent(e) {
  const at = corners(e);
  const xs = at.map((p) => p.x);
  const zs = at.map((p) => p.z);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

// --- The grid, counted from the lot's front left corner.

const gridMats = [0.09, 0.2].map((opacity) => new THREE.LineBasicMaterial({ color: '#3a2c18', transparent: true, opacity, depthWrite: false }));
const grid = new THREE.Group();
scene.add(grid);
let gridFor = '';
function buildGrid() {
  const { lot, fence: f } = layout;
  const [step, bold] = steps().grid;
  const now = JSON.stringify([lot, f.z, step]);
  if (now === gridFor) return;
  gridFor = now;
  for (const line of grid.children) line.geometry.dispose();
  grid.clear();
  const past = 12; // metres beyond the lot on every side
  const x0 = -Math.ceil(past / step);
  const x1 = Math.ceil((lot.right - lot.left + past) / step);
  const z0 = -Math.ceil((lot.depth + past) / step);
  const z1 = Math.ceil(past / step);
  const points = [[], []];
  for (let k = x0; k <= x1; k++) points[k % bold ? 0 : 1].push(lot.left + k * step, 0, f.z + z0 * step, lot.left + k * step, 0, f.z + z1 * step);
  for (let k = z0; k <= z1; k++) points[k % bold ? 0 : 1].push(lot.left + x0 * step, 0, f.z + k * step, lot.left + x1 * step, 0, f.z + k * step);
  points.forEach((list, i) => {
    const line = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(list, 3)), gridMats[i]);
    line.position.y = 0.006;
    line.layers.set(LAYER.plan);
    grid.add(line);
  });
}

// --- What marks the selection.

const selectRing = flat(new THREE.RingGeometry(0.94, 1, 64), MAT.select, 0.04, LAYER.marks);
selectRing.renderOrder = 10;
selectRing.visible = false;
scene.add(selectRing);

// The turning handle: a knob just outside the ring, on the side the selected thing
// faces, joined to the spot it turns about. Drag it round to turn the thing.
const KNOB_PX = 9; // radius on screen, whatever the zoom
const KNOB_SNAP = 15; // degrees, with Shift held
const knob = flat(new THREE.CircleGeometry(1, 32), MAT.select.clone(), 0.05, LAYER.marks);
knob.renderOrder = 11;
const knobRim = flat(new THREE.RingGeometry(0.62, 1, 32), new THREE.MeshBasicMaterial({ color: '#1c1a17', depthTest: false }), 0.001, LAYER.marks);
knobRim.renderOrder = 12;
knob.add(knobRim);
const stalk = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]), new THREE.LineBasicMaterial({ color: '#ffb23f', depthTest: false }));
stalk.renderOrder = 10;
stalk.layers.set(LAYER.marks);
knob.visible = stalk.visible = false;
scene.add(knob, stalk);

// ---------------------------------------------------------------- keeping the scene in step

const _pos = new THREE.Vector3();
let dirty = true; // the picture needs drawing again

// `settled` is false while something is being dragged: the fence, which is slow to
// build, waits until it is let go.
function sync({ settled = true } = {}) {
  if (settled) buildFence();
  const f = layout.fence;
  fenceRig.position.z = f.z - fenceZ;
  gateRig.position.set(f.gateX, 0, f.z + 0.42);
  world.setLayout(worldOptions(layout));

  const place = (group, s, turn = true) => {
    group.position.set(s.x, 0, s.z);
    if (turn) group.rotation.y = deg(s.rot ?? 0);
  };
  place(mailbox.group, layout.mailbox);
  place(boxes, layout.boxes);
  place(can.group, layout.can, false);
  waterRig.position.set(layout.waterMain.x - mainFrom.x, 0, layout.waterMain.z - mainFrom.z);
  poleRig.position.set(layout.lampPost.x - lampFrom.x, 0, layout.lampPost.z - lampFrom.z);
  syncThings();
  buildGrid();
  scene.updateMatrixWorld();

  // Mail heap: directly under the open flap, as in the yard.
  const mailAt = mailbox.group.localToWorld(_pos.set(0, 0, mailbox.doorZ + 0.22)).clone();
  mailMound.position.set(mailAt.x, 0.016, mailAt.z);
  mailStrays.position.set(mailAt.x, 0.01, mailAt.z);

  // Puddles: under the tap, among the boxes, half way to the mail, and round the mail.
  const landing = { x: layout.waterMain.x + landingOffset.x, z: layout.waterMain.z + landingOffset.z };
  const boxMiddle = toYard(layout.boxes, ...BOX_CENTRE);
  puddles.landing.position.set(landing.x, 0.008, landing.z);
  puddles.boxes.position.set(boxMiddle.x, 0.008, boxMiddle.z);
  puddles.between.position.set((landing.x + mailAt.x) / 2, 0.008, (landing.z + mailAt.z) / 2);
  puddles.mail.position.set(mailAt.x, 0.008, mailAt.z);

  // Bag heap: claim spots the way the yard does, with the fence where it is now.
  const sites = createBagSites({ fromAngle: BAG_ARC[0], toAngle: BAG_ARC[1], allow: bagAllowed(layout) });
  const claimed = Array.from({ length: BAG_CLAIMS }, () => sites.claim({})).filter((s) => s && !s.level);
  bagGhosts.clear();
  for (const site of claimed) {
    const mesh = new THREE.Mesh(bagGeo, MAT.bags);
    mesh.position.set(layout.can.x + site.x, 0.013, layout.can.z + site.z);
    mesh.renderOrder = 2;
    mesh.layers.set(LAYER.plan);
    bagGhosts.add(mesh);
  }
  bagSample.forEach((bag, i) => {
    const site = claimed[i];
    bag.visible = !!site;
    if (site) bag.position.set(layout.can.x + site.x, 0, layout.can.z + site.z);
  });

  if (selected?.thing && !dataOf(selected)) select(null);
  buildPlaced();
  placeSelection();
  refreshPanel();
  // The camera goes with what it is framing, but not while that is dragged about in it.
  if (cam && !(drag && active === 'camera')) poseEye();
  dirty = true;
}

// ---------------------------------------------------------------- cameras

const plan = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
for (const layer of Object.values(LAYER)) plan.layers.enable(layer);
const view = { target: new THREE.Vector3(0.5, 0, 0.4), tilt: 0 };
const eye = new THREE.PerspectiveCamera(40, GAME_ASPECT, 0.1, 400);
eye.layers.enable(LAYER.marks);
const controls = new OrbitControls(eye, hits.camera);
controls.maxPolarAngle = Math.PI / 2 - 0.02;
controls.maxDistance = 90;

// Where the game stands in an ordinary wide window (frame() in main.js).
function gamePose({ left, right, front }) {
  const tilt = deg(15);
  const centreY = 0.95;
  const halfWidth = Math.tan(deg(20)) * GAME_ASPECT;
  const lowest = Math.tan(tilt + deg(20) * 0.82);
  const forDepth = (front - VIEW_Z + centreY / lowest) / (Math.cos(tilt) - Math.sin(tilt) / lowest);
  const distance = Math.max(4.8, (right - left) / 2 / halfWidth, forDepth);
  const target = new THREE.Vector3((left + right) / 2, centreY, VIEW_Z);
  return { target, distance, game: true, at: new THREE.Vector3(0.06 * Math.cos(tilt), Math.sin(tilt), Math.cos(tilt)).multiplyScalar(distance).add(target) };
}
// ...once all the junk has landed (junkView() in main.js).
function junkPose() {
  let pose = gamePose(YARD_VIEW);
  for (let i = 0; i < 3; i++) {
    let { left, right, front } = YARD_VIEW;
    for (const e of things()) {
      if (e.asset?.section !== 'junk') continue;
      const { x0, x1, z1 } = extent(e);
      const narrower = clamp(1 - ((placeOf(e).z - VIEW_Z) * 0.97) / pose.distance, 0.6, 1.4);
      right = Math.max(right, (2 * (x1 + 0.2) - left * (1 - narrower)) / (1 + narrower));
      left = Math.min(left, (2 * (x0 - 0.2) - right * (1 - narrower)) / (1 + narrower));
      front = Math.max(front, z1 + 0.2);
    }
    pose = gamePose({ left, right, front });
  }
  return pose;
}
const CAMS = {
  one: ['Day 1', () => gamePose(YARD_VIEW), 'The game, as it starts'],
  later: ['Junk in', junkPose, 'The game, once the junk has landed'],
  gate: ['Gate', () => {
    const { gateX: x, z } = layout.fence;
    return { at: new THREE.Vector3(x, EYE, z + 0.6), target: new THREE.Vector3(x, EYE - 0.1, z - 5) };
  }, 'Standing at the gate'],
  back: ['Back', () => {
    const { lot: { left, right, depth }, fence: f } = layout;
    return { at: new THREE.Vector3((left + right) / 2, EYE, f.z - depth + 1.5), target: new THREE.Vector3(f.gateX, EYE - 0.3, f.z - 8) };
  }, 'Standing at the back of the lot'],
  above: ['Above', () => {
    const { lot: { left, right, depth }, fence: f } = layout;
    const c = (left + right) / 2;
    const r = Math.max(depth, (right - left) * 1.4);
    return { at: new THREE.Vector3(c + r * 0.55, r * 0.6, f.z + r * 0.5), target: new THREE.Vector3(c, 0, f.z - depth * 0.48), fov: 40, clear: true };
  }, 'From the air'],
};
let cam = 'later'; // which of these the eye is at; null once it has been moved
let pose = null;
let active = 'plan'; // which view the pointer is in, or was last

function poseEye(id = cam) {
  cam = id;
  pose = CAMS[id][1]();
  eye.position.copy(pose.at);
  controls.target.copy(pose.target);
  eye.lookAt(pose.target);
  controls.update();
  dirty = true;
}
// The eye in a picture of this shape. Where it is the game's, the lens is opened until
// the whole of the game's picture fits; #shot marks where its edges are.
function shapeEye(aspect) {
  eye.aspect = aspect;
  eye.fov = pose.game ? 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(deg(20)) * Math.max(1, GAME_ASPECT / aspect))) : (pose.fov ?? 60);
  eye.updateProjectionMatrix();
}
// It is somewhere of its own once it has been moved by hand; a click alone is not that.
let steering = false;
controls.addEventListener('start', () => (steering = true));
controls.addEventListener('end', () => (steering = false));
controls.addEventListener('change', () => {
  dirty = true;
  if (!steering || !cam) return;
  cam = null;
  markCam();
});

// How the two views share the stage: the plan's share of its width, and which of them
// are shown ('both', 'plan' or 'camera').
const SPLIT_KEY = 'entropy.map.split';
const SHOWN_KEY = 'entropy.map.shown';
const PANE_LEAST = 200; // px
const storedSplit = Number(localStorage.getItem(SPLIT_KEY));
let split = storedSplit > 0 && storedSplit < 1 ? storedSplit : 0.5;
let shown = ['both', 'plan', 'camera'].find((v) => v === localStorage.getItem(SHOWN_KEY)) ?? 'both';
const has = (which) => shown === 'both' || shown === which;

let W = 0; // of the plan
let H = 0;
const lens = { x: 0, w: 0 }; // where the camera's view is across the stage
function resize() {
  const [w, h] = [stage.clientWidth, stage.clientHeight];
  if (!w || !h) return;
  const least = Math.min(PANE_LEAST, w / 3);
  const across = shown === 'both' ? Math.round(clamp(split * w, least, w - least)) : shown === 'plan' ? w : 0;
  W = across;
  H = h;
  Object.assign(lens, { x: across, w: w - across });
  $('planPane').hidden = !has('plan');
  $('cameraPane').hidden = !has('camera');
  Object.assign($('planPane').style, { left: '0', width: `${W}px` });
  Object.assign($('cameraPane').style, { left: `${lens.x}px`, width: `${lens.w}px` });
  $('divider').hidden = shown !== 'both';
  $('divider').style.left = `${across}px`;
  $('divider').setAttribute('aria-valuenow', String(Math.round((across / w) * 100)));
  $('openPlan').hidden = has('plan');
  document.body.classList.toggle('no-plan', !has('plan'));
  $('openCamera').hidden = has('camera');
  $('hidePlan').hidden = $('hideCamera').hidden = shown !== 'both';
  // Over the plan, or the camera if that is all there is.
  $('chip').style.left = `${has('plan') ? W / 2 : w / 2}px`;
  $('chip').style.maxWidth = `${(has('plan') ? W : w) - 16}px`;
  if (!hits[active].offsetParent) active = has('plan') ? 'plan' : 'camera';

  renderer.setSize(w, h, false);
  const shot = Math.min(lens.w, h * GAME_ASPECT);
  Object.assign($('shot').style, { width: `${shot}px`, height: `${shot / GAME_ASPECT}px` });
  if (fitted) fit(fitted);
  else placePlan();
  render(); // at once: a resized canvas is blank until it is drawn
}
function setShown(to) {
  shown = to;
  localStorage.setItem(SHOWN_KEY, shown);
  resize();
}
function setSplit(to) {
  split = clamp(to, 0.05, 0.95);
  resize();
  localStorage.setItem(SPLIT_KEY, String(split));
}

function placeOrtho(camera, target, tilt, aspect) {
  Object.assign(camera, { left: -HALF_HEIGHT * aspect, right: HALF_HEIGHT * aspect, top: HALF_HEIGHT, bottom: -HALF_HEIGHT });
  camera.position.copy(target).add(_pos.set(0, 60 * Math.cos(tilt), 60 * Math.sin(tilt)));
  camera.rotation.set(-(Math.PI / 2 - tilt), 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
function placePlan() {
  if (W && H) placeOrtho(plan, view.target, view.tilt, W / H);
  dirty = true;
}

// Metres of ground per pixel on screen, across.
const metresPerPixel = () => (2 * HALF_HEIGHT) / plan.zoom / H;
// The same at a point, in either view.
function metresPerPixelAt(point, which) {
  if (which === 'plan') return metresPerPixel();
  return (2 * Math.tan(deg(eye.fov / 2)) * eye.position.distanceTo(_pos.set(point.x, 0, point.z))) / H;
}

// The ground to take in: 'all' of it, or the 'yard' in front of the fence.
function bounds(what) {
  const yard = entries().filter((e) => !e.structure).map(placeOf);
  const { lot, fence: f } = layout;
  const xs = yard.map((p) => p.x);
  const zs = yard.map((p) => p.z);
  const b = { x0: Math.min(...xs) - 1.2, x1: Math.max(...xs) + 1.2, z0: Math.min(f.z, ...zs) - 1.2, z1: Math.max(...zs) + 1.2 };
  if (what === 'yard') return b;
  return { x0: Math.min(b.x0, lot.left - 2.6), x1: Math.max(b.x1, lot.right + 1), z0: f.z - lot.depth - 2, z1: b.z1 + 0.6 };
}
let fitted = 'all'; // what the plan is fitted to, until it is moved
const CLEAR = { top: 62, bottom: 56 }; // px taken by the buttons
function fit(what = 'all') {
  fitted = what;
  if (!W || !H) return;
  const { x0, x1, z0, z1 } = bounds(what);
  const mpp = Math.max((x1 - x0) / W, (z1 - z0) / Math.max(100, H - CLEAR.top - CLEAR.bottom));
  plan.zoom = clamp((2 * HALF_HEIGHT) / H / mpp, ...ZOOM);
  view.target.set((x0 + x1) / 2, 0, (z0 + z1) / 2 + ((CLEAR.bottom - CLEAR.top) / 2) * mpp);
  placePlan();
}

function markCam() {
  $('cams').value = cam ?? '';
  $('shot').hidden = !(cam && pose?.game);
}
function setTilt(on) {
  view.tilt = on ? TILT : 0;
  $('tilt').setAttribute('aria-pressed', String(on));
  if (!has('plan')) setShown('both');
  placePlan();
}

// ---------------------------------------------------------------- drawing

function drawWith(camera, { clear }) {
  Object.assign(scene.fog, clear ? { near: 1000, far: 2000 } : haze); // no haze from high up
  renderer.render(scene, camera);
}

function render() {
  const h = H;
  if (!h) return;
  dirty = false;
  if (showing.standIns) eye.layers.enable(LAYER.standIns);
  else eye.layers.disable(LAYER.standIns);
  renderer.setScissorTest(true);
  const into = (x, w) => {
    renderer.setViewport(x, 0, w, h);
    renderer.setScissor(x, 0, w, h);
  };
  renderer.shadowMap.needsUpdate = true;
  if (has('plan') && W) {
    into(0, W);
    placeMarks('plan');
    drawWith(plan, { clear: true });
    placeTags();
    drawOver();
  }
  if (has('camera') && lens.w) {
    into(lens.x, lens.w);
    placeMarks('camera');
    shapeEye(lens.w / h);
    if (!showing.standIns) renderer.shadowMap.needsUpdate = true; // theirs are left out too
    drawWith(eye, { clear: pose.clear });
  }
  placeMarks(active);
}

// A point on the ground, in pixels on the plan.
function onScreen(x, z) {
  _pos.set(x, 0, z).project(plan);
  return [(_pos.x * 0.5 + 0.5) * W, (-_pos.y * 0.5 + 0.5) * H];
}

// --- What is drawn over the plan: measurements, the edges to take hold of, limits.

const over = $('over');
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent = over, text) => {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) node.setAttribute(k, v);
  if (text != null) node.textContent = text;
  parent.append(node);
  return node;
};
const PAPER = '#d9c79f';
function words(x, y, text, { color = '#2b2720', size = 11, weight = 400, anchor = 'middle', turn = 0 } = {}) {
  el('text', { x: 0, y: 0, transform: `translate(${x} ${y})${turn ? ` rotate(${turn})` : ''}`, 'font-size': size, 'font-weight': weight, 'text-anchor': anchor, 'dominant-baseline': 'central', style: `fill:${color};paint-order:stroke;stroke:${PAPER};stroke-width:4px` }, over, text);
}
// A measurement between two points on the ground, `off` pixels out to the side (below
// or to the right), with its length in the middle.
function dimension(x0, z0, x1, z1, { color = '#2b2720', off = 0, size = 11, weight = 400 } = {}) {
  const metres = Math.hypot(x1 - x0, z1 - z0);
  if (metres < 0.02) return;
  const [a, b] = [onScreen(x0, z0), onScreen(x1, z1)];
  const up = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]);
  for (const p of [a, b]) p[up ? 0 : 1] += off;
  el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: color });
  for (const [x, y] of [a, b]) el('line', up ? { x1: x - 4, x2: x + 4, y1: y, y2: y, stroke: color } : { x1: x, x2: x, y1: y - 4, y2: y + 4, stroke: color });
  const text = length(metres);
  const room = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (room < text.length * 4) return; // no room to say so
  const beside = off ? Math.sign(off) * 11 : 0;
  words((a[0] + b[0]) / 2 + (up ? beside : 0), (a[1] + b[1]) / 2 + (up ? 0 : beside), text, { color, size, weight, turn: up ? -90 : 0 });
}
const path = (points) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
const outline = (points) => `${path(points.map((p) => onScreen(p.x, p.z)))}Z`;
const rect = ({ x0, x1, z0, z1 }) => [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];

function drawOver() {
  over.replaceChildren();
  const { lot, fence: f } = layout;
  const { left, right } = lot;
  const back = f.z - lot.depth;

  if (showing.limits) {
    // What the camera is taking in.
    if (has('camera')) {
      const dir = eye.getWorldDirection(new THREE.Vector3());
      const a = Math.atan2(dir.z, dir.x);
      const half = Math.atan(Math.tan(deg(eye.fov / 2)) * eye.aspect);
      const to = (t) => onScreen(eye.position.x + 90 * Math.cos(t), eye.position.z + 90 * Math.sin(t));
      el('path', { d: `${path([onScreen(eye.position.x, eye.position.z), to(a - half), to(a + half)])}Z`, fill: '#fff', opacity: 0.16 });
    }
    const limit = (shape, color, text, [x, z]) => {
      el('path', { d: shape, fill: 'none', stroke: color, 'stroke-width': 1.6, 'stroke-dasharray': '2 3' });
      const [px, py] = onScreen(x, z);
      words(px + 4, py - 8, text, { color, anchor: 'start' });
    };
    const sand = liveSand(layout);
    limit(outline(rect(sand)), '#1f5c99', 'sand that shifts', [sand.x0, sand.z0]);
    const shade = shadowGround(layout);
    limit(outline(rect(shade)), '#6a2c8a', 'shadows', [shade.x0, shade.z0]);
    const centre = { x: (YARD_VIEW.left + YARD_VIEW.right) / 2, z: VIEW_Z };
    const circle = Array.from({ length: 72 }, (_, i) => ({ x: centre.x + CAMERA_REACH * Math.cos((i / 36) * Math.PI), z: centre.z + CAMERA_REACH * Math.sin((i / 36) * Math.PI) }));
    limit(outline(circle), '#8a2a12', 'farthest the camera can go', [centre.x, centre.z - CAMERA_REACH]);
  }

  // Stand-ins are dashed round.
  for (const e of things()) if (e.standIn) el('path', { d: outline(corners(e)), fill: 'none', stroke: '#2b2720', 'stroke-width': 1.2, 'stroke-dasharray': '5 4', opacity: 0.6 });

  // The lot: its outline while it is being changed, and the edges to take hold of.
  const halfGate = GATE_WIDTH / 2;
  if (drag?.edge || (drag?.entry === fixed.gate && drag.moved)) el('path', { d: outline(rect({ x0: left, x1: right, z0: back, z1: f.z })), fill: 'none', stroke: '#c97800', 'stroke-width': 2 });
  for (const [edge, x0, z0, x1, z1, cursor] of [
    ['left', left, back, left, f.z, 'ew-resize'],
    ['right', right, back, right, f.z, 'ew-resize'],
    ['back', left, back, right, back, 'ns-resize'],
    ['front', left, f.z, f.gateX - halfGate, f.z, 'ns-resize'],
    ['front', f.gateX + halfGate, f.z, right, f.z, 'ns-resize'],
  ]) {
    const [a, b] = [onScreen(x0, z0), onScreen(x1, z1)];
    el('line', { class: 'edge', 'data-edge': edge, x1: a[0], y1: a[1], x2: b[0], y2: b[1], style: `cursor:${cursor}` });
  }

  const e = selected;
  if (showing.sizes) {
    dimension(left, back, right, back, { off: -20, size: 13, weight: 500 });
    dimension(left, back, left, f.z, { off: -24, size: 13, weight: 500 });
    if (!e || e.key === 'fence' || e.key === 'gate') {
      dimension(left, f.z, f.gateX - halfGate, f.z, { off: -14 });
      dimension(f.gateX + halfGate, f.z, right, f.z, { off: -14 });
    }
  }
  if (!e?.thing) return;

  if (e.structure) el('path', { d: outline(corners(e)), fill: 'none', stroke: '#c97800', 'stroke-width': 2.2 });
  // How far what stands on the lot is from its edges.
  if (showing.sizes && e.structure) {
    const { x0, x1, z0, z1 } = extent(e);
    const color = '#8a4b00';
    const x = (x0 + x1) / 2;
    const z = (z0 + z1) / 2;
    if (z < f.z && z > back) {
      if (x0 > left) dimension(left, z, x0, z, { color });
      if (x1 < right) dimension(x1, z, right, z, { color });
    }
    if (x > left && x < right) {
      if (z1 < f.z) dimension(x, z1, x, f.z, { color });
      if (z0 > back) dimension(x, z0, x, back, { color });
    }
  }
  if (e.standIn && !e.asset.scaleOnly) {
    const { min, max } = e.box;
    corners(e).forEach((p, i) => {
      const [sx, sz] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i];
      const [x, y] = onScreen(p.x, p.z);
      if (max.x > min.x) el('rect', { class: 'corner', 'data-corner': `${sx},${sz}`, x: x - 5, y: y - 5, width: 10, height: 10, style: 'cursor:nwse-resize' });
    });
  }
}

const tags = new Map();
const CROWDED = 0.028; // metres per pixel, past which the yard's names only get in each other's way
function placeTags() {
  const crowded = metresPerPixel() > CROWDED;
  for (const [e, tag] of tags) {
    const at = placeOf(e);
    const [x, y] = onScreen(at.x, at.z);
    const off = (crowded && !e.structure && !e.handle && e !== selected) || x < -80 || x > W + 80 || y < -40 || y > H + 40;
    tag.style.display = off ? 'none' : '';
    if (!off) tag.style.transform = `translate(${x}px, ${y + 10}px) translate(-50%, 0)`;
  }
}

// ---------------------------------------------------------------- picking and dragging

const raycaster = new THREE.Raycaster();
raycaster.params.Line.threshold = 0.01; // the overhead wires run across everything; click through them
for (const layer of Object.values(LAYER)) raycaster.layers.enable(layer);
const pointer = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function aim(ev) {
  const r = hits[active].getBoundingClientRect();
  pointer.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  if (active === 'camera') shapeEye(lens.w / H);
  raycaster.setFromCamera(pointer, active === 'plan' ? plan : eye);
}
// The view under the pointer becomes the one it is aimed in, unless it is busy in the other.
function enter(which) {
  if (drag || active === which) return;
  active = which;
  placeMarks(which);
}
const cursor = (name) => {
  for (const hit of Object.values(hits)) hit.style.cursor = name;
};
const hold = (ev) => hits[active].setPointerCapture(ev.pointerId);
function groundAt(ev) {
  aim(ev);
  const at = raycaster.ray.intersectPlane(groundPlane, new THREE.Vector3());
  return at && at.distanceTo(raycaster.ray.origin) < 150 ? at : null; // not out by the horizon
}

// Things drawn but never seen, like the lamp's light cone (lit only at night) or a
// glow faded to nothing, should not catch clicks meant for what is under them.
function unseen(object) {
  for (let o = object; o; o = o.parent) if (!o.visible) return true;
  const materials = [object.material].flat().filter(Boolean);
  return materials.length > 0 && materials.every((m) => !m.visible || m.colorWrite === false || (m.transparent && m.opacity < 0.05));
}

// Everything under the pointer, nearest first, each once.
function entriesAt(ev) {
  aim(ev);
  const found = [];
  for (const hit of raycaster.intersectObjects(entries().map((e) => e.group), true)) {
    if (hit.object.isLine || growth.includes(hit.object) || unseen(hit.object)) continue;
    for (let o = hit.object; o; o = o.parent) {
      const e = o.userData.entry;
      if (!e) continue;
      if (active === 'camera') {
        // From the side the fence is in front of everything behind it, and what
        // cannot be seen cannot be picked.
        if (e.key === 'fence' || e.key === 'gate') break;
        if (e.standIn && !showing.standIns) break;
      }
      if (!found.includes(e)) found.push(e);
      break;
    }
  }
  return found;
}

let selected = null;
// What is being dragged:
//   { entry, from, start, moved, under, click }   a thing
//   { turn, entry, pivot, from, start, moved }    the knob
//   { edge, moved } or { corner, entry, ... }     the lot, or a stand-in, resized
//   { pan, x, y }                                 the view
let drag = null;
let spaceDown = false;
// Where the last plain click (no drag) landed, so clicking there again can reach
// whatever lies underneath.
let lastClick = null;

stage.addEventListener('contextmenu', (ev) => ev.preventDefault());

function onKnob(ev) {
  if (!knob.visible) return false;
  aim(ev);
  return raycaster.intersectObject(knob, false).length > 0;
}

// Which way from the pivot a point on the ground lies, in the layout's degrees.
const bearing = (pivot, g) => THREE.MathUtils.radToDeg(Math.atan2(g.x - pivot.x, g.z - pivot.z));

function startMove(entry, ev, under) {
  select(entry);
  drag = { entry, from: groundAt(ev), start: read(entry), moved: false, under, click: { x: ev.clientX, y: ev.clientY } };
  cursor('grabbing');
}
function startPan(ev) {
  drag = { pan: true, x: ev.clientX, y: ev.clientY };
  cursor('move');
}
// Leave a field that is being typed in, so that it takes what it has.
const leaveField = () => document.activeElement?.matches?.('input, select') && document.activeElement.blur();

// Before the camera's own controls hear of it, so that they can be told to keep still.
for (const which of Object.keys(hits)) hits[which].addEventListener(
  'pointerdown',
  (ev) => {
    leaveField();
    enter(which);
    const plain = ev.button === 0 && !spaceDown;
    controls.enabled = which === 'camera';
    if (plain && onKnob(ev)) {
      const g = groundAt(ev);
      const pivot = placeOf(selected);
      if (g) drag = { turn: true, entry: selected, pivot, from: bearing(pivot, g), start: read(selected).rot, moved: false };
      cursor('grabbing');
    } else {
      const under = plain ? entriesAt(ev) : [];
      if (under.length) {
        // Whatever is already selected keeps the grab even when something else is
        // drawn over it, so anything picked from the list can be dragged from the map.
        startMove(under.includes(selected) ? selected : under[0], ev, under);
      } else {
        // Empty ground, the right button or Space held: move the view instead.
        if (plain) drag = { empty: true, x: ev.clientX, y: ev.clientY };
        lastClick = null;
        if (which === 'plan') {
          startPan(ev);
          drag.empty = plain;
        }
      }
    }
    if (drag && !drag.empty) controls.enabled = false;
    if (which === 'plan' || !controls.enabled) hold(ev);
  },
  { capture: true },
);

over.addEventListener('pointerdown', (ev) => {
  enter('plan');
  if (ev.button !== 0 || spaceDown) {
    hold(ev);
    startPan(ev);
    return;
  }
  leaveField();
  hold(ev);
  lastClick = null;
  const { edge, corner } = ev.target.dataset;
  const click = { x: ev.clientX, y: ev.clientY };
  if (edge === 'front') startMove(fixed.fence, ev, [fixed.fence]);
  else if (edge) {
    select(null);
    drag = { edge, moved: false, click };
  } else if (corner) {
    const [sx, sz] = corner.split(',').map(Number);
    const s = dataOf(selected);
    drag = { corner: true, sx, sz, entry: selected, was: { ...copyOf(s), size: [...sizeOf(selected)] }, moved: false, click };
  }
});

// Where a thing dragged to (x, z) goes. What stands on the lot snaps to its corner, so
// that clearances come out in round numbers; the rest goes where it is put.
function snapped(e, x, z, fine) {
  if (!e.structure) return { x, z };
  const step = fine ? steps().fine : steps().thing;
  const now = extent(e);
  const at = placeOf(e);
  const [dx, dz] = [now.x0 - at.x, now.z1 - at.z];
  const { lot, fence: f } = layout;
  return { x: lot.left + snapTo(x + dx - lot.left, step) - dx, z: f.z - snapTo(f.z - (z + dz), step) - dz };
}

// A stand-in pulled by one corner: the opposite one stays where it is.
function pullCorner(ev, g) {
  const { was, sx, sz, entry } = drag;
  const step = ev.altKey ? steps().fine : steps().thing;
  const [w, h, d] = was.size;
  const pin = toYard(was, (-sx * w) / 2, (-sz * d) / 2);
  const a = deg(was.rot ?? 0);
  const [dx, dz] = [g.x - pin.x, g.z - pin.z];
  const least = 0.3;
  const nw = Math.max(least, snapTo((dx * Math.cos(a) - dz * Math.sin(a)) * sx, step));
  const nd = Math.max(least, snapTo((dx * Math.sin(a) + dz * Math.cos(a)) * sz, step));
  const s = dataOf(entry);
  s.size = [tidy(nw), h, tidy(nd)];
  const middle = toYard({ ...pin, rot: was.rot }, (sx * nw) / 2, (sz * nd) / 2);
  s.x = tidy(middle.x);
  s.z = tidy(middle.z);
}

for (const which of Object.keys(hits)) hits[which].addEventListener('pointermove', (ev) => {
  if (!drag) {
    if (ev.buttons) return;
    enter(which);
    cursor(spaceDown && which === 'plan' ? 'move' : onKnob(ev) ? 'alias' : entriesAt(ev).length ? 'grab' : 'default');
    return;
  }
  if (drag.pan) {
    const mpp = metresPerPixel();
    if (drag.empty && Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < CLICK_SLOP) return;
    drag.empty = false;
    view.target.x -= (ev.clientX - drag.x) * mpp;
    view.target.z -= ((ev.clientY - drag.y) * mpp) / Math.cos(view.tilt);
    drag.x = ev.clientX;
    drag.y = ev.clientY;
    fitted = null;
    placePlan();
    return;
  }
  if (drag.empty) {
    if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) >= CLICK_SLOP) drag = null; // turning the camera
    return;
  }
  const g = groundAt(ev);
  if (!g) return;
  // A wobble while clicking is not a move, so clicking still reaches what is underneath.
  if (!drag.moved) {
    if (drag.click && Math.hypot(ev.clientX - drag.click.x, ev.clientY - drag.click.y) < CLICK_SLOP) return;
    if (!drag.added) remember(); // putting it there was already a step of its own
    drag.moved = true;
    fitted = null; // hold the map still under the pointer
  }
  if (drag.turn) {
    // Turn by however far the pointer has gone round, so grabbing the knob off
    // centre does not make the thing jump.
    let rot = drag.start + halfTurn(bearing(drag.pivot, g) - drag.from);
    if (ev.shiftKey) rot = snapTo(rot, KNOB_SNAP);
    write(drag.entry, { rot });
  } else if (drag.edge) {
    const step = ev.altKey ? steps().fine : steps().lot;
    const { lot, fence: f } = layout;
    if (drag.edge === 'left') setEdge('left', lot.right - snapTo(lot.right - g.x, step));
    if (drag.edge === 'right') setEdge('right', lot.left + snapTo(g.x - lot.left, step));
    if (drag.edge === 'back') setEdge('back', f.z - snapTo(f.z - g.z, step));
  } else if (drag.corner) {
    pullCorner(ev, g);
  } else {
    const { start, from } = drag;
    if (!from) return;
    const to = snapped(drag.entry, (start.x ?? 0) + g.x - from.x, (start.z ?? 0) + g.z - from.z, ev.altKey);
    write(drag.entry, { x: start.x == null ? null : to.x, z: start.z == null ? null : to.z });
  }
  sync({ settled: false });
});

function drop() {
  const was = drag;
  drag = null;
  controls.enabled = true;
  cursor('default');
  if (!was) return;
  if (was.empty) select(null); // a click on open ground
  if (was.moved) {
    lastClick = null;
    sync();
    return;
  }
  if (!was.entry || was.turn || was.corner || !was.click) return;
  // A plain click. Alt-click, or a second click on the same spot, steps down to the
  // next thing under the pointer, round and round.
  const { click, under, entry } = was;
  const again = lastClick && Math.hypot(click.x - lastClick.x, click.y - lastClick.y) < CLICK_SLOP;
  if (under && under.length > 1 && again) select(under[(under.indexOf(entry) + 1) % under.length]);
  lastClick = click;
}
for (const hit of Object.values(hits)) {
  hit.addEventListener('pointerup', drop);
  hit.addEventListener('pointercancel', drop);
}

// Zoom toward the pointer.
function zoomAt(ev) {
  ev.preventDefault();
  enter('plan');
  if (active !== 'plan') return;
  const before = groundAt(ev);
  plan.zoom = clamp(plan.zoom * Math.exp(-ev.deltaY * 0.0015), ...ZOOM);
  placePlan();
  const after = groundAt(ev);
  if (before && after) view.target.add(before.sub(after));
  fitted = null;
  placePlan();
  lastClick = null;
}
for (const id of ['planHit', 'over', 'labels']) $(id).addEventListener('wheel', zoomAt, { passive: false });

// ---------------------------------------------------------------- adding and taking away

function newThing(asset, x, z, more = {}) {
  const base = asset.name.replace(/ /g, '-');
  let n = 1;
  while (layout.things.some((t) => t.id === `${base}-${n}`)) n++;
  const thing = { id: `${base}-${n}`, asset: asset.name, x: tidy(x) };
  if (asset.leans) thing.leans = true;
  else thing.z = tidy(z);
  thing.rot = 0;
  if (asset.standIn) thing.size = [...asset.size];
  Object.assign(thing, more);
  layout.things.push(thing);
  return entryOf(thing);
}

// Put one down: where the pointer let go of it, or else in the middle of the view, for
// what stands on the lot just inside the fence.
function addAsset(asset, at = null) {
  remember();
  const { lot, fence: f } = layout;
  const deep = asset.size?.[2] ?? 1;
  at ??= asset.section === 'structures'
    ? { x: (lot.left + lot.right) / 2, z: f.z - Math.min(lot.depth / 2, Math.max(deep / 2 + 1.2, 3.6)) }
    : { x: clamp(view.target.x, -6, 8), z: Math.max(clamp(view.target.z, -5, 5), f.z + 1.2) };
  const e = newThing(asset, at.x, at.z);
  sync();
  select(e);
  reveal(e);
  return e;
}

function duplicate() {
  if (!selected?.thing) return;
  remember();
  const s = copyOf(dataOf(selected));
  const by = selected.structure ? 2 * FT * 1.5 : 0.5;
  delete s.id;
  const e = newThing(selected.asset ?? { name: s.asset }, s.x, s.z ?? 0, { ...s, x: tidy(s.x + by), ...(s.leans ? {} : { z: tidy(s.z + by) }) });
  sync();
  select(e);
}
function remove() {
  if (!selected?.thing) return;
  remember();
  const at = layout.things.findIndex((t) => t.id === selected.key);
  layout.things.splice(at, 1);
  select(null);
  sync();
}

// ---------------------------------------------------------------- keys

let lastNudge = 0;

function nudge(change) {
  if (!selected) return;
  // A run of quick presses is one step to undo.
  if (performance.now() - lastNudge > 700) remember();
  lastNudge = performance.now();
  const now = read(selected);
  write(selected, {
    x: now.x == null || change.x == null ? null : now.x + change.x,
    z: now.z == null || change.z == null ? null : now.z + change.z,
    rot: now.rot == null || change.rot == null ? null : now.rot + change.rot,
  });
  sync();
}

window.addEventListener('keydown', (ev) => {
  const mod = ev.metaKey || ev.ctrlKey;
  const key = ev.key.toLowerCase();
  if (mod && key === 's') {
    ev.preventDefault();
    leaveField();
    save();
    return;
  }
  if (ev.target.matches?.('input, select')) return;
  if (mod && key === 'z') {
    ev.preventDefault();
    if (ev.shiftKey) redo();
    else undo();
    return;
  }
  if (mod && key === 'd') {
    ev.preventDefault();
    duplicate();
    return;
  }
  if (mod || ev.altKey) return;
  const fine = ev.shiftKey ? 1 : 0;
  const step = selected?.structure ? steps().nudge[fine] : [0.05, 0.01][fine];
  const turn = selected?.structure ? [15, 1][fine] : [5, 1][fine];
  const moves = {
    arrowleft: { x: -step, z: 0 },
    arrowright: { x: step, z: 0 },
    arrowup: { x: 0, z: -step },
    arrowdown: { x: 0, z: step },
    q: { rot: turn },
    e: { rot: -turn },
  };
  if (moves[key] && selected) {
    ev.preventDefault();
    nudge(moves[key]);
  } else if (key === ' ') {
    spaceDown = true;
    if (active === 'plan') cursor('move');
    ev.preventDefault();
  } else if (key === 'escape') {
    if ($('layers').hidden) select(null);
    else setLayers(false);
  }
  else if (key === 'delete' || key === 'backspace') remove();
  else if (key === 't') setTilt(!view.tilt);
  else if (key === 'g') flip('growth');
  else if (key === 'i') setDetails($('inspector').hidden);
  else if (key === 'v') setShown({ both: 'plan', plan: 'camera', camera: 'both' }[shown]);
  else if (key === 'f' || key === 'y') {
    if (!has('plan')) setShown('both');
    fit(key === 'f' ? 'all' : 'yard');
  }
});
window.addEventListener('keyup', (ev) => {
  if (ev.key === ' ') spaceDown = false;
});
window.addEventListener('blur', () => (spaceDown = false));

// ---------------------------------------------------------------- what is shown

const SHOWS = {
  growth: ['Growth', 'How far the piles can spread (G)', true],
  grid: ['Grid', 'The ground, measured off', true],
  labels: ['Labels', 'Name tags', true],
  sizes: ['Sizes', 'Measurements', true],
  limits: ['Limits', 'How far the game reaches: shifting sand, shadows, camera', false],
};
const showing = Object.fromEntries(Object.entries(SHOWS).map(([id, [, , on]]) => [id, on]));
showing.standIns = true; // in the camera's view; the plan always has them
function flip(id) {
  showing[id] = !showing[id];
  applyShows();
}
function applyShows() {
  for (const mesh of growth) mesh.visible = showing.growth;
  bagGhosts.visible = showing.growth;
  grid.visible = showing.grid;
  document.body.classList.toggle('no-labels', !showing.labels);
  $('standIns').setAttribute('aria-pressed', String(showing.standIns));
  for (const b of $('layers').children) b.setAttribute('aria-pressed', String(showing[b.dataset.show]));
  dirty = true;
}

// ---------------------------------------------------------------- the left panel

const thumbs = new Map(); // fixed key or asset name -> canvas
const cards = new Map(); // entry -> card

// Draw every thing's picture the way the library does, with the map's own renderer.
function drawThumbs() {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color('#f3efe7');
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
  studio.environment = environment.texture;
  studio.environmentIntensity = 0.35;
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0005;
  const floor = new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2);
  // Hides whatever is sunk into the sand; the floor itself only shows as a shadow.
  const hider = new THREE.Mesh(floor, new THREE.MeshBasicMaterial({ colorWrite: false }));
  hider.renderOrder = -1;
  const shadow = new THREE.Mesh(floor, new THREE.ShadowMaterial({ opacity: 0.22 }));
  shadow.position.y = 0.001;
  shadow.receiveShadow = true;
  studio.add(new THREE.HemisphereLight(0xfff6e8, 0x9c8a70, 1.1), sun, sun.target, hider, shadow);
  const lens = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
  lens.layers.enable(LAYER.standIns);
  const dir = new THREE.Vector3(0.75, 0.5, 1.25).normalize(); // the library's angle

  const ratio = renderer.getPixelRatio();
  renderer.setPixelRatio(1);
  renderer.setSize(THUMB, THUMB, false);
  renderer.shadowMap.autoUpdate = true;

  const shoot = (key, model, sphere) => {
    studio.add(model);
    model.updateMatrixWorld(true);
    if (!sphere) {
      const box = new THREE.Box3();
      model.traverse((o) => {
        if (o.isMesh && !growth.includes(o) && !unseen(o)) box.expandByObject(o);
      });
      sphere = box.getBoundingSphere(new THREE.Sphere());
    }
    const r = Math.max(sphere.radius, 0.3);
    sun.target.position.copy(sphere.center).setY(0);
    sun.position.copy(sun.target.position).add(new THREE.Vector3(-0.5, 1.4, 0.7).multiplyScalar(r * 4));
    Object.assign(sun.shadow.camera, { left: -r * 1.6, right: r * 1.6, top: r * 1.6, bottom: -r * 1.6, near: r * 0.1, far: r * 10 });
    sun.shadow.normalBias = 0.01 * Math.min(r, 1);
    sun.shadow.camera.updateProjectionMatrix();
    const distance = (sphere.radius * 1.08) / Math.sin(deg(15));
    lens.position.copy(sphere.center).addScaledVector(dir, distance);
    lens.lookAt(sphere.center);
    Object.assign(lens, { near: distance * 0.01, far: distance * 30 });
    lens.updateProjectionMatrix();
    renderer.render(studio, lens);
    const picture = document.createElement('canvas');
    picture.width = picture.height = THUMB;
    picture.getContext('2d').drawImage(renderer.domElement, 0, 0, THUMB, THUMB);
    thumbs.set(key, picture);
    studio.remove(model);
  };

  // These run on past the picture, so frame just a telling stretch of each.
  const { fence: f, lampPost: lamp } = layout;
  const closeUps = {
    fence: new THREE.Sphere(new THREE.Vector3(f.gateX - 2, 0.6, f.z), 1),
    gate: new THREE.Sphere(new THREE.Vector3(f.gateX, 0.6, f.z), 0.9),
    lampPost: new THREE.Sphere(new THREE.Vector3(lamp.x + 0.6, 2.4, lamp.z), 2.4),
  };
  for (const e of FIXED) {
    const model = e.key === 'gate' ? fenceRig : e.group; // the gate's own group is only its handle
    shoot(e.key, model, closeUps[e.key]);
    scene.add(model);
  }
  for (const asset of ASSETS) {
    try {
      shoot(asset.name, buildBody(asset, asset.size).group);
    } catch (error) {
      console.error(asset.name, error);
      problem(`${asset.name} could not be drawn: ${error.message}`);
    }
  }

  renderer.setPixelRatio(ratio);
  renderer.shadowMap.autoUpdate = false;
  environment.dispose();
  pmrem.dispose();
  sun.dispose();
}

function makeCard(label, thumb, standIn) {
  const card = document.createElement('button');
  card.className = `card${standIn ? ' stand-in' : ''}`;
  card.title = standIn ? `${label} (stand-in)` : label;
  const picture = document.createElement('canvas');
  picture.width = THUMB;
  picture.height = 160;
  if (thumb) picture.getContext('2d').drawImage(thumb, 0, (160 - THUMB) / 2);
  const name = document.createElement('span');
  name.textContent = label;
  card.append(picture, name);
  return card;
}
function heading(grid, text) {
  const h = document.createElement('h2');
  h.className = 'section';
  h.textContent = text;
  grid.append(h);
}

let placedFor = '';
function buildPlaced() {
  const now = JSON.stringify(things().map((e) => [e.key, e.label, e.standIn]));
  if (now === placedFor) return;
  placedFor = now;
  const list = $('placedGrid');
  list.replaceChildren();
  cards.clear();
  const section = (title, items) => {
    if (!items.length) return;
    heading(list, title);
    for (const e of items) {
      const card = makeCard(e.label, thumbs.get(e.thing ? e.assetName : e.key), e.standIn);
      card.addEventListener('click', () => {
        select(e);
        reveal(e);
      });
      list.append(card);
      cards.set(e, card);
    }
  };
  section('yard', FIXED);
  for (const name of SECTIONS) section(name, things().filter((e) => e.asset?.section === name));
  section('no such piece', things().filter((e) => !e.asset));

  for (const tag of tags.values()) tag.remove();
  tags.clear();
  for (const e of entries()) {
    const tag = document.createElement('div');
    tag.className = `tag${e.handle ? ' handle' : ''}${e.standIn ? ' stand-in' : ''}`;
    tag.textContent = e.label;
    // A tag always sits on its own thing's spot, so it is a grip that nothing can cover.
    tag.addEventListener('pointerdown', (ev) => {
      leaveField();
      enter('plan');
      hold(ev);
      lastClick = null;
      if (ev.button === 0 && !spaceDown) startMove(e, ev, [e]);
      else startPan(ev);
    });
    tag.addEventListener('contextmenu', (ev) => ev.preventDefault());
    $('labels').append(tag);
    tags.set(e, tag);
  }
  markSelected();
}

const addCards = new Map(); // asset name -> card
function buildAdd() {
  const list = $('addGrid');
  for (const name of SECTIONS) {
    heading(list, name);
    for (const asset of ASSETS.filter((a) => a.section === name)) {
      const card = makeCard(asset.name, thumbs.get(asset.name), asset.standIn);
      addCards.set(asset.name, card);
      list.append(card);
      card.addEventListener('pointerdown', (ev) => {
        if (ev.button === 0) pickUp(asset, card, ev);
      });
      card.addEventListener('click', (ev) => {
        if (ev.detail === 0) addAsset(asset); // Enter or Space: there is no pointer to drag with
      });
    }
  }
}

// Take an asset from its card: let go over the map it goes there, let go at once it
// goes in the middle.
function pickUp(asset, card, from) {
  leaveField();
  let placed = null;
  card.setPointerCapture(from.pointerId);
  // Over either view, which becomes the one it is aimed in.
  const over = (ev) =>
    Object.keys(hits).some((which) => {
      const r = hits[which].getBoundingClientRect();
      const inside = ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom;
      if (inside) enter(which);
      return inside;
    });
  const move = (ev) => {
    if (!placed && Math.hypot(ev.clientX - from.clientX, ev.clientY - from.clientY) < CLICK_SLOP) return;
    card.style.cursor = 'grabbing';
    if (!over(ev)) return;
    const g = groundAt(ev);
    if (!g) return;
    if (!placed) {
      remember();
      fitted = null;
      placed = newThing(asset, g.x, g.z);
      sync({ settled: false });
      select(placed);
    }
    write(placed, snapped(placed, g.x, g.z, ev.altKey));
    sync({ settled: false });
  };
  const end = (ev) => {
    card.removeEventListener('pointermove', move);
    card.removeEventListener('pointerup', end);
    card.removeEventListener('pointercancel', end);
    card.style.cursor = '';
    if (placed) sync();
    else if (ev.type === 'pointerup' && card.matches(':hover') && Math.hypot(ev.clientX - from.clientX, ev.clientY - from.clientY) < CLICK_SLOP) addAsset(asset);
  };
  card.addEventListener('pointermove', move);
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', end);
}

// The measurements, and what the plan shows: each opens from an icon.
function setDetails(open) {
  $('inspector').hidden = !open;
  $('details').setAttribute('aria-expanded', String(open));
  localStorage.setItem('entropy.map.details', open ? 'open' : 'shut');
}
function setLayers(open) {
  $('layers').hidden = !open;
  $('layersButton').setAttribute('aria-expanded', String(open));
}

function setTab(name) {
  for (const [tab, panel] of [['tabPlaced', 'placed'], ['tabAdd', 'add']]) {
    $(tab).setAttribute('aria-selected', String(panel === name));
    $(panel).hidden = panel !== name;
  }
}

// ---------------------------------------------------------------- selecting

function markSelected() {
  for (const [e, card] of cards) card.setAttribute('aria-current', String(e === selected));
  for (const [e, tag] of tags) tag.classList.toggle('selected', e === selected);
}

const libraryName = (e) => e?.shows ?? (e?.asset ? e.assetName : null);

// quiet: the pick came from elsewhere (the library, or a link), so don't pass it on.
function select(e, { quiet = false } = {}) {
  const changed = e !== selected;
  selected = e;
  if (changed) history.replaceState(null, '', e ? `#${encodeURI(e.key)}` : location.pathname);
  if (e && changed && !quiet) follow.send(libraryName(e));
  markSelected();
  if (e && changed) cards.get(e)?.scrollIntoView({ block: 'nearest' });
  placeSelection();
  refreshPanel();
  dirty = true;
}

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _centre = new THREE.Vector3();

// Keep the knob a steady size on screen, just outside the selection, facing the way the
// selected thing does. Done for every picture, since zooming changes its size and the
// two views are not alike.
function placeMarks(which) {
  // On the plan a structure has an outline instead (drawOver).
  selectRing.visible = !!selected && selected.key !== 'fence' && !(selected.structure && which === 'plan');
  const rot = selected ? read(selected).rot : null;
  knob.visible = stalk.visible = rot != null;
  if (!knob.visible) return;
  const pivot = placeOf(selected);
  const mpp = metresPerPixelAt(pivot, which);
  const a = deg(rot);
  // Far enough out to clear the thing: its front, or the ring round it.
  const reach = 16 * mpp + (selected.structure ? selected.box.max.z + 10 * mpp : Math.hypot(selectRing.position.x - pivot.x, selectRing.position.z - pivot.z) + selectRing.scale.x);
  knob.position.set(pivot.x + Math.sin(a) * reach, 0.05, pivot.z + Math.cos(a) * reach);
  knob.scale.setScalar(KNOB_PX * mpp);
  stalk.position.set(pivot.x, 0.05, pivot.z);
  stalk.scale.set(1, 1, Math.max(0.01, reach - KNOB_PX * mpp));
  stalk.rotation.y = a;
  knob.updateMatrixWorld(true);
}

function placeSelection() {
  placeMarks(active);
  if (!selected || selected.key === 'fence') return;
  if (selected.key === 'gate') {
    selectRing.position.set(layout.fence.gateX, 0.04, layout.fence.z);
    selectRing.scale.setScalar(GATE_WIDTH / 2 + 0.1);
    return;
  }
  // Round the thing itself, not the growth shapes drawn with it.
  _box.makeEmpty();
  if (selected.key === 'lampPost') _box.setFromCenterAndSize(_centre.set(layout.lampPost.x, 0, layout.lampPost.z), _size.set(0.4, 1, 0.4));
  else for (const child of selected.group.children) if (!growth.includes(child)) _box.expandByObject(child);
  _box.getCenter(_centre);
  _box.getSize(_size);
  selectRing.position.set(_centre.x, 0.04, _centre.z);
  selectRing.scale.setScalar(Math.max(0.3, Math.hypot(_size.x, _size.z) / 2 + 0.06));
}

// Centre the plan on a thing, only if it is out of sight unless `always`.
function reveal(e, always = false) {
  const at = placeOf(e);
  const [x, y] = onScreen(at.x, at.z);
  const margin = 60;
  if (!has('plan') || !W || (!always && x > margin && x < W - margin && y > margin && y < H - margin)) return;
  fitted = null;
  view.target.x = at.x;
  view.target.z = at.z;
  placePlan();
}

// ---------------------------------------------------------------- the right panel

// The numbers about whatever is selected: { label, get, set, kind, least, most, title }.
// Lengths are in metres here, whatever they are shown in.
function fieldsFor(e) {
  const { lot, fence: f } = layout;
  const gateFromLeft = { label: 'Gate from left', title: 'Moves the gate; the lot stays where it is', get: () => f.gateX - layout.lot.left, set: (v) => write(fixed.gate, { x: layout.lot.left + v }) };
  if (!e || e.key === 'fence' || e.key === 'gate') {
    const size = [
      { label: 'Width', title: 'Wider or narrower on both sides of the gate', get: () => lot.right - lot.left, set: setWidth, least: LOT_LEAST.width, most: LOT_MOST.width },
      { label: 'Depth', get: () => lot.depth, set: (v) => (lot.depth = tidy(v)), least: LOT_LEAST.depth, most: LOT_MOST.depth },
      gateFromLeft,
      { label: 'Side fence height', title: 'The sides and back', get: () => lot.height, set: (v) => (lot.height = tidy(v)), least: 0.5, most: 3.1 },
    ];
    if (e?.key === 'gate') return [gateFromLeft, { label: 'From right', get: () => lot.right - f.gateX, set: (v) => write(fixed.gate, { x: lot.right - v }) }];
    if (e?.key === 'fence') return [{ label: 'Behind mailbox', title: 'The lot goes with the fence', get: () => layout.mailbox.z - f.z, set: (v) => write(fixed.fence, { z: layout.mailbox.z - v }) }, ...size];
    return size;
  }
  const fields = [];
  const now = read(e);
  if (e.structure) {
    // From the edges of the lot to the edges of the thing.
    fields.push(
      { label: 'Left gap', title: 'From the left fence', get: () => extent(e).x0 - layout.lot.left, set: (v) => write(e, { x: placeOf(e).x + (layout.lot.left + v - extent(e).x0) }) },
      { label: 'Front gap', title: 'From the front fence', get: () => layout.fence.z - extent(e).z1, set: (v) => write(e, { z: placeOf(e).z + (layout.fence.z - v - extent(e).z1) }) },
    );
  } else {
    fields.push({ label: 'Right of gate', title: 'Less than nothing is to the left', get: () => placeOf(e).x - layout.fence.gateX, set: (v) => write(e, { x: layout.fence.gateX + v }) });
    if (now.z != null) fields.push({ label: 'In front of fence', get: () => placeOf(e).z - layout.fence.z, set: (v) => write(e, { z: layout.fence.z + v }) });
  }
  if (now.rot != null) fields.push({ label: 'Turn', kind: 'deg', get: () => read(e).rot, set: (v) => write(e, { rot: v }) });
  if (e.standIn) {
    const side = (i, label) => ({
      label, least: 0.15, most: 60, title: 'What the real model should be',
      get: () => sizeOf(e)[i],
      set: (v) => {
        const size = [...sizeOf(e)];
        size[i] = tidy(v);
        dataOf(e).size = size;
      },
    });
    fields.push(side(0, 'Wide'), side(2, 'Deep'), side(1, 'High'));
  }
  return fields;
}

let fieldsShown = '';
let fieldInputs = [];
function refreshFields() {
  const now = JSON.stringify([selected?.key ?? null, unit, selected?.standIn ?? false, selected?.thing ? !!dataOf(selected)?.leans : false]);
  if (now !== fieldsShown) {
    fieldsShown = now;
    $('fields').replaceChildren();
    fieldInputs = fieldsFor(selected).map((field, i) => {
      const row = document.createElement('label');
      row.className = 'field';
      if (field.title) row.title = field.title;
      const input = document.createElement('input');
      input.type = 'number';
      input.step = field.kind === 'deg' ? 5 : steps().field;
      const units = field.kind === 'deg' ? '°' : unit;
      row.append(field.label, input, units);
      $('fields').append(row);
      const e = selected;
      input.addEventListener('change', () => {
        const v = input.valueAsNumber;
        const current = fieldsFor(e)[i]; // as the layout is now
        const metres = current.kind === 'deg' ? v : v * perUnit();
        if (Number.isFinite(v) && metres >= (current.least ?? -Infinity) - 1e-6 && metres <= (current.most ?? Infinity) + 1e-6) {
          remember();
          current.set(metres);
          sync();
        }
        showField(input, fieldsFor(e)[i]); // what it now is, or still is
      });
      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === 'Escape') input.blur();
      });
      return input;
    });
  }
  const fields = fieldsFor(selected);
  fieldInputs.forEach((input, i) => {
    if (document.activeElement !== input && fields[i]) showField(input, fields[i]);
  });
}
function showField(input, field) {
  const v = field.get();
  input.value = String(tidy(field.kind === 'deg' ? v : v / perUnit(), 2));
}

// How a real model compares with what its stand-in was meant to be, or null.
function mismatch(e) {
  const meant = dataOf(e)?.size;
  if (!e.asset || e.standIn || !meant) return null;
  const is = e.asset.size ?? [e.box.max.x - e.box.min.x, e.box.max.y, e.box.max.z - e.box.min.z];
  return meant.some((v, i) => Math.abs(v - is[i]) > 0.1 * Math.max(v, is[i])) ? `${is.map(length).join(' × ')}, planned as ${meant.map(length).join(' × ')}` : null;
}

function refreshDetails() {
  const e = selected;
  const { lot } = layout;
  $('name').textContent = e ? e.label : `${length(lot.right - lot.left)} × ${length(lot.depth)} lot`;
  const badge = $('badge');
  badge.classList.toggle('warn', !!e && (e.standIn || (e.thing && !e.asset)));
  badge.textContent = !e ? '' : e.thing && !e.asset ? 'No such piece' : e.asset?.scaleOnly ? 'For scale' : e.standIn ? 'Stand-in' : e.thing ? e.asset.section : 'Fixed';
  badge.hidden = !e;
  const notes = [];
  if (e?.standIn) notes.push(e.asset.scaleOnly ? 'Only there to judge size by. Never in the game.' : 'Not in the game: it has no model yet. Its size is what the model should be.');
  if (e?.thing && dataOf(e).leans) notes.push('Leans on the fence, so it only moves along it.');
  if (e?.key === 'gate') notes.push('Moves the gate along the fence. The lot stays where it is.');
  if (e?.key === 'fence') notes.push('Goes back and forth. The lot and what stands on it go with it.');
  const off = e?.thing && mismatch(e);
  if (off) notes.push(`The model is ${off}.`);
  $('note').textContent = notes.join(' ');
  $('note').hidden = !notes.length;
  // What can be done with it goes along the bottom of the view.
  $('chip').hidden = !e;
  $('chipName').textContent = e ? e.label : '';
  $('chipBadge').textContent = badge.textContent;
  $('chipBadge').hidden = !badge.classList.contains('warn');
  $('chipBadge').classList.toggle('warn', badge.classList.contains('warn'));
  $('duplicate').hidden = $('remove').hidden = !e?.thing;
  $('inLibrary').hidden = !libraryName(e);
  $('factsBox').hidden = !!e && e.key !== 'fence' && e.key !== 'gate';
}

function refreshFacts() {
  const { lot, fence: f } = layout;
  const { left, right, depth } = lot;
  const w = right - left;
  const rows = [];
  const row = (name, value, warn) => rows.push([name, value, warn]);
  row('Lot', `${area(w * depth)}${unit === 'ft' ? ` (${((w * depth) / FT / FT / 43560).toFixed(2)} acre)` : ''}`);
  for (const e of things().filter((t) => ['house', 'trailer home'].includes(t.assetName))) {
    const [bw, , bd] = sizeOf(e) ?? [0, 0, 0];
    const { x0, x1, z0, z1 } = extent(e);
    row(e.label, `${area(bw * bd)}, ${Math.round(((bw * bd) / (w * depth)) * 100)}% of the lot`);
    row('Yard round it', `front ${length(f.z - z1)}, back ${length(z0 - (f.z - depth))}, left ${length(x0 - left)}, right ${length(right - x1)}`);
  }
  row('Fence', `${length(2 * (w + depth) - GATE_WIDTH)} round`);
  row('Gate', `${length(GATE_WIDTH)} wide: people, not cars`);
  const standIns = things().filter((e) => e.standIn && !e.asset.scaleOnly);
  if (standIns.length) row('Stand-ins', `${standIns.length}: ${[...new Set(standIns.map((e) => e.assetName))].join(', ')}`);

  const yard = things().filter((e) => e.asset && !e.structure);
  const past = yard.map((e) => [e.label, Math.max(left - extent(e).x0, extent(e).x1 - right)]).filter(([, by]) => by > 0.02);
  if (past.length) row('Past the corner', past.sort((a, b) => b[1] - a[1]).map(([name, by]) => `${name} by ${length(by)}`).join(', '));
  const moved = yard.filter((e) => dataOf(e).leans && Math.abs(spotOf(layout, dataOf(e)).x - dataOf(e).x) > 0.005);
  if (moved.length) row('Pushed along', `${moved.map((e) => e.label).join(', ')}: the fence stops short, so kept against what there is`, true);
  const outside = things().filter((e) => e.structure && corners(e).some((p) => p.x < left - 0.01 || p.x > right + 0.01 || p.z > f.z + 0.01 || p.z < f.z - depth - 0.01));
  if (outside.length) row('Over the line', outside.map((e) => e.label).join(', '), true);
  const sand = liveSand(layout);
  const still = yard.map((e) => [e, placeOf(e)]).filter(([, p]) => p.z > f.z && (p.x < sand.x0 + 0.8 || p.x > sand.x1 - 0.8 || p.z > sand.z1 - 0.8));
  if (still.length) row('Past the shifting sand', still.map(([e]) => e.label).join(', '), true);
  const wrong = things().map((e) => [e.label, mismatch(e)]).filter(([, text]) => text);
  for (const [name, text] of wrong) row(`${name}: size`, text, true);
  const lost = things().filter((e) => !e.asset);
  if (lost.length) row('No such piece', lost.map((e) => e.label).join(', '), true);

  // Something worth looking at is marked on the ruler, as this is usually shut.
  const warned = rows.some(([, , warn]) => warn);
  $('details').classList.toggle('warn', warned);
  $('details').title = warned ? 'Measurements (I): something needs a look' : 'Measurements (I)';
  const list = $('facts');
  list.replaceChildren();
  for (const [name, value, warn] of rows) {
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = name;
    dd.textContent = value;
    if (warn) dd.className = 'warn-text';
    list.append(dt, dd);
  }
}

function refreshPanel() {
  refreshFields();
  refreshDetails();
  refreshFacts();
  const was = JSON.parse(saved);
  for (const [e, card] of cards) {
    const part = (from) => (e.key === 'gate' ? from.fence.gateX : e.key === 'fence' ? [from.fence.z, from.lot] : dataOf(e, from));
    card.classList.toggle('moved', JSON.stringify(part(layout)) !== JSON.stringify(part(was)));
  }
  const changed = JSON.stringify(layout) !== saved;
  $('save').disabled = !changed;
  $('revert').disabled = !changed;
  $('undo').disabled = !undoStack.length;
  $('redo').disabled = !redoStack.length;
  if (changed) $('save').classList.remove('saved');
}

// ---------------------------------------------------------------- changes

function restore(text) {
  layout = JSON.parse(text);
  sync();
  fieldsShown = ''; // the fields read the layout as it was
  refreshPanel();
}
function undo() {
  if (!undoStack.length) return;
  redoStack.push(JSON.stringify(layout));
  restore(undoStack.pop());
}
function redo() {
  if (!redoStack.length) return;
  undoStack.push(JSON.stringify(layout));
  restore(redoStack.pop());
}
async function revert() {
  try {
    const fresh = await fetchLayout();
    remember();
    saved = JSON.stringify(fresh);
    restore(saved);
  } catch (error) {
    problem(`Could not read what is saved: ${error.message}`);
  }
}
async function save() {
  const text = JSON.stringify(layout);
  if (text === saved) return;
  try {
    const res = await fetch('/__layout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: text });
    if (!res.ok) throw new Error(await res.text());
    saved = text;
    problem('');
    if (JSON.stringify(layout) === saved) $('save').classList.add('saved');
    setTimeout(() => $('save').classList.remove('saved'), 1600);
  } catch (error) {
    problem(`Not saved: ${error.message}`);
  }
  refreshPanel();
}
// The file changed: by this page's own save, or by something else, which is taken in
// unless there are changes here that it would lose.
import.meta.hot?.on('layout-saved', async () => {
  try {
    const fresh = JSON.stringify(await fetchLayout());
    if (fresh === saved) return;
    if (JSON.stringify(layout) === saved) {
      remember();
      saved = fresh;
      restore(fresh);
    } else if (fresh !== JSON.stringify(layout)) problem('The layout was changed somewhere else. Saving will replace that; Back to what is saved will take it.');
  } catch (error) {
    problem(`Could not read the new layout: ${error.message}`);
  }
});
window.addEventListener('beforeunload', (ev) => {
  if (JSON.stringify(layout) !== saved) ev.preventDefault();
});

// --- The old lot page kept its plan in the browser, in feet, x to the right and y
// toward the camera from the fence, turned the other way. This brings one in.

const OLD_KEY = 'entropy.lot';
const OLD_DONE = 'entropy.lot.done';
const OLD_NAMES = { house: 'house', trailer: 'trailer home', porch: 'porch', shed: 'shed', carport: 'carport', car: 'car', tree: 'tree', tank: 'water tank', line: 'clothesline', box: 'block', person: 'person' };
// The plan it started from, which is not worth bringing in.
const OLD_START = '40|100|3|house 0 -45 24 34 9 0|porch 0 -25 16 6 8.5 0|shed -14 -92 8 10 7 0|tree 11 -82 14 14 18 0|line -4 -76 16 3 6 0|person 10 -9 1.6 1 5.75 0';
function oldPlan() {
  try {
    const old = JSON.parse(localStorage.getItem(OLD_KEY));
    const numbers = (o, keys) => keys.every((k) => Number.isFinite(o?.[k]));
    if (!numbers(old?.lot, ['left', 'right', 'depth', 'fence']) || !Array.isArray(old.blocks)) return null;
    if (!old.blocks.every((b) => OLD_NAMES[b.kind] && numbers(b, ['x', 'y', 'w', 'l', 'h', 'rot']))) return null;
    const { left, right, depth, fence: high } = old.lot;
    const c = (left + right) / 2;
    const n = (v) => tidy(v, 1) + 0;
    const same = [n(right - left), n(depth), n(high), ...old.blocks.map((b) => [b.kind, n(b.x - c), n(b.y), b.w, b.l, b.h, b.rot].join(' '))].join('|');
    return same === OLD_START ? null : old;
  } catch {
    return null;
  }
}
function importOld(old) {
  remember();
  const { lot, fence: f } = layout;
  Object.assign(lot, {
    left: tidy(Math.min(old.lot.left * FT, f.gateX - MIN_SIDE)),
    right: tidy(Math.max(old.lot.right * FT, f.gateX + MIN_SIDE)),
    depth: tidy(old.lot.depth * FT),
    height: tidy(old.lot.fence * FT),
  });
  layout.things = layout.things.filter((t) => assetNamed(t.asset)?.section !== 'structures');
  for (const b of old.blocks) {
    newThing(assetNamed(OLD_NAMES[b.kind]), b.x * FT, f.z + b.y * FT, { rot: tidy(halfTurn(-b.rot)), size: [b.w, b.h, b.l].map((v) => tidy(v * FT)) });
  }
  sync(); // builds the new things, which the panels then go by
  select(null);
  fit('all');
}

// ---------------------------------------------------------------- putting it together

function buildControls() {
  const button = (parent, label, title, data, click) => {
    const b = document.createElement('button');
    b.textContent = label;
    if (title) b.title = title;
    Object.assign(b.dataset, data);
    b.addEventListener('click', click);
    parent.append(b);
  };
  for (const [id, [label, , title]] of Object.entries(CAMS)) {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = id === 'one' || id === 'later' ? `Game, ${label.toLowerCase()}` : label;
    option.title = title;
    $('cams').append(option);
  }
  const moved = document.createElement('option');
  moved.value = '';
  moved.textContent = 'Moved';
  moved.hidden = true;
  $('cams').append(moved);
  $('cams').addEventListener('change', (ev) => {
    poseEye(ev.target.value);
    markCam();
    ev.target.blur();
  });
  for (const [id, [label, title]] of Object.entries(SHOWS)) button($('layers'), label, title, { show: id }, () => flip(id));
  $('standIns').addEventListener('click', () => flip('standIns'));
  $('tilt').addEventListener('click', () => setTilt(!view.tilt));
  $('fitAll').addEventListener('click', () => fit('all'));
  $('fitYard').addEventListener('click', () => fit('yard'));
  $('layersButton').addEventListener('click', () => setLayers($('layers').hidden));
  document.addEventListener('pointerdown', (ev) => {
    if (!ev.target.closest?.('#layers, #layersButton')) setLayers(false);
  }, { capture: true });
  $('details').addEventListener('click', () => setDetails($('inspector').hidden));
  for (const b of $('units').children) {
    b.addEventListener('click', () => {
      unit = b.dataset.unit;
      localStorage.setItem(UNITS_KEY, unit);
      markUnits();
      sync();
    });
  }
  $('tabPlaced').addEventListener('click', () => setTab('placed'));
  $('tabAdd').addEventListener('click', () => setTab('add'));
  $('undo').addEventListener('click', undo);
  $('redo').addEventListener('click', redo);
  $('revert').addEventListener('click', revert);
  $('save').addEventListener('click', save);
  $('duplicate').addEventListener('click', duplicate);
  $('remove').addEventListener('click', remove);
  $('inLibrary').addEventListener('click', () => openTool('library', libraryName(selected)));

  // The edge between the views: drag it, or double-click to even them up.
  $('hidePlan').addEventListener('click', () => setShown('camera'));
  $('hideCamera').addEventListener('click', () => setShown('plan'));
  $('openPlan').addEventListener('click', () => setShown('both'));
  $('openCamera').addEventListener('click', () => setShown('both'));
  const divider = $('divider');
  divider.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    leaveField();
    divider.setPointerCapture(ev.pointerId);
    document.body.classList.add('resizing');
    const grip = ev.clientX - stage.getBoundingClientRect().left - W;
    const move = (e) => setSplit((e.clientX - stage.getBoundingClientRect().left - grip) / stage.clientWidth);
    const end = () => {
      document.body.classList.remove('resizing');
      divider.removeEventListener('pointermove', move);
      divider.removeEventListener('pointerup', end);
      divider.removeEventListener('pointercancel', end);
    };
    divider.addEventListener('pointermove', move);
    divider.addEventListener('pointerup', end);
    divider.addEventListener('pointercancel', end);
  });
  divider.addEventListener('dblclick', () => setSplit(0.5));
  divider.addEventListener('keydown', (ev) => {
    const by = { ArrowLeft: -24, ArrowRight: 24 }[ev.key];
    if (!by) return;
    ev.preventDefault();
    ev.stopPropagation(); // not a nudge for whatever is selected
    setSplit((W + by) / stage.clientWidth);
  });

  const old = !localStorage.getItem(OLD_DONE) && oldPlan();
  $('import').hidden = !old;
  const done = () => {
    localStorage.setItem(OLD_DONE, '1');
    $('import').hidden = true;
  };
  $('importYes').addEventListener('click', () => {
    importOld(old);
    done();
  });
  $('importNo').addEventListener('click', done);

  // A mouse click shouldn't leave a button focused, or Space (pan) would press it again.
  document.addEventListener('mousedown', (ev) => {
    if (ev.target.closest('button')) {
      leaveField();
      ev.preventDefault();
    }
  });
}
const markUnits = () => {
  for (const b of $('units').children) b.setAttribute('aria-pressed', String(b.dataset.unit === unit));
};

// Picked somewhere else, by name: a thing's id, or a piece, which is the one selected if
// it is one of those and the first of them if not. One that is not on the map yet is
// shown among those to add.
function pickNamed(name, { always = false, offer = false } = {}) {
  const asset = name && assetNamed(name);
  let e = entryNamed(name) ?? FIXED.find((f) => f.shows === name);
  if (!e && asset) e = selected?.assetName === name ? selected : things().find((t) => t.assetName === name);
  if (e) {
    if (e !== selected) select(e, { quiet: true });
    setTab('placed');
    reveal(e, always);
  } else if (asset && offer) {
    setTab('add');
    addCards.get(name)?.scrollIntoView({ block: 'center' });
    addCards.get(name)?.focus();
  }
}
const fromHash = () => location.hash && pickNamed(decodeURI(location.hash.slice(1)), { always: true, offer: true });

drawThumbs();
buildControls();
buildAdd();
markUnits();
mountSwitcher('map', { light: true, followToggle: true });
setDetails(localStorage.getItem('entropy.map.details') === 'open');
sync();
poseEye();
applyShows();
markCam();
resize();
new ResizeObserver(resize).observe(stage);
fromHash();
window.addEventListener('hashchange', fromHash);
follow.listen((name) => pickNamed(name)); // whatever is picked in the library gets picked here
renderer.setAnimationLoop(() => {
  if (has('camera')) controls.update();
  if (dirty) render();
});

// For checking from the console.
window.map = { get layout() { return layout; }, get selected() { return selected; }, entries, entryNamed, select, sync, save, undo, redo, fit, setShown, setSplit, poseEye, addAsset, assetNamed, plan, eye, scene, view, renderer, render };
