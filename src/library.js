import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeMattress, makeTelevision, makeTrolley, makeTyre } from './props/junk.js';
import { TRASH_KINDS } from './props/trash.js';
import { makeBag } from './props/bags.js';
import { MAIL_KINDS } from './props/mail.js';
import { makePackage } from './props/packages.js';
import { makeFridge, makeWasher } from './props/appliances.js';
import { ageable } from './aging.js';
import { shadows } from './util.js';
import { NEW_WEATHER } from './weather-mode.js';
import { follow, mountSwitcher, openTool } from './tools.js';
import { assetNamed } from './assets.js';
import { STRUCTURE_ASSETS } from './props/structures/index.js';
import { DEBRIS_LIBRARY } from './props/debris/index.js';
import { PLANT_LIBRARY } from './props/plants/index.js';
import { mountTrashBench } from './trash-bench.js';
import { bytes, measure, notShared, pngBytes, textureSizes } from './asset-stats.js';

// MOCKUP. An asset library for everything that turns up in the yard (dumped
// junk, trash, mail and deliveries, and what stands on the lot), at /library.html: a grid of 3D
// thumbnails down the left (drag its edge for 1 to 5 columns) and the selected
// piece large beside it, on a plain studio backdrop, textured or as grey clay
// with edge lines. Drag to turn it, scroll to zoom, double-click to reset, arrow
// keys or the grid to move between pieces, T to switch the look (as it turns up in
// the yard, clean print, clay). Bottom left is what it costs: triangles, textures, memory.
//
// Variants: every piece is built from a seed, so "variant 3" is the same every
// time. A row of small thumbnails under the name shows the forms a piece comes
// in ([ and ] step through them), and Lineup (L) stands them all side by side.

const THUMB = 192; // px drawn per thumbnail (shown at 96 css px)
const VIEW_DIR = new THREE.Vector3(0.75, 0.5, 1.25).normalize(); // front, right, a little above
const LINEUP_DIR = new THREE.Vector3(0.2, 0.85, 1.3).normalize(); // more from the front and above, to compare
const SAMPLES = 12; // seeds tried to find out how a piece varies
const SHOWN = 6; // samples shown for a piece that is different every time

// ---------------------------------------------------------------- assets

// The grid's sections, in order. Within each, pieces are alphabetical.
const SECTIONS = ['junk', 'trash', 'debris', 'plants', 'mail', 'deliveries', 'structures'];

async function loadAssets() {
  const named = (section, kinds) => Object.entries(kinds).map(([name, make]) => ({ section, name, make }));
  const list = [
    ...STRUCTURE_ASSETS.map(({ name, make, standIn }) => ({ section: 'structures', name, make, standIn })),
    ...named('junk', { television: makeTelevision, tyre: makeTyre, 'shopping trolley': makeTrolley, mattress: makeMattress }),
    ...named('trash', { ...TRASH_KINDS, 'rubbish bag': makeBag }),
    // These wear in the yard by their own rules (debris.js, plants.js), so they are shown as made.
    ...named('debris', DEBRIS_LIBRARY),
    ...named('plants', PLANT_LIBRARY),
    ...named('mail', MAIL_KINDS),
    ...named('deliveries', { parcel: makePackage, 'fridge crate': makeFridge, 'washer crate': makeWasher }),
  ];
  const files = {
    junk: import.meta.glob(['./props/junk/*.js', '!./props/junk/kit.js', '!./props/junk/index.js', '!./props/junk/_*.js']),
    trash: import.meta.glob(['./props/trash/*.js', '!./props/trash/_*.js']),
  };
  for (const [section, found] of Object.entries(files)) {
    for (const [path, open] of Object.entries(found)) {
      const file = path.split('/').pop();
      try {
        const module = await open();
        if (typeof module.default !== 'function' || !module.meta?.name) throw new Error('needs a default export and a meta with a name');
        // A new piece named like one that exists (a rebuild) is told apart from it.
        const taken = list.some((e) => e.name === module.meta.name);
        list.push({ section, name: taken ? `${module.meta.name} (new)` : module.meta.name, make: module.default, meta: module.meta, file });
      } catch (error) {
        failures.set(file, error.message);
        problem(`${file}: ${error.message}`);
      }
    }
  }
  list.sort((a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section) || a.name.localeCompare(b.name));
  const assets = [];
  for (const entry of list) {
    try {
      assets.push({ ...entry, base: build(entry, 1), pick: 0 });
    } catch (error) {
      if (entry.file) failures.set(entry.file, error.message);
      problem(`${entry.name}: ${error.message}`);
    }
  }
  return assets;
}

// Files in the folders that did not load or build, by file name: what went wrong.
const failures = new Map();

// A small seeded random number generator (mulberry32).
function seeded(seed) {
  let a = seed * 2654435761;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// One copy of a piece, built with Math.random standing in for a seeded one, so
// the same seed always gives the same copy. Nothing in the asset files changes.
function make(entry, seed) {
  const real = Math.random;
  Math.random = seeded(seed);
  try {
    return entry.make();
  } finally {
    Math.random = real;
  }
}

function build(entry, seed) {
  const made = make(entry, seed);
  // Factories put their origin at the piece's middle and say how high that
  // sits off the ground (groundY); junk sits on its origin (groundY 0).
  made.obj.position.y = made.groundY ?? 0;
  shadows(made.obj);
  const obj = new THREE.Group().add(made.obj);
  // Only what shows above the sand counts for size and framing.
  const box = new THREE.Box3().setFromObject(obj);
  box.min.y = Math.max(box.min.y, 0);
  const aging = AGING[entry.name] ?? AGING[entry.section];
  return { seed, obj, box, sphere: box.getBoundingSphere(new THREE.Sphere()), aging, ageWarp: made.ageWarp };
}

// How the yard ages each section (see aging.js), and the pieces that differ from theirs.
const AGING = { junk: 'junk', trash: 'rot', mail: 'paper', deliveries: 'cardboard', 'rubbish bag': 'plastic', 'fridge crate': 'crate', 'washer crate': 'crate' };

// A copy as worn as one that has just turned up in the yard, the same every time.
function wornCopy({ seed, obj, aging, ageWarp }) {
  const copy = obj.clone();
  if (!aging) return copy; // structures are shown as they are built
  const real = Math.random;
  Math.random = seeded(seed + 500);
  try {
    ageable(copy.children[0], aging, ageWarp);
  } finally {
    Math.random = real;
  }
  return copy;
}

// What a copy is made of and how it is posed: the same signature means the same copy.
function signature(obj) {
  obj.updateMatrixWorld(true);
  const parts = [];
  obj.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const materials = [o.material].flat().map((m) => m.uuid).join(',');
    parts.push(`${o.geometry.uuid}|${materials}|${o.matrixWorld.elements.map((v) => v.toFixed(3)).join(',')}`);
  });
  return parts.join(';');
}

// How a piece varies, found by building it from several seeds:
//   fixed: the same every time (no row)
//   set:   a few forms that repeat; each one found is shown
//   many:  different every time; a few samples are shown, and more can be rolled
function variantsOf(asset) {
  if (asset.variants) return asset.variants;
  const found = new Map([[signature(asset.base.obj), asset.base]]);
  // (A stand-in is the same every time, though it is built afresh.)
  for (let seed = 2; seed <= SAMPLES && !asset.standIn; seed++) {
    const copy = build(asset, seed);
    const key = signature(copy.obj);
    if (!found.has(key)) found.set(key, copy);
  }
  const list = [...found.values()];
  asset.kind = list.length === 1 ? 'fixed' : list.length < SAMPLES ? 'set' : 'many';
  asset.variants = asset.kind === 'many' ? list.slice(0, SHOWN) : list;
  asset.nextSeed = SAMPLES + 1;
  asset.card?.classList.toggle('stack', asset.kind !== 'fixed');
  return asset.variants;
}

// Fresh samples of a piece that is different every time.
function roll(asset) {
  asset.variants = Array.from({ length: SHOWN }, () => build(asset, asset.nextSeed++));
  asset.pick = 0;
}

const shownVariant = (asset) => (asset.variants ?? [asset.base])[asset.pick] ?? asset.base;

function problem(text) {
  document.querySelector('#problems').textContent += `${text}\n`;
  console.error(text);
}

// ---------------------------------------------------------------- stage

// A studio with no visible floor: the backdrop is CSS, the floor only shows as
// the shadow, and a depth-only plane hides whatever is sunk into the sand.
function makeStage(renderer) {
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;
  scene.add(new THREE.HemisphereLight(0xfff6e8, 0x9c8a70, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.01;
  scene.add(sun, sun.target);

  const floor = new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2);
  const hider = new THREE.Mesh(floor, new THREE.MeshBasicMaterial({ colorWrite: false }));
  hider.renderOrder = -1;
  const shadow = new THREE.Mesh(floor, new THREE.ShadowMaterial({ opacity: 0.22 }));
  shadow.position.y = 0.001;
  shadow.receiveShadow = true;
  scene.add(hider, shadow);

  const holder = new THREE.Group();
  scene.add(holder);

  return {
    scene,
    holder,
    // Put something on the stage and fit the sun's shadow to it.
    show(object, sphere) {
      holder.clear();
      holder.add(object);
      const r = Math.max(sphere.radius, 0.3);
      sun.target.position.copy(sphere.center).setY(0);
      sun.position.copy(sun.target.position).add(new THREE.Vector3(-0.5, 1.4, 0.7).multiplyScalar(r * 4));
      Object.assign(sun.shadow.camera, { left: -r * 1.6, right: r * 1.6, top: r * 1.6, bottom: -r * 1.6, near: r * 0.1, far: r * 10 });
      sun.shadow.normalBias = 0.01 * Math.min(r, 1); // small things need a tight shadow
      sun.shadow.camera.updateProjectionMatrix();
    },
  };
}

// Camera distance that fits a sphere in view, with some air around it.
function fitDistance(camera, radius, air = 1.25, aspect = camera.aspect) {
  const v = THREE.MathUtils.degToRad(camera.fov) / 2;
  const h = Math.atan(Math.tan(v) * (aspect || 1));
  return (radius * air) / Math.sin(Math.min(v, h));
}

// Near and far planes that suit a 3 cm bottle cap as well as a 1.7 m sofa.
function fitClip(cam, distance) {
  cam.near = distance * 0.01;
  cam.far = distance * 30;
  cam.updateProjectionMatrix();
}

// ---------------------------------------------------------------- thumbnails

const thumbRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
thumbRenderer.setSize(THUMB, THUMB, false);
thumbRenderer.shadowMap.enabled = true;
thumbRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
thumbRenderer.toneMapping = THREE.ACESFilmicToneMapping;
thumbRenderer.setClearColor(0x000000, 0);
const thumbStage = makeStage(thumbRenderer);
const thumbCamera = new THREE.PerspectiveCamera(30, 1, 0.05, 100);

function drawThumb(variant, canvas, turn = 0) {
  const { sphere } = variant;
  thumbStage.show(thumbCopy(variant), sphere);
  const dir = VIEW_DIR.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn);
  const distance = fitDistance(thumbCamera, sphere.radius, 1.08);
  thumbCamera.position.copy(sphere.center).addScaledVector(dir, distance);
  thumbCamera.lookAt(sphere.center);
  fitClip(thumbCamera, distance);
  thumbRenderer.render(thumbStage.scene, thumbCamera);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(thumbRenderer.domElement, 0, 0, canvas.width, canvas.height);
}

// ---------------------------------------------------------------- main view

const canvas = document.querySelector('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setClearColor(0x000000, 0);
const stage = makeStage(renderer);
const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 200);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.enablePan = false;
controls.maxPolarAngle = Math.PI * 0.49; // never under the sand
controls.autoRotateSpeed = 0.6;

// The thumbnail grid: fixed-size cards, 1 to 5 across.
const CARD = 96;
const GAP = 10;
const PAD = 16;
const sideWidth = (cols) => PAD * 2 + cols * CARD + (cols - 1) * GAP;
let cols = Number(localStorage.getItem('library.cols')) || 3;
let side = sideWidth(cols);

let current = -1;
let assets = [];
let mode = 'single'; // or 'lineup'
let idleTimer = 0;
let tween = null;
let hovered = null;

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (!w || !h) return; // a hidden pane can report 0 × 0
  renderer.setSize(w, h, false);
  // Centre the subject in the space right of the grid, not the whole window.
  camera.aspect = (w + side) / h;
  camera.setViewOffset(w + side, h, 0, 0, w, h);
  camera.updateProjectionMatrix();
}

// How wide the free space beside the grid is, for framing.
const openAspect = () => Math.max(window.innerWidth - side, 200) / Math.max(window.innerHeight, 1);

// Point the camera at a sphere, from the usual angle or from wherever it is now.
function frame(sphere, { animate = true, keepAngle = false, dir = VIEW_DIR, air = 1.35 } = {}) {
  const distance = fitDistance(camera, sphere.radius, air, openAspect());
  const target = sphere.center.clone();
  if (keepAngle) dir = camera.position.clone().sub(controls.target).normalize();
  const position = target.clone().addScaledVector(dir, distance);
  fitClip(camera, distance * 0.45);
  controls.minDistance = distance * 0.45;
  controls.maxDistance = distance * 2.2;
  if (!animate) {
    tween = null; // a jump cancels any move still under way
    controls.target.copy(target);
    camera.position.copy(position);
    return;
  }
  tween = { t: 0, fromTarget: controls.target.clone(), fromPosition: camera.position.clone(), target, position };
}

// The map can show a piece that can be placed, and the parcel, as its box pile.
const onMap = (name) => name === 'parcel' || !!assetNamed(name);

// quiet: the pick came from elsewhere (the map, or a link), so don't pass it on.
function select(index, { animate = true, quiet = false } = {}) {
  index = (index + assets.length) % assets.length;
  if (index === current) return;
  current = index;
  const asset = assets[index];
  document.querySelector('#onMap').hidden = !onMap(asset.name);
  if (!quiet) follow.send(asset.name);
  variantsOf(asset);
  for (const a of assets) a.card.setAttribute('aria-current', String(a === asset));
  asset.card.scrollIntoView({ block: 'nearest', behavior: animate ? 'smooth' : 'auto' });
  document.querySelector('#name').textContent = asset.name;
  document.querySelector('#count').textContent = `${String(index + 1).padStart(2, '0')} / ${String(assets.length).padStart(2, '0')}`;
  buildVariantRow(asset);
  show({ animate });
}

// Put the current piece on the stage as it should be now: one variant, or the
// lineup of all of them, in the current look.
function show({ animate = true, keepAngle = false } = {}) {
  const asset = assets[current];
  const variant = shownVariant(asset);
  let sphere;
  if (mode === 'lineup') {
    const lineup = lineupOf(asset);
    stage.show(lineup.group, lineup.sphere);
    sphere = lineup.sphere;
    document.querySelector('#size').textContent = describe(asset);
  } else {
    stage.show(copyOf(variant), variant.sphere);
    sphere = variant.sphere;
    const size = variant.box.getSize(new THREE.Vector3());
    document.querySelector('#size').textContent = `${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m${asset.standIn ? ' · stand-in, no model yet' : ''}`;
  }
  showStats(asset, variant);
  stage.holder.children[0].scale.setScalar(keepAngle ? 1 : 0.94);
  frame(sphere, { animate, keepAngle, dir: mode === 'lineup' ? LINEUP_DIR : VIEW_DIR, air: mode === 'lineup' ? 1.05 : 1.35 });
  for (const [i, b] of document.querySelectorAll('.variant').entries()) b.setAttribute('aria-current', String(mode === 'single' && i === asset.pick));
  history.replaceState(null, '', `#${encodeURIComponent(asset.name)}${variant.seed === 1 ? '' : `/${variant.seed}`}`);
  restartIdle();
}

// ---------------------------------------------------------------- stats

const number = (n) => n.toLocaleString('en');
const some = (n, one, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;

// Each variant is measured once, as it is built: the look makes no difference, as
// weathering adds only to the shape (and shares one set of textures over every piece).
const statsOf = (variant) => (variant.stats ??= measure(variant.obj));
const wornBytes = (variants) => measure(...variants.map(thumbCopy)).shapeBytes;
// What every further copy adds, found by building the same one again.
const perCopy = (asset, variant) => (variant.perCopy ??= notShared(statsOf(variant), measure(build(asset, variant.seed).obj)));

function showStats(asset, variant) {
  const lineup = mode === 'lineup';
  const list = lineup ? asset.variants : [variant];
  const stats = lineup ? measure(...list.map((v) => v.obj)) : statsOf(variant);

  let range = '';
  if (!lineup) {
    const each = asset.variants.map((v) => statsOf(v).triangles);
    const [lo, hi] = [Math.min(...each), Math.max(...each)];
    if (lo !== hi) range = `${number(lo)} to ${number(hi)} across the ${asset.kind === 'many' ? 'samples' : 'variants'}`;
  }
  const worn = variant.aging && NEW_WEATHER ? `, ${bytes(wornBytes(list))} weathered` : '';
  const rows = [
    ['Triangles', number(stats.triangles), range],
    ['Shape', bytes(stats.shapeBytes), `${some(stats.points, 'point')}${worn}`],
    ['Drawn in', some(stats.draws, 'draw'), `${some(stats.meshes, 'mesh', 'meshes')}, ${some(stats.materials.size, 'material')}`],
  ];
  if (stats.textures.size) {
    const memory = ['Texture memory', bytes(stats.textureMemory), ''];
    // Saving them takes a moment, by when something else may be on show.
    pngBytes(stats).then((n) => {
      if (n && memory.note) memory.note.textContent = `${bytes(n)} as PNG files`;
    });
    rows.push(['Textures', number(stats.textures.size), textureSizes(stats)], memory);
  } else {
    rows.push(['Textures', 'none', '']);
  }
  if (!lineup) {
    const added = perCopy(asset, variant);
    const made = [added.textures && some(added.textures, 'texture'), added.geometries && some(added.geometries, 'shape')].filter(Boolean).join(', ');
    rows.push(['Each extra copy', made ? bytes(added.bytes) : 'all shared', made && `${made} made new`]);
  }

  const cells = rows.flatMap((row) => {
    const [name, value, note] = row;
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    row.note = document.createElement('span');
    dt.textContent = name;
    row.note.textContent = note;
    dd.append(value, row.note);
    return [dt, dd];
  });
  document.querySelector('#stats').replaceChildren(...cells);
}

function describe(asset) {
  const n = asset.variants.length;
  if (asset.kind === 'fixed') return 'one form only';
  if (asset.kind === 'many') return `${n} samples · different every time`;
  return `${n} variants`;
}

function pickVariant(i) {
  const asset = assets[current];
  asset.pick = (i + asset.variants.length) % asset.variants.length;
  mode = 'single';
  updateModeButtons();
  show({ keepAngle: true });
}

function setMode(next) {
  mode = next;
  updateModeButtons();
  if (assets[current]) show();
}

function updateModeButtons() {
  for (const b of document.querySelectorAll('#mode button')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
}

// Turns slowly on its own until touched, and again after a few quiet seconds;
// a lineup stays still so the variants can be compared.
function restartIdle() {
  controls.autoRotate = false;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => (controls.autoRotate = mode === 'single'), 3500);
}

const ease = (t) => 1 - Math.pow(1 - t, 3);
const clock = new THREE.Clock();

function draw() {
  const dt = clock.getDelta();
  if (tween) {
    tween.t = Math.min(1, tween.t + dt / 0.55);
    const e = ease(tween.t);
    controls.target.lerpVectors(tween.fromTarget, tween.target, e);
    camera.position.lerpVectors(tween.fromPosition, tween.position, e);
    if (tween.t === 1) tween = null;
  }
  const shown = stage.holder.children[0];
  if (shown && shown.scale.x < 1) shown.scale.setScalar(Math.min(1, shown.scale.x + dt * 0.35));
  controls.update(dt);
  renderer.render(stage.scene, camera);
  // The thumbnail under the pointer turns.
  if (hovered) {
    hovered.turn += dt * 1.2;
    drawThumb(hovered.base, hovered.canvas, hovered.turn);
  }
}

// ---------------------------------------------------------------- lineup

// Every variant side by side, facing the front: one row for up to four, then a
// squarish grid, so a set of wide things still fills the view.
// Each stands in its own slot, which remembers which variant it is for clicks.
function lineupOf(asset) {
  const list = asset.variants;
  const sizes = list.map((v) => v.box.getSize(new THREE.Vector3()));
  const w = Math.max(...sizes.map((s) => s.x));
  const d = Math.max(...sizes.map((s) => s.z));
  const h = Math.max(...sizes.map((s) => s.y));
  const gap = Math.max(w, d) * 0.3;
  // Rows far enough apart that the front one does not hide the one behind.
  const rowStep = d + Math.max(gap, h * 1.1);
  const perRow = list.length <= 4 ? list.length : Math.ceil(Math.sqrt(list.length));
  const rows = Math.ceil(list.length / perRow);
  const group = new THREE.Group();
  list.forEach((variant, i) => {
    const slot = new THREE.Group().add(copyOf(variant));
    const centre = variant.box.getCenter(new THREE.Vector3());
    const col = i % perRow;
    const row = Math.floor(i / perRow);
    slot.position.set((col - (perRow - 1) / 2) * (w + gap) - centre.x, 0, (row - (rows - 1) / 2) * rowStep - centre.z);
    slot.userData.variant = i;
    group.add(slot);
  });
  const box = new THREE.Box3().setFromObject(group);
  box.min.y = Math.max(box.min.y, 0);
  return { group, sphere: box.getBoundingSphere(new THREE.Sphere()) };
}

// In a lineup, click a variant to look at it on its own.
const ray = new THREE.Raycaster();
function variantUnder(ev) {
  if (mode !== 'lineup') return -1;
  const ndc = new THREE.Vector2((ev.clientX / window.innerWidth) * 2 - 1, -(ev.clientY / window.innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  for (const hit of ray.intersectObject(stage.holder, true)) {
    for (let o = hit.object; o; o = o.parent) if (o.userData.variant !== undefined) return o.userData.variant;
  }
  return -1;
}

let downAt = null;
canvas.addEventListener('pointerdown', (ev) => (downAt = [ev.clientX, ev.clientY]));
canvas.addEventListener('pointerup', (ev) => {
  if (!downAt || Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) > 4) return;
  const i = variantUnder(ev);
  if (i >= 0) pickVariant(i);
});
canvas.addEventListener('pointermove', (ev) => {
  if (ev.buttons) return;
  canvas.style.cursor = variantUnder(ev) >= 0 ? 'pointer' : '';
});

// ---------------------------------------------------------------- variant row

function buildVariantRow(asset) {
  const row = document.querySelector('#variants');
  row.replaceChildren();
  if (asset.kind === 'fixed') return;
  asset.variants.forEach((variant, i) => {
    const b = document.createElement('button');
    b.className = 'variant';
    b.title = `variant ${i + 1}`;
    const c = document.createElement('canvas');
    c.width = c.height = 80;
    b.append(c);
    b.addEventListener('click', () => pickVariant(i));
    row.append(b);
    drawThumb(variant, c);
  });
  if (asset.kind === 'many') {
    const again = document.createElement('button');
    again.id = 'roll';
    again.className = 'variant';
    again.title = 'Roll new samples (R)';
    again.textContent = '⟳';
    again.addEventListener('click', () => {
      roll(asset);
      buildVariantRow(asset);
      show({ keepAngle: true });
    });
    row.append(again);
  }
}

// ---------------------------------------------------------------- look

// Clay: every surface one light grey, with lines along the hard edges, to judge
// the shapes without the textures. Edges are worked out once per geometry.
const CLAY = new THREE.MeshStandardMaterial({ color: '#d4d2ce', roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
const EDGE = new THREE.LineBasicMaterial({ color: '#3a3833', transparent: true, opacity: 0.55 });
const EDGE_ANGLE = 30; // degrees between faces before a line is drawn
const edgeCache = new WeakMap();
// Textured is as it turns up in the yard; clean is the print before any weathering.
const LOOKS = NEW_WEATHER ? ['textured', 'clean', 'clay'] : ['textured', 'clay'];
let look = 'textured';

function clayCopy(obj) {
  const copy = obj.clone();
  const meshes = [];
  copy.traverse((o) => o.isMesh && meshes.push(o));
  for (const mesh of meshes) {
    mesh.material = CLAY;
    let edges = edgeCache.get(mesh.geometry);
    if (!edges) edgeCache.set(mesh.geometry, (edges = new THREE.EdgesGeometry(mesh.geometry, EDGE_ANGLE)));
    const lines = new THREE.LineSegments(edges, EDGE);
    lines.raycast = () => {};
    mesh.add(lines);
  }
  return copy;
}

// Thumbnails keep a worn copy of their own, for their own renderer.
const thumbCopy = (variant) => (NEW_WEATHER ? (variant.thumb ??= wornCopy(variant)) : variant.obj);

// A copy of a variant in the current look for the main stage. Copies share
// geometry with the variant, so they are cheap; each is made once and kept.
function copyOf(variant) {
  variant.copies ??= {};
  variant.copies[look] ??= look === 'clay' ? clayCopy(variant.obj) : look === 'textured' && NEW_WEATHER ? wornCopy(variant) : variant.obj.clone();
  const copy = variant.copies[look];
  copy.scale.setScalar(1);
  return copy;
}

function setLook(next) {
  look = next;
  for (const b of document.querySelectorAll('#look button')) b.setAttribute('aria-pressed', String(b.dataset.look === look));
  if (assets[current]) show({ keepAngle: true });
}

// ---------------------------------------------------------------- grid

function buildGrid() {
  const grid = document.querySelector('#grid');
  assets.forEach((asset, i) => {
    if (asset.section !== assets[i - 1]?.section) {
      const heading = document.createElement('h2');
      heading.className = 'section';
      heading.textContent = asset.section;
      grid.append(heading);
    }
    const card = document.createElement('button');
    card.className = `card${asset.standIn ? ' stand-in' : ''}`;
    card.title = asset.standIn ? `${asset.name} (stand-in)` : asset.name;
    card.setAttribute('aria-label', asset.name);
    const c = document.createElement('canvas');
    c.width = c.height = THUMB;
    card.append(c);
    grid.append(card);
    Object.assign(asset, { card, canvas: c, turn: 0 });
    card.addEventListener('click', () => select(i));
    card.addEventListener('pointerenter', () => (hovered = asset));
    card.addEventListener('pointerleave', () => {
      hovered = null;
      asset.turn = 0;
      drawThumb(asset.base, c);
    });
    drawThumb(asset.base, c);
  });
}

// Work out how every piece varies, one at a time while the page is idle, so
// the grid can mark the ones that come in more than one form.
async function findVariants() {
  // The render loop leaves little idle time, so don't wait for it for long.
  const idle = () => new Promise((resolve) => (window.requestIdleCallback ? requestIdleCallback(resolve, { timeout: 150 }) : setTimeout(resolve, 30)));
  for (const asset of assets) {
    if (asset.variants) continue;
    await idle();
    try {
      variantsOf(asset);
    } catch (error) {
      problem(`${asset.name} variants: ${error.message}`);
    }
  }
}

function setColumns(n) {
  n = THREE.MathUtils.clamp(n, 1, 5);
  if (n === cols && side === sideWidth(n)) return;
  cols = n;
  side = sideWidth(n);
  localStorage.setItem('library.cols', String(n));
  document.documentElement.style.setProperty('--cols', String(n));
  document.documentElement.style.setProperty('--side', `${side}px`);
  resize();
  if (assets[current]) show({ keepAngle: true });
  assets[current]?.card.scrollIntoView({ block: 'nearest' });
}

// Dragging the grid's edge snaps it to whole columns as it goes.
function resizable() {
  const handle = document.querySelector('#handle');
  const columnsAt = (x) => Math.round((x - PAD * 2 + GAP) / (CARD + GAP));
  handle.addEventListener('pointerdown', (ev) => {
    handle.setPointerCapture(ev.pointerId);
    document.body.classList.add('resizing');
    const move = (e) => setColumns(columnsAt(e.clientX));
    const up = () => {
      document.body.classList.remove('resizing');
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
  });
  handle.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowRight') setColumns(cols + 1);
    if (ev.key === 'ArrowLeft') setColumns(cols - 1);
    ev.stopPropagation();
  });
}

// The card in the next row up or down, nearest in column, skipping headings.
function cardBelow(dir) {
  const here = assets[current].card.getBoundingClientRect();
  let best = -1;
  let bestScore = Infinity;
  assets.forEach((asset, i) => {
    const r = asset.card.getBoundingClientRect();
    const dy = (r.top - here.top) * dir;
    if (dy < 1) return;
    const score = dy * 10 + Math.abs(r.left - here.left);
    if (score < bestScore) [best, bestScore] = [i, score];
  });
  return best;
}

// ---------------------------------------------------------------- start

window.addEventListener('resize', resize);
window.addEventListener('keydown', (ev) => {
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const asset = assets[current];
  if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
    ev.preventDefault();
    select(current + (ev.key === 'ArrowRight' ? 1 : -1));
  }
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
    ev.preventDefault();
    const next = cardBelow(ev.key === 'ArrowDown' ? 1 : -1);
    if (next >= 0) select(next);
  }
  if ((ev.key === ']' || ev.key === '[') && asset.kind !== 'fixed') pickVariant(asset.pick + (ev.key === ']' ? 1 : -1));
  if ((ev.key === 'r' || ev.key === 'R') && asset.kind === 'many') document.querySelector('#roll').click();
  if (ev.key === 'l' || ev.key === 'L') setMode(mode === 'lineup' ? 'single' : 'lineup');
  if (ev.key === 't' || ev.key === 'T') setLook(LOOKS[(LOOKS.indexOf(look) + 1) % LOOKS.length]);
});
if (NEW_WEATHER) {
  const clean = document.createElement('button');
  clean.dataset.look = 'clean';
  clean.setAttribute('aria-pressed', 'false');
  clean.textContent = 'Clean';
  document.querySelector('#look [data-look="clay"]').before(clean);
}
for (const b of document.querySelectorAll('#look button')) b.addEventListener('click', () => setLook(b.dataset.look));
for (const b of document.querySelectorAll('#mode button')) b.addEventListener('click', () => setMode(b.dataset.mode));
controls.addEventListener('start', restartIdle);
canvas.addEventListener('dblclick', () => show({ animate: true }));

document.documentElement.style.setProperty('--cols', String(cols));
document.documentElement.style.setProperty('--side', `${side}px`);
mountSwitcher('library', { light: true, followToggle: true });
resize();
assets = await loadAssets();
buildGrid();
resizable();

// A link can name a piece and a variant: #parcel or #parcel/7 (the seed).
function fromHash({ animate = true } = {}) {
  const [hashName, hashSeed] = decodeURIComponent(location.hash.slice(1)).split('/');
  const found = assets.findIndex((a) => a.name === hashName);
  if (found < 0 && current >= 0) return;
  const index = Math.max(0, found);
  if (hashSeed) {
    const asset = assets[index];
    const seed = Number(hashSeed);
    const list = variantsOf(asset);
    let at = list.findIndex((v) => v.seed === seed);
    if (at < 0 && seed > 0) at = list.push(build(asset, seed)) - 1;
    asset.pick = Math.max(0, at);
  }
  select(index, { animate, quiet: true });
}
fromHash({ animate: false });
window.addEventListener('hashchange', () => fromHash());
// Follow the map: whatever is picked there gets picked here.
follow.listen((name) => {
  const index = assets.findIndex((a) => a.name === name);
  if (index >= 0) select(index, { quiet: true });
});
document.querySelector('#onMap').addEventListener('click', () => {
  const asset = assets[current];
  openTool('map', asset.name);
});
renderer.setAnimationLoop(draw);
findVariants();

window.library = { assets, select, setLook, setMode, setColumns, pickVariant, renderer, camera, controls };
// Checking small trash from the console: trash.check(name), trash.shoot(name).
window.trash = mountTrashBench({ assets, failures, make, build, signature, makeStage, clayCopy });
