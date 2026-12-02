// The small stuff left lying about: one file each (see README.md). Only pieces marked
// ready are used.
import * as bottleCap from './bottle-cap.js';
import * as paperScrap from './paper-scrap.js';
import * as cigaretteEnd from './cigarette-end.js';

// For the yard (src/debris.js): meta, shape() and, for some, scale().
export const DEBRIS = [bottleCap, paperScrap, cigaretteEnd].filter((piece) => piece.meta.ready);

// For the Library: name -> a function giving { obj, groundY }.
export const DEBRIS_LIBRARY = Object.fromEntries(DEBRIS.map((piece) => [piece.meta.name, piece.default]));
