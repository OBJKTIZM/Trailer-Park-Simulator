// Checks one piece of small trash with no window and saves its contact sheet:
// the same as trash.shoot() in the library's console (src/props/trash/CHECKING.md).
// The dev server has to be running (npm run dev).
//
//   node scripts/check-trash.mjs motor-oil-jug
//   node scripts/check-trash.mjs motor-oil-jug --run batch-2 --with "jam jar,aerosol can"
//   node scripts/check-trash.mjs motor-oil-jug --check-only
//
// Prints the check as JSON and where the sheet went (shots/<run>/<file>.png).
// Exits 1 if a gate failed.
import { openChrome, wait } from './chrome.mjs';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args.splice(i, 2)[1];
};
const run = flag('--run') ?? 'latest';
const extra = (flag('--with') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const checkOnly = args.includes('--check-only');
const query = args.find((a) => !a.startsWith('--'));
if (!query) {
  console.error('say which piece: node scripts/check-trash.mjs <file or name>');
  process.exit(2);
}

// Saving any file in src/props/trash/ reloads the library page, so a check can lose
// its page halfway when someone else saves a piece. Try again when that happens.
async function once(page) {
  await page.go('library.html');
  for (let i = 0; i < 600 && !(await page.ask('!!window.trash').catch(() => false)); i++) await wait(100);
  if (!(await page.ask('!!window.trash'))) throw new Error('the library never came up: is the dev server running?');
  const q = JSON.stringify(query);
  const problems = await page.ask(`document.querySelector('#problems')?.textContent ?? ''`);
  let out;
  if (checkOnly) {
    out = await page.ask(`trash.check(${q})`);
  } else {
    const shot = await page.ask(`trash.shoot(${q}, { run: ${JSON.stringify(run)}, with: ${JSON.stringify(extra)} })`);
    out = { ...(await page.ask(`trash.check(${q})`)), saved: shot.saved };
  }
  if (problems.trim()) out.libraryProblems = problems.trim();
  return out;
}

const page = await openChrome();
let result;
try {
  for (let attempt = 1; ; attempt++) {
    try {
      result = await once(page);
      break;
    } catch (error) {
      const reloaded = /trash is not defined|Execution context was destroyed|Cannot find context|Inspected target navigated/.test(error.message);
      if (!reloaded || attempt >= 4) throw error;
      console.error(`the library reloaded mid-check (attempt ${attempt}); trying again`);
      await wait(1500);
    }
  }
} finally {
  await page.close();
}
console.log(JSON.stringify(result, null, 2));
process.exit(result.pass ? 0 : 1);
