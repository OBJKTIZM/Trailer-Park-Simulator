import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ageable } from './aging.js';
import { weatherLayer } from './weather-layer.js';
import { weatherTextures } from './weather-textures.js';
import { SAND_LIGHT } from './world.js';
import { shadows } from './util.js';

// A bench for the shared weathering layer, at /weather-bench.html: four pieces as
// they are in the game now, and the same shapes with clean print under the layer.

const $ = (id) => document.getElementById(id);
const num = (id) => Number($(id).value);

// --- the pieces, twice over

// The pieces paint their wear straight into their textures. To see them clean they
// are loaded a second time while the painters that do it (soft blots, scraped-off
// paint, the wash of sun-bleaching) are switched off. Bench only.
async function loadPieces(clean) {
  const proto = CanvasRenderingContext2D.prototype;
  const { fillRect, fill } = proto;
  const soft = new WeakSet();
  const { createRadialGradient } = proto;
  if (clean) {
    proto.createRadialGradient = function (...args) {
      const g = createRadialGradient.apply(this, args);
      soft.add(g);
      return g;
    };
    proto.fillRect = function (...args) {
      const s = this.fillStyle;
      if ((typeof s === 'object' && soft.has(s)) || s === 'rgba(214, 196, 160, 0.22)') return;
      fillRect.apply(this, args);
    };
    proto.fill = function (...args) {
      if (this.globalCompositeOperation !== 'destination-out') fill.apply(this, args);
    };
  }
  try {
    const [trash, drum, parcels, bags] = clean
      ? await Promise.all([import('./props/trash.js?clean'), import('./props/junk/oil-drum.js?clean'), import('./props/packages.js?clean'), import('./props/bags.js?clean')])
      : await Promise.all([import('./props/trash.js'), import('./props/junk/oil-drum.js'), import('./props/packages.js'), import('./props/bags.js')]);
    return { ...trash.TRASH_KINDS, 'oil drum': drum.default, parcel: parcels.makePackage, 'rubbish bag': bags.makeBag };
  } finally {
    Object.assign(proto, { fillRect, fill, createRadialGradient });
  }
}

const PIECES = [
  { name: 'tin can', kindOf: () => 'tinplate', old: 'rot', wide: 0.24, near: 0.42 },
  { name: 'crisp packet', kindOf: () => 'foil', old: 'rot', wide: 0.3, near: 0.5 },
  { name: 'pizza box', kindOf: () => 'card', old: 'rot', wide: 0.42, near: 0.72 },
  // Built clean, each material naming its own kind; there is no "now" to compare.
  { name: 'aerosol can', file: 'aerosol-can', wide: 0.3, near: 0.45, old: 'rot' },
  { name: 'egg carton', file: 'egg-carton', kindOf: () => 'pulp', wide: 0.34, near: 0.55, old: 'rot' },
  // These two also change shape as they age.
  { name: 'parcel', kindOf: () => 'card', old: 'cardboard', wide: 0.6, near: 1, warp: [0.024, 0, 0] },
  { name: 'rubbish bag', kindOf: () => 'bag', old: 'plastic', wide: 0.95, near: 1.6, warp: [0, 0, 0.13] },
  { name: 'oil drum', kindOf: (m, mesh) => (mesh.parent.children.indexOf(mesh) ? 'steel' : 'paintedSteel'), old: 'junk', wide: 1.5, near: 2.3 },
];
// Columns: as the game has it, the layer at the sliders, then the layer by age.
const COLUMNS = ['now', 'new', 0, 0.35, 0.7, 1];

// Files another session may still be working on: left out if they will not load.
const CLEAN_FILES = import.meta.glob(['./props/trash/aerosol-can.js', './props/trash/egg-carton.js']);
async function loadClean() {
  const out = {};
  for (const { name, file } of PIECES) {
    if (!file) continue;
    try {
      out[name] = (await CLEAN_FILES[`./props/trash/${file}.js`]()).default;
    } catch (error) {
      console.warn(`${name} left out: ${error.message}`);
    }
  }
  return out;
}

const real = Math.random;
function seeded(seed, fn) {
  let a = seed * 2654435761;
  Math.random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try {
    return fn();
  } finally {
    Math.random = real;
  }
}

// --- the stage

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#cfdfe8');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;
scene.add(new THREE.HemisphereLight(0xffffff, 0xb89868, 0.6));
const sun = new THREE.DirectionalLight('#fff1d6', 2.6);
sun.position.set(-6, 9, 7);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 30 });
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.004;
scene.add(sun, sun.target);
const sand = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: SAND_LIGHT, roughness: 1 }));
sand.receiveShadow = true;
scene.add(sand);
const camera = new THREE.PerspectiveCamera(36, 1, 0.02, 200);
const controls = new OrbitControls(camera, renderer.domElement);

function label(text, size) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2a2418';
  ctx.font = 'bold 36px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 128, 44);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size / 4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  mesh.position.y = 0.002;
  return mesh;
}

const SIDE = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
const YAW = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.35);
// As the scene lays it.
function lay(made, sink = 0) {
  if (made.lie === 'side') made.obj.quaternion.copy(YAW).multiply(SIDE);
  else if (made.lie) made.obj.quaternion.copy(YAW);
  made.obj.position.y = (made.groundY ?? 0) - sink;
  return shadows(made.obj);
}

const stage = new THREE.Group();
scene.add(stage);
let copies = []; // { layer?, aging?, obj, home, homeY, age }
let seed = 3;
const rows = {};
let before, after;

function build() {
  for (const c of copies) (c.layer ?? c.aging).dispose();
  copies = [];
  stage.clear();
  let z = -3;
  let masks = 0;
  for (const piece of PIECES) {
    if (!after[piece.name]) continue;
    z += piece.wide * 0.5 + (piece.wide > 1 ? 1.2 : 0.12);
    const row = (rows[piece.name] = { at: new THREE.Vector3(), piece });
    COLUMNS.forEach((column, i) => {
      const make = (column === 'now' ? before : after)[piece.name];
      const made = seeded(seed, make);
      lay(made);
      const spot = new THREE.Group().add(made.obj);
      spot.position.set((i - 0.5) * piece.wide - (i > 1 ? 0 : 0.12 * piece.wide), 0, z);
      const tag = label(typeof column === 'number' ? `age ${column}` : column === 'now' && piece.file ? 'old ageing' : column, piece.wide * 0.7);
      tag.position.z = piece.wide * 0.46;
      spot.add(tag);
      stage.add(spot);
      stage.updateMatrixWorld(true);
      const copy = { obj: made.obj, home: made.obj.quaternion.clone(), homeY: made.obj.position.y, piece, column, age: typeof column === 'number' ? column : null };
      if (column === 'now') {
        copy.aging = ageable(made.obj, piece.old);
      } else {
        const t = performance.now();
        copy.layer = weatherLayer(made.obj, { seed: 7.3 + seed, kindOf: piece.kindOf, warp: piece.warp });
        masks = Math.max(masks, performance.now() - t);
        copy.layer.rest(0, true);
      }
      copies.push(copy);
      if (i < 2) row.at.add(spot.position.clone().multiplyScalar(0.5));
    });
    z += piece.wide * 0.62;
  }
  $('info').textContent = `slowest masks ${masks.toFixed(1)} ms`;
  apply();
}

function apply() {
  for (const { layer, aging, age, obj, homeY, piece } of copies) {
    const a = age ?? num('age');
    if (aging) aging.age.value = a;
    if (!layer) continue;
    layer.age.value = a;
    layer.place.set(num('wet'), num('sun'), num('buried'));
    layer.relief.value = num('relief');
    // Buried pieces are drawn dug out, so the line the sand left can be seen.
    obj.position.y = homeY;
    layer.rest(piece.name === 'oil drum' ? null : 0, true);
  }
}

// --- looking

function lookAt(name = 'everything', from = 1, turn = 0.1, rise = 0.5) {
  const row = rows[name];
  if (!row) {
    controls.target.set(1.2, 0.1, 0.6);
    camera.position.set(1.2, 6.5, 8.6);
  } else {
    const d = from > 1 ? from : row.piece.near;
    controls.target.copy(row.at).setY(row.piece.name === 'oil drum' ? 0.28 : 0.03);
    camera.position.copy(controls.target).add(new THREE.Vector3(Math.sin(turn) * Math.cos(rise) * d, Math.sin(rise) * d, Math.cos(turn) * Math.cos(rise) * d));
  }
  draw();
}

const clock = new THREE.Timer();
const spin = new THREE.Quaternion();
function frame() {
  clock.update();
  const dt = Math.min(0.05, clock.getDelta());
  for (const { obj, home, homeY } of copies) {
    if ($('tumble').checked) {
      const t = clock.getElapsed();
      spin.setFromEuler(new THREE.Euler(t * 0.9, t * 0.6, t * 0.4));
      obj.quaternion.copy(spin).multiply(home);
      obj.position.y = homeY + 0.12;
      obj.updateMatrixWorld(true);
    }
  }
  draw(dt);
}
function draw() {
  controls.update();
  renderer.render(scene, camera);
}
function resize() {
  if (!innerWidth || !innerHeight) return;
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}

$('tumble').addEventListener('change', (ev) => {
  if (ev.target.checked) return;
  for (const { obj, home, homeY } of copies) {
    obj.quaternion.copy(home);
    obj.position.y = homeY;
    obj.updateMatrixWorld(true);
  }
});
for (const id of ['age', 'wet', 'sun', 'buried', 'relief']) $(id).addEventListener('input', apply);
$('again').addEventListener('click', () => {
  seed++;
  build();
});
const look = () => lookAt($('look').value, num('far'));
$('look').addEventListener('change', look);
$('far').addEventListener('change', look);
addEventListener('resize', resize);

const t0 = performance.now();
weatherTextures();
const texMs = performance.now() - t0;
before = await loadPieces(false);
after = await loadPieces(true);
const clean = await loadClean();
Object.assign(before, clean);
Object.assign(after, clean);
resize();
build();
for (const name of ['everything', ...Object.keys(rows)]) $('look').add(new Option(name));
$('info').textContent += `, shared textures ${texMs.toFixed(0)} ms`;
lookAt();
renderer.setAnimationLoop(frame);

// --- cost: `count` small pieces filling the view, as now or with the layer. Returns
// milliseconds a frame, waiting for the GPU to finish each one.
function crowd(how, count = 200, frames = 60) {
  const group = new THREE.Group();
  const made = [];
  const small = PIECES.slice(0, 3);
  seeded(9, () => {
    for (let i = 0; i < count; i++) {
      const piece = small[i % 3];
      const m = (how === 'now' ? before : after)[piece.name]();
      lay(m);
      m.obj.position.x = ((i % 20) - 9.5) * 0.22;
      m.obj.position.z = (Math.floor(i / 20) - 4.5) * 0.22;
      group.add(m.obj);
      made.push({ m, piece });
    }
  });
  scene.add(group);
  stage.visible = false;
  const starts = performance.now();
  group.updateMatrixWorld(true);
  const drivers = how === 'plain' ? [] : made.map(({ m, piece }) => (how === 'now' ? ageable(m.obj, piece.old) : weatherLayer(m.obj, { kindOf: piece.kindOf })));
  const setup = performance.now() - starts;
  for (const d of drivers) d.age.value = 0.6;
  controls.target.set(0, 0, 0);
  camera.position.set(0, 2.2, 2.6);
  controls.update();
  const gl = renderer.getContext();
  const px = new Uint8Array(4);
  const one = () => {
    const t = performance.now();
    renderer.render(scene, camera);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return performance.now() - t;
  };
  for (let i = 0; i < 15; i++) one();
  const times = Array.from({ length: frames }, one).sort((a, b) => a - b);
  const draws = renderer.info.render.calls;
  const triangles = renderer.info.render.triangles;
  scene.remove(group);
  stage.visible = true;
  for (const d of drivers) d.dispose();
  return { how, median: +times[frames >> 1].toFixed(2), setup: +setup.toFixed(0), draws, triangles };
}

window.bench = { lookAt, build, apply, draw, crowd, rows, get copies() { return copies; }, camera, controls, renderer, scene, sun };
