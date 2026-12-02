import { execFileSync } from 'node:child_process';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { loadavg } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build, defineConfig } from 'vite';

const LAYOUT_FILE = fileURLToPath(new URL('./src/layout.json', import.meta.url));

// Lets the map (/map.html) read and save src/layout.json while the dev server is
// running. Saving it reloads the yard in any open tab. Not in builds.
function layoutFile() {
  return {
    name: 'layout-file',
    apply: 'serve',
    // A new layout would otherwise reload every page there is, the map among them.
    // The pages that care are told instead (main.js, map-editor.js).
    handleHotUpdate({ file, server }) {
      if (file !== LAYOUT_FILE) return undefined;
      server.ws.send({ type: 'custom', event: 'layout-saved' });
      return [];
    },
    configureServer(server) {
      server.middlewares.use('/__layout', async (req, res) => {
        try {
          if (req.method === 'GET') {
            res.setHeader('Content-Type', 'application/json');
            res.end(await readFile(LAYOUT_FILE, 'utf8'));
            return;
          }
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.end();
            return;
          }
          let body = '';
          for await (const chunk of req) body += chunk;
          const layout = JSON.parse(body);
          // A tab left open from before the layout changed shape must not put it back.
          if (layout.version !== 2) throw new Error('made by an older map: reload the page');
          if (!layout.lot || !layout.fence || !Array.isArray(layout.things)) throw new Error('not a layout');
          await writeFile(LAYOUT_FILE, format(layout));
          res.end('saved');
        } catch (error) {
          res.statusCode = 400;
          res.end(String(error.message ?? error));
        }
      });
    },
  };
}

// Lets the ground tuner (/ground.html) read and save src/ground.json, the same way.
const GROUND_FILE = fileURLToPath(new URL('./src/ground.json', import.meta.url));

// The same numbers, each still a number, a colour, or three numbers.
function checkGround(next, now) {
  const kind = (v) => (Array.isArray(v) ? `${v.length} ${v.every(Number.isFinite)}` : typeof v === 'object' && v ? 'group' : typeof v);
  const same = (a, b, at) => {
    if (kind(a) !== kind(b)) throw new Error(`not right: ${at}`);
    if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`not a number: ${at}`);
    if (typeof a === 'string' && !/^#[0-9a-f]{6}$/.test(a)) throw new Error(`not a colour: ${at}`);
    if (kind(b) !== 'group') return;
    if (Object.keys(a).join() !== Object.keys(b).join()) throw new Error(`made by an older tuner: reload the page (${at})`);
    for (const key of Object.keys(b)) same(a[key], b[key], `${at} ${key}`);
  };
  same(next, now, 'ground');
  if (next.version !== now.version) throw new Error('made by another version: reload the page');
}

function groundFile() {
  return {
    name: 'ground-file',
    apply: 'serve',
    handleHotUpdate({ file, server, modules }) {
      if (file !== GROUND_FILE) return undefined;
      for (const module of modules) server.moduleGraph.invalidateModule(module);
      server.ws.send({ type: 'custom', event: 'ground-saved' });
      return [];
    },
    configureServer(server) {
      server.middlewares.use('/__ground', async (req, res) => {
        try {
          const now = await readFile(GROUND_FILE, 'utf8');
          if (req.method === 'GET') {
            res.setHeader('Content-Type', 'application/json');
            res.end(now);
            return;
          }
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.end();
            return;
          }
          let body = '';
          for await (const chunk of req) body += chunk;
          const next = JSON.parse(body);
          checkGround(next, JSON.parse(now));
          // One number to a line, and a colour's three on one.
          await writeFile(GROUND_FILE, `${JSON.stringify(next, null, 2).replace(/\[[^\]]*\]/g, (list) => JSON.stringify(JSON.parse(list)).replaceAll(',', ', '))}\n`);
          res.end('saved');
        } catch (error) {
          res.statusCode = 400;
          res.end(String(error.message ?? error));
        }
      });
    },
  };
}

// The map took over from these two pages.
function movedPages() {
  return {
    name: 'moved-pages',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!/^\/(layout|lot)\.html(\?|$)/.test(req.url ?? '')) return next();
        res.statusCode = 302;
        res.setHeader('Location', '/map.html');
        res.end();
      });
    },
  };
}

// Lets trash.shoot on the library page save its contact sheet and check result
// under shots/<run>/, which git ignores. Not in builds.
const RUNS = fileURLToPath(new URL('./shots/', import.meta.url));

function shotFiles() {
  return {
    name: 'shot-files',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__shot', async (req, res) => {
        try {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.end();
            return;
          }
          const run = String(req.headers['x-run'] ?? '');
          const file = String(req.headers['x-file'] ?? '');
          if (!/^[\w.-]{1,64}$/.test(run) || run.startsWith('.')) throw new Error('bad run name');
          if (!/^[\w-][\w.-]{0,80}\.(png|json)$/.test(file)) throw new Error('bad file name');
          let body = '';
          for await (const chunk of req) body += chunk;
          const data = file.endsWith('.png') ? Buffer.from(body.replace(/^data:image\/png;base64,/, ''), 'base64') : body;
          const dir = path.join(RUNS, run);
          await mkdir(dir, { recursive: true });
          await writeFile(path.join(dir, file), data);
          res.end(`shots/${run}/${file}`);
        } catch (error) {
          res.statusCode = 400;
          res.end(String(error.message ?? error));
        }
      });
    },
  };
}

// For /measure.html: keeps its results in reports/performance/, weighs a build, and lets
// it watch the graphics card in a yard loaded with ?measure. Not in builds.
const MEASURED = fileURLToPath(new URL('./reports/performance/', import.meta.url));

async function weigh() {
  const { output } = await build({ logLevel: 'silent', build: { write: false, chunkSizeWarningLimit: 1e6 } });
  const sizes = { script: 0, scriptCompressed: 0, total: 0 };
  for (const file of output) {
    const data = Buffer.from(file.code ?? file.source);
    sizes.total += data.length;
    if (file.type !== 'chunk') continue;
    sizes.script += data.length;
    sizes.scriptCompressed += gzipSync(data).length;
  }
  return sizes;
}

function git(...args) {
  return execFileSync('git', args, { cwd: path.dirname(fileURLToPath(import.meta.url)), encoding: 'utf8' }).trim();
}

function measuring() {
  return {
    name: 'measuring',
    apply: 'serve',
    transformIndexHtml(html, { originalUrl }) {
      if (!/[?&]measure\b/.test(originalUrl ?? '')) return undefined;
      return [{ tag: 'script', attrs: { type: 'module', src: '/src/measure-gl.js' }, injectTo: 'head-prepend' }];
    },
    configureServer(server) {
      // Finer clocks for these pages.
      server.middlewares.use((req, res, next) => {
        if (/^\/measure\.html|[?&]measure\b/.test(req.url ?? '')) {
          res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
          res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
        }
        next();
      });
      server.middlewares.use('/__measured', async (req, res) => {
        try {
          const name = decodeURIComponent((req.url ?? '').slice(1));
          if (name && !/^[\w-][\w.-]{0,60}$/.test(name)) throw new Error('bad name');
          res.setHeader('Content-Type', 'application/json');
          if (req.method === 'POST') {
            let body = '';
            for await (const chunk of req) body += chunk;
            await mkdir(MEASURED, { recursive: true });
            await writeFile(path.join(MEASURED, `${name}.json`), `${JSON.stringify(JSON.parse(body), null, 1)}\n`);
            res.end(JSON.stringify(`reports/performance/${name}.json`));
          } else if (name === 'build') {
            res.end(JSON.stringify({ ...(await weigh()), load: loadavg()[0], commit: git('rev-parse', '--short', 'HEAD'), changed: git('status', '--porcelain', '--', 'src', 'index.html', 'package.json') !== '' }));
          } else if (name) {
            res.end(await readFile(path.join(MEASURED, `${name}.json`), 'utf8'));
          } else {
            const files = await readdir(MEASURED).catch(() => []);
            res.end(JSON.stringify(files.filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))));
          }
        } catch (error) {
          res.statusCode = 400;
          res.end(JSON.stringify(String(error.message ?? error)));
        }
      });
    },
  };
}

// One thing per line, so a change to the layout reads as a small diff.
function format(layout) {
  const line = (value) => JSON.stringify(value).replace(/([:,])(?=\S)/g, '$1 ').replace(/^\{/, '{ ').replace(/\}$/, ' }');
  const rows = [];
  for (const [key, value] of Object.entries(layout)) {
    if (Array.isArray(value)) {
      rows.push(`  ${JSON.stringify(key)}: [\n${value.map((item) => `    ${line(item)}`).join(',\n')}\n  ]`);
    } else {
      rows.push(`  ${JSON.stringify(key)}: ${line(value)}`);
    }
  }
  return `{\n${rows.join(',\n')}\n}\n`;
}

export default defineConfig({
  server: { port: 5183, strictPort: true },
  plugins: [layoutFile(), groundFile(), movedPages(), shotFiles(), measuring()],
});
