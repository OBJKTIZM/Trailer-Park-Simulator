import { bytes, measure as weigh } from './asset-stats.js';

// What the yard costs, at /measure.html: how long it takes to play and to draw, what it
// asks of the graphics card and what it keeps there. It loads the real yard in a frame
// with ?seed=, ?skip= and ?measure (see measure-gl.js), so every run looks at the same
// yard, at the same size, and drives it by hand. Results can be kept, in
// reports/performance/, and two of them set side by side.
//
// Drawing is timed as a run of frames one straight after another, the card made to
// finish at the end: what a frame would cost if nothing held it to the screen's rate. If
// the processor is ahead of the card this is the card's time, and the other way about.
// How long asking took (the processor's share) is there as well. Other programs can only
// make a thing slower, so it is timed many times over and the quiet times are kept. (The
// card can be asked how long it spent, but what it says is not to be believed on a Mac.)

const WIDTH = 1600;
const HEIGHT = 900;
const RATIO = 1.5; // the most the yard uses
const FRAMES = 60; // for each timing
const PLAYED = 1 / 60;

const $ = (id) => document.getElementById(id);
const log = (text) => ($('log').textContent = text);
const rest = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
// A fifth of the way up: as it is when nothing else gets in the way.
const quiet = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 5)];
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

// ---------------------------------------------------------------- the yard

async function openYard(seed, skip) {
  document.querySelector('iframe')?.remove();
  const frame = document.createElement('iframe');
  Object.assign(frame, { width: WIDTH, height: HEIGHT });
  frame.src = `/?measure&seed=${encodeURIComponent(seed)}&skip=${skip}`;
  const asked = performance.now();
  document.body.append(frame);
  const win = frame.contentWindow;
  while (!win.entropy) {
    await rest(50);
    if (performance.now() - asked > 180000) throw new Error('the yard did not load');
  }
  await win.entropy.started; // its shader programs built and its own loop going
  const { renderer, sim } = win.entropy;
  renderer.setPixelRatio(RATIO);
  win.dispatchEvent(new Event('resize'));
  if (renderer.domElement.width !== WIDTH * RATIO) throw new Error(`drawn ${renderer.domElement.width} wide, not ${WIDTH * RATIO}`);
  // Told apart from the passes that come after it, and the shadows before it.
  const { scene, post } = win.entropy;
  let passNow = 'passes';
  for (const [name, pass] of Object.entries(post.passes)) {
    const draw = pass.render.bind(pass);
    pass.render = (...args) => {
      passNow = win.tally.phase = `pass ${name}`;
      draw(...args);
      passNow = win.tally.phase = 'passes';
    };
  }
  const render = renderer.render.bind(renderer);
  renderer.render = (what, camera) => {
    const before = win.tally.phase;
    win.tally.phase = what === scene ? 'scene' : passNow;
    render(what, camera);
    win.tally.phase = before;
  };
  const shadows = renderer.shadowMap.render.bind(renderer.shadowMap);
  renderer.shadowMap.render = (...args) => {
    const before = win.tally.phase;
    win.tally.phase = 'shadows';
    shadows(...args);
    win.tally.phase = before;
  };
  return { win, frame, yard: win.entropy, tally: win.tally, renderer, sim, gl: renderer.getContext() };
}

const pixel = new Uint8Array(4);
const finish = (gl) => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);

// Everything that makes one yard different from another, boiled down to a number.
function fingerprint({ yard, sim }) {
  let h = 2166136261;
  const add = (n) => {
    h = Math.imul(h ^ (Math.round(n * 1e6) | 0), 16777619);
  };
  for (const item of sim.items) {
    const { position: p, quaternion: q, scale: s } = item.obj;
    for (const n of [p.x, p.y, p.z, q.x, q.y, q.z, q.w, s.x, item.age, item.sunk, item.footR, item.home.x]) add(n);
    for (const c of `${item.source.name} ${item.state} ${item.where}`) add(c.charCodeAt(0));
  }
  for (const n of yard.terrain.mesh.geometry.attributes.position.array) add(n);
  for (const n of yard.terrain.mesh.geometry.attributes.aWet.array) add(n);
  for (const mesh of yard.plants.group.children) for (let i = 0; i < mesh.count * 16; i++) add(mesh.instanceMatrix.array[i]);
  return (h >>> 0).toString(16);
}

// The picture itself, the same way.
function pictureprint({ yard, gl }) {
  const was = yard.post.enabled;
  yard.post.enabled = false;
  yard.draw(PLAYED);
  const data = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
  gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, data);
  yard.post.enabled = was;
  let h = 2166136261;
  for (let i = 0; i < data.length; i++) h = Math.imul(h ^ data[i], 16777619);
  return { print: (h >>> 0).toString(16), data };
}

// ---------------------------------------------------------------- timing

// Milliseconds a frame, for `frames` of them one straight after another.
function timeDraws({ yard, gl }, frames = FRAMES) {
  finish(gl);
  const t = performance.now();
  for (let i = 0; i < frames; i++) yard.draw(PLAYED);
  finish(gl);
  return (performance.now() - t) / frames;
}

// How long it takes to ask for one, each finished before the next so that none waits.
function timeAsking({ yard, gl }, frames = FRAMES) {
  const times = [];
  for (let i = 0; i < frames; i++) {
    finish(gl);
    const t = performance.now();
    yard.draw(PLAYED);
    times.push(performance.now() - t);
  }
  return quiet(times);
}

// Two seconds of yard, step by step: how long a step takes, and where the time goes.
function timeSteps({ yard }, steps = 240) {
  const spent = {};
  const undo = [];
  // Time inside a method, not counting what is timed inside it.
  const watch = (owner, method, name) => {
    const own = Object.hasOwn(owner, method);
    const real = owner[method];
    owner[method] = function (...args) {
      const t = performance.now();
      const out = real.apply(this, args);
      spent[name] = (spent[name] ?? 0) + performance.now() - t;
      return out;
    };
    undo.push(() => {
      if (own) owner[method] = real;
      else delete owner[method];
    });
  };
  watch(yard.sim, 'update', 'things moving');
  watch(yard.terrain, 'end', 'sand grid, with its normals');
  watch(yard.debris, 'update', 'debris');
  watch(yard.effects, 'update', 'effects');
  watch(yard.plants, 'animate', 'grass');
  watch(yard.fence, 'update', 'fence');
  // Reshaping the sand: from terrain.begin() to debris.update(), the last thing it does,
  // all of it (the trash following the sand and the plants included).
  let from = 0;
  const { begin } = yard.terrain;
  const { update: lastStep } = yard.debris;
  const reshapes = [];
  yard.terrain.begin = function (...args) {
    from = performance.now();
    return begin.apply(this, args);
  };
  yard.debris.update = function (...args) {
    const out = lastStep.apply(this, args);
    reshapes.push(performance.now() - from);
    return out;
  };
  const times = [];
  for (let i = 0; i < steps; i++) {
    const t = performance.now();
    yard.step(PLAYED);
    times.push(performance.now() - t);
  }
  // Put back what was put in last first: this wraps the watched debris.update.
  yard.terrain.begin = begin;
  yard.debris.update = lastStep;
  for (const fn of undo) fn();
  return {
    step: mean(times),
    usualStep: quiet(times),
    worstStep: Math.max(...times),
    reshape: reshapes.length ? quiet(reshapes) : 0,
    reshapesPerSecond: reshapes.length / (steps * PLAYED),
    spent: Object.fromEntries(Object.entries(spent).map(([name, ms]) => [name, ms / steps])),
  };
}

// How much less a frame takes without something. Each is put back afterwards.
async function whatIfs(run) {
  const { yard, renderer, win } = run;
  const { scene, sim, post } = yard;
  const lights = [];
  scene.traverse((o) => o.isLight && o.castShadow && lights.push(o));
  const hide = (...objects) => () => {
    const was = objects.map((o) => o.visible);
    for (const o of objects) o.visible = false;
    return () => objects.forEach((o, i) => (o.visible = was[i]));
  };
  const pass = (name) => () => {
    post.passes[name].enabled = false;
    return () => (post.passes[name].enabled = true);
  };
  const freeze = (list) => () => {
    for (const l of list) l.shadow.autoUpdate = false;
    return () => list.forEach((l) => (l.shadow.autoUpdate = true));
  };
  const meshes = [];
  sim.group.traverse((o) => o.isMesh && meshes.push(o));
  const fenceLights = [];
  scene.traverse((o) => o.isPointLight && fenceLights.push(o));
  const still = new Set([yard.terrain.mesh, yard.ground, sim.group]);
  const tries = {
    'finishing passes': () => {
      post.enabled = false;
      return () => (post.enabled = true);
    },
    'contact shadows': pass('occlusion'),
    bloom: pass('bloom'),
    focus: pass('focus'),
    grade: pass('grade'),
    'sun shadow redrawn': freeze(lights.filter((l) => l.isDirectionalLight)),
    'lamp shadow redrawn': freeze(lights.filter((l) => l.isSpotLight)),
    'both shadows redrawn': freeze(lights),
    'shadows of things': () => {
      const was = meshes.map((m) => m.castShadow);
      for (const m of meshes) m.castShadow = false;
      return () => meshes.forEach((m, i) => (m.castShadow = was[i]));
    },
    'all things': hide(sim.group),
    // The same things in the same number of draws, with one plain material for all.
    'weathering on things': () => {
      const was = meshes.map((m) => m.material);
      const before = meshes.map((m) => m.onBeforeRender);
      const plain = new yard.terrain.mesh.material.constructor({ color: '#998877', roughness: 0.8 });
      for (const m of meshes) {
        m.material = Array.isArray(m.material) ? m.material.map(() => plain) : plain;
        m.onBeforeRender = () => {};
      }
      return () => {
        meshes.forEach((m, i) => Object.assign(m, { material: was[i], onBeforeRender: before[i] }));
        plain.dispose();
      };
    },
    // Out all day, and still worked out for every pixel.
    'fence lights': hide(...fenceLights),
    fence: hide(yard.fence.group),
    poles: hide(yard.poles.group),
    grass: hide(yard.plants.group),
    'sand, near and far': hide(yard.terrain.mesh, yard.ground),
    'everything else standing': hide(...scene.children.filter((o) => !still.has(o) && !o.isLight && ![yard.fence.group, yard.poles.group, yard.plants.group].includes(o))),
    // A quarter of the pixels.
    'three quarters of the pixels': () => {
      renderer.setPixelRatio(RATIO / 2);
      win.dispatchEvent(new Event('resize'));
      return () => {
        renderer.setPixelRatio(RATIO);
        win.dispatchEvent(new Event('resize'));
      };
    },
  };
  // With and without by turns, so that the card speeding up or slowing down as it warms
  // counts the same for both.
  const out = {};
  for (const [name, off] of Object.entries(tries)) {
    const flat = { on: [], off: [] };
    const asking = { on: [], off: [] };
    for (let round = 0; round < 8; round++) {
      timeDraws(run, 3); // whatever has to be got ready
      flat.on.push(timeDraws(run, 12));
      asking.on.push(timeAsking(run, 6));
      const back = off();
      try {
        timeDraws(run, 3);
        flat.off.push(timeDraws(run, 12));
        asking.off.push(timeAsking(run, 6));
      } finally {
        back();
      }
      await rest();
    }
    out[name] = {
      saves: quiet(flat.on) - quiet(flat.off),
      share: 1 - quiet(flat.off) / quiet(flat.on),
      savesAsking: quiet(asking.on) - quiet(asking.off),
    };
  }
  return out;
}

// Real frames, as the browser gives them.
async function liveFrames({ win, renderer }) {
  const gaps = [];
  let last = 0;
  const until = performance.now() + 4000;
  win.tally.go();
  await new Promise((resolve) => {
    const tick = (now) => {
      if (last) gaps.push(now - last);
      last = now;
      if (performance.now() < until) win.requestAnimationFrame(tick);
      else resolve();
    };
    win.requestAnimationFrame(tick);
    setTimeout(resolve, 6000);
  });
  renderer.setAnimationLoop(null);
  return gaps.length > 20 ? { usual: middle(gaps), worst: Math.max(...gaps), late: gaps.filter((g) => g > 1.5 * middle(gaps)).length / gaps.length } : null;
}

// ---------------------------------------------------------------- one age

async function measureAge(seed, days) {
  log(`${days} days in: loading`);
  const run = await openYard(seed, days);
  const { yard, tally, renderer, gl, sim } = run;
  const skipMs = yard.skipped;
  const print = fingerprint(run);
  const t = performance.now();
  yard.step(PLAYED);
  yard.draw(PLAYED);
  finish(gl);
  const firstFrame = performance.now() - t;
  timeDraws(run, 20);
  await rest(300);

  const result = { fingerprint: print };
  const counts = {};
  for (const [name, on] of [['on', true], ['off', false]]) {
    yard.post.enabled = on;
    timeDraws(run, 8);
    // Shadows are redrawn every other frame: count one that redraws them.
    yard.renderer.shadowMap.needsUpdate = true;
    counts[name] = tally.count(gl, () => yard.draw(PLAYED));
    log(`${days} days in: timing, passes ${name}`);
    await rest(20);
    result[`passes ${name}: ms a frame, flat out`] = quiet(Array.from({ length: 20 }, () => timeDraws(run, 12)));
    result[`passes ${name}: ms a frame to ask for it`] = timeAsking(run);
  }
  yard.post.enabled = true;
  for (const [name, phases] of Object.entries(counts)) {
    for (const [phase, c] of Object.entries(phases)) {
      if (name === 'off') continue; // the same, without the passes
      if (phase === 'scene' || phase === 'shadows') for (const [what, n] of Object.entries(c)) result[`count ${phase}: ${what}`] = n;
      else result[`count ${phase}: draws`] = c.draws;
    }
    result[`count passes ${name}: all draws`] = Object.values(phases).reduce((n, c) => n + c.draws, 0);
    result[`count passes ${name}: all triangles`] = Object.values(phases).reduce((n, c) => n + c.triangles, 0);
  }

  log(`${days} days in: playing`);
  await rest(20);
  timeSteps(run, 60);
  const steps = timeSteps(run);
  result['ms a step, on average'] = steps.step;
  result['ms a step, usually'] = steps.usualStep;
  result['ms a step, at worst'] = steps.worstStep;
  result['ms to reshape the sand, each time'] = steps.reshape;
  result['times a second the sand is reshaped'] = steps.reshapesPerSecond;
  for (const [name, ms] of Object.entries(steps.spent)) result[`ms a step: ${name}`] = ms;

  // Drawing in the same frame as the sand has moved: its points go to the card again.
  const { aWet } = yard.terrain.mesh.geometry.attributes;
  result['sand points'] = aWet.count;
  for (const was = aWet.version; aWet.version === was; ) yard.step(PLAYED);
  result['bytes sent to the card after a reshape'] = Object.values(tally.count(gl, () => yard.draw(PLAYED))).reduce((n, c) => n + c.uploaded, 0);

  result['ms to run to that day'] = skipMs;
  result['ms for the first frame, shaders made'] = firstFrame;

  const all = weigh(yard.scene);
  const things = weigh(sim.group);
  const bases = new Set([...things.materials].map((m) => `${m.map?.source.uuid} ${m.color?.getHexString()} ${m.roughness} ${m.metalness} ${m.side} ${m.userData.weather}`));
  Object.assign(result, {
    things: sim.items.length,
    'things: pieces drawn': things.meshes,
    'things: triangles': things.triangles,
    'things: materials': things.materials.size,
    'things: materials that differ': bases.size,
    'things: shapes': things.geometries.size,
    'things: textures': things.textures.size,
    'scene: pieces drawn': all.meshes,
    'scene: triangles': all.triangles,
    'scene: materials': all.materials.size,
    'scene: shapes': all.geometries.size,
    'scene: textures': all.textures.size,
    programs: renderer.info.programs.length,
    'three: geometries': renderer.info.memory.geometries,
    'three: textures': renderer.info.memory.textures,
  });
  const memory = tally.memory();
  Object.assign(result, {
    'memory: textures (bytes)': memory.pictures,
    'memory: textures': memory.pictureCount,
    'memory: drawn to (bytes)': memory.drawnTo,
    'memory: drawn to': memory.drawnToCount,
    'memory: shapes (bytes)': memory.shapes,
    'memory: shapes': memory.shapeCount,
    'memory: all (bytes)': memory.pictures + memory.drawnTo + memory.shapes,
    'memory: page script heap (bytes)': run.win.performance.memory?.usedJSHeapSize ?? null,
  });
  if (memory.unknown.length) result['memory: formats not known'] = memory.unknown.join(' ');
  result.biggest = memory.biggest;
  result.kinds = {};
  for (const item of sim.items) result.kinds[item.source.name] = (result.kinds[item.source.name] ?? 0) + 1;

  log(`${days} days in: what things cost`);
  await rest(20);
  for (const [name, { saves, share, savesAsking }] of Object.entries(await whatIfs(run))) {
    result[`without ${name}: ms less, flat out`] = saves;
    result[`without ${name}: share of a frame`] = share;
    result[`without ${name}: ms less, asking`] = savesAsking;
  }

  log(`${days} days in: real frames`);
  await rest(20);
  const live = await liveFrames(run);
  result['live: ms between frames'] = live?.usual ?? null;
  result['live: longest (ms)'] = live?.worst ?? null;
  result['live: share that came late'] = live?.late ?? null;
  run.frame.remove();
  return result;
}

function conditions() {
  const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return {
    when: new Date().toISOString(),
    browser: navigator.userAgent.replace(/^.*?(?=\w+\/[\d.]+ Chrome|Chrome|Firefox|Version)/, ''),
    card: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    cores: navigator.hardwareConcurrency,
    size: `${WIDTH * RATIO} × ${HEIGHT * RATIO}`,
    screenRatio: devicePixelRatio,
    visible: document.visibilityState === 'visible' && innerWidth > 0,
    focused: document.hasFocus(),
    fineClock: crossOriginIsolated,
    antialias: 4,
  };
}

export async function measureAll({ name = '', ages = [0, 1, 4, 30], seed = '1' } = {}) {
  const result = { name, seed, conditions: conditions(), ages: {} };
  log('weighing the build');
  const { load, commit, changed, ...build } = await (await fetch('/__measured/build')).json();
  result.build = build;
  Object.assign(result.conditions, { commit, changed, otherWork: load });
  for (const days of ages) result.ages[days] = await measureAge(seed, days);
  result.conditions.stayedInFront = result.conditions.visible && document.visibilityState === 'visible' && innerWidth > 0;
  if (name) log(`kept as ${await (await fetch(`/__measured/${encodeURIComponent(name)}`, { method: 'POST', body: JSON.stringify(result) })).json()}`);
  else log('done');
  return result;
}

// Load the same yard twice, and play each on for ten seconds: is it the same one?
export async function sameTwice({ seed = '1', days = 1, steps = 600 } = {}) {
  const seen = [];
  for (let i = 0; i < 2; i++) {
    const run = await openYard(seed, days);
    const first = fingerprint(run);
    const before = pictureprint(run);
    const items = run.sim.items.length;
    for (let k = 0; k < steps; k++) run.yard.step(PLAYED);
    seen.push({ first, picture: before, items, later: fingerprint(run), laterPicture: pictureprint(run) });
    run.frame.remove();
  }
  const [a, b] = seen;
  const differing = (p, q) => {
    let n = 0;
    for (let i = 0; i < p.data.length; i += 4) if (p.data[i] !== q.data[i] || p.data[i + 1] !== q.data[i + 1] || p.data[i + 2] !== q.data[i + 2]) n++;
    return n;
  };
  return {
    seed, days, things: a.items, print: a.first, laterPrint: a.later,
    same: a.first === b.first, sameLater: a.later === b.later,
    pixelsDiffering: differing(a.picture, b.picture), pixelsDifferingLater: differing(a.laterPicture, b.laterPicture), pixels: a.picture.data.length / 4,
  };
}

// The yard's own loop, with frames coming at uneven times: is it the same yard once it
// has gone through `steps` steps?
export async function sameLive({ seed = '1', days = 1, steps = 600 } = {}) {
  const prints = [];
  for (const gap of [() => 1000 / 60, () => 1000 / 120, () => 5 + 60 * Math.random()]) {
    const run = await openYard(seed, days);
    const { update } = run.sim;
    let n = 0;
    let print = null;
    run.sim.update = function (...args) {
      if (n++ === steps) print = fingerprint(run);
      update.apply(this, args);
    };
    let frames = 0;
    for (let now = performance.now(); print === null; now += gap()) {
      run.tally.frame(now);
      frames++;
    }
    prints.push({ print, frames });
    run.frame.remove();
  }
  return { prints, same: prints.every((p) => p.print === prints[0].print) };
}

// ---------------------------------------------------------------- showing

function show(result, against) {
  const ages = Object.keys(result.ages);
  const keys = [...new Set(ages.flatMap((age) => Object.keys(result.ages[age])))];
  const cell = (value, key) => (typeof value !== 'number' ? value ?? '–' : /bytes\)/.test(key) ? bytes(value) : /uploaded/.test(key) ? bytes(value) : Number.isInteger(value) ? value.toLocaleString('en') : value.toFixed(2));
  const rows = keys
    .filter((key) => !['biggest', 'kinds'].includes(key))
    .map((key) => {
      const cells = ages.map((age) => {
        const value = result.ages[age][key];
        const old = against?.ages[age]?.[key];
        const change = typeof value === 'number' && typeof old === 'number' && old ? ` <small>${value >= old ? '+' : ''}${Math.round(((value - old) / Math.abs(old)) * 100)}%</small>` : '';
        return `<td>${cell(value, key)}${change}</td>`;
      });
      return `<tr><td>${key}</td>${cells.join('')}</tr>`;
    });
  const build = Object.entries(result.build).map(([key, value]) => `${key} ${typeof value === 'number' ? bytes(value) : value}${typeof value === 'number' && against ? ` (was ${bytes(against.build[key])})` : ''}`);
  const at = Object.entries(result.conditions).map(([key, value]) => `${key} ${value}`);
  const alike = against && !['card', 'browser', 'size'].every((key) => against.conditions[key] === result.conditions[key]);
  $('out').innerHTML = `<p>${at.join(' · ')}</p><p>Build: ${build.join(' · ')}</p>${alike ? '<p><b>Not taken on the same machine, browser or size: times cannot be compared.</b></p>' : ''}
    <table><tr><th>days in</th>${ages.map((age) => `<th>${age}</th>`).join('')}</tr>${rows.join('')}</table>`;
}

const kept = (name) => fetch(`/__measured/${encodeURIComponent(name)}`).then((r) => r.json());
async function list() {
  const names = await (await fetch('/__measured')).json();
  for (const id of ['show', 'against']) {
    const was = $(id).value;
    $(id).replaceChildren(new Option('–', ''), ...names.map((name) => new Option(name)));
    $(id).value = was;
  }
}
async function showKept() {
  if ($('show').value) show(await kept($('show').value), $('against').value ? await kept($('against').value) : null);
}
for (const id of ['show', 'against']) $(id).addEventListener('change', showKept);
list();

const asked = () => ({ name: $('name').value.trim(), ages: $('ages').value.split(',').map(Number), seed: $('seed').value });
async function working(fn) {
  for (const b of document.querySelectorAll('button')) b.disabled = true;
  try {
    await fn();
  } catch (error) {
    log(String(error.stack ?? error));
  }
  for (const b of document.querySelectorAll('button')) b.disabled = false;
}
$('form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  working(async () => {
    show(await measureAll(asked()));
    await list();
  });
});
$('twice').addEventListener('click', () =>
  working(async () => {
    const lines = [];
    for (const days of asked().ages) lines.push(JSON.stringify(await sameTwice({ seed: asked().seed, days })));
    log(lines.join('\n'));
  }),
);

window.bench = { measureAll, measureAge, sameTwice, sameLive, openYard, fingerprint, timeDraws };
