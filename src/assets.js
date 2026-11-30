import { makeFridge, makeWasher } from './props/appliances.js';
import { makeMattress, makeTelevision, makeTrolley, makeTyre } from './props/junk.js';
import { JUNK_ASSETS } from './props/junk/index.js';
import { STRUCTURE_ASSETS } from './props/structures/index.js';
import { LEAN_DEPTH } from './layout.js';

// Everything that can be placed on the map, as many times as wanted, by the name the
// library knows it by:
//   { name, section, make(size), leans?, standIn?, size?, round?, scaleOnly? }
// `standIn` means there is no real model yet: it can be given a size, and the yard
// leaves it out.
export const SECTIONS = ['structures', 'junk', 'deliveries'];

const byName = (a, b) => a.name.localeCompare(b.name);
const junk = (name, make) => ({ name, make, section: 'junk', leans: name in LEAN_DEPTH });

export const ASSETS = [
  ...STRUCTURE_ASSETS.map((asset) => ({ ...asset, section: 'structures' })),
  ...[
    junk('tyre', makeTyre),
    junk('shopping trolley', makeTrolley),
    junk('mattress', makeMattress),
    junk('television', makeTelevision),
    ...JUNK_ASSETS.map((asset) => junk(asset.meta.name, asset.make)),
  ].sort(byName),
  { name: 'fridge crate', make: makeFridge, section: 'deliveries' },
  { name: 'washer crate', make: makeWasher, section: 'deliveries' },
];

export const assetNamed = (name) => ASSETS.find((asset) => asset.name === name);
