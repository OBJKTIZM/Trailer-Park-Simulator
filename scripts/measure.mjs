// Takes the yard's numbers with nobody at the screen: opens /measure.html (the dev server
// has to be running) in a Chrome of its own, with no window, and keeps the result.
//   npm run measure -- <name> [days,days,...] [seed]
// A Chrome with no window is never slowed down for being out of sight. CHROME says where
// Chrome is, if not in the usual place. `-- <name> profile` also says which functions the
// processor's time goes on.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [name = '', ages = '0,1,4,30', seed = '1'] = process.argv.slice(2);
const PAGE = process.env.PAGE ?? 'http://localhost:5183/measure.html';
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const home = mkdtempSync(path.join(tmpdir(), 'measure-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, '--no-first-run', '--window-size=1700,1000', '--force-device-scale-factor=2', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', 'about:blank']);

const address = await new Promise((resolve, reject) => {
  let text = '';
  chrome.stderr.on('data', (data) => {
    text += data;
    const found = text.match(/ws:\/\/\S+/);
    if (found) resolve(found[0]);
  });
  chrome.on('exit', () => reject(new Error(`Chrome closed: ${text}`)));
  chrome.on('error', () => reject(new Error(`no Chrome at ${CHROME}: say where it is with CHROME=`)));
});
const socket = new WebSocket(address);
await new Promise((resolve) => (socket.onopen = resolve));
let next = 1;
const waiting = new Map();
socket.onmessage = ({ data }) => {
  const { id, result, error } = JSON.parse(data);
  const { resolve, reject } = waiting.get(id) ?? {};
  if (!resolve) return;
  waiting.delete(id);
  if (error) reject(new Error(error.message));
  else resolve(result);
};
let sessionId;
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    waiting.set(next, { resolve, reject });
    socket.send(JSON.stringify({ id: next++, method, params, sessionId }));
  });
async function ask(expression) {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}

// The functions the processor's time goes on while `doing` runs, most first.
async function profile(doing) {
  await send('Profiler.setSamplingInterval', { interval: 100 });
  await send('Profiler.start');
  await ask(doing);
  const { profile: p } = await send('Profiler.stop');
  const self = new Map();
  let all = 0;
  const byId = new Map(p.nodes.map((n) => [n.id, n.callFrame]));
  p.samples.forEach((id, i) => {
    const { functionName, url, lineNumber } = byId.get(id);
    const key = `${functionName || '(no name)'} ${url.split('/').pop().split('?')[0]}:${lineNumber + 1}`;
    self.set(key, (self.get(key) ?? 0) + p.timeDeltas[i]);
    all += p.timeDeltas[i];
  });
  return [...self].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([key, us]) => `${((us / all) * 100).toFixed(1).padStart(5)}%  ${key}`).join('\n');
}

try {
  const { targetId } = await send('Target.createTarget', { url: PAGE });
  ({ sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }));
  for (let i = 0; i < 100 && !(await ask('!!window.bench').catch(() => false)); i++) await new Promise((r) => setTimeout(r, 100));
  if (ages === 'profile') {
    await send('Profiler.enable');
    await ask(`bench.openYard('${seed}', 4).then((run) => { window.run = run; bench.timeDraws(run, 60); for (let i = 0; i < 120; i++) run.yard.step(1 / 60); })`);
    console.log(`Playing, 1200 steps\n${await profile('for (let i = 0; i < 1200; i++) run.yard.step(1 / 60)')}`);
    console.log(`\nDrawing, 300 frames\n${await profile('bench.timeDraws(run, 300)')}`);
  } else {
    const ticker = setInterval(async () => process.stderr.write(`${await ask("document.getElementById('log').textContent")}\n`), 10000);
    const result = await ask(`bench.measureAll(${JSON.stringify({ name, seed, ages: ages.split(',').map(Number) })})`);
    clearInterval(ticker);
    console.log(JSON.stringify(result.conditions));
    for (const age of Object.keys(result.ages)) console.log(age, 'days:', result.ages[age]['passes on: ms a frame, flat out'].toFixed(2), 'ms a frame');
    if (name) console.log(`kept as reports/performance/${name}.json`);
  }
} finally {
  socket.close();
  chrome.removeAllListeners('exit');
  chrome.kill();
  await new Promise((resolve) => chrome.once('exit', resolve));
  rmSync(home, { recursive: true, force: true, maxRetries: 5 });
}
