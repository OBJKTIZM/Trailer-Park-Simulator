import { STAND_INS } from './stand-ins.js';

// Everything that can stand on the lot. Each has a stand-in to begin with; a file in
// this folder with a default export (the factory) and a `meta` with `ready: true`
// takes over from the stand-in of the same name, or is a new one. Files whose names
// start with an underscore are work in progress and are skipped.
const modules = import.meta.glob(['./*.js', '!./index.js', '!./stand-ins.js', '!./_*.js'], { eager: true });
const ready = Object.entries(modules)
  .filter(([, module]) => typeof module.default === 'function' && module.meta?.ready)
  .map(([path, module]) => ({ name: module.meta.name, size: module.meta.size, file: path.slice(2), make: module.default, standIn: false }));

export const STRUCTURE_ASSETS = [
  ...STAND_INS.map((standIn) => ready.find((asset) => asset.name === standIn.name) ?? { ...standIn, standIn: true }),
  ...ready.filter((asset) => !STAND_INS.some((standIn) => standIn.name === asset.name)),
];
