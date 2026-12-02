import { easeIn } from './util.js';

// Where loose things come to rest on the ground. Nothing here is physics: an item
// picks the least crowded of a few possible landing spots, and if it still lands on
// top of something it rests at that thing's height instead of passing through it.
// Each item keeps its landing place in `item.rest`. `floor(spot)` is the height of
// whatever the items lie on at a spot: flat ground by default.

const OVERLAP = 0.75; // two items touch when closer than this fraction of their combined radii

const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const flat = () => 0;

// Height of whatever lies under `spot`: the floor, or an earlier item on it.
export function supportUnder(list, item, spot, floor) {
  let top = floor(spot);
  for (const other of list) {
    if (other === item) break; // only things that landed first can be underneath
    if (!other.rest || apart(other.rest, spot) > OVERLAP * (other.footR + item.footR)) continue;
    top = Math.max(top, other.rest.y - other.sunk + other.groundY);
  }
  return top;
}

// Choose a landing spot for `item` (already last in `list`) from `tries` candidates
// produced by `candidate()`, preferring room over crowding, and set item.rest.
export function land(list, item, candidate, tries = 8, floor = flat) {
  let best = null;
  let bestRoom = -Infinity;
  for (let k = 0; k < tries; k++) {
    const spot = candidate();
    let room = Infinity;
    for (const other of list) {
      if (other === item || !other.rest) continue;
      room = Math.min(room, apart(other.rest, spot) / (other.footR + item.footR));
    }
    if (room > bestRoom) {
      bestRoom = room;
      best = spot;
    }
    if (room > 1) break; // clear ground: good enough
  }
  best.y = supportUnder(list, item, best, floor) + item.groundY;
  item.rest = best;
  return best;
}

// After something has gone, let whatever was lying on it drop. Nothing is lifted: a
// piece lower than its support is buried there, and stays so.
export function settle(list, floor = flat) {
  for (const item of list) {
    if (!item.rest || item.sinking || item.pinned) continue; // pinned: wedged where it is
    const y = supportUnder(list, item, item.rest, floor) + item.groundY;
    if (y > item.rest.y - 1e-4) continue;
    item.rest.y = y; // a flight still heading here follows, since it holds this same vector
    if (item.state === 'resting') {
      item.pushLeg({ to: item.rest, quat: item.obj.quaternion.clone(), dur: 0.25, ease: easeIn });
    }
  }
}
