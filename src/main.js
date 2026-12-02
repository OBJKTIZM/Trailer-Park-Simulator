import { carryOnWith, rolls, SEED } from './seed.js'; // first: it has to be there before the pieces load
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createWorld, trailCentre, trailHalf } from './world.js';
import { createMailbox } from './mailbox.js';
import { createTrashCan } from './trashcan.js';
import { createEffects } from './effects.js';
import { createPost } from './post.js';
import { createFence, createPoles } from './scenery.js';
import { createPlants } from './plants.js';
import { THIN } from './props/plants/kit.js';
import { createWaterMain } from './watermain.js';
import { createMailPile } from './mailpile.js';
import { createDebris } from './debris.js';
import { dampLine } from './aging.js';
import { createBagSites, createPackageSites, showing } from './piles.js';
import { land, settle, supportUnder } from './loose.js';
import { GROUND, TUNING } from './ground.js';
import { WIND } from './terrain.js';
import { makeMail } from './props/mail.js';
import { makePackage } from './props/packages.js';
import { makeFridge, makeWasher } from './props/appliances.js';
import { makeMattress, makeTelevision, makeTrolley, makeTyre } from './props/junk.js';
import { JUNK_ASSETS } from './props/junk/index.js';
import { STRUCTURE_ASSETS } from './props/structures/index.js';
import { makeLightTrash, makeTrash } from './props/trash.js';
import { makeBag } from './props/bags.js';
import { Sim } from './sim.js';
import LAYOUT from './layout.json';
import { BAG_ARC, BOX_CENTRE, BOX_LITTER, bagAllowed, CAMERA_REACH, deg, fenceOptions, GATE_WIDTH, LID_ANGLE, SPILL_ARC, spotOf, toYard, VIEW_Z, worldOptions, YARD_VIEW } from './layout.js';
import { easeIn, easeOut, gauss, pick, rand, randomQuat, smoothstep, TAU, oneShadowDraw, SHADOW_ONLY } from './util.js';

// ---------------------------------------------------------------- tuning

const DAY_SECONDS = 48; // real seconds per simulated day at 1x
const START_OF_DAY = 7 / 24; // where a running day starts again after starting over
const STEADY_LIGHT = 9.5 / 24; // the time of day the yard opens at, held until day and night are set running

// Average seconds between arrivals at 1x.
const MAIL_EVERY = 2.4;
const PACKAGE_EVERY = 4.5;
const JUNK_EVERY = 75; // dumped junk turns up rarely; this is also the wait for a replacement
const FENCE_DECAY_SECONDS = 260; // how long the fence takes to rust, sag and get cut open
const APPLIANCE_EVERY = 40; // one fridge and one washer at a time; this is the wait for a replacement
const TRASH_EVERY = 0.5;
const BAG_EVERY = 5;

const DOOR_PILE = 3; // items left lying on the open door once the mailbox itself is crammed
// The can fills in layers: { count, y, reach }, where y is the height and reach the
// radius items spread over, both in the can's own units (0.72 tall, 0.3 across the
// rim, before scaling). `reach: null` means "as wide as the can is at that height".
const TRASH_LAYERS = [
  ...Array.from({ length: 7 }, (_, i) => ({ count: 10, y: 0.08 + i * 0.075, reach: null })),
  // Near the top there is more of it, packed closer...
  { count: 14, y: 0.605, reach: null },
  { count: 14, y: 0.68, reach: null },
  // ...and above the rim it mounds up into a heap.
  { count: 11, y: 0.755, reach: 0.21 },
  { count: 7, y: 0.83, reach: 0.13 },
  { count: 3, y: 0.9, reach: 0.05 },
];
const TRASH_CAPACITY = TRASH_LAYERS.reduce((sum, layer) => sum + layer.count, 0);
const TRASH_MASS_TOP = 0.57; // the compacted mass stops here, leaving the top layers loose

// Which layer the i-th item belongs to, and how far through that layer it is.
function trashLayer(i) {
  let index = 0;
  while (index < TRASH_LAYERS.length - 1 && i >= TRASH_LAYERS[index].count) i -= TRASH_LAYERS[index++].count;
  return { index, layer: TRASH_LAYERS[index], k: i };
}

// How its things weather (see aging.js) and how many simulated seconds that takes.
const AGE = {
  mail: { aging: 'paper', ageSeconds: 130 },
  packages: { aging: 'cardboard', ageSeconds: 150 },
  appliance: { aging: 'crate', ageSeconds: 220 },
  junk: { aging: 'junk', ageSeconds: 240 },
  trash: { aging: 'rot', ageSeconds: 90 },
  bags: { aging: 'plastic', ageSeconds: 170 },
};

// Nothing ever stops arriving. Past these counts the oldest things on the ground
// sink into the sand, each taking this many (simulated) seconds to go under.
const SINK = {
  mail: { softCap: 90, sinkSeconds: 30 },
  packages: { softCap: 46, sinkSeconds: 45 },
  trash: { softCap: 110, sinkSeconds: 28 },
  bags: { softCap: 24, sinkSeconds: 50 },
};

// Where everything stands is in layout.json (edit it with /map.html); the
// directions round the can that trash and bags go in are in layout.js.

const BURST_PER_SECOND = 1 / 22; // chance that a bag with another on top of it splits
// The water main stands on its pad at the back, left of the gate. Some way in it
// springs a leak, which worsens until the ground under the boxes and the mail is
// waterlogged.
const LEAK_STARTS = 40; // simulated seconds before the first drip
const LEAK_SECONDS = 110; // from first drip to pouring
const SOFT_ENOUGH = { packages: 0.45, mail: 0.6 }; // leak level at which each pile's ground gives way

const TOPPLE_HEIGHT = 1.5; // box piles taller than this are unsteady...
const TOPPLE_PER_SECOND = 1 / 45; // ...and this is the chance, each second, that one goes over

const DAMP_CLIMB = 0.16; // how far above the water the wet eventually creeps up cardboard (m)
const STRAY_CHANCE = 0.22; // share of overflowing mail that ends up loose on the ground instead of on the heap
const FENCE_LITTER_EVERY = 2.6; // seconds between pieces of litter fetching up against the fence, in a gust
const FENCE_LITTER_MAX = 64;
const SKITTER_EVERY = 2.2; // in a gust, about this many seconds between bits of litter being blown along

const FENCE_Z = LAYOUT.fence.z; // the yard fence runs left to right just behind everything
const GATE_X = LAYOUT.fence.gateX; // its gate, and the trail worn through it, line up between mailbox and can
const GRIME_SECONDS = 150; // a full can takes this long to get as filthy as it gets
const BURIED_MAX = 34; // half-buried bits of rubbish around the bag heap

// ---------------------------------------------------------------- scene

carryOnWith('the yard');
const canvas = document.getElementById('scene');
// No smoothing on the canvas itself: the scene is drawn with four samples a pixel into the
// finishing passes' own target (post.js), and only their last picture reaches the canvas.
// With the passes off (the P key, the tuner's data views) edges are a little rough.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
// One and a half device pixels per pixel is the limit: past that the cost climbs
// steeply for a difference the smoothing, focus and grain hide anyway.
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
const world = createWorld(scene, renderer, worldOptions(LAYOUT));
const post = createPost(renderer, scene, camera);
const terrain = world.terrain;
const effects = createEffects(scene);

const mailbox = createMailbox();
mailbox.group.position.set(LAYOUT.mailbox.x, 0, LAYOUT.mailbox.z);
mailbox.group.rotation.y = deg(LAYOUT.mailbox.rot);
scene.add(mailbox.group);

const can = createTrashCan({ scale: 1.3, lidAngle: LID_ANGLE });
can.group.position.set(LAYOUT.can.x, 0, LAYOUT.can.z);
scene.add(can.group);

// The box pile has a place of its own: columns go down from here along its -x.
const boxFrame = new THREE.Object3D();
boxFrame.position.set(LAYOUT.boxes.x, 0, LAYOUT.boxes.z);
boxFrame.rotation.y = deg(LAYOUT.boxes.rot);
boxFrame.updateMatrixWorld();
const boxQuat = boxFrame.quaternion.clone();
const boxCentre = toYard(LAYOUT.boxes, ...BOX_CENTRE); // where the water pools among the boxes

const fence = createFence(fenceOptions(LAYOUT));
const poles = createPoles(LAYOUT.lampPost);
const waterMain = createWaterMain(LAYOUT.waterMain);

// Where grass has always grown, because the sand is left alone there: round the post,
// round the can on the side the bags don't pile up on, round the water main's pad, and
// in odd tufts along the edges of the trail, where feet don't quite reach. The grasses
// that like it dry grow here (see plants.js); `tufts` is how thick it is.
const verge = [];
for (let z = -4.6; z < 4.6; z += 0.4) {
  for (const side of [-1, 1]) {
    if (Math.random() < 0.5) continue;
    verge.push({ x: trailCentre(z) + side * rand(0.55, 0.85) * (trailHalf(z) / GROUND.path.width), z: z + rand(-0.15, 0.15), inner: 0, outer: 0.08, tufts: 1 });
  }
}
// ...and along the foot of the fence, where nothing disturbs it.
for (let x = Math.max(-6.6, LAYOUT.lot.left); x < Math.min(5.7, LAYOUT.lot.right); x += 0.28) {
  if (Math.abs(x - GATE_X) < GATE_WIDTH / 2 + 0.25 || Math.random() < 0.4) continue;
  verge.push({ x: x + rand(-0.1, 0.1), z: FENCE_Z + rand(-0.14, 0.14), inner: 0, outer: 0.07, tufts: 1 });
}
const oldGrass = [
  { x: mailbox.group.position.x, z: mailbox.group.position.z - 0.05, inner: 0.07, outer: 0.45, tufts: 30 },
  { x: can.group.position.x, z: can.group.position.z, inner: 0.43, outer: 0.68, tufts: 34, arc: [deg(60), deg(250)] },
  { x: waterMain.pad.x, z: waterMain.pad.z, inner: waterMain.pad.radius * 0.85, outer: waterMain.pad.radius + 0.28, tufts: 30 },
  ...verge,
];
// The plants have random numbers of their own, so they never move anything else in the
// yard. `oldGrass` is where grass has always grown: the dry grasses grow there.
// The grasses, each where its kind would grow (see plants.js).
const plants = rolls(
  'the plants',
  () =>
    createPlants({
      terrain,
      rings: oldGrass.slice(0, 3).map((ring) => ({ ...ring, count: ring.tufts })),
      paths: verge.map((ring) => ({ ...ring, count: ring.tufts })),
      blocked: (x, z) =>
        Math.hypot(x - can.group.position.x, z - can.group.position.z) < can.rimRadius + 0.05 ||
        Math.hypot(x - waterMain.pad.x, z - waterMain.pad.z) < waterMain.pad.radius ||
        Math.hypot(x - mailbox.group.position.x, z - mailbox.group.position.z) < 0.12,
    }),
  true,
);
scene.add(fence.group, poles.group, plants.group, waterMain.group);

scene.updateMatrixWorld(true);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.enablePan = false;
controls.minDistance = 1.5;
controls.maxDistance = CAMERA_REACH;
controls.maxPolarAngle = Math.PI / 2 - 0.04;

// What the standing view has to take in, measured on the ground at the depth of the
// mailbox: from `left` to `right`, and forward as far as `front`. It starts as the
// yard alone and grows to the right and toward the camera as junk is dumped there.
const view = { ...YARD_VIEW }; // what it takes in now
const viewLag = { ...YARD_VIEW }; // eased in two steps, so it starts and stops gently
let viewDistance = 8; // camera to centre, as last framed
const WIDE = 1.35; // aspect ratio at and above which the standard view fits
let autoFramed = true; // until the user moves the camera themselves

// How far the window is from wide (0) toward tall and narrow (1).
const narrowness = () => THREE.MathUtils.clamp((WIDE - camera.aspect) / 0.85, 0, 1);

// Place the camera so the whole scene fits the window. A narrow window cannot show
// the scene's width from the side without leaving most of the frame empty, so the
// camera pulls back and climbs: looking down, the scene's depth fills the height.
function frame() {
  const narrow = narrowness();
  const halfWidth = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
  const tiltDown = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(15, 40, narrow));
  const centreY = THREE.MathUtils.lerp(0.95, 0.15, narrow);
  // Far enough back for the width, and for the nearest junk to clear the bottom of
  // the frame with room for the readout that lies over it.
  const lowest = Math.tan(tiltDown + THREE.MathUtils.degToRad(camera.fov / 2) * 0.82);
  const forDepth = (view.front - VIEW_Z + centreY / lowest) / (Math.cos(tiltDown) - Math.sin(tiltDown) / lowest);
  const distance = Math.max(4.8, (view.right - view.left) / 2 / halfWidth, forDepth);
  viewDistance = distance;
  controls.target.set((view.left + view.right) / 2, centreY, VIEW_Z);
  camera.position
    .set(0.06 * Math.cos(tiltDown), Math.sin(tiltDown), Math.cos(tiltDown))
    .multiplyScalar(distance)
    .add(controls.target);
  controls.update();
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (!w || !h) return; // hidden tab or collapsed pane; wait for a real size
  renderer.setSize(w, h, false);
  post.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = 40 + 10 * narrowness();
  camera.updateProjectionMatrix();
  if (autoFramed) frame();
}
resize();
window.addEventListener('resize', resize);
canvas.addEventListener('wheel', () => (autoFramed = false), { passive: true });

// ---------------------------------------------------------------- simulation

const sim = new Sim(scene);
let leakShut = false; // the ground tuner can shut it off
// How bad the leak is: 0 dry .. 1 pouring.
const leakLevel = () => (leakShut ? 0 : THREE.MathUtils.clamp((sim.time - LEAK_STARTS) / LEAK_SECONDS, 0, 1));
const UP = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);
const Z = new THREE.Vector3(0, 0, 1);

const local = (group, x, y, z) => group.localToWorld(new THREE.Vector3(x, y, z));
const yaw = (angle) => new THREE.Quaternion().setFromAxisAngle(UP, angle);
const tilt = (axis, angle) => new THREE.Quaternion().setFromAxisAngle(axis, angle);

function groundQuat(item) {
  if (item.lie === 'any') return randomQuat();
  const q = yaw(rand(0, TAU));
  if (item.lie === 'side') q.multiply(tilt(Z, Math.PI / 2));
  return q;
}

const mailboxQuat = mailbox.group.getWorldQuaternion(new THREE.Quaternion());
const mailPile = local(mailbox.group, 0, 0, mailbox.doorZ + 0.22); // directly under the open flap
// The loose mail on the ground rides on a mound of old paper that grows under it.
const mailMound = createMailPile(mailPile);
scene.add(mailMound.mesh);
const moundFloor = (spot) => mailMound.heightAt(spot.x, spot.z);
// Mail lies on the mound's surface, at most a letter or two deep: the mound itself
// is the pile, so nothing should stack up into a tower on top of it. `over` is how
// far above the surface an item rests.
function layOnMound(item) {
  const floor = moundFloor(item.rest);
  item.over = Math.min(item.rest.y - floor, item.groundY + 0.028) + Math.random() * 0.006;
  item.rest.y = floor + item.over;
}
// The way the surface tilts at a spot: flat on the crown, sloping outward down the sides.
const _slopeAxis = new THREE.Vector3();
function moundTilt(spot, out) {
  const dx = spot.x - mailPile.x;
  const dz = spot.z - mailPile.z;
  const d = Math.hypot(dx, dz) || 1e-6;
  const drop = (moundFloor(spot) - moundFloor({ x: spot.x + (dx / d) * 0.04, z: spot.z + (dz / d) * 0.04 })) / 0.04;
  return out.setFromAxisAngle(_slopeAxis.set(dz / d, 0, -dx / d), Math.atan(Math.max(0, drop)));
}
// --- Strays. Not everything that overflows lands on the heap: some of it ends up on
// its own on the ground round about, and some in the puddles the box piles stand in.

// The surface something loose would lie on at a spot: the ground, or standing water.
const surfaceAt = (x, z) => Math.max(terrain.heightAt(x, z), waterNow ?? -1);
// What loose trash lies on: the sand as it is now. Trash does not float.
const sandFloor = (spot) => terrain.heightAt(spot.x, spot.z);

// Loose trash goes with the sand. Where the ground drops away under a piece, it drops
// too, and whatever lies on it follows. Where sand banks up round it, it stays put and
// is buried; once buried nearly to the top, the sand takes it.
function followSand() {
  const taken = GROUND.sinking.litterTaken;
  for (const item of trash.ground) {
    if (item.state !== 'resting' || item.sinking || item.pinned || item.buried || !item.rest) continue;
    const ground = sandFloor(item.rest);
    const bottom = item.rest.y - item.groundY;
    if (bottom > ground + 0.002) {
      const y = supportUnder(trash.ground, item, item.rest, sandFloor) + item.groundY;
      if (y < item.rest.y - 0.0005) {
        item.rest.y = y;
        item.obj.position.y = y;
      }
    } else if (ground - bottom > taken * 2 * item.groundY) {
      item.sinking = true;
      item.y0 = item.obj.position.y;
    }
  }
}

function straySpot() {
  const c = can.group.position;
  const piles = packages.inside.filter((b) => b.state === 'resting' && !b.fallen && b.obj.position.y - b.groundY + b.sunk < 0.1);
  for (let tries = 0; tries < 14; tries++) {
    const a = rand(0, TAU);
    let x;
    let z;
    if (piles.length && Math.random() < 0.45) {
      // Close in beside a pile of boxes, where the water collects.
      const pile = pick(piles);
      const d = footprint(pile) * rand(1.15, 1.7);
      x = pile.home.x + Math.cos(a) * d;
      z = pile.home.z + Math.sin(a) * d;
    } else {
      const d = mailMound.radius + rand(0.15, 1.7);
      x = mailPile.x + Math.cos(a) * d;
      z = mailPile.z + Math.sin(a) * d;
    }
    if (z < FENCE_Z + 0.3 || Math.hypot(x - c.x, z - c.z) < 0.65) continue;
    if (piles.some((b) => Math.hypot(b.home.x - x, b.home.z - z) < footprint(b) * 0.95)) continue; // not under a box
    return new THREE.Vector3(x, 0, z);
  }
  return null;
}

// Lay a stray flat on whatever is under it, and keep it there as that rises or falls.
function restStray(item) {
  item.rest.y = surfaceAt(item.rest.x, item.rest.z) + item.groundY + 0.002;
}

// Somewhere on the mound, evenly over its whole surface.
function spotOnMound() {
  const a = rand(0, TAU);
  const r = Math.max(0.18, mailMound.radius * 0.9) * Math.sqrt(Math.random());
  return new THREE.Vector3(mailPile.x + Math.cos(a) * r, 0, mailPile.z + Math.sin(a) * r);
}

// --- Mail: stacks inside the mailbox, then spills out of the door.

// Mail goes in a stack inside the mailbox; once that is crammed, a few more items are
// left on the open door. `onDoor` says which of the two piles an item belongs to.
function pileBelow(list, i, onDoor) {
  let y = 0;
  for (let k = 0; k < i; k++) if (!!list[k].onDoor === onDoor) y += list[k].thick;
  return y;
}

// Tallest the stack may get under an item of this width before it would poke
// through the curved roof.
function mailCeiling(item) {
  const half = item.wide / 2 + 0.02;
  const r = mailbox.innerRadius;
  return mailbox.wallTop + Math.sqrt(Math.max(0, r * r - half * half)) - 0.006;
}
const MAIL_ROOF = mailbox.wallTop + mailbox.innerRadius; // inside height at the middle

const mail = sim.addSource({
  name: 'mail',
  interval: MAIL_EVERY,
  compact: 'shift', // the stack drops when something is pulled out
  make: makeMail,
  ...SINK.mail,
  ...AGE.mail,
  // Mail still inside the box is out of the sun and the sand.
  ageRate: (item) => (item.where === 'inside' && !item.onDoor ? 0.2 : 1),
  // The pile only starts to go under once the leak has turned the ground beneath it soft.
  canSink: () => leakLevel() > SOFT_ENOUGH.mail,

  isFull(item) {
    if (pileBelow(this.inside, this.inside.length, false) + item.thick <= mailCeiling(item)) return false;
    // No room inside. A few can still be dumped on the door before the rest hits the ground.
    if (this.inside.filter((other) => other.onDoor).length >= DOOR_PILE) return true;
    item.onDoor = true;
    return false;
  },

  slot(i, item, pos, quat) {
    const [jx, jz, jr] = item.jitter;

    if (item.onDoor) {
      // Lying on the sloping door, a little way out from the hinge.
      const droop = mailbox.doorDroop;
      const out = 0.13 + (jz - 0.5) * 0.03;
      const up = pileBelow(this.inside, i, true) + item.thick / 2 + 0.002;
      item.stackY = mailbox.baseY - mailbox.floorY - out * Math.sin(droop) + up * Math.cos(droop);
      pos.set((jx - 0.5) * 0.04, mailbox.floorY + item.stackY, mailbox.doorZ + out * Math.cos(droop) + up * Math.sin(droop));
      mailbox.group.localToWorld(pos);
      quat.copy(mailboxQuat).multiply(tilt(X, droop)).multiply(yaw(Math.PI / 2 + (jr - 0.5) * 0.6));
      return;
    }

    // Flat and tidy at the bottom. The higher the stack gets, the more the mail is
    // jammed in: skewed, tipped up at the front and hanging further out of the door.
    const below = pileBelow(this.inside, i, false);
    const crammed = smoothstep(0.4, 0.95, below / MAIL_ROOF);
    item.stackY = below + item.thick / 2;
    pos.set(
      (jx - 0.5) * 0.02,
      mailbox.floorY + 0.001 + item.stackY,
      -0.03 + (below / MAIL_ROOF) * 0.2 + crammed * (0.04 + jz * 0.08) + (jz - 0.5) * 0.02,
    );
    mailbox.group.localToWorld(pos);
    quat
      .copy(mailboxQuat)
      .multiply(tilt(X, -crammed * (0.03 + jx * 0.14)))
      .multiply(yaw(Math.PI / 2 + (jr - 0.5) * (0.16 + 0.34 * crammed)));
  },

  launch(item) {
    item.obj.position.copy(
      local(mailbox.group, rand(-0.7, 0.7), mailbox.floorY + rand(0.3, 0.8), mailbox.doorZ + rand(1.1, 1.5)),
    );
    randomQuat(item.obj.quaternion);
  },

  arrive(item) {
    this.launch(item);
    const mouth = local(mailbox.group, 0, mailbox.floorY + item.stackY + 0.03, mailbox.doorZ + 0.3);
    item.pushLeg({ to: mouth, quat: item.homeQuat, dur: 0.7, arc: 0.3, spin: 1, grow: true });
    item.pushLeg({ to: item.home, quat: item.homeQuat, dur: 0.22, ease: easeOut });
  },

  // Full: it slides off the door lip and comes to rest somewhere on the heap below,
  // lying on its slope.
  spill(item) {
    this.launch(item);
    const lip = local(mailbox.group, rand(-0.04, 0.04), mailbox.floorY + 0.05, mailbox.doorZ + 0.27);
    const lipQuat = yaw(Math.PI / 2 + rand(-0.4, 0.4)).premultiply(mailboxQuat);
    const loose = Math.random() < STRAY_CHANCE ? straySpot() : null;
    if (loose) {
      // It catches the air and flutters off to lie somewhere on its own.
      item.stray = true;
      item.rest = loose;
      leaveDebris(loose.x, loose.z, 0.2, GROUND.debris.fromStray, true);
      restStray(item);
      const flat = yaw(rand(0, TAU));
      if (Math.random() < 0.4) flat.multiply(tilt(X, Math.PI));
      item.pushLeg({ to: lip, quat: lipQuat, dur: 0.7, arc: 0.3, spin: 1, grow: true });
      item.pushLeg({ to: loose, quat: flat, dur: rand(0.8, 1.1), arc: rand(0.2, 0.4), spin: 1 });
      return;
    }
    const rest = land(this.ground, item, spotOnMound, 4, moundFloor);
    layOnMound(item);
    // Its own turn on the surface: any way round, a little askew, sometimes face down.
    item.turn = yaw(rand(0, TAU)).multiply(tilt(X, rand(-0.12, 0.12)));
    if (Math.random() < 0.4) item.turn.multiply(tilt(X, Math.PI));
    const restQuat = moundTilt(rest, new THREE.Quaternion()).multiply(item.turn);
    item.pushLeg({ to: lip, quat: lipQuat, dur: 0.7, arc: 0.3, spin: 1, grow: true });
    item.pushLeg({ to: rest, quat: restQuat, dur: 0.6, arc: 0.06, spin: 1, ease: easeIn });
  },
});

// The mound swells with the amount of loose mail, and everything lying on it rises.
function updateMailPile(dt) {
  mailMound.update(mail.ground.length, dt);
  for (const item of mail.ground) {
    if (item.stray && item.rest) {
      restStray(item);
      if (item.state === 'resting' && !item.sinking) item.obj.position.y = item.rest.y;
      continue;
    }
    if (!item.rest || item.over === undefined) continue;
    item.rest.y = moundFloor(item.rest) + item.over;
    if (item.state !== 'resting' || item.sinking) continue;
    item.obj.position.y = item.rest.y;
    moundTilt(item.rest, item.obj.quaternion).multiply(item.turn);
  }
}

// --- Boxes: set down in columns, from the pile's own spot outward. The pile itself is what sinks.

// How far the leak has got with the ground under the boxes: 0 dry .. 1 standing water.
const boxPuddle = () => smoothstep(SOFT_ENOUGH.packages - 0.2, 0.95, leakLevel());
// Every pile ends up standing in its own puddle, and settles into it this far.
const boxWade = () => 0.045 * boxPuddle();

const packageSites = createPackageSites();

const packages = sim.addSource({
  name: 'packages',
  interval: PACKAGE_EVERY,
  compact: 'shift', // boxes above a removed one drop down
  make: makePackage,
  sinkPool: 'inside',
  ...SINK.packages,
  ...AGE.packages,
  ageRate: () => 1 + leakLevel(), // standing in the wet, cardboard goes twice as fast
  canSink: () => leakLevel() > SOFT_ENOUGH.packages,

  onRemove() {
    settle(this.inside.filter((box) => box.fallen)); // anything lying on a fallen box drops
  },

  slot(i, item, pos, quat) {
    // A box that has come down off a pile lies where it landed.
    if (item.fallen) {
      pos.copy(item.rest);
      pos.y -= item.sunk + boxWade();
      quat.copy(item.fallen);
      return;
    }
    item.site ??= packageSites.choose(this.inside, item);
    item.turned ??= Math.random() < 0.5 ? Math.PI : 0;
    // Sits on whatever arrived earlier in the same column - or what is left showing of it.
    let y = 0;
    for (let k = 0; k < i; k++) if (this.inside[k].site === item.site) y += showing(this.inside[k]);
    const [jx, jz, jr] = item.jitter;
    pos.set(item.site.x + (jx - 0.5) * 0.05, y + item.size.h / 2 - item.sunk - boxWade(), item.site.z + (jz - 0.5) * 0.05);
    boxFrame.localToWorld(pos);
    quat.setFromAxisAngle(UP, item.turned + (jr - 0.5) * 0.5).premultiply(boxQuat);
  },

  // Carried in from the front and put down, upright the whole way.
  arrive(item) {
    item.obj.position.copy(item.home).add(new THREE.Vector3(rand(-0.3, 0.3), 0.55, rand(0.8, 1.2)));
    item.obj.quaternion.copy(item.homeQuat);
    item.pushLeg({ to: item.home, quat: item.homeQuat, dur: 0.6, arc: 0.12, grow: true, ease: easeOut });
  },
});

// --- Appliances: one at a time in each place, dropped from the sky on a pallet.

// `spot` is a place in the yard, [x, z], and `turn` which way it faces.
function skyDrop(name, make, spot, turn, firstAfter, { interval = APPLIANCE_EVERY, age = AGE.appliance } = {}) {
  return sim.addSource({
    name,
    interval,
    firstAfter,
    capacity: 1,
    make,
    ...age,

    slot(i, item, pos, quat) {
      pos.set(spot[0], 0, spot[1]);
      quat.copy(yaw(turn));
    },

    arrive(item) {
      item.obj.position.copy(item.home).add(new THREE.Vector3(rand(-0.5, 0.5), 18, rand(-0.5, 0.5)));
      item.obj.quaternion.copy(item.homeQuat).multiply(tilt(X, rand(-0.1, 0.1))).multiply(tilt(Z, rand(-0.1, 0.1)));
      const bounce = item.home.clone().add(new THREE.Vector3(0, 0.09, 0));
      item.pushLeg({
        to: item.home,
        quat: item.homeQuat,
        dur: 1.2,
        ease: easeIn,
        grow: true,
        onDone: () => {
          effects.puff(item.home, item.footprint * 2.8);
          terrain.scar(item.home.x, item.home.z, item.footprint * GROUND.sinking.landingWidth, GROUND.sinking.landing, GROUND.recovery.landingSeconds); // the dent it lands in
        },
      });
      item.pushLeg({ to: bounce, quat: item.homeQuat, dur: 0.1, ease: easeOut });
      item.pushLeg({ to: item.home, quat: item.homeQuat, dur: 0.12, ease: easeIn });
    },
  });
}

// The layout can have any number of each thing. Later copies turn up after the first
// by this much of the usual wait.
const NEXT_COPY = 0.6;
// The places the layout has for one asset: [{ spot, turn, copy }].
const placesFor = (name) =>
  LAYOUT.things
    .filter((thing) => thing.asset === name)
    .map((thing, copy) => {
      const { x, z, turn } = spotOf(LAYOUT, thing);
      return { spot: [x, z], turn, copy };
    });

const appliances = [
  ['fridge crate', makeFridge, 0.3],
  ['washer crate', makeWasher, 0.65],
].flatMap(([name, make, firstAfter]) => placesFor(name).map(({ spot, turn, copy }) => skyDrop(name, make, spot, turn, firstAfter + copy * NEXT_COPY)));

// --- Structures on the lot. The ones with no model yet are left out (see
// props/structures/): they are only there to plan with, on the map.
for (const { name, make } of STRUCTURE_ASSETS.filter((asset) => !asset.standIn)) {
  for (const { spot, turn } of placesFor(name)) {
    const { obj } = make();
    obj.position.set(spot[0], 0, spot[1]);
    obj.rotation.y = turn;
    obj.traverse((o) => {
      if (o.isMesh) o.castShadow = o.receiveShadow = true;
    });
    scene.add(obj);
  }
}

// --- Dumped junk, turning up now and then. Most of it lands on the far side of the
// bag heap, a few pieces elsewhere: where each goes, and which way it faces, is in
// layout.json. The newer pieces are files in props/junk/, found by name; one that is
// missing, not marked ready, or has no place in the layout is left out.
const dumped = (name) => JUNK_ASSETS.find((asset) => asset.meta.name === name);

// [name, factory, first one after this many JUNK_EVERYs, how much of its footprint
// the sand banks up under and how high].
const JUNK = [
  // Right of the bag heap. Tall things stand at the back, and nothing tall stands in
  // front of the carpet's unrolled end.
  ['tyre', makeTyre, 0.5],
  ['shopping trolley', makeTrolley, 0.8],
  ['oil drum', null, 1.1, 0.5, 0.04],
  ['mattress', makeMattress, 1.4], // leaning on the fence
  ['cooker', null, 2.0, 0.4, 0.04],
  ['television', makeTelevision, 2.6],
  ['rolled carpet', null, 2.9, 0.3, 0.02], // leaning on the fence
  ['bicycle', null, 3.2, 0.5, 0.02],
  ['filing cabinet', null, 3.8, 0.4, 0.025],
  ['toilet', null, 4.1, 0.5, 0.04],
  // In front of the heap.
  ['sofa', null, 1.7, 0.5, 0.04],
  ['bathtub', null, 2.3, 0.5, 0.04],
  // Over by the deliveries.
  ['wheelbarrow', null, 3.5, 0.5, 0.03],
  ['office chair', null, 4.4, 0.5, 0.03],
  ['gas bottle', null, 4.7, 0.6, 0.03],
  ['garden chair', null, 5.0, 0.5, 0.03],
]
  .map(([name, make, ...rest]) => [name, make ?? dumped(name)?.make, ...rest])
  .filter(([, make]) => make);
// Finished pieces not listed above come last, if the layout has a place for them.
let last = Math.max(...JUNK.map(([, , firstAfter]) => firstAfter));
for (const { meta, make } of JUNK_ASSETS) {
  if (!JUNK.some(([name]) => name === meta.name)) JUNK.push([meta.name, make, (last += 0.3), 0.5, 0.03]);
}
const junk = JUNK.flatMap(([name, make, firstAfter, bankShare = 0.9, bankHeight = 0.05]) =>
  placesFor(name).map(({ spot, turn, copy }) =>
    Object.assign(skyDrop(name, make, spot, turn, firstAfter + copy * NEXT_COPY, { interval: JUNK_EVERY, age: AGE.junk }), { bankShare, bankHeight }),
  ),
);

// What the standing view must take in for the junk that has landed: how far to
// either side, as it would be at the mailbox's depth (nearer the camera the frame is
// narrower, so a piece there needs more), and how far forward.
const VIEW_MARGIN = 0.2;
const spanBox = new THREE.Box3();
function junkView() {
  let { left, right, front } = YARD_VIEW;
  for (const source of junk) {
    for (const item of source.inside) {
      if (item.state !== 'resting') continue;
      if (!item.span) {
        spanBox.setFromObject(item.obj);
        item.span = { x0: spanBox.min.x - VIEW_MARGIN, x1: spanBox.max.x + VIEW_MARGIN, z1: spanBox.max.z + VIEW_MARGIN };
      }
      const narrower = THREE.MathUtils.clamp(1 - ((item.home.z - VIEW_Z) * 0.97) / viewDistance, 0.6, 1.4);
      right = Math.max(right, (2 * item.span.x1 - view.left * (1 - narrower)) / (1 + narrower));
      left = Math.min(left, (2 * item.span.x0 - view.right * (1 - narrower)) / (1 + narrower));
      front = Math.max(front, item.span.z1);
    }
  }
  return { left, right, front };
}

// --- Loose trash: tossed into the can, then rolls off the heap onto the ground.

const trash = sim.addSource({
  name: 'trash',
  interval: TRASH_EVERY,
  capacity: TRASH_CAPACITY,
  compact: 'swap', // the top of the heap falls into any gap
  make: makeTrash,
  ...SINK.trash,
  ...AGE.trash,
  onRemove(item) {
    if (item.where === 'ground') settle(this.ground, sandFloor);
  },

  // Items land in layers, each spread evenly over the surface. Lower layers end up
  // under the compacted mass that rises beneath them (see step()); the top ones
  // stay loose and pile up above the rim.
  // Positions are in the can's own frame, so they follow its scale.
  slot(i, item, pos, quat) {
    const [jx, jz] = item.jitter;
    const { layer, k } = trashLayer(i);
    const y = layer.y + k * 0.002;
    const reach = layer.reach ?? can.radiusAt(y) - 0.065;
    // A low-discrepancy sequence: any run of consecutive items covers the disc.
    const r = reach * Math.sqrt((i * 0.7548776662) % 1);
    const a = TAU * ((i * 0.569840291) % 1);
    pos.set(Math.cos(a) * r + (jx - 0.5) * 0.03, y, Math.sin(a) * r + (jz - 0.5) * 0.03);
    can.group.localToWorld(pos);
    quat.copy((item.restQuat ??= randomQuat()));
  },

  launch(item) {
    const a = rand(0, TAU);
    item.obj.position.copy(local(can.group, Math.cos(a) * 1.3, rand(1.4, 1.9), Math.sin(a) * 1.3));
    randomQuat(item.obj.quaternion);
  },

  arrive(item) {
    this.launch(item);
    const above = local(can.group, rand(-0.08, 0.08), 1.2, rand(-0.08, 0.08));
    item.pushLeg({ to: above, quat: randomQuat(), dur: 0.6, arc: 0.3, spin: 1, grow: true });
    item.pushLeg({ to: item.home, quat: item.homeQuat, dur: 0.28, ease: easeIn });
  },

  // Full: the item lands on the heap, rolls off over the rim and drops to the ground.
  spill(item, n) {
    this.launch(item);
    const spread = 0.2 + 0.04 * Math.sqrt(n);
    const rest = land(
      this.ground,
      item,
      () => {
        const a = rand(SPILL_ARC[0], SPILL_ARC[1]);
        const r = can.rimRadius + 0.14 + Math.abs(gauss()) * spread;
        return local(can.group, Math.cos(a) * r, 0, Math.sin(a) * r);
      },
      8,
      sandFloor,
    );
    leaveDebris(rest.x, rest.z, 0.3, GROUND.debris.fromSpill);
    // It leaves the can on the side it is going to land on.
    const a = Math.atan2(rest.z - can.group.position.z, rest.x - can.group.position.x);
    const above = local(can.group, rand(-0.08, 0.08), 1.2, rand(-0.08, 0.08));
    const heap = local(can.group, rand(-0.05, 0.05), 1.0, rand(-0.05, 0.05));
    const rim = local(can.group, Math.cos(a) * 0.37, can.height + 0.07, Math.sin(a) * 0.37);
    item.pushLeg({ to: above, quat: randomQuat(), dur: 0.6, arc: 0.3, spin: 1, grow: true });
    item.pushLeg({ to: heap, quat: randomQuat(), dur: 0.14, ease: easeIn });
    item.pushLeg({ to: rim, quat: randomQuat(), dur: 0.22, arc: 0.05 });
    item.pushLeg({ to: rest, quat: groundQuat(item), dur: 0.42, arc: 0.03, spin: 1, ease: easeIn });
  },
});

// --- Bags: dumped beside the can, heaping outward; the heap sinks from the bottom.

const bagSites = createBagSites({
  fromAngle: BAG_ARC[0],
  toAngle: BAG_ARC[1],
  now: () => sim.time,
  allow: bagAllowed(LAYOUT),
});

const bags = sim.addSource({
  name: 'bags',
  interval: BAG_EVERY,
  make: makeBag,
  sinkPool: 'inside',
  ...SINK.bags,
  ...AGE.bags,
  onRemove: (item) => bagSites.release(item),
  onReset: () => bagSites.reset(),

  slot(i, item, pos, quat) {
    const site = (item.site ??= bagSites.claim(item));
    const [jx, jz, jr] = item.jitter;
    pos.set(site.x + (jx - 0.5) * 0.08, bagSites.height(item), site.z + (jz - 0.5) * 0.08);
    pos.x += can.group.position.x;
    pos.z += can.group.position.z;
    // Bags resting on other bags slump over more than ones on the ground.
    const slump = site.level ? 0.3 : 0.1;
    quat.copy(yaw(jr * TAU)).multiply(tilt(X, (jx - 0.5) * 2 * slump)).multiply(tilt(Z, (jz - 0.5) * 2 * slump));
  },

  // Dropped from high overhead: it falls turning slowly, lands with a thump that
  // flattens it for a moment, and kicks up a little sand.
  arrive(item) {
    item.obj.position.copy(item.home).add(new THREE.Vector3(rand(-0.6, 0.6), rand(15, 19), rand(-0.6, 0.6)));
    item.obj.quaternion.copy(item.homeQuat).multiply(tilt(X, rand(-0.9, 0.9))).multiply(tilt(Z, rand(-0.9, 0.9)));
    item.pushLeg({
      to: item.home,
      quat: item.homeQuat,
      dur: rand(1.0, 1.25),
      ease: easeIn,
      grow: true,
      onDone: () => {
        item.squash = 1;
        effects.puff(item.home, 0.55);
      },
    });
  },
});

// --- Piles that go over. A tall stack is unsteady; now and then the top of one
// comes down, and the boxes end up strewn across the ground in front of it.

function topple(stack) {
  const top = stack.at(-1);
  const height = top.obj.position.y + top.size.h / 2;
  const breakAt = height * rand(0.35, 0.6);
  const falling = stack.filter((box) => box.obj.position.y - box.size.h / 2 > breakAt - 0.01);
  if (falling.length < 2) return;

  // It goes forward and a little to the left: away from the mailbox and the fence.
  const lean = rand(deg(-10), deg(50));
  const dir = new THREE.Vector3(-Math.sin(lean), 0, Math.cos(lean)).applyQuaternion(boxQuat);
  const across = new THREE.Vector3(dir.z, 0, -dir.x);
  const foot = stack[0].home;
  const fallen = packages.inside.filter((box) => box.fallen);
  leaveDebris(foot.x + dir.x * 0.6, foot.z + dir.z * 0.6, 0.7, GROUND.debris.fromTopple, true);

  falling.forEach((box, k) => {
    const from = box.obj.position.y;
    // Tumbled: it may end the right way up, or on either side.
    const quat = yaw(rand(0, TAU));
    const roll = Math.random();
    if (roll < 0.35) {
      quat.multiply(tilt(Z, Math.PI / 2));
      box.groundY = box.size.w / 2;
    } else if (roll < 0.65) {
      quat.multiply(tilt(X, Math.PI / 2));
      box.groundY = box.size.d / 2;
    }
    box.sinkDepth = box.groundY * 2 + 0.01;
    box.site = null;
    // The higher it was, the further out it lands. land() rests it on any box already there.
    fallen.push(box);
    land(
      fallen,
      box,
      () =>
        new THREE.Vector3(foot.x, 0, foot.z)
          .addScaledVector(dir, 0.45 + from * 0.7 + rand(0, 0.3))
          .addScaledVector(across, rand(-0.3, 0.3)),
      4,
    );
    box.fallen = quat;
    packages.slot(packages.inside.indexOf(box), box, box.home, box.homeQuat);
    box.pushLeg({
      to: box.home,
      quat: box.homeQuat,
      dur: 0.5 + from * 0.14,
      arc: 0.12 + from * 0.1,
      spin: 1,
      ease: easeIn,
      onDone: k === falling.length - 1 ? () => effects.puff(box.home, 1.1) : undefined,
    });
  });
}

function updateTopples(dt) {
  const stacks = new Map();
  for (const box of packages.inside) {
    if (!box.site) continue;
    if (!stacks.has(box.site)) stacks.set(box.site, []);
    stacks.get(box.site).push(box);
  }
  for (const stack of stacks.values()) {
    stack.sort((a, b) => a.obj.position.y - b.obj.position.y);
    const top = stack.at(-1);
    if (top.obj.position.y + top.size.h / 2 < TOPPLE_HEIGHT) continue;
    // Not while anything in it is still arriving or going under.
    if (stack.some((box) => box.state !== 'resting' || box.sinking)) continue;
    if (Math.random() < dt * TOPPLE_PER_SECOND) topple(stack);
  }
}

// --- Bags that give way. A bag on the ground with another on top of it may split:
// it sags, a tear opens on its outer side, and some of what was in it tumbles out.

// Is (x, z) clear of every bag except `skip`?
function clearOfBags(x, z, skip, margin = 0.33) {
  return bags.inside.every((b) => b === skip || Math.hypot(b.home.x - x, b.home.z - z) > margin);
}

function splitBag(bag) {
  const { body, tear } = bag.parts;
  const c = can.group.position;
  bag.split = true;
  bag.sag = 0;
  bag.shape = body.scale.clone();
  bag.spillLeft = 5 + ((Math.random() * 6) | 0);
  bag.spillTimer = 0.35;
  // The tear faces away from the can, whichever way the bag happens to be turned.
  bag.outward = Math.atan2(bag.home.z - c.z, bag.home.x - c.x) + rand(-0.5, 0.5);
  tear.rotation.y = -bag.outward - bag.jitter[2] * TAU;
  tear.visible = true;
  leaveDebris(bag.home.x + Math.cos(bag.outward) * 0.4, bag.home.z + Math.sin(bag.outward) * 0.4, 0.5, GROUND.debris.fromSplit);
}

function spillFromBag(bag) {
  const p = bag.obj.position;
  sim.drop(trash, (item) => {
    const rest = land(
      trash.ground,
      item,
      () => {
        for (let tries = 0; ; tries++) {
          const a = bag.outward + rand(-0.8, 0.8);
          const d = rand(0.42, 1.0);
          const spot = new THREE.Vector3(p.x + Math.cos(a) * d, 0, p.z + Math.sin(a) * d);
          if (tries > 5 || (clearOfBags(spot.x, spot.z, bag) && spot.z > FENCE_Z + 0.2)) return spot;
        }
      },
      5,
      sandFloor,
    );
    item.obj.position.set(p.x + Math.cos(bag.outward) * 0.26, 0.14, p.z + Math.sin(bag.outward) * 0.26);
    randomQuat(item.obj.quaternion);
    item.pushLeg({ to: rest, quat: groundQuat(item), dur: 0.55, arc: 0.12, spin: 1, grow: true });
    leaveDebris(rest.x, rest.z, 0.25, GROUND.debris.fromBag);
  });
}

function updateBags(simDt, animDt) {
  for (const bag of bags.inside) {
    // The thump of landing: squashed flat and wide, then springing back.
    if (bag.squash > 0) {
      const body = bag.parts.body;
      bag.shape0 ??= body.scale.clone();
      bag.squash = Math.max(0, bag.squash - animDt / 0.45);
      const k = bag.squash * bag.squash;
      body.scale.set(bag.shape0.x * (1 + 0.16 * k), bag.shape0.y * (1 - 0.32 * k), bag.shape0.z * (1 + 0.16 * k));
    }
    if (bag.state !== 'resting' || bag.site.level) continue;
    if (!bag.split) {
      if (bag.sinking) continue;
      const rate = bagSites.loaded(bag) ? BURST_PER_SECOND : bag.age > 0.45 ? BURST_PER_SECOND / 5 : 0;
      if (Math.random() < simDt * rate) splitBag(bag);
      continue;
    }
    if (bag.sag < 1) {
      // Deflate: lower and a little wider.
      bag.sag = Math.min(1, bag.sag + animDt / 1.4);
      const k = easeOut(bag.sag);
      bag.parts.body.scale.set(bag.shape.x * (1 + 0.07 * k), bag.shape.y * (1 - 0.2 * k), bag.shape.z * (1 + 0.07 * k));
    }
    if (bag.spillLeft > 0 && (bag.spillTimer -= simDt) <= 0) {
      spillFromBag(bag);
      bag.spillLeft--;
      bag.spillTimer = rand(0.08, 0.3);
    }
  }
}

// --- Half-buried rubbish. The longer the heap stands, the more bits and pieces
// work their way up out of the sand around it: a bottle neck, the rim of a can.

let buryTimer = 8;

function updateBuried(simDt) {
  if ((buryTimer -= simDt) > 0) return;
  buryTimer = rand(3, 7);
  const grounded = bags.inside.filter((b) => b.state === 'resting' && !b.site.level);
  if (grounded.length < 3) return;
  const buried = trash.ground.reduce((n, item) => n + (item.buried ? 1 : 0), 0);
  if (buried >= Math.min(BURIED_MAX, grounded.length * 2)) return;

  const c = can.group.position;
  for (let tries = 0; tries < 12; tries++) {
    const near = pick(grounded).home;
    const a = rand(0, TAU);
    const d = rand(0.4, 0.9);
    const x = near.x + Math.cos(a) * d;
    const z = near.z + Math.sin(a) * d;
    if (!clearOfBags(x, z, null, 0.36) || Math.hypot(x - c.x, z - c.z) < 0.62 || z < FENCE_Z + 0.2) continue;
    if (trash.ground.some((o) => o.rest && Math.hypot(o.rest.x - x, o.rest.z - z) < 0.14)) continue;

    sim.drop(
      trash,
      (item) => {
        let quat;
        let y;
        if (item.lie === 'side') {
          // Long things stick up out of the sand at an angle.
          quat = yaw(rand(0, TAU)).multiply(tilt(Z, rand(0.25, 1.0)));
          y = -item.footR * rand(0.1, 0.5);
          item.sinkDepth = item.footR * 1.3;
        } else {
          quat = groundQuat(item).multiply(tilt(X, rand(-0.4, 0.4)));
          y = item.groundY * (1 - 2 * rand(0.45, 0.75));
        }
        item.buried = true;
        item.rest = new THREE.Vector3(x, y, z);
        // It starts wholly under the surface and surfaces too slowly to notice.
        item.obj.position.set(x, y - item.footR * 2 - 0.03, z);
        item.obj.quaternion.copy(quat);
        item.pushLeg({ to: item.rest, quat, dur: 7, ease: easeOut });
      },
      true,
    );
    return;
  }
}

// --- The wind. It comes and goes in gusts. A gust sets sand streaming over the
// ground, lays the grass over, and now and then catches a piece of litter and
// bowls it along.

// How hard it is blowing right now: 0 still .. 1 a strong gust.
const gustNow = () =>
  THREE.MathUtils.clamp(0.4 + 0.33 * Math.sin(slowClock * 0.21) + 0.27 * Math.sin(slowClock * 0.53 + 1.7) + 0.18 * Math.sin(slowClock * 1.31), 0, 1);

let skitterTimer = 4;

function updateSkitter(simDt, gust) {
  if (gust < 0.55 || (skitterTimer -= simDt) > 0) return;
  skitterTimer = SKITTER_EVERY * rand(0.4, 1.6);
  const list = Math.random() < 0.5 ? mail.ground : trash.ground;
  // Only small, light things that are lying loose.
  const loose = list.filter((item) => item.state === 'resting' && !item.sinking && !item.buried && !item.fenced && item.rest && item.footR < 0.13);
  if (!loose.length) return;
  const item = pick(loose);
  const from = item.rest.clone();
  // It ends up on top of whatever it lands on, so it goes to the end of the list.
  list.splice(list.indexOf(item), 1);
  list.push(item);
  const rest = land(
    list,
    item,
    () => {
      const far = rand(0.3, 1.2) * (0.6 + 0.6 * gust);
      const side = rand(-0.35, 0.35);
      const spot = new THREE.Vector3(from.x + WIND.x * far - WIND.y * side, 0, from.z + WIND.y * far + WIND.x * side);
      // The fence stops it - unless it happens to be going through the gateway.
      if (fence.gateShut || Math.abs(spot.x - GATE_X) > GATE_WIDTH / 2 - 0.1) spot.z = Math.max(spot.z, FENCE_Z + 0.22);
      return spot;
    },
    3,
    list === mail.ground && !item.stray ? moundFloor : list === trash.ground ? sandFloor : undefined,
  );
  const onMound = list === mail.ground && !item.stray;
  let quat;
  if (onMound) {
    layOnMound(item);
    item.turn = yaw(rand(0, TAU)).multiply(tilt(X, rand(-0.12, 0.12)));
    quat = moundTilt(rest, new THREE.Quaternion()).multiply(item.turn);
  } else if (item.stray) {
    restStray(item);
    quat = yaw(rand(0, TAU));
  } else {
    quat = groundQuat(item);
  }
  item.pushLeg({ to: rest, quat, dur: rand(0.6, 1.0), arc: rand(0.04, 0.16), spin: 1 });
  leaveDebris(from.x, from.z, 0.3, GROUND.debris.fromBlown);
  // Loose trash it was lying under or on sorts itself out; mail just lies on the mound.
  if (!onMound) settle(list, list === trash.ground ? sandFloor : undefined);
}

// --- The small stuff: caps, scraps and cigarette ends, left by what happens and gone
// again in time (see debris.js). It has random numbers of its own, so leaving it never
// moves anything else in the yard.
const debris = rolls('the debris', () => createDebris({ terrain }), true);
const leaveDebris = (x, z, radius, count, paperOnly) => rolls('debris', () => debris.scatter(x, z, radius, count, paperOnly));
scene.add(debris.group);

// A channel worn by running water from one point toward another, as far as `reach`
// (0..1) of the way. Deep enough to hold water once the pool has risen.
function wearChannel(from, to, reach, depth) {
  const steps = 16;
  const along = new THREE.Vector2(to.x - from.x, to.z - from.z);
  const side = new THREE.Vector2(-along.y, along.x).normalize();
  for (let i = 1; i <= steps * reach; i++) {
    const t = i / steps;
    const wander = Math.sin(t * 7.5) * 0.13 * Math.sin(t * Math.PI); // it does not run straight
    terrain.hollow(from.x + along.x * t + side.x * wander, from.z + along.y * t + side.y * wander, GROUND.wetness.channelWidth, depth * (1 - 0.45 * t));
  }
}

// --- Litter against the fence. In a gust, light rubbish comes bowling in from
// upwind and fetches up along the foot of the fence, thickest at the posts, piling
// on what is already there.

let fenceLitterTimer = 5;
const bankFloor = (spot) => Math.max(0, terrain.heightAt(spot.x, spot.z));

function updateFenceLitter(simDt, gust) {
  if (gust < 0.45 || (fenceLitterTimer -= simDt) > 0) return;
  fenceLitterTimer = FENCE_LITTER_EVERY * rand(0.5, 1.5);
  const pile = trash.ground.filter((item) => item.fenced);
  if (pile.length >= FENCE_LITTER_MAX) {
    // The drift has all it can hold: the sand takes the oldest piece as the next arrives.
    const oldest = pile.find((item) => item.state === 'resting' && !item.sinking);
    if (oldest) {
      oldest.sinking = true;
      oldest.y0 = oldest.obj.position.y;
    }
  }

  sim.drop(
    trash,
    (item) => {
      pile.push(item);
      const rest = land(
        pile,
        item,
        () => {
          for (;;) {
            // Things collect at the posts, and thin out between them.
            const x = pick(fence.posts).x + gauss() * 0.36;
            if (Math.abs(x) > 6.4 || x < LAYOUT.lot.left || x > LAYOUT.lot.right || Math.abs(x - GATE_X) < GATE_WIDTH / 2 + 0.1) continue;
            return new THREE.Vector3(x, 0, FENCE_Z + 0.04 + item.footR * 0.6 + Math.abs(gauss()) * 0.1);
          }
        },
        3,
        bankFloor,
      );
      item.fenced = true;
      item.pinned = true;
      item.exempt = true; // not part of the heap round the can: it has its own turnover
      // It comes tumbling along the ground from upwind in a few bounces, each shorter.
      const run = rand(3.2, 4.6);
      const hops = 4;
      item.obj.position.set(rest.x - WIND.x * run + rand(-0.4, 0.4), item.groundY + 0.05, rest.z - WIND.y * run);
      randomQuat(item.obj.quaternion);
      const from = item.obj.position.clone();
      for (let k = 1; k <= hops; k++) {
        const last = k === hops;
        const to = last ? rest : from.clone().lerp(rest, k / hops).setY(item.groundY + 0.02);
        item.pushLeg({ to, quat: last ? groundQuat(item) : randomQuat(), dur: rand(0.38, 0.55), arc: 0.22 / k, spin: 1, grow: k === 1 });
      }
    },
    false,
    makeLightTrash,
  );
}

// ---------------------------------------------------------------- the sand

const SAND_TICK = 0.15; // seconds between reshaping passes
const mailboxPost = local(mailbox.group, 0, 0, -0.05);
// Footprint radius of whatever is sitting on the sand.
const footprint = (item) => (item.size ? 0.42 * Math.hypot(item.size.w, item.size.d) : 0);
// Sand banks up higher the longer something has been there.
const banked = (item, full) => full * (GROUND.levels.fresh + (1 - GROUND.levels.fresh) * item.age);

// Tell the terrain what is resting on it, going under, or leaking into it. It works
// out the rest: drifts creep up against things, hollows form and fill in.
function shapeSand(dt) {
  const { levels, sinking, wetness } = GROUND;
  terrain.begin();
  terrain.mound(mailboxPost.x, mailboxPost.z, 0.07, levels.mailboxPost, levels.mailboxPostSpread);
  terrain.mound(can.group.position.x, can.group.position.z, 0.36, levels.can, levels.canSpread);
  terrain.mound(poles.base.x, poles.base.z, 0.14, levels.pole, levels.poleSpread);

  // The leak: a basin scoured out under the tap, and waterlogged ground spreading
  // from it - under the box pile first, then across to the mail.
  const leak = leakLevel();
  if (leak > 0) {
    const at = waterMain.landing;
    const flood = (x, z, radius) => radius > 0.05 && terrain.flood(x, z, radius);
    terrain.hollow(at.x, at.z, wetness.basinWidth, wetness.basin * leak);
    flood(at.x, at.z, wetness.landingReach + wetness.landingGrow * leak);
    flood(boxCentre.x, boxCentre.z, wetness.boxReach * smoothstep(0.1, 0.7, leak));
    flood((at.x + mailPile.x) / 2, (at.z + mailPile.z) / 2, wetness.betweenReach * smoothstep(0.25, 0.7, leak));
    // Rivulets: the water cuts its own way from the basin to the boxes, and later the mail.
    wearChannel(at, boxCentre, smoothstep(0.12, 0.7, leak), wetness.boxChannel);
    wearChannel(at, mailPile, smoothstep(0.4, 0.95, leak), wetness.mailChannel);
    flood(mailPile.x, mailPile.z, wetness.mailReach * smoothstep(0.3, 0.75, leak));
  }
  for (const post of fence.posts) {
    if (Math.abs(post.x) < 6.5) terrain.mound(post.x, post.z, 0.04, levels.fencePost, levels.fencePostSpread);
  }

  // Boxes. Once the leak reaches them every pile stands in its own puddle: a hollow
  // wider than the box, so there is water showing all round it. One that is going
  // under digs its hollow deeper. Until then, dry sand banks up against them.
  const puddle = boxPuddle();
  packages.inside.forEach((box, i) => {
    // Keep the piles level with the water as it rises.
    if (puddle > 0) {
      packages.slot(i, box, box.home, box.homeQuat);
      if (box.state === 'resting') box.obj.position.copy(box.home);
    }
    const p = box.obj.position;
    const r = footprint(box);
    // Only a box on the ground matters here, not the ones stacked on it.
    if (box.state !== 'resting' || p.y - box.groundY + box.sunk + boxWade() > 0.04) return;
    const dug = 0.1 * puddle + (box.sinking ? (sinking.box * box.sunk) / box.sinkDepth : 0);
    if (dug > 0.004) terrain.hollow(p.x, p.z, r * sinking.boxWidth, dug);
    terrain.lie(p.x, p.z, r * 0.8);
    if (!box.sinking && puddle < 0.5) terrain.mound(p.x, p.z, r, banked(box, Math.min(levels.box, 0.4 * box.size.h)) * (1 - puddle * 2), levels.boxSpread);
  });
  updateTopples(dt);
  for (const item of appliances.flatMap((source) => source.inside)) {
    if (item.state !== 'resting') continue;
    terrain.mound(item.home.x, item.home.z, item.footprint, banked(item, levels.crate), levels.crateSpread);
    terrain.lie(item.home.x, item.home.z, item.footprint);
  }
  // Junk is lower and heavier: the sand banks up round it and it beds in.
  for (const source of junk) {
    for (const item of source.inside) {
      if (item.state !== 'resting') continue;
      terrain.mound(item.home.x, item.home.z, item.footprint * source.bankShare, banked(item, source.bankHeight * levels.junk), levels.junkSpread);
      terrain.lie(item.home.x, item.home.z, item.footprint * source.bankShare);
    }
  }
  for (const bag of bags.inside) {
    const p = bag.obj.position;
    if (bag.state !== 'resting' || bag.site.level) continue;
    terrain.lie(p.x, p.z, 0.3);
    if (bag.sinking) {
      // Wider than the bag, so the sludge that fills it shows all round as it goes down.
      terrain.hollow(p.x, p.z, sinking.bagWidth, (sinking.bag * bag.sunk) / bag.sinkDepth);
      continue;
    }
    terrain.mound(p.x, p.z, 0.27, banked(bag, levels.bag), levels.bagSpread);
    // Every bag on the ground leaks; the stain spreads outward from the heap.
    // A split one leaks far more.
    terrain.soak(p.x + (p.x - can.group.position.x) * 0.22, p.z + (p.z - can.group.position.z) * 0.22, bag.split ? wetness.splitLeak : wetness.bagLeak);
  }
  if (trash.inside.length > TRASH_CAPACITY * 0.6) {
    terrain.soak(can.group.position.x - 0.15, can.group.position.z + 0.55, wetness.canLeak);
  }
  // Loose things get slowly buried where they lie.
  if (mail.ground.length > 3) terrain.mound(mailPile.x, mailPile.z, mailMound.radius, levels.mail, levels.mailSpread);
  if (mailMound.mesh.visible) terrain.lie(mailPile.x, mailPile.z, mailMound.radius * 0.8);
  for (const item of mail.ground) if (item.state === 'resting' && item.stray) terrain.lie(item.obj.position.x, item.obj.position.z, 0.08, 0.5);
  for (const item of trash.ground) {
    if (item.state !== 'resting') continue;
    const p = item.obj.position;
    terrain.lie(p.x, p.z, Math.max(0.05, item.footR * 0.7), 0.5);
    if (item.sinking) terrain.hollow(p.x, p.z, sinking.litterWidth, (sinking.litter * item.sunk) / item.sinkDepth);
    else terrain.mound(p.x, p.z, 0.06, Math.min(levels.litter, item.groundY * (0.3 + 0.7 * item.age)), levels.litterSpread);
  }
  debris.strew();
  terrain.end(dt);
  followSand();
  plants.update(dt);

  // The small debris wears away, and lies on whatever the ground does.
  debris.update(dt, surfaceAt);

}

// Where something went under, a hollow stays for a while.
sim.onSwallowed = (item) => {
  const p = item.obj.position;
  const { sinking, recovery } = GROUND;
  if (item.source === bags) terrain.scar(p.x, p.z, sinking.bagScarWidth, sinking.bagScar, recovery.bagScarSeconds);
  else if (item.source === packages) terrain.scar(p.x, p.z, footprint(item) * sinking.boxScarWidth, sinking.boxScar, recovery.boxScarSeconds);
  else if (item.source === mail) terrain.scar(p.x, p.z, sinking.mailScarWidth, sinking.mailScar, recovery.litterScarSeconds);
  else terrain.scar(p.x, p.z, sinking.litterScarWidth, sinking.litterScar, recovery.litterScarSeconds);
};

// ---------------------------------------------------------------- picking things up

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
// Things worth a closer look: click one and the camera centres on it.
const landmarks = [
  { group: mailbox.group, centre: local(mailbox.group, 0, 0.75, 0.25), distance: 3.4 },
  { group: can.group, centre: can.group.position.clone().setY(0.6), distance: 3.6 },
  { group: waterMain.group, centre: waterMain.group.position.clone().setY(0.3), distance: 2.6 },
];
// The fixtures are included so they hide whatever is behind or inside them.
const pickTargets = [sim.group, mailMound.mesh, fence.gate, ...landmarks.map((l) => l.group)];
let hovered = null;
let down = null;

// What is under the pointer: { item } for something that can be picked up,
// { landmark } for one of the fixtures, { gate } for the gate, or nothing.
function under(ev) {
  const rect = canvas.getBoundingClientRect();
  pointer.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(pickTargets, true)[0];
  for (let o = hit?.object; o; o = o.parent) {
    const item = o.userData.item;
    if (item) return item.state === 'picked' || item.state === 'gone' ? {} : { item };
    if (o === fence.gate) return { gate: true };
    const landmark = landmarks.find((l) => l.group === o);
    if (landmark) return { landmark };
  }
  return {};
}

function setHovered(item) {
  if (hovered === item) return;
  if (hovered) hovered.hover = false;
  hovered = item;
  if (hovered) hovered.hover = true;
}

// --- Moving the camera for the user: a short glide to a new centre.

let glide = null;

function glideTo(centre, distance) {
  // Keep looking from the same side; just change what is in the middle and how near.
  const from = camera.position.clone().sub(controls.target);
  const to = from.clone().setLength(distance);
  to.y = Math.max(to.y, distance * 0.28); // not from ground level
  glide = { t: 0, target0: controls.target.clone(), target1: centre.clone(), offset0: from, offset1: to };
  autoFramed = false;
}

function updateGlide(dt) {
  if (!glide) return;
  glide.t = Math.min(1, glide.t + dt / 0.9);
  const k = glide.t * glide.t * (3 - 2 * glide.t);
  controls.target.lerpVectors(glide.target0, glide.target1, k);
  camera.position.copy(controls.target).add(glide.offset0.clone().lerp(glide.offset1, k));
  if (glide.t >= 1) glide = null;
}

canvas.addEventListener('pointerdown', (ev) => {
  down = { x: ev.clientX, y: ev.clientY, t: performance.now() };
  glide = null; // the user has taken over
});

canvas.addEventListener('pointermove', (ev) => {
  if (ev.buttons !== 0) return;
  const { item, landmark, gate } = under(ev);
  setHovered(item ?? null);
  canvas.style.cursor = item || landmark || (gate && !fence.gateShut) ? 'pointer' : 'grab';
});

canvas.addEventListener('pointerup', (ev) => {
  if (!down) return;
  // A press that moved is an orbit drag, not a click.
  const moved = Math.hypot(ev.clientX - down.x, ev.clientY - down.y);
  const held = performance.now() - down.t;
  down = null;
  if (moved > 6) autoFramed = false; // they have chosen their own view; stop reframing on resize
  if (moved > 6 || held > 600) return;
  const { item, landmark, gate } = under(ev);
  if (item) {
    if (sim.pick(item)) setHovered(null);
  } else if (gate) {
    fence.closeGate(); // it will not stay shut
  } else if (landmark) {
    glideTo(landmark.centre, landmark.distance);
  }
});

// Double-click on open ground: back to the view of everything.
canvas.addEventListener('dblclick', (ev) => {
  const { item, landmark, gate } = under(ev);
  if (item || landmark || gate) return;
  glide = null;
  autoFramed = true;
  frame();
});

canvas.addEventListener('pointerleave', () => setHovered(null));

// ---------------------------------------------------------------- HUD

// The bar along the bottom (see index.html and style.css): the time of day on
// the left, start over in the middle, the speed on the right. Pointing at either
// end opens its slider; Space pauses and plays, Delete starts over.

const $ = (id) => document.getElementById(id);
const bar = $('bar');
const MIN_SPEED = 1;
const MAX_SPEED = 9; // one digit, so the speed button stays round
let speed = 1; // what the yard runs at: 0 while paused
let running = 1; // the speed it plays at
let cycle = false; // day and night run on their own; off holds the time where it was put
let timeOfDay = STEADY_LIGHT; // 0..1 from midnight

// Opens at once, closes a moment after the pointer leaves, and stays open while
// a slider is held or has focus from the keyboard.
function hoverOpen(half, face) {
  let timer = 0;
  let held = false;
  const set = (open) => {
    half.classList.toggle('open', open);
    face.setAttribute('aria-expanded', String(open));
  };
  const close = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!held && !half.matches(':hover') && !half.contains(document.activeElement)) set(false);
    }, 260);
  };
  half.addEventListener('pointerenter', () => {
    clearTimeout(timer);
    set(true);
  });
  half.addEventListener('pointerleave', close);
  half.addEventListener('focusin', () => {
    clearTimeout(timer);
    set(true);
  });
  half.addEventListener('focusout', close);
  // Touch has no hover: the first tap on the face only opens it. (Added before the
  // faces' own clicks, so it can keep that tap from them.)
  let touch = false;
  face.addEventListener('pointerdown', (ev) => (touch = ev.pointerType === 'touch'));
  face.addEventListener('click', (ev) => {
    if (touch && !half.classList.contains('open')) {
      ev.stopImmediatePropagation();
      set(true);
    }
  });
  half.addEventListener('pointerdown', () => (held = true));
  // Letting go of a slider gives up its focus too, so the drawer closes when the
  // pointer leaves.
  window.addEventListener('pointerup', () => {
    if (!held) return;
    held = false;
    if (half.contains(document.activeElement)) document.activeElement.blur();
    close();
  });
}
hoverOpen($('time'), $('time-face'));
hoverOpen($('speed'), $('speed-face'));

// A click shouldn't leave a button focused, or Space would press it again instead of pausing.
for (const b of bar.querySelectorAll('button')) b.addEventListener('pointerdown', (ev) => ev.preventDefault());

// A word above the bar, for what a key did out of sight.
let toastTimer = 0;
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 1100);
}

// Restart a one-off CSS animation on `el`.
function nudge(el, className) {
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
}

// ---- speed

const speedInput = $('speed-slider').querySelector('input');
const along = (s) => (s - MIN_SPEED) / (MAX_SPEED - MIN_SPEED); // 0..1 along the slider
for (let s = MIN_SPEED; s <= MAX_SPEED; s++) {
  $('speed-slider').querySelector('.ticks').insertAdjacentHTML('beforeend', `<i style="left:${along(s) * 100}%"></i>`);
}
let rising = true; // which way a click on the speed goes next

function setSpeed(next) {
  speed = next;
  if (next > 0) running = next;
  const paused = speed === 0;
  bar.classList.toggle('paused', paused);
  $('speed').classList.toggle('paused', paused);
  $('speed-face').querySelector('.num').textContent = `${running}×`;
  $('speed-face').setAttribute('aria-label', paused ? `Paused at ${running}×` : `Speed ${running}×`);
  $('speed-face').title = rising ? 'Click for faster' : 'Click for slower';
  speedInput.value = running;
  $('speed-slider').querySelector('.fill').style.width = `calc(${along(running) * 100}% + ${8 - 16 * along(running)}px)`;
}

// Clicking the speed steps it up one at a time; from the top it steps back down,
// and from the bottom up again. Picking a speed while paused also plays.
$('speed-face').addEventListener('click', () => {
  if (running >= MAX_SPEED) rising = false;
  else if (running <= MIN_SPEED) rising = true;
  const before = running;
  const next = running + (rising ? 1 : -1);
  if (next >= MAX_SPEED) rising = false;
  if (next <= MIN_SPEED) rising = true;
  setSpeed(next);
  nudge($('speed-face'), next > before ? 'bump-up' : 'bump-down');
});

speedInput.addEventListener('pointerdown', () => $('speed-slider').classList.add('dragging'));
window.addEventListener('pointerup', () => $('speed-slider').classList.remove('dragging'));
speedInput.addEventListener('input', () => {
  const next = Number(speedInput.value);
  if (next !== speed) setSpeed(next);
});

// ---- time of day

const timeInput = $('time-slider').querySelector('input');
let skyShown = ''; // what the sun and moon were last set to, to skip writing it again

// The sun by day and the moon by night, one at a time. While day and night run,
// the sun sinks a little through the first half of dusk, and the moon settles in
// from a little high through the second (dawn the other way round). A time set by
// hand shows a plain sun or moon, with nothing in between.
function showSky(dayness) {
  const day = dayness >= 0.5;
  const sink = cycle ? 1 - smoothstep(0, 1, Math.abs(dayness - 0.5) * 2) : 0; // 0 settled .. 1 at the handover
  const key = `${day}${sink.toFixed(3)}`;
  if (key === skyShown) return;
  skyShown = key;
  const sun = $('time-face').querySelector('.sun').style;
  const moon = $('time-face').querySelector('.moon').style;
  sun.opacity = day ? 1 : 0;
  sun.transform = `translateY(${day ? sink * 6 : 10}px)`;
  moon.opacity = day ? 0 : 1;
  moon.transform = `translateY(${day ? -10 : -sink * 6}px)`;
}

// Clicking the sun or moon runs day and night, or holds the time where it is.
function setCycle(on) {
  cycle = on;
  $('time').classList.toggle('cycling', cycle);
  $('time-face').title = cycle ? 'Hold the time here' : 'Run day and night';
  $('time-face').setAttribute('aria-label', cycle ? 'Day and night: running' : 'Day and night: held');
  skyShown = '';
  // Running the day also plays the yard, if Space had paused it.
  if (cycle && speed === 0) setSpeed(running);
}
$('time-face').addEventListener('click', () => setCycle(!cycle));

// Dragging the time holds it where it is let go.
timeInput.addEventListener('input', () => {
  timeOfDay = Number(timeInput.value) / 1440;
  if (cycle) setCycle(false);
});

// ---- start over

// The bin, Delete, and reloading the page all start the yard over. A running day
// starts again in the morning; a time held by hand stays where it was put.
function startOver() {
  if (TUNING) return; // in the ground tuner's yard the tuner runs it again instead
  setHovered(null);
  sim.reset();
  effects.reset();
  terrain.reset();
  mailMound.reset();
  canGrime = 0;
  plants.reset();
  debris.reset();
  freshShadows();
  if (cycle) timeOfDay = START_OF_DAY;
  toast('Started over');
  nudge($('trash'), 'dumped');
}
$('trash').addEventListener('click', startOver);

setSpeed(speed);
setCycle(cycle);
timeInput.value = Math.round(timeOfDay * 1440);

// ---------------------------------------------------------------- loop

const timer = new THREE.Timer();
let lampClock = 0; // drives the lamp's flicker and the grass
let canGrime = 0; // 0 clean .. 1 caked
let waterNow = null; // height of standing water, when there is any
let dampRise = 0; // how far above it the wet has crept up the cardboard
let slowClock = 0; // runs with the simulation; drives the sludge
let daylight = 1; // 0 night .. 1 day, as of the last step
let sandClock = 0; // wall-clock time since the sand was last reshaped
let sandDue = 0; // simulated time it has to catch up on

// Advance everything by `realDt` seconds of wall-clock time.
function step(realDt) {
  rolls('yard', () => advance(realDt));
}

function advance(realDt) {
  const simDt = realDt * speed;
  // Flights speed up less than the clock does, so fast-forward stays readable.
  const animDt = realDt * Math.min(speed, 3);
  sim.update(simDt, animDt, realDt);

  mailbox.setFlag(mail.inside.length > 0);
  mailbox.update(realDt);

  // Only the top of what is in the can shows; the rest is under the mass, so skip drawing it.
  const shown = trash.inside.length - 44;
  trash.inside.forEach((item, i) => (item.obj.visible = i >= shown || item.state !== 'resting'));

  // The mass under the loose trash rises steadily, always half-burying the layer
  // below the one being filled - until it reaches its limit near the top.
  const { index, layer, k } = trashLayer(trash.inside.length);
  const under = index > 0 ? TRASH_LAYERS[index - 1].y : 0;
  can.setFill(Math.min(TRASH_MASS_TOP, under + (layer.y - under) * (k / layer.count) - 0.03));
  can.update(animDt);
  // The fuller the can, the faster muck builds up on it. It never comes off.
  canGrime = Math.min(1, canGrime + (simDt * trash.inside.length) / TRASH_CAPACITY / GRIME_SECONDS);
  can.setGrime(canGrime);
  const leak = leakLevel();
  const drip = waterMain.landing;
  waterMain.update(leak, animDt, surfaceAt(drip.x, drip.z));
  world.setDrip(drip.x, drip.z, smoothstep(0.02, 0.6, leak));
  // Water stands wherever the soaked ground has dropped below this height. It is
  // kept under level ground, so that it only fills hollows.
  waterNow = leak > 0.02 ? GROUND.wetness.waterLow + GROUND.wetness.waterRise * leak : null;
  world.setWater(waterNow);
  terrain.setWater(waterNow);
  // Cardboard standing in it soaks the water up, higher and higher; paper lying in it is simply wet.
  dampRise = waterNow === null ? 0 : Math.min(DAMP_CLIMB, dampRise + (simDt * boxPuddle() * DAMP_CLIMB) / 90);
  dampLine.cardboard.value = waterNow === null ? -100 : waterNow + dampRise;
  dampLine.paper.value = waterNow === null ? -100 : waterNow + 0.03;
  slowClock += animDt;
  const gust = gustNow();
  world.setTime(slowClock, gust);
  updateSkitter(simDt, gust);
  updateFenceLitter(simDt, gust);
  fence.setDecay(sim.time / FENCE_DECAY_SECONDS);
  // The standing view eases wider when there is junk to take in, and back when it has gone.
  const wantView = junkView();
  const ease = 1 - Math.exp(-realDt / 0.7);
  let shifted = false;
  for (const side of ['left', 'right', 'front']) {
    if (Math.abs(wantView[side] - view[side]) < 0.002) continue;
    viewLag[side] += (wantView[side] - viewLag[side]) * ease;
    view[side] += (viewLag[side] - view[side]) * ease;
    shifted = true;
  }
  if (shifted && autoFramed && !glide) frame();
  updateMailPile(animDt);
  updateBags(simDt, animDt);
  updateBuried(simDt);

  if (cycle) {
    timeOfDay = (timeOfDay + simDt / DAY_SECONDS) % 1;
    timeInput.value = Math.round(timeOfDay * 1440);
  }
  const dayness = world.update(timeOfDay);
  daylight = dayness;
  showSky(dayness);
  lampClock += realDt;
  poles.update(dayness, lampClock);
  const wind = gustNow();
  plants.animate(lampClock, wind);
  THIN.uThinScreen.value = renderer.domElement.height; // grass is kept a pixel wide, in these pixels
  fence.update(lampClock, wind, dayness);
  // Loose ends of tape on the boxes lift and flap.
  for (const box of packages.inside) {
    const loose = box.parts;
    // (Swinging outward is a turn one way on the near face and the other way on the far one.)
    if (loose) loose.tape.rotation.x = -loose.side * (0.12 + (0.5 + 0.5 * Math.sin(lampClock * loose.speed + loose.phase)) * 0.9 * wind);
  }
  sandClock += realDt;
  sandDue += simDt;
  if (sandClock >= SAND_TICK) {
    if (sandDue > 0) shapeSand(sandDue);
    sandClock = 0;
    sandDue = 0;
  }

  effects.update({
    animDt,
    bags: bags.inside,
    can: can.group.position,
    fill: trash.inside.length / TRASH_CAPACITY,
    loose: trash.ground.length,
    dayness,
    gust: gustNow(),
  });
}

// Shadows. Things with several materials cast theirs through a one-draw copy that only
// the lights' shadow cameras see (oneShadowDraw, util.js); the same for the rest of the
// scene here. And they are redrawn every other frame: nothing moves far enough in a
// 60th of a second to tell. After a jump (skipping ahead, starting over, the tuner) they
// are redrawn at once, so a still picture never shows an old one. Performance report,
// items 2 and 8.
rolls('shadow copies', () => oneShadowDraw(scene));
scene.traverse((o) => {
  if (o.isLight && o.castShadow) o.shadow.camera.layers.enable(SHADOW_ONLY);
});
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
let shadowTurn = false;
const freshShadows = () => (renderer.shadowMap.needsUpdate = true);

// Put one frame on screen, through the finishing passes (see post.js).
function draw(dt = 1 / 60) {
  shadowTurn = !shadowTurn;
  if (shadowTurn) renderer.shadowMap.needsUpdate = true;
  post.render(dt, controls.target, daylight);
}

// ?skip=5 starts the yard five days in, to see how things have piled up without
// waiting (useful after moving things about with /map.html). Each run piles up
// a little differently, unless there is a ?seed= (see seed.js). The time is run through
// quickly before the first frame.
function skipAhead(days) {
  const before = speed;
  speed = 8; // keeps each step's flights short enough to land where they should
  const realDt = 1 / 30;
  const steps = Math.ceil((days * DAY_SECONDS) / (realDt * speed));
  for (let i = 0; i < steps; i++) step(realDt);
  speed = before;
  effects.reset(); // no puffs of sand hanging in the air from the last few steps
  freshShadows();
}
const skipStarted = performance.now();
const skipDays = Number(new URLSearchParams(location.search).get('skip'));
if (skipDays > 0) skipAhead(skipDays);

// What happens depends on how long each step is as well as on the random numbers, so a
// yard with a seed goes in steps of one length, however long its frames take: more
// than one in some frames, none in others. Its first steps come out the same each
// time. Pausing, changing speed or picking things up makes it a different yard.
const STEADY_STEP = 1 / 60;
let owed = 0;
function play(dt) {
  if (!SEED) {
    step(dt);
    return;
  }
  for (owed += dt; owed >= STEADY_STEP; owed -= STEADY_STEP) step(STEADY_STEP);
}

// At most 60 frames a second, however fast the screen refreshes: a 120 Hz screen would
// otherwise draw twice as many, for no difference to see, and keep the machine working
// flat out. Paused, with nobody moving the camera or the pointer for a couple of seconds,
// 20 a second: the grass and the water still stir, and the machine can rest. A frame
// skipped is not lost time: the next one catches up on it.
const BUSY_GAP = 1000 / 60;
const RESTING_GAP = 1000 / 20;
let lastFrame = -Infinity;
let busyUntil = 0;
const busy = () => (busyUntil = performance.now() + 2000);
controls.addEventListener('change', busy);
for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown']) window.addEventListener(type, busy, { passive: true });
function tick(now) {
  const resting = speed === 0 && !glide && now > busyUntil;
  // A little under the gap, so a 60 Hz screen's frames, which come a shade early or late,
  // are all drawn.
  if (now - lastFrame < (resting ? RESTING_GAP : BUSY_GAP) - 2) return;
  lastFrame = now;
  timer.update(now);
  // The first frame's time can be from before the timer started: never run backwards.
  const dt = Math.max(0, Math.min(timer.getDelta(), 0.1));
  play(dt);
  updateGlide(dt);
  controls.update();
  draw(dt);
}
// The shader programs are built first, in the background, so the first frame does not
// stall making them; if that takes more than 4 seconds the yard starts anyway. Whatever
// stops the yard's own loop to drive it (the measuring page, the checks) waits for this.
const started = Promise.race([post.warm(), new Promise((resolve) => setTimeout(resolve, 4000))])
  .catch(() => {})
  .then(() => renderer.setAnimationLoop(tick));

// P switches the finishing passes off and on, to compare.
window.addEventListener('keydown', (ev) => {
  if (ev.key === 'p' || ev.key === 'P') post.enabled = !post.enabled;
  if (ev.key === ' ' && !(ev.target instanceof HTMLButtonElement)) {
    ev.preventDefault();
    setSpeed(speed === 0 ? running : 0);
    toast(speed === 0 ? 'Paused' : `Playing at ${running}×`);
  }
  if (ev.key === 'Delete' || ev.key === 'Backspace') {
    ev.preventDefault();
    startOver();
  }
});

if (import.meta.env.DEV) {
  // For timing from the console: average milliseconds to simulate and draw one
  // frame, waiting for the graphics card to finish each before starting the next.
  const benchmark = (frames = 60) => {
    const gl = renderer.getContext();
    const pixel = new Uint8Array(4);
    const t0 = performance.now();
    for (let i = 0; i < frames; i++) {
      step(1 / 60);
      draw();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // forces the frame to complete
    }
    return (performance.now() - t0) / frames;
  };
  window.entropy = { fence, junk, sim, mail, packages, appliances, trash, bags, step, draw, benchmark, post, gustNow, renderer, camera, scene, controls, started };
  // What the measuring page (/measure.html) looks at as well.
  // What the ground tuner (/ground.html) works it by. Its yard waits to be played.
  if (TUNING) {
    setSpeed(0);
    document.body.classList.add('tuning');
    window.entropy.tuning = { ...world.tune, set: (numbers) => (world.tune.set(numbers), plants.update(0), freshShadows()), freshShadows, plants, thin: THIN, skipAhead, shutLeak: (shut) => (leakShut = shut), hideable: [sim.group, mailMound.mesh, debris.group], leaveFrame: () => (autoFramed = false) };
  }
  Object.assign(window.entropy, { terrain, ground: world.ground, effects, poles, plants, waterMain, mailbox, can, mailMound, debris, skipped: performance.now() - skipStarted });
}

// While developing, a switcher in the corner moves between the yard, the map
// and the library. Those two are dev-only pages, so builds leave it out.
import.meta.hot?.on('layout-saved', () => location.reload()); // saved by the map
if (!TUNING) import.meta.hot?.on('ground-saved', () => location.reload()); // saved by the ground tuner
if (import.meta.env.DEV && !TUNING) import('./tools.js').then(({ mountSwitcher }) => mountSwitcher('yard'));
