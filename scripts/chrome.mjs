// A Chrome of its own with no window, driven over the DevTools protocol, for the
// checking scripts here. The dev server has to be running (npm run dev).
//   const page = await openChrome();          // or openChrome(5190) for another server
//   await page.yard('?seed=1&skip=4');        // the yard, its own loop stopped
//   const n = await page.ask('entropy.sim.items.length');
//   await page.close();
// PORT says where the dev server is (5183), CHROME where Chrome is, if not in the usual place.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const PORT = process.env.PORT ?? 5183;
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function openChrome(port = PORT) {
  const base = `http://localhost:${port}/`;
  const home = mkdtempSync(path.join(tmpdir(), 'check-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, '--no-first-run', '--window-size=1400,880', '--force-device-scale-factor=1', '--disable-renderer-backgrounding', 'about:blank']);
  const address = await new Promise((resolve, reject) => {
    let text = '';
    chrome.stderr.on('data', (data) => {
      text += data;
      const found = text.match(/ws:\/\/\S+/);
      if (found) resolve(found[0]);
    });
    chrome.on('error', () => reject(new Error(`no Chrome at ${CHROME}: say where it is with CHROME=`)));
  });
  const socket = new WebSocket(address);
  await new Promise((resolve) => (socket.onopen = resolve));
  let next = 1;
  let sessionId;
  const waiting = new Map();
  socket.onmessage = ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    const { resolve, reject } = waiting.get(id) ?? {};
    if (!resolve) return;
    waiting.delete(id);
    if (error) reject(new Error(error.message));
    else resolve(result);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      waiting.set(next, { resolve, reject });
      socket.send(JSON.stringify({ id: next++, method, params, sessionId }));
    });
  const ask = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  ({ sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }));
  await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 880, deviceScaleFactor: 1, mobile: false });
  await send('Page.enable');

  // Go to a page of the dev server.
  const go = async (page) => {
    await ask('window.entropy = undefined').catch(() => {});
    await send('Page.navigate', { url: base + page });
    for (let i = 0; i < 300; i++) {
      if (await ask(`location.href.startsWith(${JSON.stringify(base)}) && document.readyState === 'complete'`).catch(() => false)) break;
      await wait(100);
    }
  };
  // The yard at `query`, loaded, with its own loop stopped so frames come only when asked.
  let stopped = false;
  const yard = async (query = '') => {
    if (!stopped) await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.requestAnimationFrame = () => 0' });
    stopped = true;
    await go(query);
    for (let i = 0; i < 900 && !(await ask('!!window.entropy?.terrain').catch(() => false)); i++) await wait(200);
    await ask('entropy.started'); // its programs built, its own loop started: then stop it
    await ask('entropy.renderer.setAnimationLoop(null)');
  };
  const close = async () => {
    socket.close();
    chrome.kill();
    await new Promise((resolve) => chrome.once('exit', resolve));
    rmSync(home, { recursive: true, force: true, maxRetries: 5 });
  };
  return { ask, go, yard, close, send };
}

// The yard's fingerprint: everything lying in it (where, which way up, how old, how far
// sunk) and the live ground (heights, damp, stain, water, growth). The same seed and day
// must give the same fingerprint, whatever only changes the look.
export const FINGERPRINT = `(() => {
  const e = window.entropy;
  let h = 2166136261;
  const add = (n) => (h = Math.imul(h ^ (Math.round(n * 1e6) | 0), 16777619));
  for (const i of e.sim.items) {
    const { position: p, quaternion: q } = i.obj;
    for (const n of [p.x, p.y, p.z, q.x, q.y, q.z, q.w, i.age, i.sunk]) add(n);
  }
  const g = e.terrain.mesh.geometry.attributes;
  for (const n of g.position.array) add(n);
  for (const n of g.aWet.array) add(n);
  return (h >>> 0).toString(16);
})()`;
