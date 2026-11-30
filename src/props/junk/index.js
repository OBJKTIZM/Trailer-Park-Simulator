// Every finished piece of junk in this folder, found automatically: any file here
// that has a default export (the factory) and a `meta` with `ready: true`. Files
// whose names start with an underscore are work in progress and are skipped.
const modules = import.meta.glob(['./*.js', '!./kit.js', '!./index.js', '!./_*.js'], { eager: true });

export const JUNK_ASSETS = Object.entries(modules)
  .filter(([, module]) => typeof module.default === 'function' && module.meta?.ready)
  .map(([path, module]) => ({ file: path.slice(2), make: module.default, meta: module.meta }))
  .sort((a, b) => a.meta.name.localeCompare(b.meta.name));
