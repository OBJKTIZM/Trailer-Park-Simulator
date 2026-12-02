// Checks the ground tuner (/ground.html) and the yard behind it, as someone using it would:
// it loads, every number in src/ground.json has a control, its yard is the plain yard,
// looks change at once and undo, a change to how things behave runs the yard again and
// putting it back gives the same yard, saving writes only what changed (and is put back
// afterwards), a wrong file is refused, the views work, and a cleared yard comes back clean.
//   node scripts/check-ground.mjs
// The dev server has to be running. It saves to src/ground.json once and puts the file
// back exactly as it was. Exits with 1 if anything failed.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { FINGERPRINT, openChrome, wait } from './chrome.mjs';

const GROUND = path.join(import.meta.dirname, '../src/ground.json');
const page = await openChrome();
let failed = 0;
const check = (ok, what, more = '') => {
  if (!ok) failed++;
  console.log(ok ? 'ok  ' : 'FAIL', what, more);
};
const inTuner = (expression) => page.ask(`shown.frame.contentWindow.eval(${JSON.stringify(expression)})`);
const settle = async () => {
  for (let i = 0; i < 300; i++) {
    if (await page.ask('!!window.shown && !shown.loading && document.getElementById("status").hidden !== false || /Saved|Kept|Day/.test(document.getElementById("status").textContent)').catch(() => false)) break;
    await wait(200);
  }
  await wait(600);
};
// Until the tuner shows a different yard from `before` (a rerun), or 60 s.
const rerun = async (before) => {
  for (let i = 0; i < 300 && (await page.ask(`window.shown === ${before} || !window.shown`).catch(() => true)); i++) await wait(200);
  await settle();
};
const setNumber = (label, value) =>
  page.ask(`(() => {
    const box = document.querySelector('input[aria-label=${JSON.stringify(`${label}, as a number`)}]');
    if (!box) throw new Error('no control: ${label}');
    box.value = ${value};
    box.dispatchEvent(new Event('change'));
  })()`);
const disabled = (id) => page.ask(`document.getElementById('${id}').disabled`);
const click = (id) => page.ask(`document.getElementById('${id}').click()`);

const fileBefore = readFileSync(GROUND, 'utf8');
try {
  // A fresh start: nothing kept from earlier tries.
  await page.go('ground.html');
  await wait(1500);
  await page.ask('localStorage.clear()');
  await page.go('ground.html');
  await settle();
  const status = await page.ask('document.getElementById("status")');
  check(!(await page.ask('document.getElementById("status").classList.contains("bad")')), 'the tuner loads', status ?? '');

  const counts = await page.ask(`(async () => {
    const numbers = await (await fetch('/__ground')).json();
    let keys = 0;
    for (const group of Object.values(numbers)) if (group && typeof group === 'object') keys += Object.keys(group).length;
    return [keys, document.querySelectorAll('#groups .control').length];
  })()`);
  check(counts[0] === counts[1], 'every number in ground.json has a control', `${counts[1]} controls, ${counts[0]} numbers`);

  const tunerYard = await inTuner(FINGERPRINT);

  // Looks: change at once, and undo, redo, back to saved.
  await setNumber('Ripple height', 0.9);
  check(!(await disabled('save')), 'a change to the look can be saved');
  await click('undo');
  check(await disabled('save'), 'undo puts it back');
  await click('redo');
  check(!(await disabled('save')), 'redo does it again');
  await page.ask(`document.getElementById('compare').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))`);
  check((await page.ask(`document.getElementById('compare').getAttribute('aria-pressed')`)) === 'true', 'holding shows what is saved');
  await page.ask(`window.dispatchEvent(new PointerEvent('pointerup'))`);
  await wait(300);
  check((await page.ask(`document.getElementById('compare').getAttribute('aria-pressed')`)) === 'false', 'letting go shows the trial again');
  await click('revert');
  check(await disabled('save'), 'back to saved');

  // Behaviour: runs the yard again, and putting it back gives the same yard.
  let before = await page.ask('window.shownAt = window.shown, "window.shownAt"');
  await setNumber('Bags leak', 0.3);
  await rerun(before);
  const changedYard = await inTuner(FINGERPRINT);
  check(changedYard !== tunerYard, 'a change to how things behave runs the yard again', changedYard);
  before = await page.ask('window.shownAt = window.shown, "window.shownAt"');
  await click('revert');
  await rerun(before);
  const backYard = await inTuner(FINGERPRINT);
  check(backYard === tunerYard, 'and putting it back gives the same yard', backYard);

  // Saving writes only the line that changed.
  await setNumber('Ripple height', 0.9);
  await click('save');
  await wait(1500);
  const fileAfter = readFileSync(GROUND, 'utf8');
  const changedLines = fileAfter.split('\n').filter((line, i) => line !== fileBefore.split('\n')[i]);
  check(changedLines.length === 1, 'saving writes only the line that changed', JSON.stringify(changedLines));
  writeFileSync(GROUND, fileBefore);
  await wait(2000);
  check(readFileSync(GROUND, 'utf8') === fileBefore, 'and ground.json is put back as it was');
  await settle();

  const refused = await page.ask(`fetch('/__ground', { method: 'POST', body: '{}' }).then((r) => r.status)`);
  check(refused === 400, 'a wrong file is refused', refused);

  // Views and hiding the trash.
  const views = await page.ask(`(() => {
    const out = [];
    for (const button of document.querySelectorAll('#views button')) {
      button.click();
      shown.yard.draw();
      out.push(shown.yard.renderer.getContext().getError());
    }
    document.querySelector('#views button').click();
    return out;
  })()`);
  check(views.every((e) => e === 0), 'every view draws', `${views.length} views`);
  await click('hide');
  check((await page.ask(`document.getElementById('hide').getAttribute('aria-pressed')`)) === 'true', 'hiding the trash');
  await click('hide');

  // Cleared, with the leak shut, the yard comes back clean in time.
  await click('clearAll');
  await click('leak');
  await wait(500);
  await inTuner('entropy.tuning.skipAhead(60)');
  const clean = await inTuner(`(() => {
    const e = entropy, w = e.terrain.mesh.geometry.attributes.aWet.array, n = w.length / 4, c = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) c[k] += w[i * 4 + k] > 0.1;
    const debris = Object.values(e.debris.counts()).reduce((a, b) => a + b, 0);
    return { share: c.map((v) => +(v / n * 100).toFixed(2)), things: e.sim.items.filter((i) => i.state !== 'gone').length, debris };
  })()`);
  check(clean.share.every((s) => s < 0.5) && clean.things === 0 && clean.debris === 0, 'cleared, leak shut, 60 days on: the ground is clean', JSON.stringify(clean));

  // Last, the plain yard at the tuner's day and seed is the yard the tuner showed.
  const place = await page.ask(`JSON.parse(localStorage.getItem('ground.place') || '{"seed":"1","day":4}')`);
  // Paused as the tuner's is (?tune), and played for 2 seconds of frames, as the tuner's
  // has been: what was still in the air when the days ran out lands. Time stands still.
  await page.yard(`?seed=${place.seed}&skip=${place.day}&tune`);
  await page.ask('for (let i = 0; i < 120; i++) entropy.step(1 / 60)');
  const plainYard = await page.ask(FINGERPRINT);
  // The shading in crevices must skip the grass, or it speckles (see post.js).
  const skips = await page.ask(`entropy.post.passes.occlusion.blendMaterial.fragmentShader.includes('tScene')`);
  check(skips, 'the shading in crevices skips the grass');
  check(plainYard === tunerYard, "the tuner's yard is the plain yard", `day ${place.day}, seed ${place.seed}: ${plainYard}`);
} catch (error) {
  failed++;
  console.log('FAIL', error.message);
} finally {
  if (readFileSync(GROUND, 'utf8') !== fileBefore) writeFileSync(GROUND, fileBefore);
  await page.close();
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exitCode = failed ? 1 : 0;
