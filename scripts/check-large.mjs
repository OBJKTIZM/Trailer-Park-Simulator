// Checks one large piece (a structure or utility in src/props/structures/, or junk in
// src/props/junk/) with no window, and saves a contact sheet, ready or not. It borrows
// the small-trash sheet from the library page (src/trash-bench.js): clean, clay, aged
// under the shared weathering layer, in the yard, six copies. The small-trash rules
// that don't fit a big piece (its cost limits, the origin at its middle) are left out
// here, and its own are checked instead.
// The dev server has to be running (npm run dev).
//
//   node scripts/check-large.mjs structures/dumpster --run batch-4
//
// Prints the check as JSON and where the sheet went (shots/<run>/<file>.png).
// Exits 1 if a check failed.
import { readFileSync } from 'node:fs';
import { openChrome, wait } from './chrome.mjs';

const LIMIT = { meshes: 8, draws: 10, triangles: 8000, texturePx: 1024 };

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args.splice(i, 2)[1];
};
const run = flag('--run') ?? 'latest';
const query = args.find((a) => !a.startsWith('--'));
if (!query || !query.includes('/')) {
  console.error('say which piece, with its folder: node scripts/check-large.mjs structures/<file>');
  process.exit(2);
}
const path = `/src/props/${query.replace(/\.js$/, '')}.js`;

// Runs in the library page: load the file afresh, add it to the library's list as if
// it were trash so the trash bench can draw it, then check and shoot it.
const inPage = `(async () => {
  const module = await import(${JSON.stringify(path)} + '?t=' + Date.now());
  if (typeof module.default !== 'function') throw new Error('no default export (the factory)');
  if (!module.meta?.name) throw new Error('no meta.name');
  const name = module.meta.name + ' (large)';
  const file = ${JSON.stringify(query.split('/').pop().replace(/\\.js$/, ''))} + '.js';
  const make = () => {
    const made = module.default();
    return { ...made, groundY: made.groundY || 0.0001, lie: 'flat' };
  };
  const assets = window.library.assets;
  for (let i = assets.length - 1; i >= 0; i--) if (assets[i].name === name) assets.splice(i, 1);
  assets.push({ section: 'trash', name, make, meta: { ...module.meta, lie: 'flat' }, file });
  const shot = await trash.shoot(name, { run: ${JSON.stringify(run)} });
  const result = trash.check(name);

  // Its own measures.
  const made = module.default();
  const obj = made.obj;
  obj.updateMatrixWorld(true);
  let meshes = 0, draws = 0, triangles = 0, texturePx = 0;
  const kinds = new Set(), unnamed = [], wrong = [];
  obj.traverse((o) => {
    if (o.isLine || o.isPoints || o.isSprite || o.isLight) wrong.push(o.type);
    if (!o.isMesh) return;
    meshes++;
    const mats = [o.material].flat();
    draws += o.geometry.groups.length ? new Set(o.geometry.groups.map((g) => g.materialIndex ?? 0)).size : 1;
    const g = o.geometry;
    triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
    for (const m of mats) {
      if (m.userData?.weather) kinds.add(m.userData.weather); else unnamed.push(m.name || m.type);
      if (!m.isMeshStandardMaterial || m.transparent || m.alphaTest > 0 || m.emissiveIntensity > 0 && m.emissive?.getHex()) wrong.push('material ' + (m.name || m.type));
      for (const key of ['map', 'roughnessMap', 'metalnessMap', 'normalMap']) {
        const img = m[key]?.image;
        if (img) texturePx = Math.max(texturePx, img.width ?? 0, img.height ?? 0);
      }
    }
  });
  const box = new window.library.THREE_Box3().setFromObject(obj);
  const size = [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z].map((v) => Math.round(v * 1000) / 1000);
  const want = module.meta.size ?? [];
  const sizeOff = want.length === 3 ? size.map((v, i) => Math.round((v / want[i]) * 100) / 100) : null;
  return {
    name: module.meta.name, file, saved: shot.saved,
    measured: { meshes, draws, triangles, texturePx, size, sizeRatio: sizeOff, lowest: Math.round(box.min.y * 1000) + ' mm', kinds: [...kinds] },
    problems: [
      ...(made.obj.position.lengthSq() || made.obj.rotation.x || made.obj.rotation.y || made.obj.rotation.z ? ['the returned obj is moved or turned'] : []),
      ...(wrong.length ? ['not allowed: ' + [...new Set(wrong)].join(', ')] : []),
      ...(unnamed.length ? ['materials with no userData.weather: ' + [...new Set(unnamed)].join(', ')] : []),
      ...(sizeOff && sizeOff.some((r) => r < 0.85 || r > 1.15) ? ['size ' + size.join(' × ') + ' is more than 15% off meta.size ' + want.join(' × ')] : []),
      ...(Math.abs(box.min.y) > 0.06 ? ['its lowest point is ' + Math.round(box.min.y * 1000) + ' mm from the ground (origin on the ground, at most a few cm sunk)'] : []),
      ...(meshes > ${LIMIT.meshes} ? ['meshes ' + meshes + ' > ${LIMIT.meshes}'] : []),
      ...(draws > ${LIMIT.draws} ? ['draws ' + draws + ' > ${LIMIT.draws}'] : []),
      ...(triangles > ${LIMIT.triangles} ? ['triangles ' + triangles + ' > ${LIMIT.triangles}'] : []),
      ...(texturePx > ${LIMIT.texturePx} ? ['texture ' + texturePx + ' px > ${LIMIT.texturePx}'] : []),
      ...(result.gates.loads && !result.gates.loads.pass ? ['loads: ' + result.gates.loads.detail] : []),
      ...(result.gates.geometry && !result.gates.geometry.pass ? ['geometry: ' + result.gates.geometry.detail] : []),
      ...(result.gates.clean && !result.gates.clean.pass && !/could not be read/.test(result.gates.clean.detail) ? ['clean: ' + result.gates.clean.detail] : []),
    ],
    variety: result.gates.variety?.detail,
    parts: Object.keys(made.parts ?? {}),
  };
})()`;

const page = await openChrome();
let result;
try {
  for (let attempt = 1; ; attempt++) {
    try {
      await page.go('library.html');
      for (let i = 0; i < 600 && !(await page.ask('!!window.trash && !!window.library').catch(() => false)); i++) await wait(100);
      await page.ask(`import('/@id/three').then((T) => { window.library.THREE_Box3 = T.Box3; })`);
      result = await page.ask(inPage);
      break;
    } catch (error) {
      const reloaded = /trash is not defined|library is not defined|Execution context was destroyed|Cannot find context|Inspected target navigated/.test(error.message);
      if (!reloaded || attempt >= 4) throw error;
      console.error(`the library reloaded mid-check (attempt ${attempt}); trying again`);
      await wait(1500);
    }
  }
} finally {
  await page.close();
}
// Wear painted by the piece itself: the shared layer adds all of that.
const source = readFileSync(new URL(`..${path}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const painted = source.match(/\b(grimy|stains|weathered|weatheredMaterial|grimeTexture|overpaint|corrode|blotches)\(/g);
if (painted) result.problems.push(`paints its own wear (${[...new Set(painted)].join(' ')}): the shared weathering layer does that`);
result.pass = result.problems.length === 0;
console.log(JSON.stringify(result, null, 2));
process.exit(result.pass ? 0 : 1);
