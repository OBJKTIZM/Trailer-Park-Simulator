import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { grimeTexture } from './textures.js';
import { KINDS, weatherLayer } from './weather-layer.js';

// Checking small trash, from the library page's console. The rules being checked
// are in src/props/trash/README.md; how to use this is in
// src/props/trash/CHECKING.md.
//
//   trash.check('aerosol can')   the hard rules, as JSON: pass, and what failed
//   trash.shoot('aerosol can')   a contact sheet saved as a PNG beside the check
//   trash.checkAll()             every piece of trash, to calibrate the rules
//
// A piece can be named as the library names it or by its file ('aerosol-can').

const SEEDS = 20; // copies built for the rules
const VARIETY_SEEDS = 12; // as the library's variant row
const LIES = ['flat', 'side', 'any'];
const LIMIT = {
  meshes: 3,
  draws: 4, // a mesh is one draw per material it uses
  triangles: 1500,
  texturePx: 512, // canvasTexture(256, 256) at its default detail of 2
  sizeSlack: 0.15, // each way, on each measure
  floatSlack: 0.005, // metres off the ground, or 15% of groundY if that is more
  sinkSlack: 0.01, // metres into it, or 60% of groundY: the yard sinks trash anyway
  perCopyTriangles: 400, // geometry built afresh for every copy
  perCopyTextures: 1,
};
// What a material can be made of, named in its userData.weather.
const KIND_NAMES = Object.keys(KINDS);
const WEAR_HELPERS = ['grimy', 'stains', 'weathered', 'weatheredMaterial', 'grimeTexture'];
const ARRIVES = 0.4; // the age a piece turns up at, about

// The pieces' own source, to see which helpers they use.
const SOURCES = import.meta.glob(['./props/trash/*.js', '!./props/trash/index.js'], { query: '?raw', import: 'default', eager: true });
const SAND = '#d9bf93'; // SAND_LIGHT in world.js
const SIDE = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);

export function mountTrashBench({ assets, failures, make, build, signature, makeStage, clayCopy }) {
  // The rubbish bag is listed under trash in the library but is a bigger thing
  // with its own rules (props/bags.js).
  const trashAssets = () => assets.filter((a) => a.section === 'trash' && a.name !== 'rubbish bag');

  function find(query) {
    const q = String(query).toLowerCase().replace(/\.js$/, '');
    const list = trashAssets();
    return (
      list.find((a) => a.name === q) ??
      list.find((a) => a.file && a.file.toLowerCase().replace(/\.js$/, '') === q) ??
      list.find((a) => a.meta?.name === q)
    );
  }

  const slugOf = (asset, query) => (asset?.file ?? String(query)).replace(/\.js$/, '').replace(/[^\w.-]+/g, '-');

  // ------------------------------------------------------------ the rules

  function check(query, { size } = {}) {
    const asset = find(query);
    if (!asset) {
      const file = `${String(query).replace(/\.js$/, '')}.js`;
      const why = failures.get(file) ?? failures.get(String(query)) ?? 'no piece of trash by that name or file';
      return report(String(query), null, { loads: fail(why) }, {});
    }
    const gates = {};
    const measured = {};

    // Loads: twenty copies, none of which throw.
    const copies = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      try {
        copies.push({ seed, made: make(asset, seed) });
      } catch (error) {
        gates.loads = fail(`seed ${seed} threw: ${error.message}`);
        return report(asset.name, asset, gates, measured);
      }
    }
    gates.loads = ok(`${SEEDS} copies built`);

    // Contract: what comes back, and that the scene is free to turn it.
    const contract = [];
    for (const { seed, made } of copies) {
      if (!made?.obj?.isObject3D) contract.push(`seed ${seed}: obj is not a three.js object`);
      else {
        const o = made.obj;
        if (o.position.lengthSq() > 1e-10) contract.push(`seed ${seed}: the returned obj is moved; move a child instead`);
        if (Math.abs(o.quaternion.w) < 1 - 1e-6) contract.push(`seed ${seed}: the returned obj is turned; the scene overwrites that, turn a child instead`);
        if (Math.abs(o.scale.x - 1) + Math.abs(o.scale.y - 1) + Math.abs(o.scale.z - 1) > 1e-6) contract.push(`seed ${seed}: the returned obj is scaled; the scene overwrites that, scale a child instead`);
      }
      if (!(Number.isFinite(made?.groundY) && made.groundY > 0)) contract.push(`seed ${seed}: groundY ${made?.groundY} is not a positive number`);
      if (!LIES.includes(made?.lie)) contract.push(`seed ${seed}: lie '${made?.lie}' is not one of ${LIES.join(', ')}`);
    }
    if (asset.meta) {
      const m = asset.meta;
      if (!(Array.isArray(m.size) && m.size.length === 3 && m.size.every((v) => v > 0))) contract.push('meta.size is not three positive numbers');
      if (!LIES.includes(m.lie)) contract.push(`meta.lie '${m.lie}' is not one of ${LIES.join(', ')}`);
      if (typeof m.ready !== 'boolean') contract.push('meta.ready is not true or false');
    }
    gates.contract = verdict(contract, 'returns { obj, groundY, lie } and leaves obj unturned');
    if (contract.some((p) => p.includes('not a three.js object'))) return report(asset.name, asset, gates, measured);

    // Geometry: every mesh has a shape, normals, and no NaN.
    const geometry = [];
    const others = new Set();
    for (const { seed, made } of copies) {
      made.obj.traverse((o) => {
        if (o.isLine || o.isPoints || o.isSprite || o.isLight) others.add(o.type);
        if (!o.isMesh) return;
        const g = o.geometry;
        const pos = g.attributes.position;
        if (!pos || pos.count === 0) geometry.push(`seed ${seed}: a mesh has no vertices`);
        else if (!pos.array.every(Number.isFinite)) geometry.push(`seed ${seed}: a mesh has NaN or infinite positions`);
        if (!g.attributes.normal) geometry.push(`seed ${seed}: a mesh has no normals (computeVertexNormals)`);
      });
    }
    if (others.size) geometry.push(`not meshes: ${[...others].join(', ')}`);
    gates.geometry = verdict(dedupe(geometry), 'meshes only, all with vertices and normals');

    // Ground and origin: resting as the scene rests it, does it touch y = 0?
    const ground = [];
    let worstGround = 0;
    let worstOrigin = 0;
    for (const { seed, made } of copies) {
      const built = boxOf(made.obj);
      const builtSize = built.getSize(new THREE.Vector3());
      const centre = built.getCenter(new THREE.Vector3());
      // Origin at the middle: within half the piece's size across and a quarter
      // of it up (curved things like a rind are allowed their hollow).
      for (const axis of ['x', 'y', 'z']) {
        const off = Math.abs(centre[axis]) - builtSize[axis] * (axis === 'y' ? 0.25 : 0.5) - 0.003;
        if (off > 0) ground.push(`seed ${seed}: the origin is ${mm(Math.abs(centre[axis]))} off the middle along ${axis}`);
        worstOrigin = Math.max(worstOrigin, Math.abs(centre[axis]));
      }
      const floatSlack = Math.max(LIMIT.floatSlack, made.groundY * 0.15);
      const sinkSlack = Math.max(LIMIT.sinkSlack, made.groundY * 0.6);
      if (made.lie === 'any') {
        const reach = [-built.min.x, built.max.x, -built.min.y, built.max.y, -built.min.z, built.max.z];
        const [low, high] = [Math.min(...reach), Math.max(...reach)];
        if (made.groundY < low - sinkSlack || made.groundY > high + floatSlack) ground.push(`seed ${seed}: groundY ${mm(made.groundY)} is outside the piece's reach from its origin (${mm(low)} to ${mm(high)})`);
      } else {
        const lowest = restingBox(made).min.y;
        worstGround = Math.max(worstGround, Math.abs(lowest));
        if (lowest > floatSlack || -lowest > sinkSlack) ground.push(`seed ${seed}: lying ${made.lie}, its lowest point is ${mm(lowest)} from the ground (${lowest > 0 ? 'floating' : 'sunk'}); groundY should be about ${mm(made.groundY - lowest)}`);
      }
    }
    measured.groundOff = mm(worstGround);
    measured.originOff = mm(worstOrigin);
    gates.ground = verdict(dedupe(ground, 4), 'rests on the ground with its origin at its middle');

    // Size: as it rests, against meta.size (or the size given).
    const sizes = copies.map(({ made }) => restingBox(made).getSize(new THREE.Vector3()));
    const avg = sizes.reduce((s, v) => s.add(v), new THREE.Vector3()).divideScalar(sizes.length);
    measured.size = [avg.x, avg.y, avg.z].map(round3);
    const expected = size ?? asset.meta?.size;
    if (!expected) gates.size = { pass: null, detail: `no size to compare with; measured ${measured.size.join(' × ')} m` };
    else {
      // Lying down, across and front to back swap as it turns, so they are
      // compared as a pair; landing any way up, all three are.
      const lie = copies[0].made.lie;
      const pair = (v) => (lie === 'any' ? [...v].sort((a, b) => a - b) : [v[1], ...[v[0], v[2]].sort((a, b) => a - b)]);
      const got = pair(measured.size);
      const want = pair(expected);
      const ratios = got.map((g, i) => g / want[i]);
      measured.sizeRatio = ratios.map((r) => round3(r));
      const off = ratios.map((r, i) => (Math.abs(r - 1) > LIMIT.sizeSlack ? `${lie === 'any' ? ['smallest', 'middle', 'largest'][i] : ['height', 'smaller width', 'larger width'][i]} is ${Math.round(r * 100)}% of the ${round3(want[i])} m asked for` : null)).filter(Boolean);
      gates.size = verdict(off, `within ${LIMIT.sizeSlack * 100}% of ${expected.join(' × ')} m`);
    }

    // Materials: what the ageing shader can patch.
    const materials = [];
    for (const { made } of copies) {
      made.obj.traverse((o) => {
        if (!o.isMesh) return;
        for (const m of [o.material].flat()) {
          if (m.type !== 'MeshStandardMaterial') materials.push(`${m.type}: use MeshStandardMaterial`);
          if (m.transparent || m.opacity < 1) materials.push('a transparent material');
          if (m.alphaTest > 0 || m.alphaMap) materials.push('an alpha-tested material');
          if (m.emissive && m.emissive.getHex() !== 0 && m.emissiveIntensity > 0) materials.push('an emissive material');
          if (Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')) materials.push('a material with its own onBeforeCompile');
        }
      });
    }
    gates.materials = verdict(dedupe(materials), 'MeshStandardMaterial, opaque, not emissive');

    // Clean print: every material says what it is made of, and nothing paints wear
    // with the shared helpers. Wear drawn by hand is for whoever looks at the sheet.
    if (!asset.file) gates.clean = { pass: null, detail: 'an older piece, whose painted wear is switched off rather than taken out' };
    else {
      const clean = [];
      for (const { made } of copies) {
        made.obj.traverse((o) => {
          if (!o.isMesh) return;
          for (const m of [o.material].flat()) {
            const kind = m.userData.weather;
            if (!kind) clean.push('a material does not say what it is made of (userData.weather)');
            else if (!KIND_NAMES.includes(kind)) clean.push(`'${kind}' is not a kind: ${KIND_NAMES.join(', ')}`);
          }
          if (o.geometry.attributes.color) clean.push('vertex colours: only for what it is made of, never for dirt or shading');
        });
      }
      const coloured = clean.filter((c) => c.startsWith('vertex colours'));
      const code = (SOURCES[`./props/trash/${asset.file}`] ?? '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      const used = WEAR_HELPERS.filter((h) => new RegExp(`\\b${h}\\s*\\(`).test(code));
      const problems = clean.filter((c) => !c.startsWith('vertex colours'));
      if (used.length) problems.push(`uses ${used.join(', ')}, which paint wear`);
      if (!code) problems.push('its source could not be read');
      gates.clean = verdict(dedupe(problems), coloured.length ? 'names its kinds and uses no wear helpers; has vertex colours, so look whether they shade or dirty it' : 'names its kinds and uses no wear helpers');
    }

    // Cost: meshes, draws, triangles, texture size, worst copy.
    let meshes = 0;
    let draws = 0;
    let triangles = 0;
    let texturePx = 0;
    for (const { made } of copies) {
      const c = costOf(made.obj);
      meshes = Math.max(meshes, c.meshes);
      draws = Math.max(draws, c.draws);
      triangles = Math.max(triangles, c.triangles);
      texturePx = Math.max(texturePx, c.texturePx);
    }
    Object.assign(measured, { meshes, draws, triangles, texturePx });
    const cost = [];
    if (meshes > LIMIT.meshes) cost.push(`${meshes} meshes; at most ${LIMIT.meshes}`);
    if (draws > LIMIT.draws) cost.push(`${draws} draws (one per material on each mesh); at most ${LIMIT.draws}. Faces that share a material can be merged with regroup in util.js`);
    if (triangles > LIMIT.triangles) cost.push(`${triangles} triangles; about ${LIMIT.triangles} at most`);
    if (texturePx > LIMIT.texturePx) cost.push(`a ${texturePx} px texture; canvasTexture 256 at most`);
    gates.cost = verdict(cost, `at most ${LIMIT.meshes} meshes, ${LIMIT.draws} draws, ${LIMIT.triangles} triangles, ${LIMIT.texturePx} px textures`);

    // Sharing: build the same copy twice. Whatever differs was made afresh for it.
    const a = parts(make(asset, 7));
    const b = parts(make(asset, 7));
    const freshGeo = [...a.geometries.keys()].filter((id) => !b.geometries.has(id));
    const freshTex = [...a.textures].filter((id) => !b.textures.has(id));
    const freshMat = [...a.materials].filter((id) => !b.materials.has(id));
    const freshTriangles = freshGeo.reduce((n, id) => n + a.geometries.get(id), 0);
    measured.perCopy = { geometries: freshGeo.length, triangles: freshTriangles, materials: freshMat.length, textures: freshTex.length };
    const sharing = [];
    if (freshTriangles > LIMIT.perCopyTriangles) sharing.push(`${freshTriangles} triangles of geometry built for every copy; build it once at the top and pick from it`);
    if (freshTex.length > LIMIT.perCopyTextures) sharing.push(`${freshTex.length} textures drawn for every copy; draw them once at the top`);
    gates.sharing = verdict(sharing, 'geometry and textures built once and shared');

    // Variety: do copies differ?
    const forms = new Set();
    for (let seed = 1; seed <= VARIETY_SEEDS; seed++) forms.add(signature(build(asset, seed).obj));
    measured.forms = forms.size;
    gates.variety = forms.size >= 2 ? ok(`${forms.size} different copies in ${VARIETY_SEEDS}`) : fail(`every copy is the same in ${VARIETY_SEEDS} seeds`);

    gates.fences = { pass: null, detail: 'not checked here: the grader compares the files changed with git' };
    return report(asset.name, asset, gates, measured);
  }

  function checkAll() {
    const rows = trashAssets().map((a) => {
      const r = check(a.name);
      return { name: a.name, pass: r.pass, failed: r.failed.join(', '), tris: r.measured.triangles, meshes: r.measured.meshes, perCopyTris: r.measured.perCopy?.triangles };
    });
    console.table(rows);
    return rows;
  }

  // ------------------------------------------------------------ the sheet

  let shooter;
  async function shoot(query, { run = 'latest', with: extra = [], size } = {}) {
    const asset = find(query);
    const result = check(query, { size });
    if (!asset) return { saved: null, ...result };
    shooter ??= makeShooter(makeStage, clayCopy);
    const neighbours = ['drinks can', 'paper ball', ...[extra].flat()].map((n) => find(n)).filter((n) => n && n !== asset);
    const sheet = shooter.sheet({ asset, neighbours, result, make });
    const slug = slugOf(asset, query);
    const saved = await Promise.all([
      save(run, `${slug}.png`, sheet.toDataURL('image/png')),
      save(run, `${slug}.check.json`, JSON.stringify(result, null, 2)),
    ]);
    return { saved, pass: result.pass, failed: result.failed };
  }

  return { check, checkAll, shoot, limits: LIMIT };
}

async function save(run, file, body) {
  const res = await fetch('/__shot', { method: 'POST', headers: { 'x-run': run, 'x-file': file }, body });
  const text = await res.text();
  if (!res.ok) throw new Error(`saving ${file}: ${text}`);
  return text; // the path it was written to, from the project folder
}

// ------------------------------------------------------------ helpers

const ok = (detail) => ({ pass: true, detail });
const fail = (detail) => ({ pass: false, detail });
const verdict = (problems, good) => (problems.length ? fail(problems.join('; ')) : ok(good));
const mm = (m) => `${Math.round(m * 1000)} mm`;
const round3 = (v) => Math.round(v * 1000) / 1000;

function dedupe(list, max = 6) {
  const unique = [...new Set(list)];
  return unique.length > max ? [...unique.slice(0, max), `and ${unique.length - max} more`] : unique;
}

function report(name, asset, gates, measured) {
  const failed = Object.entries(gates).filter(([, g]) => g.pass === false).map(([k]) => k);
  return { name, file: asset?.file ?? null, pass: failed.length === 0 && gates.loads?.pass === true, failed, gates, measured };
}

function boxOf(obj) {
  obj.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(obj, true);
}

// The piece lying as the scene lays it, its origin raised to groundY.
function pose(made) {
  const holder = new THREE.Group();
  const inner = new THREE.Group().add(made.obj);
  if (made.lie === 'side') inner.quaternion.copy(SIDE);
  inner.position.y = made.groundY;
  holder.add(inner);
  return holder;
}

function restingBox(made) {
  const parent = made.obj.parent;
  const box = boxOf(pose(made));
  parent?.remove(made.obj);
  return box;
}

function costOf(obj) {
  let meshes = 0;
  let draws = 0;
  let triangles = 0;
  let texturePx = 0;
  obj.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    draws += Array.isArray(o.material) ? Math.max(1, o.geometry.groups.length) : 1;
    const g = o.geometry;
    triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
    for (const m of [o.material].flat()) {
      for (const t of texturesOf(m)) texturePx = Math.max(texturePx, t.image?.width ?? 0, t.image?.height ?? 0);
    }
  });
  return { meshes, draws, triangles: Math.round(triangles), texturePx };
}

function texturesOf(m) {
  return Object.values(m).filter((v) => v?.isTexture);
}

function parts(made) {
  const geometries = new Map();
  const materials = new Set();
  const textures = new Set();
  made.obj.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    geometries.set(g.uuid, Math.round((g.index ? g.index.count : g.attributes.position.count) / 3));
    for (const m of [o.material].flat()) {
      materials.add(m.uuid);
      for (const t of texturesOf(m)) textures.add(t.uuid);
    }
  });
  return { geometries, materials, textures };
}

// ------------------------------------------------------------ the sheet

const PANEL = 360;
const HEAD = 76;
const COLS = 4;
const ROWS = 4;
const VIEWS = {
  threeQuarter: new THREE.Vector3(0.75, 0.5, 1.25).normalize(),
  top: new THREE.Vector3(0.05, 1, 0.18).normalize(),
  back: new THREE.Vector3(-0.75, 0.45, -1.25).normalize(),
  lineup: new THREE.Vector3(0.2, 0.75, 1.3).normalize(),
};

function makeShooter(makeStage, clayCopy) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);
  const studio = makeStage(renderer);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
  const yard = makeYard(renderer);

  function sphereOf(obj) {
    const box = boxOf(obj);
    box.min.y = Math.max(box.min.y, 0);
    return box.getBoundingSphere(new THREE.Sphere());
  }

  // Draw the studio with `obj` in it into a panel of the sheet.
  // A row is fitted by its width and height, not its bounding sphere, so a long
  // row of small things fills a wide panel instead of shrinking to its middle.
  function studioPanel(ctx, x, y, w, h, obj, dir, { air = 1.15, byWidth = false, worn = [] } = {}) {
    const sphere = sphereOf(obj);
    studio.show(obj, sphere);
    for (const w of worn) w.settle();
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = 30;
    const v = THREE.MathUtils.degToRad(camera.fov) / 2;
    const hor = Math.atan(Math.tan(v) * camera.aspect);
    let distance = (sphere.radius * air) / Math.sin(Math.min(v, hor));
    if (byWidth) {
      const size = boxOf(obj).getSize(new THREE.Vector3());
      distance = Math.max(size.x / 2 / Math.tan(hor), Math.max(size.y, size.z) / 2 / Math.tan(v)) * air + size.z / 2;
    }
    camera.position.copy(sphere.center).addScaledVector(dir, distance);
    camera.lookAt(sphere.center);
    camera.near = distance * 0.01;
    camera.far = distance * 30;
    camera.updateProjectionMatrix();
    renderer.render(studio.scene, camera);
    ctx.drawImage(renderer.domElement, x, y, w, h);
    studio.holder.clear();
  }

  // Several pieces side by side, each labelled under it.
  function row(list) {
    const group = new THREE.Group();
    const boxes = list.map(({ obj }) => boxOf(obj));
    const gap = Math.max(...boxes.map((b) => b.getSize(new THREE.Vector3()).x)) * 0.35;
    let at = 0;
    const slots = list.map(({ obj, label }, i) => {
      const b = boxes[i];
      const slot = new THREE.Group().add(obj);
      slot.position.set(at - b.min.x, 0, -b.getCenter(new THREE.Vector3()).z);
      at += b.getSize(new THREE.Vector3()).x + gap;
      group.add(slot);
      return { slot, label, box: b };
    });
    const shift = (at - gap) / 2;
    group.children.forEach((c) => (c.position.x -= shift));
    return { group, slots };
  }

  function labelSlots(ctx, x, y, w, h, slots) {
    ctx.save();
    ctx.font = '12px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(43, 39, 32, 0.8)';
    for (const { slot, label, box } of slots) {
      // The middle of the front edge of each piece, on the ground.
      const p = new THREE.Vector3(slot.position.x + (box.min.x + box.max.x) / 2, 0, slot.position.z + box.max.z).project(camera);
      ctx.fillText(label, x + ((p.x + 1) / 2) * w, Math.min(y + h - 8, y + ((1 - p.y) / 2) * h + 16));
    }
    ctx.restore();
  }

  // Weather a posed piece to an age. `settle` is called once it is where it will
  // be drawn. A kind that is not one (the check says so) goes as plastic.
  function weather(made, age) {
    const kindOf = (m) => (KIND_NAMES.includes(m.userData.weather) ? m.userData.weather : 'plastic');
    const on = weatherLayer(made.obj, { seed: 7.3, kindOf });
    on.age.value = age;
    return {
      settle() {
        made.obj.updateWorldMatrix(true, true);
        on.rest(0, true);
        on.update();
      },
      dispose: () => on.dispose(),
    };
  }

  function sheet({ asset, neighbours, result, make }) {
    const canvas = document.createElement('canvas');
    canvas.width = PANEL * COLS;
    canvas.height = HEAD + PANEL * ROWS;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#e9e4da';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const posed = (entry, seed = 1) => {
      const made = make(entry, seed);
      return { made, obj: pose(made) };
    };
    const at = (col, rowIndex) => [col * PANEL, HEAD + rowIndex * PANEL];
    const panelBg = (col, r, span = 1, color = '#f3efe7') => {
      const [x, y] = at(col, r);
      ctx.fillStyle = color;
      ctx.fillRect(x + 4, y + 4, PANEL * span - 8, PANEL - 8);
    };
    const caption = (col, r, text) => {
      const [x, y] = at(col, r);
      ctx.save();
      ctx.font = '500 12px ui-sans-serif, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(43, 39, 32, 0.6)';
      ctx.fillText(text, x + 14, y + 22);
      ctx.restore();
    };
    const single = (col, r, obj, dir, text, opts) => {
      panelBg(col, r);
      const [x, y] = at(col, r);
      studioPanel(ctx, x + 4, y + 4, PANEL - 8, PANEL - 8, obj, dir, opts);
      caption(col, r, text);
    };

    const kinds = new Set();
    posed(asset).obj.traverse((o) => o.isMesh && [o.material].flat().forEach((m) => m.userData.weather && kinds.add(m.userData.weather)));
    const worn = (col, r, age, dir, text) => {
      const { made, obj } = posed(asset);
      const w = weather(made, age);
      single(col, r, obj, dir, `${text} (age ${age})`, { worn: [w] });
      w.dispose();
    };

    // Row 1: the shape and the print, seed 1.
    single(0, 0, posed(asset).obj, VIEWS.threeQuarter, 'clean, three-quarter');
    single(1, 0, posed(asset).obj, VIEWS.top, 'clean, from above');
    single(2, 0, clayCopy(posed(asset).obj), VIEWS.threeQuarter, 'clay');
    single(3, 0, clayCopy(posed(asset).obj), VIEWS.back, 'clay, from behind');

    // Row 2: as it arrives, and as it ends up; in the yard from 3 m.
    worn(0, 1, ARRIVES, VIEWS.threeQuarter, 'as it arrives');
    worn(1, 1, ARRIVES, VIEWS.top, 'from above');
    worn(2, 1, 1, VIEWS.threeQuarter, 'fully aged');
    {
      panelBg(3, 1);
      const [x, y] = at(3, 1);
      const dress = (made) => weather(made, ARRIVES);
      yard.draw(ctx, x + 4, y + 4, PANEL - 8, PANEL - 8, posed(asset).made, neighbours.map((n) => posed(n).made), dress);
      caption(3, 1, 'in the yard, 3 m away');
    }

    // Row 3: how copies differ.
    {
      panelBg(0, 2, 3);
      const seeds = row([1, 2, 3, 4, 5, 6].map((seed) => ({ obj: posed(asset, seed).obj, label: `seed ${seed}` })));
      const [x, y] = at(0, 2);
      studioPanel(ctx, x + 4, y + 4, PANEL * 3 - 8, PANEL - 8, seeds.group, VIEWS.lineup, { air: 1.1, byWidth: true });
      caption(0, 2, 'six copies');
    }
    single(3, 2, posed(asset, 2).obj, VIEWS.back, 'seed 2, from behind');

    // Row 4: scale against the yardsticks, weathered as it arrives.
    {
      panelBg(0, 3, 4);
      const list = [{ ...posed(asset), label: 'this piece' }, // not its name: sheets get scored blind
        ...neighbours.map((n) => ({ ...posed(n), label: n.name }))];
      const worn = list.map(({ made }) => weather(made, ARRIVES));
      const lineup = row(list);
      const [x, y] = at(0, 3);
      studioPanel(ctx, x + 4, y + 4, PANEL * 4 - 8, PANEL - 8, lineup.group, VIEWS.lineup, { air: 1.15, byWidth: true, worn });
      labelSlots(ctx, x + 4, y + 4, PANEL * 4 - 8, PANEL - 8, lineup.slots);
      caption(0, 3, 'against the yardsticks (age 0.4)');
      for (const w of worn) w.dispose();
    }

    // Heading: what it is and what the rules said.
    ctx.fillStyle = '#2b2720';
    ctx.font = '500 20px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(asset.name, 18, 32);
    ctx.font = '13px ui-sans-serif, system-ui, sans-serif';
    const m = result.measured;
    const facts = [asset.file ?? 'existing', m.size ? `${m.size.join(' × ')} m` : null, `${m.triangles} tris`, `${m.meshes} meshes`, `${m.forms} forms in 12`, kinds.size ? [...kinds].join(', ') : null].filter(Boolean);
    ctx.fillStyle = 'rgba(43, 39, 32, 0.6)';
    ctx.fillText(facts.join('  ·  '), 18, 56);
    ctx.textAlign = 'right';
    ctx.font = '500 14px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = result.pass ? '#2e6b3a' : '#8a2a12';
    ctx.fillText(result.pass ? 'all rules pass' : `fails: ${result.failed.join(', ')}`, canvas.width - 18, 32);
    return canvas;
  }

  return { sheet };
}

// Sand under the yard's sun, looked at by someone standing 3 m off.
function makeYard(renderer) {
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.background = new THREE.Color('#bcd3e0');
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb89868, 1));
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 0.5, far: 40 });
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.004;
  sun.position.set(-0.6, 0.62, 0.5).normalize().multiplyScalar(15);
  scene.add(sun, sun.target);
  const grime = grimeTexture(0.4);
  grime.repeat.set(40, 40);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: SAND, map: grime, roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);
  const holder = new THREE.Group();
  scene.add(holder);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 200);

  // As the scene drops trash: turned about the vertical, laid down if it lies on
  // its side, a little into the sand.
  function put(made, x, z, turn) {
    const obj = pose(made);
    obj.rotation.y = turn;
    obj.position.set(x, -made.groundY * 0.2, z);
    obj.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
    holder.add(obj);
  }

  return {
    draw(ctx, x, y, w, h, made, neighbours, dress) {
      holder.clear();
      put(made, 0, 0, 0.5);
      neighbours.forEach((n, i) => put(n, 0.35 + i * 0.3, -0.25 - i * 0.2, 1.7 * i + 0.9));
      const worn = [made, ...neighbours].map(dress);
      for (const w of worn) w.settle();
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.position.set(0.4, 1.6, 3);
      camera.lookAt(0.2, 0, -0.1);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      ctx.drawImage(renderer.domElement, x, y, w, h);
      holder.clear();
      for (const w of worn) w.dispose();
    },
  };
}
