import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createWorld } from './world.js';
import { createMailbox } from './mailbox.js';
import { createTrashCan } from './trashcan.js';
import { createFence, createPoles } from './scenery.js';
import { createWaterMain } from './watermain.js';
import { createBagSites, createPackageSites } from './piles.js';
import { MOUND_MAX_RADIUS } from './mailpile.js';
import { makeFridge, makeWasher } from './props/appliances.js';
import { makePackage } from './props/packages.js';
import { makeBag } from './props/bags.js';
import { makeMattress, makeTelevision, makeTrolley, makeTyre } from './props/junk.js';
import { JUNK_ASSETS } from './props/junk/index.js';
import { follow, libraryNameFor, mountSwitcher, openTool } from './tools.js';
import { BAG_ARC, BOX_CENTRE, bagAllowed, deg, FENCE_RANGE, GATE_WIDTH, junkSpot, LID_ANGLE, SPILL_ARC, toYard } from './layout.js';

// The layout map, at /layout.html: the yard seen from straight above, with the real
// models, where the fixed things and the dumped junk can be dragged about. Save
// writes src/layout.json through the dev server (see vite.config.js), and any open
// tab of the yard reloads with the new layout.
//
// The faint shapes ("Growth") are how far each pile can spread once the yard has
// been running a while, worked out the same way the yard does it, so clashes show
// up without waiting for anything to pile up.

const HALF_HEIGHT = 6.5; // metres from the middle of the view to its top, at zoom 1
const TILT = deg(35); // how far the view leans over when tilted
const PANEL = 234; // pixels on the left taken by the panel (--side in layout.html)
const THUMB = 192; // px drawn per thumbnail (shown at 96 css px)
const NUDGE = [0.05, 0.01]; // metres per arrow press, and with Shift
const TURN = [5, 1]; // degrees per Q/E press, and with Shift
const GATE_RANGE = [-5, 5];

// Mirrors of numbers in main.js, for the growth shapes.
const SPILL_REACH = 1.0; // beyond the rim, in the can's own units (main.js: spill)
const STRAY_REACH = 1.7; // how far past the mound stray mail lands (main.js: straySpot)
const BAG_CLAIMS = 36; // bags in a heap that has been through a few rounds of sinking
const PUDDLES = { landing: 1.1, boxes: 1.8, between: 0.6, mail: 1.1 }; // fullest flood radii (main.js: shapeSand)

const JUNK_FACTORIES = { tyre: makeTyre, trolley: makeTrolley, mattress: makeMattress, television: makeTelevision };
for (const asset of JUNK_ASSETS) JUNK_FACTORIES[asset.meta.name] ??= asset.make;

const $ = (id) => document.getElementById(id);
const clamp = THREE.MathUtils.clamp;
const round = (v, places = 4) => Math.round(v * 10 ** places) / 10 ** places;

// ---------------------------------------------------------------- the layout

let layout = await (await fetch('/__layout')).json();
let saved = JSON.stringify(layout);
const undoStack = [];

// Everything that can be moved. `rot` says whether it can be turned too.
const entries = [
  { key: 'fence', label: 'Fence', path: ['fence'], handle: true },
  { key: 'gate', label: 'Gate', path: ['fence'], handle: true },
  { key: 'mailbox', label: 'Mailbox', path: ['mailbox'], rot: true },
  { key: 'boxes', label: 'Box pile', path: ['boxes'], rot: true },
  { key: 'can', label: 'Trash can', path: ['can'] },
  { key: 'fridge', label: 'Fridge', path: ['fridge'], rot: true },
  { key: 'washer', label: 'Washer', path: ['washer'], rot: true },
  { key: 'waterMain', label: 'Water main', path: ['waterMain'] },
  { key: 'lampPost', label: 'Lamp post', path: ['lampPost'] },
  ...Object.keys(layout.junk).map((name) => ({ key: `junk:${name}`, label: name, path: ['junk', name], rot: true, junk: true })),
];
const byKey = Object.fromEntries(entries.map((e) => [e.key, e]));

const spotOf = (e, from = layout) => e.path.reduce((o, k) => o?.[k], from);

// What can be edited about an entry: null for a value that is fixed or follows
// something else (the fence only goes back and forth, the gate only along it, and
// junk that leans on the fence stays against it).
function read(e) {
  const s = spotOf(e);
  if (e.key === 'fence') return { x: null, z: s.z, rot: null };
  if (e.key === 'gate') return { x: s.gateX, z: null, rot: null };
  if (s.leans) return { x: s.x, z: null, rot: s.rot ?? 0 };
  return { x: s.x, z: s.z, rot: e.rot ? (s.rot ?? 0) : null };
}

function write(e, { x, z, rot }) {
  const s = spotOf(e);
  if (e.key === 'fence') {
    if (z != null) s.z = round(clamp(z, ...FENCE_RANGE));
    return;
  }
  if (e.key === 'gate') {
    if (x != null) s.gateX = round(clamp(x, ...GATE_RANGE));
    return;
  }
  if (x != null) s.x = round(x);
  if (z != null && !s.leans) s.z = round(z);
  if (rot != null && e.rot) s.rot = round(((((rot + 180) % 360) + 360) % 360) - 180);
}

// Where an entry is, on the ground, for its label and for zooming to it.
function placeOf(e) {
  const f = layout.fence;
  if (e.key === 'fence') return { x: f.gateX - 2.6, z: f.z };
  if (e.key === 'gate') return { x: f.gateX, z: f.z + 0.42 };
  if (e.junk) {
    const at = junkSpot(layout, e.label);
    return { x: at.x, z: at.z };
  }
  const s = spotOf(e);
  return { x: s.x, z: s.z };
}

function remember() {
  undoStack.push(JSON.stringify(layout));
  if (undoStack.length > 200) undoStack.shift();
}

// ---------------------------------------------------------------- scene

const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
const view = { target: new THREE.Vector3(0.5, 0, 0.4), tilt: 0 };

const built = { fence: { ...layout.fence }, waterMain: { ...layout.waterMain }, lampPost: { ...layout.lampPost } };
const world = createWorld(scene, renderer, { gate: { x: layout.fence.gateX, z: layout.fence.z, width: GATE_WIDTH } });
world.update(0.42); // late morning: shadows short but there
scene.fog.near = 1000; // the camera is high up; no haze from up here
scene.fog.far = 2000;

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
  handle: ghostMat('#ffb23f', 0.0),
  select: new THREE.MeshBasicMaterial({ color: '#ffb23f', depthTest: false, transparent: true }),
};
const flat = (geo, mat, y = 0.012) => {
  const mesh = new THREE.Mesh(geo.rotateX(-Math.PI / 2), mat);
  mesh.position.y = y;
  mesh.renderOrder = 2;
  return mesh;
};
const disc = (r, mat) => flat(new THREE.CircleGeometry(r, 40), mat);
const ring = (r, mat, w = 0.02) => flat(new THREE.RingGeometry(r - w, r, 48), mat, 0.014);
const asGrowth = (mesh) => (growth.push(mesh), mesh);

// Fence: built once where it starts and slid about after that; the gate goes with it.
const fence = createFence({ z: built.fence.z, gateCenter: built.fence.gateX, gateWidth: GATE_WIDTH });
const fenceRig = new THREE.Group();
const fenceStrip = flat(new THREE.PlaneGeometry(14, 0.32), MAT.handle.clone(), 0.02);
fenceStrip.position.set(built.fence.gateX - 0.5, 0.02, built.fence.z);
fenceRig.add(fence.group, fenceStrip);
const gateRig = new THREE.Group();
const gateDisc = flat(new THREE.CircleGeometry(0.2, 32), MAT.select.clone(), 0.03);
gateDisc.material.opacity = 0.85;
gateRig.add(gateDisc);
byKey.fence.group = fenceRig;
byKey.gate.group = gateRig;
fence.gate.userData.entry = byKey.gate; // grabbing the gate itself slides it along
scene.add(fenceRig, gateRig);

// Mailbox, with the heap of mail under its door and where stray letters end up.
const mailbox = createMailbox();
byKey.mailbox.group = mailbox.group;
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
byKey.boxes.group = boxes;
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
byKey.can.group = can.group;
scene.add(can.group);
const bagGhosts = new THREE.Group();
const bagSample = Array.from({ length: 6 }, () => makeBag().obj);
const bagGeo = new THREE.CircleGeometry(0.26, 24).rotateX(-Math.PI / 2);
scene.add(bagGhosts, ...bagSample);

// Water main, and the puddles its leak makes at its worst.
const waterMain = createWaterMain(built.waterMain);
const waterRig = new THREE.Group().add(waterMain.group);
const landingOffset = { x: waterMain.landing.x - built.waterMain.x, z: waterMain.landing.z - built.waterMain.z };
byKey.waterMain.group = waterRig;
const puddles = Object.fromEntries(Object.entries(PUDDLES).map(([key, r]) => [key, asGrowth(disc(r, MAT.water))]));
scene.add(waterRig, ...Object.values(puddles));

const poles = createPoles(built.lampPost);
const poleRig = new THREE.Group().add(poles.group);
byKey.lampPost.group = poleRig;
scene.add(poleRig);

// Things dropped in from the sky: fridge, washer and the junk, each with the ground it covers.
function dropped(e, make) {
  const group = new THREE.Group();
  if (!make) {
    // No finished model: a plain marker, so it can still be placed.
    const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 20), new THREE.MeshStandardMaterial({ color: '#8c8f93' }));
    stub.position.y = 0.15;
    group.add(stub);
    e.label += ' (no model)';
  } else {
    const made = make();
    made.obj.traverse((o) => (o.castShadow = o.receiveShadow = o.isMesh));
    group.add(made.obj);
    if (made.footprint) group.add(asGrowth(ring(made.footprint, MAT.footprint)));
  }
  e.group = group;
  scene.add(group);
}
dropped(byKey.fridge, makeFridge);
dropped(byKey.washer, makeWasher);
for (const e of entries.filter((e) => e.junk)) dropped(e, JUNK_FACTORIES[e.label]);

for (const e of entries) e.group.userData.entry ??= e;

const grid = new THREE.GridHelper(30, 30, '#3a2c18', '#3a2c18');
grid.material.transparent = true;
grid.material.opacity = 0.16;
grid.material.depthWrite = false;
grid.position.set(0, 0.006, 0);
scene.add(grid);

const selectRing = flat(new THREE.RingGeometry(0.94, 1, 64), MAT.select, 0.04);
selectRing.renderOrder = 10;
selectRing.visible = false;
scene.add(selectRing);

// The turning handle: a knob just outside the ring, on the side the selected thing
// faces, joined to the spot it turns about. Drag it round to turn the thing.
const KNOB_PX = 9; // radius on screen, whatever the zoom
const KNOB_SNAP = 15; // degrees, with Shift held
const knob = flat(new THREE.CircleGeometry(1, 32), MAT.select.clone(), 0.05);
knob.renderOrder = 11;
const knobRim = flat(new THREE.RingGeometry(0.62, 1, 32), new THREE.MeshBasicMaterial({ color: '#1c1a17', depthTest: false }), 0.051);
knobRim.renderOrder = 12;
knob.add(knobRim);
knobRim.position.y = 0.001;
const stalk = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]), new THREE.LineBasicMaterial({ color: '#ffb23f', depthTest: false }));
stalk.renderOrder = 10;
knob.visible = stalk.visible = false;
scene.add(knob, stalk);

// ---------------------------------------------------------------- keeping the scene in step

const _pos = new THREE.Vector3();

function sync() {
  const f = layout.fence;
  fenceRig.position.set(f.gateX - built.fence.gateX, 0, f.z - built.fence.z);
  gateRig.position.set(f.gateX, 0, f.z + 0.42);
  world.setGate({ x: f.gateX, z: f.z, width: GATE_WIDTH });

  const place = (group, s, turn = true) => {
    group.position.set(s.x, 0, s.z);
    if (turn) group.rotation.y = deg(s.rot ?? 0);
  };
  place(mailbox.group, layout.mailbox);
  place(boxes, layout.boxes);
  place(can.group, layout.can, false);
  place(byKey.fridge.group, layout.fridge);
  place(byKey.washer.group, layout.washer);
  waterRig.position.set(layout.waterMain.x - built.waterMain.x, 0, layout.waterMain.z - built.waterMain.z);
  poleRig.position.set(layout.lampPost.x - built.lampPost.x, 0, layout.lampPost.z - built.lampPost.z);
  for (const e of entries.filter((e) => e.junk)) {
    const at = junkSpot(layout, e.label);
    e.group.position.set(at.x, 0, at.z);
    e.group.rotation.y = at.turn;
  }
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
  const claimed = Array.from({ length: BAG_CLAIMS }, () => sites.claim({}));
  bagGhosts.clear();
  for (const site of claimed.filter((s) => !s.level)) {
    const mesh = new THREE.Mesh(bagGeo, MAT.bags);
    mesh.position.set(layout.can.x + site.x, 0.013, layout.can.z + site.z);
    mesh.renderOrder = 2;
    bagGhosts.add(mesh);
  }
  bagSample.forEach((bag, i) => {
    const site = claimed.filter((s) => !s.level)[i];
    bag.visible = !!site;
    if (site) bag.position.set(layout.can.x + site.x, 0, layout.can.z + site.z);
  });

  placeSelection();
  refreshPanel();
}

// ---------------------------------------------------------------- camera

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  const aspect = w / h;
  Object.assign(camera, { left: -HALF_HEIGHT * aspect, right: HALF_HEIGHT * aspect, top: HALF_HEIGHT, bottom: -HALF_HEIGHT });
  if (fitPending || !Number.isFinite(camera.zoom) || camera.zoom <= 0) fitAll();
  else placeCamera();
}

function placeCamera() {
  const t = view.tilt;
  camera.position.copy(view.target).add(_pos.set(0, 60 * Math.cos(t), 60 * Math.sin(t)));
  camera.rotation.set(-(Math.PI / 2 - t), 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

// Metres of ground per pixel on screen, across.
const metresPerPixel = () => (camera.top - camera.bottom) / camera.zoom / window.innerHeight;

// Fit the whole yard, junk and all, into the part of the window the panel leaves free.
let fitPending = false;

function fitAll() {
  // With no window to measure yet (opened in a hidden tab), fit once it has a size.
  if (!window.innerWidth || !window.innerHeight) {
    fitPending = true;
    return;
  }
  fitPending = false;
  const xs = entries.map((e) => placeOf(e).x);
  const zs = entries.map((e) => placeOf(e).z);
  const [x0, x1] = [Math.min(...xs) - 1.2, Math.max(...xs) + 1.2];
  const [z0, z1] = [Math.min(layout.fence.z, ...zs) - 1.2, Math.max(...zs) + 1.2];
  const free = Math.max(200, window.innerWidth - PANEL);
  const mpp = Math.max((x1 - x0) / free, (z1 - z0) / window.innerHeight);
  camera.zoom = (2 * HALF_HEIGHT) / window.innerHeight / mpp;
  view.target.set((x0 + x1) / 2 - (PANEL / 2) * mpp, 0, (z0 + z1) / 2);
  placeCamera();
}

// ---------------------------------------------------------------- picking and dragging

const raycaster = new THREE.Raycaster();
raycaster.params.Line.threshold = 0.01; // the overhead wires run across everything; click through them
const pointer = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const pickables = () => entries.map((e) => e.group);

function aim(ev) {
  const rect = canvas.getBoundingClientRect();
  pointer.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
}

function groundAt(ev) {
  aim(ev);
  return raycaster.ray.intersectPlane(groundPlane, new THREE.Vector3());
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
  for (const hit of raycaster.intersectObjects(pickables(), true)) {
    if (hit.object.isLine || growth.includes(hit.object) || unseen(hit.object)) continue;
    for (let o = hit.object; o; o = o.parent) {
      const e = o.userData.entry;
      if (!e) continue;
      if (!found.includes(e)) found.push(e);
      break;
    }
  }
  return found;
}

let selected = null;
let drag = null; // { entry, from, start, moved, under, click }, { turn, entry, pivot, from, start, moved } or { pan, x, y }
let spaceDown = false;
// Where the last plain click (no drag) landed, so clicking there again can reach
// whatever lies underneath.
let lastClick = null;
const CLICK_SLOP = 4; // px

canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

// Is the pointer on the turning handle?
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
  canvas.style.cursor = 'grabbing';
}

canvas.addEventListener('pointerdown', (ev) => {
  canvas.setPointerCapture(ev.pointerId);
  const plain = ev.button === 0 && !spaceDown;
  if (plain && onKnob(ev)) {
    const pivot = placeOf(selected);
    drag = { turn: true, entry: selected, pivot, from: bearing(pivot, groundAt(ev)), start: read(selected).rot, moved: false };
    canvas.style.cursor = 'grabbing';
    return;
  }
  const under = plain ? entriesAt(ev) : [];
  if (under.length) {
    // Whatever is already selected keeps the grab even when something else is
    // drawn over it, so anything picked from the list can be dragged from the map.
    startMove(under.includes(selected) ? selected : under[0], ev, under);
    return;
  }
  // Empty ground, the right button or Space held: move the view instead.
  if (plain) select(null);
  lastClick = null;
  drag = { pan: true, x: ev.clientX, y: ev.clientY };
  canvas.style.cursor = 'move';
});

canvas.addEventListener('pointermove', (ev) => {
  const g = groundAt(ev);
  if (!drag) {
    canvas.style.cursor = spaceDown ? 'move' : onKnob(ev) ? 'alias' : entriesAt(ev).length ? 'grab' : 'default';
    return;
  }
  if (drag.turn) {
    if (!g) return;
    if (!drag.moved) {
      remember();
      drag.moved = true;
    }
    // Turn by however far the pointer has gone round, so grabbing the knob off
    // centre does not make the thing jump.
    let delta = bearing(drag.pivot, g) - drag.from;
    delta = ((((delta + 180) % 360) + 360) % 360) - 180;
    let rot = drag.start + delta;
    if (ev.shiftKey) rot = Math.round(rot / KNOB_SNAP) * KNOB_SNAP;
    write(drag.entry, { rot });
    sync();
    return;
  }
  if (drag.pan) {
    const mpp = metresPerPixel();
    view.target.x -= (ev.clientX - drag.x) * mpp;
    view.target.z -= ((ev.clientY - drag.y) * mpp) / Math.cos(view.tilt);
    drag.x = ev.clientX;
    drag.y = ev.clientY;
    placeCamera();
    return;
  }
  if (!g || !drag.from) return;
  // A wobble while clicking is not a move, so clicking still reaches what is underneath.
  if (!drag.moved && Math.hypot(ev.clientX - drag.click.x, ev.clientY - drag.click.y) < CLICK_SLOP) return;
  if (!drag.moved) {
    remember();
    drag.moved = true;
  }
  const { start } = drag;
  write(drag.entry, {
    x: start.x == null ? null : start.x + g.x - drag.from.x,
    z: start.z == null ? null : start.z + g.z - drag.from.z,
  });
  sync();
});

canvas.addEventListener('pointerup', (ev) => {
  const was = drag;
  drag = null;
  canvas.style.cursor = 'default';
  if (!was || was.pan || was.turn) return;
  if (was.moved) {
    lastClick = null;
    return;
  }
  // A plain click. Alt-click, or a second click on the same spot, steps down to
  // the next thing under the pointer, round and round.
  const { click, under, entry } = was;
  const again = lastClick && Math.hypot(click.x - lastClick.x, click.y - lastClick.y) < CLICK_SLOP;
  if (under && under.length > 1 && (again || ev.altKey)) select(under[(under.indexOf(entry) + 1) % under.length]);
  lastClick = click;
});

// Zoom toward the pointer.
function zoomAt(ev) {
  ev.preventDefault();
  const before = groundAt(ev);
  camera.zoom = clamp(camera.zoom * Math.exp(-ev.deltaY * 0.0015), 0.35, 8);
  placeCamera();
  const after = groundAt(ev);
  if (before && after) view.target.add(before.sub(after));
  placeCamera();
  lastClick = null;
}
canvas.addEventListener('wheel', zoomAt, { passive: false });
$('labels').addEventListener('wheel', zoomAt, { passive: false }); // the name tags sit over the canvas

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
  if (mod && ev.key.toLowerCase() === 's') {
    ev.preventDefault();
    save();
    return;
  }
  if (mod && ev.key.toLowerCase() === 'z') {
    ev.preventDefault();
    undo();
    return;
  }
  if (mod) return;
  const fine = ev.shiftKey ? 1 : 0;
  const step = NUDGE[fine];
  const turn = TURN[fine];
  const moves = {
    ArrowLeft: { x: -step, z: 0 },
    ArrowRight: { x: step, z: 0 },
    ArrowUp: { x: 0, z: -step },
    ArrowDown: { x: 0, z: step },
    q: { rot: turn },
    Q: { rot: turn },
    e: { rot: -turn },
    E: { rot: -turn },
  };
  if (moves[ev.key]) {
    ev.preventDefault();
    nudge(moves[ev.key]);
  } else if (ev.key === ' ') {
    spaceDown = true;
    canvas.style.cursor = 'move';
    ev.preventDefault();
  } else if (ev.key === 'Escape') {
    select(null);
  } else if (ev.key === 't' || ev.key === 'T') {
    toggles.tTilt();
  } else if (ev.key === 'g' || ev.key === 'G') {
    toggles.tGrowth();
  } else if (ev.key === 'f' || ev.key === 'F') {
    fitAll();
  }
});

window.addEventListener('keyup', (ev) => {
  if (ev.key === ' ') spaceDown = false;
});

// ---------------------------------------------------------------- panel

const cards = new Map();
const tags = new Map();

// Draw every thing's picture the way the library does, with the map's own renderer
// and models (before they are put in their places, while each stands at the middle).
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
  const floor = new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2);
  // Hides whatever is sunk into the sand; the floor itself only shows as a shadow.
  const hider = new THREE.Mesh(floor, new THREE.MeshBasicMaterial({ colorWrite: false }));
  hider.renderOrder = -1;
  const shadow = new THREE.Mesh(floor, new THREE.ShadowMaterial({ opacity: 0.22 }));
  shadow.position.y = 0.001;
  shadow.receiveShadow = true;
  studio.add(new THREE.HemisphereLight(0xfff6e8, 0x9c8a70, 1.1), sun, sun.target, hider, shadow);
  const lens = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
  const dir = new THREE.Vector3(0.75, 0.5, 1.25).normalize(); // the library's angle

  const ratio = renderer.getPixelRatio();
  renderer.setPixelRatio(1);
  renderer.setSize(THUMB, THUMB, false);
  for (const mesh of growth) mesh.visible = false;

  // These run on past the picture, so frame just a telling stretch of each.
  const { fence: f, lampPost: lamp } = built;
  const closeUps = {
    fence: new THREE.Sphere(new THREE.Vector3(f.gateX - 2, 0.6, f.z), 1),
    gate: new THREE.Sphere(new THREE.Vector3(f.gateX, 0.6, f.z), 0.9),
    lampPost: new THREE.Sphere(new THREE.Vector3(lamp.x + 0.6, 2.4, lamp.z), 2.4),
  };
  for (const [e, { canvas: picture }] of cards) {
    const model = e.key === 'gate' ? fenceRig : e.group; // the gate's own group is only its handle
    studio.add(model);
    model.updateMatrixWorld(true);
    let sphere = closeUps[e.key];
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
    picture.getContext('2d').drawImage(renderer.domElement, 0, 0, THUMB, THUMB);
    scene.add(model);
  }

  for (const mesh of growth) mesh.visible = true;
  renderer.setPixelRatio(ratio);
  environment.dispose();
  pmrem.dispose();
  sun.dispose();
}

// A button that switches something on and off; calling it does the same as a click.
function toggle(id, change) {
  const button = $(id);
  const flip = () => {
    const on = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(on));
    change(on);
  };
  button.addEventListener('click', flip);
  return flip;
}
const toggles = {};

function buildPanel() {
  const list = $('list');
  const section = (title, items) => {
    const h = document.createElement('h2');
    h.className = 'section';
    h.textContent = title;
    list.append(h);
    for (const e of items) {
      const card = document.createElement('button');
      card.className = 'card';
      card.title = e.label;
      card.setAttribute('aria-label', e.label);
      const picture = document.createElement('canvas');
      picture.width = picture.height = THUMB;
      card.append(picture);
      card.addEventListener('click', () => {
        select(e);
        reveal(e);
      });
      list.append(card);
      cards.set(e, { card, canvas: picture });
    }
  };
  section('Yard', entries.filter((e) => !e.junk));
  section('Junk', entries.filter((e) => e.junk));

  for (const e of entries) {
    const tag = document.createElement('div');
    tag.className = `tag${e.handle ? ' handle' : ''}`;
    tag.textContent = e.label;
    // A tag always sits on its own thing's spot, so it is a grip that nothing can cover.
    tag.addEventListener('pointerdown', (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      lastClick = null;
      if (ev.button === 0 && !spaceDown) {
        startMove(e, ev, [e]);
      } else {
        drag = { pan: true, x: ev.clientX, y: ev.clientY };
        canvas.style.cursor = 'move';
      }
    });
    tag.addEventListener('contextmenu', (ev) => ev.preventDefault());
    $('labels').append(tag);
    tags.set(e, tag);
  }

  $('inLibrary').addEventListener('click', () => selected && openTool('library', libraryNameFor(selected.key)));
  $('undo').addEventListener('click', undo);
  $('revert').addEventListener('click', revert);
  $('save').addEventListener('click', save);
  toggles.tGrowth = toggle('tGrowth', (on) => {
    for (const mesh of growth) mesh.visible = on;
    bagGhosts.visible = on;
  });
  toggles.tGrid = toggle('tGrid', (on) => (grid.visible = on));
  toggles.tLabels = toggle('tLabels', (on) => document.body.classList.toggle('no-labels', !on));
  toggles.tTilt = toggle('tTilt', (on) => {
    view.tilt = on ? TILT : 0;
    placeCamera();
  });
  // A mouse click shouldn't leave a button focused, or Space (pan) would press it again.
  for (const b of document.querySelectorAll('button, #tools a')) b.addEventListener('mousedown', (ev) => ev.preventDefault());
}

// quiet: the pick came from elsewhere (the library, or a link), so don't pass it on.
function select(e, { quiet = false } = {}) {
  const changed = e !== selected;
  selected = e;
  history.replaceState(null, '', e ? `#${encodeURI(e.key)}` : location.pathname);
  if (e && changed && !quiet) follow.send({ layout: e.key, library: libraryNameFor(e.key) });
  for (const [entry, { card }] of cards) card.setAttribute('aria-current', String(entry === e));
  for (const [entry, tag] of tags) tag.classList.toggle('selected', entry === e);
  if (e) cards.get(e).card.scrollIntoView({ block: 'nearest' });
  placeSelection();
  refreshPanel();
}

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _centre = new THREE.Vector3();

// Keep the knob a steady size on screen, just outside the ring, facing the way the
// selected thing does. Done every frame, since zooming changes its size.
function placeKnob() {
  const rot = selected ? read(selected).rot : null;
  knob.visible = stalk.visible = rot != null && selectRing.visible;
  if (!knob.visible) return;
  const mpp = metresPerPixel();
  const pivot = placeOf(selected);
  const a = deg(rot);
  // Far enough out to clear the ring from wherever the pivot is inside it.
  const reach = Math.hypot(selectRing.position.x - pivot.x, selectRing.position.z - pivot.z) + selectRing.scale.x + 16 * mpp;
  knob.position.set(pivot.x + Math.sin(a) * reach, 0.05, pivot.z + Math.cos(a) * reach);
  knob.scale.setScalar(KNOB_PX * mpp);
  stalk.position.set(pivot.x, 0.05, pivot.z);
  stalk.scale.set(1, 1, reach - KNOB_PX * mpp);
  stalk.rotation.y = a;
}

function placeSelection() {
  selectRing.visible = !!selected;
  fenceStrip.material.opacity = selected === byKey.fence ? 0.3 : 0;
  if (!selected || selected.key === 'fence' || selected.key === 'gate') {
    selectRing.visible = selected?.key === 'gate';
    if (selectRing.visible) {
      selectRing.position.set(layout.fence.gateX, 0.04, layout.fence.z);
      selectRing.scale.setScalar(GATE_WIDTH / 2 + 0.1);
    }
    return;
  }
  // Round the thing itself, not the growth shapes drawn with it.
  _box.makeEmpty();
  for (const child of selected.group.children) if (!growth.includes(child)) _box.expandByObject(child);
  _box.getCenter(_centre);
  _box.getSize(_size);
  selectRing.position.set(_centre.x, 0.04, _centre.z);
  selectRing.scale.setScalar(Math.max(0.3, Math.hypot(_size.x, _size.z) / 2 + 0.06));
}

function refreshPanel() {
  $('name').textContent = selected?.label ?? '';
  $('inLibrary').hidden = !selected || !libraryNameFor(selected.key);
  const savedLayout = JSON.parse(saved);
  const was = (entry) => {
    const now = layout;
    layout = savedLayout;
    const values = JSON.stringify(read(entry));
    layout = now;
    return values;
  };
  for (const [entry, { card }] of cards) card.classList.toggle('moved', JSON.stringify(read(entry)) !== was(entry));
  const dirty = JSON.stringify(layout) !== saved;
  $('save').disabled = !dirty;
  $('revert').disabled = !dirty;
  $('undo').disabled = !undoStack.length;
  if (dirty) $('save').classList.remove('saved');
}

function undo() {
  if (!undoStack.length) return;
  layout = JSON.parse(undoStack.pop());
  sync();
}

async function revert() {
  remember();
  layout = await (await fetch('/__layout')).json();
  saved = JSON.stringify(layout);
  sync();
}

async function save() {
  if (JSON.stringify(layout) === saved) return;
  try {
    const res = await fetch('/__layout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(layout) });
    if (!res.ok) throw new Error(await res.text());
    saved = JSON.stringify(layout);
    $('problems').textContent = '';
    $('save').classList.add('saved');
    setTimeout(() => $('save').classList.remove('saved'), 1600);
  } catch (error) {
    $('problems').textContent = `Not saved: ${error.message}`;
  }
  refreshPanel();
}

window.addEventListener('beforeunload', (ev) => {
  if (JSON.stringify(layout) !== saved) ev.preventDefault();
});

// ---------------------------------------------------------------- drawing

function placeTags() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (const [e, tag] of tags) {
    const at = placeOf(e);
    _pos.set(at.x, 0, at.z).project(camera);
    const x = (_pos.x * 0.5 + 0.5) * w;
    const y = (-_pos.y * 0.5 + 0.5) * h;
    const off = x < -80 || x > w + 80 || y < -40 || y > h + 40;
    tag.style.display = off ? 'none' : '';
    if (!off) tag.style.transform = `translate(${x}px, ${y + 10}px) translate(-50%, 0)`;
  }
}

// Centre the view on a thing: always, or only when it is off the open part of the screen.
function reveal(e, always = false) {
  const at = placeOf(e);
  _pos.set(at.x, 0, at.z).project(camera);
  const x = (_pos.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-_pos.y * 0.5 + 0.5) * window.innerHeight;
  const margin = 60;
  if (!always && x > PANEL + margin && x < window.innerWidth - margin && y > margin && y < window.innerHeight - margin) return;
  const mpp = metresPerPixel();
  if (!Number.isFinite(mpp)) return;
  view.target.x = at.x - (PANEL / 2) * mpp;
  view.target.z = at.z;
  placeCamera();
}

// A link can name a thing to select: /layout.html#junk:garden%20chair or #fridge.
function fromHash() {
  const e = byKey[decodeURI(location.hash.slice(1))];
  if (e && e !== selected) {
    select(e, { quiet: true });
    reveal(e, true);
  }
}

buildPanel();
mountSwitcher('layout', { light: true, centre: `calc(${PANEL}px + (100% - ${PANEL}px) / 2)`, followToggle: true });
drawThumbs();
window.addEventListener('resize', resize);
resize();
sync();
fitAll();
fromHash();
window.addEventListener('hashchange', fromHash);
// Follow the library: whatever is picked there gets picked here.
follow.listen(({ layout: key }) => {
  const e = key && byKey[key];
  if (!e || e === selected) return;
  select(e, { quiet: true });
  reveal(e);
});
renderer.setAnimationLoop(() => {
  placeTags();
  placeKnob();
  renderer.render(scene, camera);
});

// For checking from the console.
window.layoutMap = { get layout() { return layout; }, entries, select, sync, save, camera, scene, view, fitAll };
