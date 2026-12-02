import * as THREE from 'three';
import { sketch, strip, fan, build, along, colour, PART } from './kit.js';

// What every grass is made of: a low tuft of fine leaves, and bare flowering stems
// rising well above it, each ending in the head that tells one grass from another.
// A species file passes the traits below; `random` (0..1) makes each specimen its own.
//
//   leaves      [fewest, most]          leaves in the tuft
//   leafLength  [shortest, longest]     metres
//   leafWidth   metres, half the width at the widest
//   lean, curl  [least, most]           radians: how far leaves lean out, and arch over
//   spread      metres round the root the leaves come from
//   leaf        [base, tip] colours
//   yellowed    share of leaves gone straw-coloured toward the tip
//   stems       [fewest, most], height [lowest, highest] metres
//   stem, head  colours
//   kind        the head: 'open', 'narrow', 'hanging', 'clusters', 'spike' or 'sedge'
//   headLength  share of the stem the head takes up

const STRAW = '#b4a57a';
const pick = (random, [a, b]) => a + random() * (b - a);

export function grass(random, t) {
  const s = sketch();
  const leafColour = along(...t.leaf);
  const yellowedColour = along(t.leaf[0], STRAW);
  const leaves = Math.round(pick(random, t.leaves) * 1.3);
  for (let k = 0; k < leaves; k++) {
    const r = Math.sqrt(random()) * t.spread;
    const a = random() * Math.PI * 2;
    const out = r / t.spread; // the outer leaves lean further
    const w = t.leafWidth * (0.7 + 0.3 * random());
    strip(s, {
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      yaw: a + (random() - 0.5) * 1.2,
      lean: pick(random, t.lean) * (0.6 + 0.6 * out),
      curl: pick(random, t.curl),
      length: pick(random, t.leafLength) * 1.45,
      segments: 4,
      up: 0.8,
      width: (u) => w * Math.min(1, 0.45 + 4 * u) * (1 - 0.92 * u ** 1.3),
      tint: random() < t.yellowed ? yellowedColour : leafColour,
    });
  }
  const stemColour = colour(t.stem);
  const headColour = colour(t.head);
  const stems = Math.round(pick(random, t.stems));
  for (let k = 0; k < stems; k++) {
    const yaw = random() * Math.PI * 2;
    const tall = pick(random, t.height);
    const options = {
      x: (random() - 0.5) * t.spread,
      z: (random() - 0.5) * t.spread,
      yaw,
      lean: 0.04 + random() * 0.22,
      curl: 0.08 + random() * 0.25,
      length: tall,
      segments: 8,
      width: () => 0.0011,
      tint: () => stemColour,
      part: PART.stalk,
      up: 0.85,
    };
    const line = strip(s, options);
    strip(s, { ...options, twist: Math.PI / 2 }); // crossed, so the stem shows from every side
    HEADS[t.kind](s, random, line, Math.round(8 * (1 - t.headLength)), headColour, t);
  }
  return build(s);
}

// A spikelet: a few triangles, any way round.
function spikelet(s, random, p, radius, tint, count = 3) {
  fan(s, {
    x: p.x,
    y: p.y,
    z: p.z,
    radius: radius * 1.7,
    count,
    facing: new THREE.Vector3(random() - 0.5, random() - 0.3, random() - 0.5),
    tint,
    part: PART.stalk,
    shape: (a) => 0.45 + 0.55 * Math.abs(Math.cos(a / 2)),
  });
}

// A fine branch off the stem at `from`, with spikelets along it. Returns its line.
function branch(s, random, from, { yaw, lean, curl, length }, tint, spikelets, size) {
  const line = strip(s, {
    x: from.x,
    y: from.y,
    z: from.z,
    yaw,
    lean,
    curl,
    length,
    segments: 2,
    width: () => 0.0006,
    tint: () => tint,
    part: PART.stalk,
    up: 0.85,
    bend: () => 1,
  });
  for (let k = 0; k < spikelets; k++) {
    const a = line[1].clone().lerp(line[2], k / Math.max(1, spikelets - 1));
    spikelet(s, random, a, size, tint);
  }
  return line;
}

const HEADS = {
  // Whorls of fine branches spreading from the top of the stem, lower ones longest.
  open(s, random, line, first, tint) {
    for (let n = first; n < line.length - 1; n++) {
      const f = (n - first) / Math.max(1, line.length - 1 - first);
      for (let b = 0; b < 2 + Math.floor(random() * 2); b++) {
        branch(s, random, line[n], { yaw: random() * Math.PI * 2, lean: (0.55 + random() * 0.5) * (1 - 0.4 * f), curl: 0.35, length: (0.04 + random() * 0.05) * (1 - 0.6 * f) }, tint, 3, 0.003);
      }
    }
    spikelet(s, random, line[line.length - 1], 0.003, tint);
  },
  // Short branches held close to the stem: a slim, dense head.
  narrow(s, random, line, first, tint) {
    for (let n = first; n < line.length; n++) {
      for (let b = 0; b < 2; b++) {
        branch(s, random, line[n], { yaw: random() * Math.PI * 2, lean: 0.18 + random() * 0.2, curl: 0.05, length: 0.012 + random() * 0.014 }, tint, 2, 0.0032);
      }
    }
  },
  // Long, fine stalks that droop, each with a broad flat spikelet hanging at its end.
  hanging(s, random, line, first, tint) {
    for (let n = first; n < line.length - 1; n++) {
      for (let b = 0; b < 2 + Math.floor(random() * 2); b++) {
        const twig = branch(s, random, line[n], { yaw: random() * Math.PI * 2, lean: 0.9 + random() * 0.5, curl: 0.9, length: 0.03 + random() * 0.03 }, tint, 0, 0);
        spikelet(s, random, twig[twig.length - 1], 0.0055, tint, 5);
      }
    }
  },
  // A few stiff branches, each ending in a dense ball of spikelets.
  clusters(s, random, line, first, tint) {
    const tip = line[line.length - 1];
    for (let k = 0; k < 4; k++) spikelet(s, random, tip.clone().add(new THREE.Vector3((random() - 0.5) * 0.012, (random() - 0.5) * 0.012, (random() - 0.5) * 0.012)), 0.005, tint, 4);
    for (let n = first; n < line.length - 2; n += 2) {
      const twig = branch(s, random, line[n], { yaw: random() * Math.PI * 2, lean: 0.6 + random() * 0.3, curl: 0.15, length: 0.035 + random() * 0.035 }, tint, 0, 0);
      const end = twig[twig.length - 1];
      for (let k = 0; k < 4; k++) spikelet(s, random, end.clone().add(new THREE.Vector3((random() - 0.5) * 0.01, (random() - 0.5) * 0.01, (random() - 0.5) * 0.01)), 0.0045, tint, 4);
    }
  },
  // Spikelets packed along one side of the top of the stem: a slim spike.
  spike(s, random, line, first, tint) {
    const side = random() * Math.PI * 2;
    for (let n = first; n < line.length - 1; n++) {
      for (let k = 0; k < 7; k++) {
        const p = line[n].clone().lerp(line[n + 1], k / 7);
        p.x += Math.cos(side) * 0.0025;
        p.z += Math.sin(side) * 0.0025;
        spikelet(s, random, p, 0.0035, tint);
      }
    }
  },
  // A slim dark spike at the top, and a few longer ones on short stalks hanging to the side.
  sedge(s, random, line, first, tint) {
    const top = line.length - 1;
    for (let k = 0; k < 5; k++) spikelet(s, random, line[top - 1].clone().lerp(line[top], k / 4), 0.0028, tint);
    for (let n = first; n < top - 1; n++) {
      strip(s, {
        x: line[n].x,
        y: line[n].y,
        z: line[n].z,
        yaw: random() * Math.PI * 2,
        lean: 1.2 + random() * 0.6,
        curl: 0.5,
        length: 0.03 + random() * 0.025,
        segments: 3,
        width: (u) => (u < 0.25 ? 0.0006 : 0.0028 * Math.sin(Math.PI * Math.min(1, (u - 0.25) / 0.75)) ** 0.4),
        tint: () => tint,
        part: PART.stalk,
        up: 0.3,
        bend: () => 1,
      });
    }
  },
};
