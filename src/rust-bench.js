import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ageable } from './aging.js';
import makeOilDrum from './props/junk/oil-drum.js';
import { roundedBox } from './props/junk/kit.js';
import { createTrashCan } from './trashcan.js';
import { shadows, smoothstep } from './util.js';
import { applySurface, weatherMaterial, weatherSurface } from './weathering.js';
import { SAND_LIGHT } from './world.js';

// A bench for rust and dirt, at /rust-bench.html: pieces as they are in the yard
// beside the same pieces wearing weathering.js, and plain test shapes. Nothing here
// is used by the game.

const $ = (id) => document.getElementById(id);
const num = (id) => Number($(id).value);
let seed = 7;

const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#c9d6df');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.6; // the yard's, at noon
const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 200);
const controls = new OrbitControls(camera, canvas);
scene.add(new THREE.HemisphereLight(0xffffff, 0xb89868, 1));
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.01;
scene.add(sun, sun.target);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: SAND_LIGHT, roughness: 1 }));
ground.receiveShadow = true;
scene.add(ground);

const bell = (x, wide) => Math.exp(-(x * x) / (wide * wide));
// Distance between two places round a part, 0..0.5.
const around = (a, b) => Math.abs(a - b - Math.round(a - b));

// How hard each recipe is pushed, from the sliders.
const push = (options) => ({
  ...options,
  seed: options.seed + seed,
  rust: Math.min(0.95, options.rust * num('rust')),
  dirt: Math.min(1, (options.dirt ?? 0.5) * num('dirt')),
  relief: num('relief'),
});

// --- recipes

const ZINC = { color: [172, 177, 180], rough: 0.4, metal: 0.8, zinc: true };

// The can: ribs rubbed along their crests with muck between them, rust from the
// foot and under the rim, sand splashed up the bottom.
const CAN_RIBS = 20;
const canBody = () => ({
  w: 1024,
  h: 512,
  size: [2.25, 0.94],
  seed: 11,
  coat: ZINC,
  rust: 0.27,
  dirt: 1,
  dust: 0.25,
  runs: 2,
  shape: (u, v) => {
    const ribbed = smoothstep(0.08, 0.13, v) * (1 - smoothstep(0.87, 0.92, v));
    const crest = 0.5 + 0.5 * Math.sin(u * CAN_RIBS * Math.PI * 2 + Math.PI / 2);
    const hoops = Math.max(bell(v - 0.085, 0.014), bell(v - 0.9, 0.014));
    return {
      edge: Math.max(0.5 * ribbed * crest ** 4, 0.9 * bell(v, 0.03), hoops * 0.4),
      wet: Math.max(bell(1 - v, 0.17), 0.55 * bell(v - 0.11, 0.03), 0.75 * bell(v - 0.925, 0.03)),
      cavity: Math.max(0.75 * ribbed * (1 - crest) ** 3, 0.8 * bell(v - 0.105, 0.02), 0.5 * bell(v - 0.02, 0.03), bell(v - 0.915, 0.02)),
      ground: smoothstep(0.5, 1, v),
    };
  },
});
const canTrim = () => ({
  w: 512,
  h: 512,
  size: [0.9, 0.9],
  seed: 23,
  coat: { ...ZINC, color: [150, 153, 152] },
  rust: 0.22,
  dirt: 0.6,
  dust: 0.25,
  runs: 0.3,
  shape: (u, v) => ({ wet: 0.4 * bell(v - 0.5, 0.2), edge: 0.3, cavity: 0.3 }),
});

const DRUM_ROT = [[0.64, 0.93, 0.085], [0.53, 0.83, 0.035], [0.78, 0.95, 0.04], [0.4, 0.96, 0.04]];
const drumSkin = () => ({
  w: 1024,
  h: 512,
  size: [1.82, 0.88],
  seed: 5,
  coat: {
    color: [58, 100, 138],
    rough: 0.45,
    metal: 0,
    draw: (ctx, w, h) => {
      ctx.fillStyle = 'rgb(206, 190, 142)';
      ctx.fillRect(0, h * 0.36, w, h * 0.28);
      ctx.textAlign = 'center';
      ctx.font = `bold ${h * 0.133}px sans-serif`;
      ctx.fillStyle = 'rgb(210, 206, 188)';
      ctx.fillText('SAE 40', w * 0.63, h * 0.26);
      ctx.font = `bold ${h * 0.059}px sans-serif`;
      ctx.fillText('MOTOR OIL  200 L', w * 0.63, h * 0.33);
      ctx.fillStyle = 'rgb(58, 58, 66)';
      ctx.font = `bold ${h * 0.086}px sans-serif`;
      ctx.fillText('PETROLUX', w * 0.63, h * 0.54);
    },
  },
  rust: 0.3,
  dirt: 0.8,
  dust: 0.45,
  runs: 1.8,
  shape: (u, v) => {
    const hoop = Math.max(bell(v - 0.333, 0.016), bell(v - 0.667, 0.016));
    const belly = around(u, 0); // it lies on u = 0
    let rot = 0;
    for (const [ru, rv, r] of DRUM_ROT) rot = Math.max(rot, bell(Math.hypot(around(u, ru), (v - rv) * 0.48), r));
    return {
      edge: Math.max(0.9 * hoop, bell(v, 0.02), bell(1 - v, 0.02)),
      wet: Math.max(0.95 * bell(1 - v, 0.2), 0.5 * bell(belly, 0.12), 0.35 * bell(v - 0.36, 0.015)),
      cavity: Math.max(0.7 * bell(v - 0.362, 0.012), 0.7 * bell(v - 0.696, 0.012), 0.6 * bell(v, 0.03)),
      up: smoothstep(0.3, 0.5, belly),
      ground: 1 - smoothstep(0.05, 0.24, belly),
      rot,
    };
  },
  // It stood for years before it was tipped over, so the old runs go down the can.
});
const drumInside = () => ({ w: 512, h: 512, size: [0.9, 0.9], seed: 31, coat: { color: [74, 50, 38], rough: 0.8, metal: 0 }, rust: 0.8, dirt: 0.8, runs: 0.3 });

const panel = (color, rust) => ({
  size: [0.6, 0.6],
  coat: { color, rough: 0.42, metal: 0 },
  rust,
  dirt: 0.5,
  shape: (u, v) => {
    const side = Math.min(u, 1 - u, v, 1 - v);
    return { edge: bell(side, 0.035), wet: bell(1 - v, 0.2), ground: smoothstep(0.65, 1, v), cavity: 0 };
  },
});

const PAIRS = [
  {
    name: 'trash can',
    make() {
      const can = createTrashCan({ scale: 1.3, lidAngle: 2.97 });
      can.update(0); // tucks the empty can's filling out of sight
      return can.group;
    },
    dress(obj) {
      const [body, , , rim, trim] = obj.children;
      applySurface(body.material, weatherSurface(push(canBody())));
      const surface = weatherSurface(push(canTrim()));
      applySurface(rim.material, surface);
      applySurface(trim.material, surface);
    },
    still: true,
  },
  {
    name: 'oil drum',
    make: () => makeOilDrum().obj,
    dress(obj) {
      const skins = [weatherMaterial(push(drumSkin())), weatherMaterial(push(drumInside()))];
      let n = 0;
      obj.traverse((o) => {
        if (o.isMesh) o.material = skins[n++];
      });
    },
  },
];

const boxy = (geo) => {
  const { position, uv } = geo.attributes;
  const n = geo.attributes.normal;
  for (let i = 0; i < position.count; i++) {
    const side = Math.abs(n.getX(i)) > Math.max(Math.abs(n.getY(i)), Math.abs(n.getZ(i)));
    const flat = Math.abs(n.getY(i)) > 0.7;
    uv.setXY(i, (side ? position.getZ(i) : position.getX(i)) / 0.6 + 0.5, (flat ? position.getZ(i) : position.getY(i)) / 0.6 + 0.5);
  }
  return geo;
};
const SHAPES = [
  ['painted box', () => boxy(roundedBox(0.6, 0.6, 0.6, 0.02, 3)), () => ({ seed: 41, ...panel([150, 44, 32], 0.3) })],
  ['white enamel', () => boxy(roundedBox(0.6, 0.6, 0.6, 0.02, 3)), () => ({ seed: 47, ...panel([216, 212, 200], 0.2) })],
  ['zinc sheet', () => boxy(roundedBox(0.6, 0.6, 0.05, 0.01, 2)), () => ({ seed: 53, ...panel([0, 0, 0], 0.25), coat: ZINC, dirt: 0.6 })],
  ['iron pipe', () => new THREE.CylinderGeometry(0.1, 0.1, 0.6, 40), () => ({ seed: 59, size: [0.63, 0.6], coat: { color: [60, 56, 52], rough: 0.6, metal: 0.4 }, rust: 0.8, dirt: 0.4, shape: (u, v) => ({ wet: bell(1 - v, 0.3), ground: smoothstep(0.7, 1, v) }) })],
];

// --- the stage

function label(text) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2a2418';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 256, 60);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.244).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  mesh.position.set(0, 0.004, 0.85);
  return mesh;
}

const stage = new THREE.Group();
scene.add(stage);
const spots = {};
let ages = [];
function stand(name, obj, x, z) {
  const spot = new THREE.Group();
  spot.position.set(x, 0, z);
  spot.add(obj, label(name));
  shadows(obj);
  stage.add(spot);
  spots[name] = spot;
}

function build() {
  for (const { dispose } of ages) dispose();
  ages = [];
  stage.traverse((o) => {
    for (const m of [o.material ?? []].flat()) for (const key of ['map', 'roughnessMap', 'normalMap']) m[key]?.dispose();
  });
  stage.clear();
  let spent = 0;
  PAIRS.forEach(({ name, make, dress, still }, i) => {
    const z = (i - 0.5) * 2.3;
    [false, true].forEach((dressed, k) => {
      const obj = make();
      const start = performance.now();
      if (dressed) dress(obj);
      if (dressed) spent += performance.now() - start;
      if (!still) ages.push(ageable(obj, 'junk'));
      stand(`${name}, ${dressed ? 'new' : 'now'}`, obj, -2.9 + k * 1.7, z);
    });
  });
  SHAPES.forEach(([name, geo, recipe], i) => {
    const start = performance.now();
    const material = weatherMaterial(push({ dirt: 0.5, ...recipe() }));
    spent += performance.now() - start;
    const mesh = new THREE.Mesh(geo(), material);
    mesh.position.y = 0.3;
    mesh.rotation.y = 0.5;
    const holder = new THREE.Group().add(mesh);
    stand(name, holder, 0.9 + (i % 2) * 1.5, (i < 2 ? -0.5 : 0.5) * 2.3);
  });
  setAge();
  $('info').textContent = `new surfaces: ${Math.round(spent)} ms`;
  return Math.round(spent);
}

const setAge = () => ages.forEach(({ age }) => (age.value = num('age')));
function setSun() {
  const a = THREE.MathUtils.degToRad(num('sun'));
  sun.position.set(Math.sin(a) * 14, 4 + 8 * Math.cos(a), 7);
}

function lookAt(name, distance = 2.4, turn = 0.25, rise = 0.55) {
  const spot = spots[name];
  if (!spot) {
    controls.target.set(-0.8, 0.3, 0);
    camera.position.set(-0.8, 5, 8.6);
  } else {
    controls.target.copy(spot.position).setY(0.42);
    camera.position.copy(controls.target).add(new THREE.Vector3(Math.sin(turn) * distance, rise * distance * 0.6, Math.cos(turn) * distance));
  }
  draw();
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

let timer;
const later = () => {
  clearTimeout(timer);
  timer = setTimeout(build, 250);
};
for (const id of ['rust', 'dirt', 'relief']) $(id).addEventListener('input', later);
$('sun').addEventListener('input', setSun);
$('age').addEventListener('input', setAge);
$('again').addEventListener('click', () => {
  seed = (Math.random() * 1000) | 0;
  build();
});
addEventListener('resize', resize);
resize();
setSun();
build();
for (const name of ['everything', ...Object.keys(spots)]) $('look').add(new Option(name));
$('look').addEventListener('change', (ev) => lookAt(ev.target.value));
lookAt();
renderer.setAnimationLoop(draw);

window.bench = { lookAt, build, draw, spots, camera, controls, renderer, scene, sun };
