import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const LAYOUT_FILE = fileURLToPath(new URL('./src/layout.json', import.meta.url));

// Lets the layout map (/layout.html) read and save src/layout.json while the dev
// server is running. Saving it reloads the yard in any open tab. Not in builds.
function layoutFile() {
  return {
    name: 'layout-file',
    apply: 'serve',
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
          if (!layout.fence || !layout.junk) throw new Error('not a layout');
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

// One thing per line, so a change to the layout reads as a small diff.
function format(layout) {
  const line = (value) => JSON.stringify(value).replace(/([:,])(?=\S)/g, '$1 ').replace(/^\{/, '{ ').replace(/\}$/, ' }');
  const rows = [];
  for (const [key, value] of Object.entries(layout)) {
    if (key === 'junk') {
      const inner = Object.entries(value).map(([name, spot]) => `    ${JSON.stringify(name)}: ${line(spot)}`);
      rows.push(`  "junk": {\n${inner.join(',\n')}\n  }`);
    } else {
      rows.push(`  ${JSON.stringify(key)}: ${line(value)}`);
    }
  }
  return `{\n${rows.join(',\n')}\n}\n`;
}

export default defineConfig({
  server: { port: 5183, strictPort: true },
  plugins: [layoutFile(), shotFiles()],
});
