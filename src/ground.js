import SAVED from './ground.json';

// How the ground looks and behaves, as numbers. They are in ground.json, which the
// ground tuner (/ground.html) edits: see ground-controls.js for what each one does.
// Lengths are in metres and times in simulated seconds (48 of them to a day).
//
// The sand's shader has them as G_<group>_<name>. In the yard they are constants in it,
// which cost nothing. In the tuner's yard (?tune, on the dev server only) they are
// uniforms, so they can be changed while it runs.

const SHADED = ['sand', 'path', 'edges', 'textures'];

export const TUNING = import.meta.env.DEV && new URLSearchParams(location.search).has('tune');
// The tuner's yard starts from what is being tried, not from what is saved.
const trial = TUNING ? window.frameElement?.groundTrial : null;
export const GROUND = JSON.parse(JSON.stringify(trial ?? SAVED));

const named = [];
for (const group of SHADED) {
  for (const [key, value] of Object.entries(GROUND[group])) {
    if (typeof value !== 'string') named.push({ name: `G_${group}_${key}`, value });
  }
}
const real = (n) => (/[.e]/.test(String(n)) ? String(n) : `${n}.0`);
const written = (value) => (Array.isArray(value) ? `vec3(${value.map(real).join(', ')})` : real(value));
const typeOf = (value) => (Array.isArray(value) ? 'vec3' : 'float');

// The numbers the sand's shader uses, to go at the top of it.
export const GROUND_PARS = named.map(({ name, value }) => (TUNING ? `uniform ${typeOf(value)} ${name};` : `const ${typeOf(value)} ${name} = ${written(value)};`)).join('\n');

// ...and, in the tuner's yard, the uniforms they are.
export const groundUniforms = TUNING ? Object.fromEntries(named.map(({ name, value }) => [name, { value }])) : {};

// Change the numbers while the tuner's yard runs. `to` is the whole of ground.json.
export function setGround(to) {
  for (const [group, values] of Object.entries(to)) {
    if (typeof values !== 'object') continue;
    for (const [key, value] of Object.entries(values)) {
      GROUND[group][key] = value;
      const uniform = groundUniforms[`G_${group}_${key}`];
      if (uniform) uniform.value = value;
    }
  }
}
