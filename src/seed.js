// ?seed=anything makes the yard repeatable: the same seed with the same ?skip= gives
// the same yard. Without it nothing here does anything.
//
// Math.random is swapped for a seeded one, so the pieces need no changes. It has to
// happen before they load, as many of them paint their textures then: main.js imports
// this file first.
//
// Everything that rolls for itself has numbers of its own, by name (see `rolls`). So
// what one thing uses up does not change what the next one gets, and a yard stays
// close to the same when the code changes: three.js uses Math.random to name every
// object it makes, and drawing uses some too.

const asked = new URLSearchParams(location.search).get('seed');
export const SEED = asked || null; // null when the yard is left to chance

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

// A small seeded random number generator (mulberry32).
function generator(name) {
  let a = hash(`${SEED} ${name}`);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const kept = new Map();

// Run `fn` with the numbers that belong to `name`. They carry on from where they were
// the last time, unless it is the `only` time: then nothing is kept for the next.
export function rolls(name, fn, only = false) {
  if (!SEED) return fn();
  let numbers = only ? generator(name) : kept.get(name);
  if (!numbers) kept.set(name, (numbers = generator(name)));
  const outer = Math.random;
  Math.random = numbers;
  try {
    return fn();
  } finally {
    Math.random = outer;
  }
}

// From here on, whatever does not roll for itself has these numbers.
export function carryOnWith(name) {
  if (SEED) Math.random = generator(name);
}

carryOnWith('the pieces loading');
