import * as THREE from 'three';
import { GROUPS } from './ground-controls.js';
import { mountSwitcher } from './tools.js';

// The ground tuner, at /ground.html: change the numbers in src/ground.json and see what
// they do. It has the real yard in a frame (?tune, see ground.js), standing still at the
// day asked for. How the ground looks changes at once. What changes how it behaves needs
// the yard to be run again from the start, with the same seed, which happens when a
// control is let go of. Save writes src/ground.json through the dev server (see
// vite.config.js), and any open yard reloads.
//
// What is being tried is kept in this browser until it is saved, and so are the versions
// put by with Keep.

const DAY = 48; // seconds
const CLEARED = 1.2; // metres round a spot cleared to try recovery
const DAYS = [0, 1, 4, 12, 30];
// From [x, y, z], looking at [x, y, z]. null is how the yard frames itself.
const SPOTS = {
  Yard: null,
  Above: [[1, 9, 1.2], [1, 0, 0]],
  Path: [[0.1, 1.3, 4.2], [0.1, 0, 0]],
  Boxes: [[-2.4, 1.7, 3], [-1.8, 0, 0]],
  Bags: [[2.4, 2.2, 2.4], [2, 0, -0.6]],
  Fence: [[3, 0.9, 0.4], [3.8, 0, -1.9]],
  Edge: [[-9, 2, 5], [-4.5, 0, 0]],
};
const VIEWS = [
  ['Ground', ''],
  ['Height', 'Yellow is up, blue is down, 15 cm at the brightest'],
  ['Damp', 'Damp with muck: brightest is soaked'],
  ['Stain', 'Stained: brightest is as deep as it gets'],
  ['Water', 'Waterlogged: brightest is full'],
  ['Growth', 'Grown over: brightest is full'],
  ['Load', 'How much has lain here lately: brightest is covered'],
  ['Packed', 'Walked on: brightest is the middle of the path'],
  ['Nearby', 'Trash piled close by lately: brightest is a heap'],
  ['Goo', 'How deep goo has stood: brightest leaves the darkest mark'],
];
const KEPT = { trial: 'ground.trial', versions: 'ground.versions', place: 'ground.place' };

const $ = (id) => document.getElementById(id);
const copyOf = (value) => JSON.parse(JSON.stringify(value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const stored = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};
const store = (key, value) => localStorage.setItem(key, JSON.stringify(value));

mountSwitcher('ground', { light: true });

const readSaved = async () => {
  const response = await fetch('/__ground');
  if (!response.ok) throw new Error(await response.text());
  return response.json();
};

let saved = await readSaved();
let trial = fit(stored(KEPT.trial)) ?? copyOf(saved);
let { seed = '1', day = 4 } = stored(KEPT.place) ?? {};
const undone = [];
const redone = [];

// Numbers kept in the browser, brought up to what ground.json has now: what it no
// longer has is left out, and what is new to it is as saved. null if they are not such.
function fit(kept) {
  if (!kept || typeof kept !== 'object') return null;
  const out = copyOf(saved);
  for (const [group, values] of Object.entries(out)) {
    if (typeof values !== 'object') continue;
    for (const key of Object.keys(values)) {
      const was = kept[group]?.[key];
      if (typeof was === typeof values[key] && Array.isArray(was) === Array.isArray(values[key])) values[key] = was;
    }
  }
  return out;
}

// ---------------------------------------------------------------- saying things

let quietening = 0;
function say(text, { bad = false, stay = false } = {}) {
  clearTimeout(quietening);
  $('status').textContent = text;
  $('status').hidden = !text;
  $('status').classList.toggle('bad', bad);
  if (text && !stay) quietening = setTimeout(() => ($('status').hidden = true), bad ? 8000 : 2200);
}
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------- the yard

let shown = null; // the yard in front: { frame, yard }
let other = null; // the saved one, to compare with: { frame, yard, key }
let view = 0;
let hidden = false;
let spot = null; // where the camera was put last; null once it is the user's own
let leakShut = false;
let clearing = false;
let ranOn = 0; // days it has been run on since

// Load a yard behind whatever is showing.
async function load(numbers) {
  const frame = document.createElement('iframe');
  frame.className = 'under';
  frame.title = 'The yard';
  frame.groundTrial = copyOf(numbers);
  frame.src = `/?tune&seed=${encodeURIComponent(seed)}&skip=${day}`;
  $('yard').append(frame);
  const win = frame.contentWindow;
  for (const asked = performance.now(); !win.entropy?.tuning; await pause(40)) {
    if (performance.now() - asked > 120000) {
      frame.remove();
      throw new Error('the yard did not load');
    }
  }
  win.addEventListener('keydown', onKey);
  win.addEventListener('keyup', onKeyUp);
  return { frame, yard: win.entropy };
}

// Give its graphics memory back at once: two yards at day 30 are a lot.
function unload(one) {
  if (!one) return;
  one.yard.renderer.setAnimationLoop(null);
  one.yard.renderer.dispose();
  one.yard.renderer.forceContextLoss();
  one.frame.remove();
}

const cameraOf = ({ yard }) => ({ position: yard.camera.position.toArray(), target: yard.controls.target.toArray() });
function placeCamera({ yard }, { position, target }) {
  yard.tuning.leaveFrame();
  yard.camera.position.fromArray(position);
  yard.controls.target.fromArray(target);
  yard.controls.update();
}

function dress({ yard }) {
  yard.tuning.show(view);
  for (const object of yard.tuning.hideable) object.visible = !hidden;
  // The finishing effects would tint the colours of what a spot remembers, so they are off
  // for those views. The passes themselves stay on: the scene is smoothed in theirs (the
  // canvas has no smoothing of its own).
  for (const pass of Object.values(yard.post.passes)) pass.enabled = view === 0;
}

// The mail's mound and other things turn themselves on as the yard is played, so hiding
// is done over again each time the yard draws.
function keepHidden(one) {
  const { scene } = one.yard;
  const before = scene.onBeforeRender;
  scene.onBeforeRender = (...args) => {
    before.apply(scene, args);
    if (hidden) for (const object of one.yard.tuning.hideable) object.visible = false;
  };
}

let running = false;
let runAgain = false;
async function run() {
  if (running) {
    runAgain = true;
    return;
  }
  running = true;
  try {
    do {
      runAgain = false;
      say(day > 0 ? `Running to day ${day}…` : 'Laying the ground…', { stay: true });
      await pause(30); // so that it is seen: the yard takes over the page while it runs
      const next = await load(trial);
      if (shown && spot === undefined) placeCamera(next, cameraOf(shown));
      else goTo(spot ?? 'Yard', next);
      next.yard.tuning.set(trial); // it may have been changed since
      dress(next);
      keepHidden(next);
      next.frame.className = '';
      next.yard.controls.addEventListener('start', () => (spot = undefined));
      next.yard.renderer.domElement.addEventListener('pointerdown', startClear, true);
      next.yard.renderer.domElement.addEventListener('pointermove', probe);
      next.yard.renderer.domElement.addEventListener('pointerleave', () => ($('probe').hidden = true));
      unload(shown);
      shown = next;
      window.shown = next; // for the console
      forgetOther();
      leakShut = false;
      ranOn = 0;
      $('leak').setAttribute('aria-pressed', 'false');
      setClearing(false);
      where();
    } while (runAgain);
    say('');
  } catch (error) {
    say(`The yard could not be run: ${error.message}`, { bad: true });
  } finally {
    running = false;
  }
}

function goTo(name, one = shown) {
  spot = name;
  const at = SPOTS[name];
  if (at && one) placeCamera(one, { position: at[0], target: at[1] });
  for (const button of $('spots').children) button.setAttribute('aria-pressed', String(button.textContent === name));
}

function where() {
  const parts = [`Day ${Math.round((day + ranOn) * 10) / 10}, seed ${seed}.`];
  if (leakShut) parts.push('The leak is shut.');
  if (shown?.cleared === 'all') parts.push('Everything cleared, and nothing more arrives.');
  else if (shown?.cleared) parts.push(`${shown.cleared.length} cleared ${shown.cleared.length === 1 ? 'spot' : 'spots'}, kept clear.`);
  $('where').textContent = parts.join(' ');
}

// ---------------------------------------------------------------- trying recovery

function take(one, which) {
  const { sim } = one.yard;
  for (const item of [...sim.items]) {
    if (item.state === 'gone' || !which(item)) continue;
    sim.detach(item);
    item.state = 'gone';
  }
}

// Whatever comes to lie in a cleared spot is taken away again.
function keepClear(one) {
  if (one.keeping) return;
  one.keeping = true;
  const { sim } = one.yard;
  const update = sim.update;
  sim.update = function (...args) {
    update.apply(this, args);
    if (!Array.isArray(one.cleared)) return;
    take(one, ({ state, obj: { position: p } }) => state === 'resting' && one.cleared.some(({ x, z }) => Math.hypot(p.x - x, p.z - z) < CLEARED));
  };
}

function setClearing(on) {
  clearing = on;
  $('clear').setAttribute('aria-pressed', String(on));
  if (shown) shown.frame.style.cursor = on ? 'crosshair' : '';
}

const ray = new THREE.Raycaster();
const LEVEL = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
// Where on the ground the pointer is: the sand itself if it is over it, or else level ground.
function groundAt(ev) {
  const { yard } = shown;
  const rect = yard.renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((ev.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((ev.clientY - rect.top) / rect.height) * 2), yard.camera);
  const hit = ray.intersectObject(yard.terrain.mesh, false)[0];
  return hit ? hit.point : ray.ray.intersectPlane(LEVEL, new THREE.Vector3());
}

// What the spot under the pointer remembers.
const spotNow = {};
function probe(ev) {
  const at = groundAt(ev);
  if (!at) return;
  const s = shown.yard.terrain.at(at.x, at.z, spotNow);
  const pc = (n) => `${Math.round(n * 100)}`;
  $('probe').hidden = false;
  $('probe').textContent = !s.live
    ? `${at.x.toFixed(2)}, ${at.z.toFixed(2)}: outside the live ground`
    : `${at.x.toFixed(2)}, ${at.z.toFixed(2)}   height ${(s.height * 100).toFixed(1)} cm   damp ${pc(s.damp)}   stain ${pc(s.stain)}   water ${pc(s.water)}   growth ${pc(s.growth)}   load ${pc(s.load)}   packed ${pc(s.packed)}   dry ${pc(s.dry)}${s.pool > 0.0005 ? `   standing water ${(s.pool * 100).toFixed(1)} cm` : ''}`;
}

function startClear(ev) {
  if (!clearing) return;
  ev.stopImmediatePropagation();
  ev.preventDefault();
  const at = groundAt(ev);
  setClearing(false);
  if (!at) return;
  if (shown.cleared !== 'all') shown.cleared = [...(shown.cleared ?? []), { x: at.x, z: at.z }];
  keepClear(shown);
  for (let i = 0; i < 2; i++) shown.yard.sim.update(0, 0, 0); // taken, and then gone
  where();
  say('Cleared. Run on to see it recover.');
}

function clearAll() {
  const { sim, effects } = shown.yard;
  take(shown, () => true);
  sim.spawn = () => {};
  sim.drop = () => null;
  sim.update(0, 0, 0);
  effects.reset();
  shown.cleared = 'all';
  where();
  say('Cleared. Run on to see it recover.');
}

async function runOn(days) {
  say(`Running on ${days} ${days === 1 ? 'day' : 'days'}…`, { stay: true });
  await pause(30);
  shown.yard.tuning.skipAhead(days);
  ranOn += days;
  where();
  say('');
}

// ---------------------------------------------------------------- comparing

const needsRun = (a, b) => GROUPS.some(({ id, controls }) => controls.some(([key, , , , how]) => how?.run && !same(a[id][key], b[id][key])));
const otherKey = () => JSON.stringify([seed, day, saved]);

function forgetOther() {
  unload(other);
  other = null;
}

// While it is held, show what is saved. If only looks have changed the yard in front can
// show that; if not, a second yard is run with what is saved and brought in front.
let holding = false;
async function hold(on) {
  if (on === holding || !shown) return;
  holding = on;
  $('compare').setAttribute('aria-pressed', String(on));
  if (!on) {
    shown.yard.tuning.set(trial);
    if (other) other.frame.className = 'under';
    shown.frame.className = '';
    say('');
    return;
  }
  if (!needsRun(trial, saved)) {
    shown.yard.tuning.set(saved);
    say('Saved', { stay: true });
    return;
  }
  if (running) return;
  if (other?.key !== otherKey()) {
    forgetOther();
    running = true;
    say('Running the saved yard…', { stay: true });
    await pause(30);
    try {
      other = { ...(await load(saved)), key: otherKey() };
      keepHidden(other);
    } catch (error) {
      say(`The saved yard could not be run: ${error.message}`, { bad: true });
      return;
    } finally {
      running = false;
    }
    if (runAgain) {
      run();
      return;
    }
    if (!holding) {
      say('Ready: hold to see what is saved');
      return;
    }
  }
  placeCamera(other, cameraOf(shown));
  dress(other);
  other.yard.draw();
  other.frame.className = '';
  shown.frame.className = 'under';
  say(ranOn ? `Saved, at day ${day}` : 'Saved', { stay: true });
}

// ---------------------------------------------------------------- changes

function remember() {
  undone.push(JSON.stringify(trial));
  if (undone.length > 200) undone.shift();
  redone.length = 0;
}

// Put `next` in place of what is being tried.
function change(next, { note = true } = {}) {
  if (same(next, trial)) return;
  const rerun = needsRun(next, trial);
  if (note) remember();
  trial = next;
  shown?.yard.tuning.set(trial);
  refresh();
  if (rerun) run();
}

function step(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(trial));
  change(JSON.parse(from.pop()), { note: false });
}

async function save() {
  try {
    const response = await fetch('/__ground', { method: 'POST', body: JSON.stringify(trial) });
    if (!response.ok) throw new Error(await response.text());
    saved = copyOf(trial);
    forgetOther();
    refresh();
    say('Saved to src/ground.json');
  } catch (error) {
    say(`Not saved: ${error.message}`, { bad: true });
  }
}

import.meta.hot?.on('ground-saved', async () => {
  try {
    const now = await readSaved();
    if (same(now, saved)) return;
    // Saved from somewhere else. What is being tried here stays as it is.
    saved = now;
    trial = fit(trial);
    forgetOther();
    refresh();
  } catch (error) {
    say(`Could not read what is saved: ${error.message}`, { bad: true });
  }
});

// ---------------------------------------------------------------- the controls

// The shader has colours as linear light; a colour picker has them as a screen does.
const toHex = (value) => (typeof value === 'string' ? value : `#${new THREE.Color(...value).getHexString()}`);
const fromHex = (hex, was) => (typeof was === 'string' ? hex : new THREE.Color(hex).toArray().map((n) => +n.toFixed(4)));
const tidy = (n) => +n.toPrecision(4);

const rows = []; // what each control has to do when the numbers change

function makeControl(group, [key, label, least, most, how = {}]) {
  const row = document.createElement('div');
  row.className = 'control';
  const unit = how.cm ? 'cm' : '';
  const scale = how.cm ? 100 : how.days ? 1 / DAY : 1;
  const name = document.createElement('label');
  name.innerHTML = '<span></span><i></i>';
  name.firstChild.textContent = label;
  name.lastChild.textContent = unit;
  const back = Object.assign(document.createElement('button'), { className: 'back', textContent: '↺', title: 'Back to what is saved' });
  back.setAttribute('aria-label', `${label}: back to what is saved`);
  back.addEventListener('click', () => put(copyOf(saved[group][key])));
  const put = (value) => {
    const next = copyOf(trial);
    next[group][key] = value;
    change(next);
  };
  // While it is being dragged: looks only, and one step to undo in the end.
  const glance = (value) => {
    const next = copyOf(trial);
    next[group][key] = value;
    shown?.yard.tuning.set(next);
  };

  row.append(name);
  let show;
  if (least === null) {
    const picker = Object.assign(document.createElement('input'), { type: 'color' });
    picker.setAttribute('aria-label', label);
    picker.addEventListener('input', () => glance(fromHex(picker.value, trial[group][key])));
    picker.addEventListener('change', () => put(fromHex(picker.value, trial[group][key])));
    row.append(picker, back);
    show = (value) => (picker.value = toHex(value));
  } else {
    const slider = Object.assign(document.createElement('input'), { type: 'range', min: least, max: most, step: 'any' });
    const box = Object.assign(document.createElement('input'), { type: 'number', className: 'num', step: 'any' });
    slider.setAttribute('aria-label', label);
    box.setAttribute('aria-label', `${label}, as a number`);
    slider.addEventListener('input', () => {
      box.value = tidy(slider.valueAsNumber * scale);
      glance(tidy(slider.valueAsNumber));
    });
    slider.addEventListener('change', () => put(tidy(slider.valueAsNumber)));
    slider.addEventListener('keydown', (ev) => {
      // A slider with no step of its own hardly moves by the arrow keys.
      const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[ev.key];
      if (!way) return;
      ev.preventDefault();
      put(tidy(THREE.MathUtils.clamp(trial[group][key] + (way * (most - least)) / (ev.shiftKey ? 20 : 100), least, most)));
    });
    box.addEventListener('change', () => {
      // Typed numbers may go past the ends of the slider, but a time or a width of
      // nothing would divide by it.
      let value = tidy(box.valueAsNumber / scale);
      if (!Number.isFinite(value)) value = trial[group][key];
      if (least > 0) value = Math.max(value, how.days ? 0.5 : least / 10);
      put(value);
      show(trial[group][key]);
    });
    row.append(slider, box, back);
    show = (value) => {
      slider.value = value;
      box.value = tidy(value * scale);
    };
  }
  rows.push(() => {
    show(trial[group][key]);
    row.classList.toggle('moved', !same(trial[group][key], saved[group][key]));
  });
  return row;
}

for (const { id, title, controls } of GROUPS) {
  const missing = Object.keys(saved[id]).filter((key) => !controls.some(([name]) => name === key));
  if (missing.length) console.warn(`No control for ${id}: ${missing.join(', ')}`);
  const there = controls.filter(([key]) => key in saved[id]);
  const section = document.createElement('section');
  section.innerHTML = '<header><h2></h2><button class="link">Reset</button></header>';
  const heading = section.querySelector('h2');
  heading.textContent = title;
  heading.append(document.createElement('small'));
  const reset = section.querySelector('button');
  reset.title = 'Back to what is saved, this group only';
  reset.addEventListener('click', () => change({ ...copyOf(trial), [id]: copyOf(saved[id]) }));
  const more = document.createElement('details');
  const rest = there.filter(([, , , , how]) => !how?.main);
  more.innerHTML = `<summary>${rest.length} more</summary>`;
  section.append(...there.filter(([, , , , how]) => how?.main).map((c) => makeControl(id, c)), more);
  more.append(...rest.map((c) => makeControl(id, c)));
  rows.push(() => {
    const moved = there.filter(([key]) => !same(trial[id][key], saved[id][key])).length;
    heading.lastChild.textContent = moved ? `${moved} changed` : '';
    reset.hidden = !moved;
  });
  $('groups').append(section);
}

// ---------------------------------------------------------------- versions put by

const versions = () => stored(KEPT.versions) ?? [];
function refreshVersions(pick = '') {
  const list = versions();
  $('trials').replaceChildren(new Option(list.length ? 'Versions kept' : 'No versions kept', ''), ...list.map(({ name }, i) => new Option(name, String(i))));
  $('trials').value = pick;
  $('drop').disabled = $('trials').value === '';
}
$('keep').addEventListener('click', () => {
  const list = versions();
  const name = $('version').value.trim() || `Version ${list.length + 1}`;
  list.push({ name, numbers: trial });
  store(KEPT.versions, list);
  $('version').value = '';
  refreshVersions(String(list.length - 1));
  say(`Kept as ${name}`);
});
$('trials').addEventListener('change', () => {
  const kept = versions()[$('trials').value];
  $('drop').disabled = !kept;
  if (kept) change(fit(kept.numbers) ?? trial);
});
$('drop').addEventListener('click', () => {
  const list = versions();
  list.splice(Number($('trials').value), 1);
  store(KEPT.versions, list);
  refreshVersions();
});

// ---------------------------------------------------------------- the buttons

function pillOf(holder, names, onPick) {
  for (const name of names) {
    const button = Object.assign(document.createElement('button'), { textContent: name });
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => onPick(name, button));
    holder.append(button);
  }
}
pillOf($('spots'), Object.keys(SPOTS), (name) => {
  if (name === 'Yard' && shown) {
    spot = 'Yard';
    run(); // only the yard knows how it frames itself
  }
  goTo(name);
});
pillOf($('views'), VIEWS.map(([name]) => name), (name) => {
  view = VIEWS.findIndex(([n]) => n === name);
  $('legend').textContent = VIEWS[view][1];
  $('legend').hidden = !VIEWS[view][1];
  for (const button of $('views').children) button.setAttribute('aria-pressed', String(button.textContent === name));
  if (shown) dress(shown);
});
$('views').firstChild.setAttribute('aria-pressed', 'true');
function setDay(next) {
  if (!Number.isFinite(next)) next = day;
  day = Math.min(200, Math.max(0, next));
  refreshPlace();
  run();
}
pillOf($('days'), DAYS.map(String), (name) => setDay(Number(name)));
$('day').addEventListener('change', () => setDay($('day').valueAsNumber));
$('seed').addEventListener('change', () => {
  seed = $('seed').value.trim() || '1';
  refreshPlace();
  run();
});
$('again').addEventListener('click', run);
$('hide').addEventListener('click', () => {
  hidden = !hidden;
  $('hide').setAttribute('aria-pressed', String(hidden));
  if (shown) dress(shown);
});
$('leak').addEventListener('click', () => {
  if (!shown) return;
  leakShut = !leakShut;
  shown.yard.tuning.shutLeak(leakShut);
  $('leak').setAttribute('aria-pressed', String(leakShut));
  where();
});
$('clear').addEventListener('click', () => shown && setClearing(!clearing));
$('clearAll').addEventListener('click', () => shown && clearAll());
for (const button of document.querySelectorAll('[data-on]')) button.addEventListener('click', () => shown && !running && runOn(Number(button.dataset.on)));
$('undo').addEventListener('click', () => step(undone, redone));
$('redo').addEventListener('click', () => step(redone, undone));
$('revert').addEventListener('click', () => change(copyOf(saved)));
$('save').addEventListener('click', save);
$('compare').addEventListener('pointerdown', (ev) => {
  ev.preventDefault();
  hold(true);
});
for (const type of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(type, () => hold(false));

function onKey(ev) {
  const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName) && ev.target.type !== 'range';
  if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'z' && !typing) {
    ev.preventDefault();
    if (ev.shiftKey) step(redone, undone);
    else step(undone, redone);
  } else if (ev.key === 'c' && !ev.metaKey && !ev.ctrlKey && !typing && !ev.repeat) hold(true);
  else if (ev.key === 'Escape') setClearing(false);
}
function onKeyUp(ev) {
  if (ev.key === 'c') hold(false);
}
window.addEventListener('keydown', onKey);
window.addEventListener('keyup', onKeyUp);

function refreshPlace() {
  $('day').value = day;
  $('seed').value = seed;
  for (const button of $('days').children) button.setAttribute('aria-pressed', String(Number(button.textContent) === day));
  store(KEPT.place, { seed, day });
}

function refresh() {
  for (const row of rows) row();
  const changed = !same(trial, saved);
  $('save').disabled = !changed;
  $('revert').disabled = !changed;
  $('compare').disabled = !changed;
  $('undo').disabled = !undone.length;
  $('redo').disabled = !redone.length;
  if (changed) store(KEPT.trial, trial);
  else localStorage.removeItem(KEPT.trial);
}

refreshVersions();
refreshPlace();
refresh();
goTo('Yard');
run();
