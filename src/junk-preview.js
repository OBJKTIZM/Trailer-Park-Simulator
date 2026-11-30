import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ageable } from './aging.js';
import { SAND_LIGHT } from './world.js';
import { makeMattress, makeTelevision, makeTrolley, makeTyre } from './props/junk.js';

// A bench for looking at dumped junk on its own, at /junk-preview.html. Every
// asset file in props/junk/ is loaded (finished or not) and stood on the sand in
// rows, under the same sun as the yard, next to the four that are already in the
// scene. A file that fails to load is listed on screen instead of breaking the page.

const SPACING = 2.6; // metres between neighbours
const PER_ROW = 5;

const canvas = document.querySelector('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#c9d6df');
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
const controls = new OrbitControls(camera, canvas);

scene.add(new THREE.HemisphereLight(0xffffff, 0xb89868, 1));
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.position.set(-6, 11, 7);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 40 });
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: SAND_LIGHT, roughness: 1 }));
ground.receiveShadow = true;
scene.add(ground);

// Words lying on the sand in front of each piece.
function label(text, color = '#2a2418') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.font = 'bold 38px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 256, 60);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.375).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  mesh.position.y = 0.004;
  return mesh;
}

// For scale: someone 1.75 m tall, and a post the height of the yard fence (0.92 m).
function yardsticks() {
  const g = new THREE.Group();
  const grey = new THREE.MeshStandardMaterial({ color: '#8c8f93', roughness: 0.8 });
  const person = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.35, 4, 12).translate(0, 0.875, 0), grey);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.92, 10).translate(0.6, 0.46, 0), grey);
  person.castShadow = post.castShadow = true;
  g.add(person, post, label('1.75 m · fence 0.92 m'));
  g.children[2].position.z = 0.9;
  return g;
}

const stage = new THREE.Group();
scene.add(stage);
const ages = [];
let entries = [];

function build() {
  for (const { dispose } of ages) dispose();
  ages.length = 0;
  stage.clear();
  const slots = [{ stick: true }, ...entries];
  const rows = Math.ceil(slots.length / PER_ROW);
  slots.forEach((entry, i) => {
    const spot = new THREE.Group();
    spot.position.set(((i % PER_ROW) - (PER_ROW - 1) / 2) * SPACING, 0, (Math.floor(i / PER_ROW) - (rows - 1) / 2) * SPACING * 1.15);
    stage.add(spot);
    if (entry.stick) return spot.add(yardsticks());
    try {
      const made = entry.make();
      spot.add(made.obj);
      ages.push(ageable(made.obj, 'junk', made.ageWarp));
      // A ring showing the ground it says it covers.
      const ring = new THREE.Mesh(new THREE.RingGeometry(made.footprint - 0.01, made.footprint + 0.01, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7a5a2a', transparent: true, opacity: 0.5 }));
      ring.position.y = 0.003;
      spot.add(ring);
    } catch (error) {
      problem(`${entry.name}: ${error.message}`);
    }
    const tag = label(entry.name + (entry.note ? ` (${entry.note})` : ''), entry.note ? '#8a2a12' : undefined);
    tag.position.z = 1.15;
    spot.add(tag);
  });
  setAge(Number(document.querySelector('#age').value));
  document.querySelector('#count').textContent = `${entries.length} pieces`;
}

function setAge(value) {
  for (const { age } of ages) age.value = value;
}

function problem(text) {
  document.querySelector('#problems').textContent += `${text}\n`;
  console.error(text);
}

function draw() {
  controls.update();
  renderer.render(scene, camera);
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

// Look at one piece by name, from the front and a little above, or at everything.
function lookAt(name) {
  const index = entries.findIndex((entry) => entry.name === name);
  const spot = index < 0 ? null : stage.children[index + 1];
  if (!spot) {
    controls.target.set(0, 0.4, 0);
    camera.position.set(0, 7, 13);
  } else {
    controls.target.copy(spot.position).setY(0.45);
    camera.position.copy(spot.position).add(new THREE.Vector3(1.2, 1.5, 3.4));
  }
  draw();
}

async function load() {
  entries = [
    { name: 'television', make: makeTelevision },
    { name: 'tyre', make: makeTyre },
    { name: 'trolley', make: makeTrolley },
    { name: 'mattress', make: makeMattress },
  ];
  const files = import.meta.glob(['./props/junk/*.js', '!./props/junk/kit.js', '!./props/junk/index.js']);
  for (const [path, open] of Object.entries(files).sort()) {
    const file = path.split('/').pop();
    try {
      const module = await open();
      if (typeof module.default !== 'function') throw new Error('no default export (the factory)');
      if (!module.meta?.name) throw new Error('no `meta.name`');
      entries.push({ name: module.meta.name, make: module.default, meta: module.meta, note: module.meta.ready ? '' : 'not ready' });
    } catch (error) {
      problem(`${file}: ${error.message}`);
    }
  }
  build();
  lookAt();
}

document.querySelector('#age').addEventListener('input', (ev) => setAge(Number(ev.target.value)));
document.querySelector('#again').addEventListener('click', build);
window.addEventListener('resize', resize);
resize();
renderer.setAnimationLoop(draw);
await load();

// For checking from the console: preview.lookAt('sofa'), preview.setAge(1), preview.draw().
window.preview = { entries, lookAt, setAge, build, draw, renderer, camera, controls, scene };
