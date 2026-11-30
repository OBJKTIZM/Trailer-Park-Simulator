// Where large things come to rest when they pile up on the ground.

// --- Boxes: columns on a grid, in the box pile's own frame (x/z, metres). The first
// column stands at its origin and the pile grows along -x.

const MAX_STACK = 2.5; // tallest a column of boxes may grow
const SPREAD = 0.5; // how much taller a near column gets before the next one out is used

// How much of a box is still above the sand.
export const showing = (item) => Math.max(0, item.size.h - item.sunk);

export function createPackageSites() {
  const sites = [];
  for (let col = 0; col < 12; col++) {
    // Two rows deep; the ground in front is left clear.
    for (const z of [0.02, -0.5]) sites.push({ x: -col * 0.54, z });
  }
  const near = (s) => Math.hypot(s.x, (s.z - 0.02) * 1.2);
  sites.sort((a, b) => near(a) - near(b));
  sites.forEach((site, rank) => (site.rank = rank));

  // Pick a column for a new box: close to the mailbox, not too tall, and
  // preferably not balancing a big box on a small one.
  function choose(stacked, item) {
    for (const site of sites) {
      site.height = 0;
      site.top = null;
    }
    for (const other of stacked) {
      if (other === item || !other.site) continue;
      other.site.height += showing(other);
      other.site.top = other;
    }
    let best = sites[0];
    let bestScore = Infinity;
    for (const site of sites) {
      let score = site.height + site.rank * SPREAD;
      if (site.top && site.top.size.w < item.size.w * 0.85) score += 0.7;
      if (site.height + item.size.h > MAX_STACK) score += 6;
      if (score < bestScore) {
        bestScore = score;
        best = site;
      }
    }
    return best;
  }

  return { choose, sites };
}

// --- Bags: a heap that wraps around one side of the trash can. Sites are offsets
// from the can's centre (metres), generated ring by ring as the heap grows. Each
// site holds at most one bag; upper sites rest on two ground-level neighbours.

const BAG_SPACING = 0.52;
const BAG_LIFT = 0.3; // how high a bag sits when it rests on two others

// `now()` gives the simulated time, used to leave a spot empty for a while after
// the sand has taken a bag from it.
// `allow(x, z)` can veto a spot (offsets from the can), e.g. to keep the heap clear
// of the fence.
export function createBagSites({ fromAngle, toAngle, firstRing = 0.78, now = () => 0, restAfterSinking = 70, allow = () => true }) {
  const sites = []; // in fill order
  const ground = [];
  const tops = [];
  let rings = 0;

  function addRing() {
    const radius = firstRing + rings * 0.5;
    const step = BAG_SPACING / radius;
    const count = Math.max(1, Math.floor((toAngle - fromAngle) / step) + 1);
    const fresh = [];
    for (let k = 0; k < count; k++) {
      const a = toAngle - k * step - (rings % 2) * step * 0.5;
      if (a < fromAngle - 0.01) break;
      const site = { x: Math.cos(a) * radius, z: Math.sin(a) * radius, level: 0, item: null, freeAt: 0 };
      if (allow(site.x, site.z)) fresh.push(site);
    }

    // A bag can sit in the saddle between two neighbours on the ground.
    const freshTops = [];
    const all = [...ground, ...fresh];
    for (const f of fresh) {
      for (const g of all) {
        if (g === f || Math.hypot(f.x - g.x, f.z - g.z) > BAG_SPACING * 1.2) continue;
        const top = { x: (f.x + g.x) / 2, z: (f.z + g.z) / 2, level: 1, supports: [f, g], item: null, freeAt: 0 };
        const crowded = [...tops, ...freshTops].some((t) => Math.hypot(t.x - top.x, t.z - top.z) < BAG_SPACING * 0.8);
        if (!crowded) freshTops.push(top);
      }
    }

    // Fill order: ground bags in turn, each upper bag as soon as both its supports exist.
    const placed = new Set(ground);
    for (const f of fresh) {
      sites.push(f);
      placed.add(f);
      for (const top of freshTops) {
        if (!top.listed && top.supports.every((s) => placed.has(s))) {
          top.listed = true;
          sites.push(top);
        }
      }
    }
    ground.push(...fresh);
    tops.push(...freshTops);
    rings++;
  }

  const solid = (site) => site.item && !site.item.sinking;

  // Give a new bag the first free spot, nearest the can first. Spots freed by
  // picking up or sinking get reused before the heap spreads further.
  function claim(item) {
    for (let i = 0; ; i++) {
      while (i >= sites.length) addRing(); // a ring can come up empty if it is all vetoed
      const site = sites[i];
      if (site.item || site.freeAt > now() || (site.level && !site.supports.every(solid))) continue;
      site.item = item;
      return site;
    }
  }

  function release(item) {
    const site = item.site;
    if (site?.item !== item) return;
    site.item = null;
    // Gone under rather than picked up: the hollow it leaves stays open for a while.
    if (item.sunk >= item.sinkDepth) site.freeAt = now() + restAfterSinking;
  }

  function reset() {
    for (const site of sites) {
      site.item = null;
      site.freeAt = 0;
    }
  }

  // Height of a bag's base. A bag on top of others comes down as they sink or go.
  function height(item) {
    const site = item.site;
    let y = 0;
    if (site.level) {
      for (const s of site.supports) {
        if (s.item) y += (BAG_LIFT / 2) * Math.max(0, 1 - s.item.sunk / s.item.sinkDepth);
      }
    }
    return y - item.sunk;
  }

  // Is another bag resting on this one?
  const loaded = (item) => tops.some((top) => top.item && top.supports.includes(item.site));

  return { claim, release, reset, height, loaded };
}
