// Is it the same yard? For a seed and some days, the yard's fingerprint (see chrome.mjs)
// and a few fixed views. With BEFORE= (the port of a second dev server running the code
// as it was) it compares the two: fingerprints, and the pictures pixel by pixel.
//   node scripts/same-seed.mjs [days,days] [seed]
//   BEFORE=5190 node scripts/same-seed.mjs 4,30 1
// A change that only moves code about (build order step 3) must give the same fingerprint
// and pictures within a level or two (the film grain). It needs the dev server(s) running.
import { FINGERPRINT, openChrome } from './chrome.mjs';

const [ages = '4,30', seed = '1'] = process.argv.slice(2);
const before = process.env.BEFORE;
const VIEWS = {
  usual: [[0.6, 1.3, 5.2], [0.1, 0, 0.5]],
  above: [[0.3, 6.5, 2.2], [0.3, 0, -0.2]],
  heap: [[3.6, 1.0, 1.4], [2.3, 0, -0.2]],
  boxes: [[-1.2, 1.1, 2.3], [-1.9, 0, 0.2]],
  fence: [[1.2, 0.9, 0.2], [0.6, 0.0, -1.7]],
};
const picture = (v) => `(() => {
  const e = entropy, { camera: c, controls: o } = e, v = ${JSON.stringify(v)};
  c.position.set(...v[0]); o.target.set(...v[1]); c.lookAt(...v[1]); c.updateMatrixWorld();
  e.post.enabled = true;
  // Shadows are redrawn every other frame: draw twice so they are fresh.
  e.renderer.shadowMap.needsUpdate = true; e.draw(); e.renderer.shadowMap.needsUpdate = true; e.draw();
  return e.renderer.domElement.toDataURL();
})()`;

// Pictures compared in the page: the share of pixels that differ by more than 2, 10 and
// 40 levels in 255, and the most any differs.
const DIFF = (a, b) => `(async () => {
  const load = (url) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = url; });
  const [x, y] = await Promise.all([load(${JSON.stringify(a)}), load(${JSON.stringify(b)})]);
  const c = document.createElement('canvas'); c.width = x.width; c.height = x.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(x, 0, 0); const p = g.getImageData(0, 0, c.width, c.height).data;
  g.drawImage(y, 0, 0); const q = g.getImageData(0, 0, c.width, c.height).data;
  let n = 0, over2 = 0, over10 = 0, over40 = 0, most = 0;
  for (let i = 0; i < p.length; i += 4) {
    const d = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2]));
    n++; if (d > 2) over2++; if (d > 10) over10++; if (d > 40) over40++; if (d > most) most = d;
  }
  const pc = (k) => (k / n * 100).toFixed(2) + '%';
  return 'differ by more than 2: ' + pc(over2) + ', 10: ' + pc(over10) + ', 40: ' + pc(over40) + '; most ' + most;
})()`;

const now = await openChrome();
const afterViews = {};
for (const day of ages.split(',')) {
  await now.yard(`?seed=${seed}&skip=${day}`);
  afterViews[day] = { fingerprint: await now.ask(FINGERPRINT), views: {} };
  for (const [name, v] of Object.entries(VIEWS)) afterViews[day].views[name] = await now.ask(picture(v));
  console.log(`day ${day}: fingerprint ${afterViews[day].fingerprint}`);
}

if (before) {
  const then = await openChrome(before);
  let same = true;
  for (const day of ages.split(',')) {
    await then.yard(`?seed=${seed}&skip=${day}`);
    const fingerprint = await then.ask(FINGERPRINT);
    const match = fingerprint === afterViews[day].fingerprint;
    same &&= match;
    console.log(`\nday ${day}: before ${fingerprint}, now ${afterViews[day].fingerprint}: ${match ? 'the same yard' : 'NOT the same yard'}`);
    for (const [name, v] of Object.entries(VIEWS)) {
      const old = await then.ask(picture(v));
      console.log(`  ${name.padEnd(6)} ${await now.ask(DIFF(old, afterViews[day].views[name]))}`);
    }
  }
  await then.close();
  if (!same) process.exitCode = 1;
}
await now.close();
