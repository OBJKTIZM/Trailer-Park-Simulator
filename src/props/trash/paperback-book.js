import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, TAU } from '../../util.js';

// A pulp paperback left out in the rain and dried in the sun: the pages swollen
// into a wavy wedge, the cover curled up off them, creased across and with a
// corner torn away. It lies shut, cover up, or splayed open face down. The
// print is clean: the shared weathering layer does the fading and the dirt.

export const meta = {
  name: 'paperback book',
  ready: true,
  size: [0.195, 0.058, 0.181],
  lie: 'flat',
  notes: 'Pulp paperback, rained on and dried: swollen pages, curled and creased cover, a corner torn off. Shut cover up, or splayed open face down. Three covers (western, romance, thriller). One mesh, two draws (card cover, paper pages).',
};

// ---------------------------------------------------------------- print atlas
// Where each panel sits in the 256 x 256 atlas: [left, top, width, height].

const ATLAS = 256;
const PANEL = {
  front: [0, 0, 124, 203],
  back: [124, 0, 104, 170],
  spine: [228, 0, 24, 203],
  inside: [124, 176, 104, 80], // the plain inside of the cover
};

// A point on a panel, u across it and v down it, both 0..1.
function uvOn(panel, u, v) {
  const [x, y, w, h] = PANEL[panel];
  return [(x + 0.5 + u * (w - 1)) / ATLAS, 1 - (y + 0.5 + v * (h - 1)) / ATLAS];
}

// ---------------------------------------------------------------- shape
// Built in millimetres and scaled to metres at the end. The spine runs along z,
// the head of the book toward -z. `fu` is how far across a cover is, 0 at the
// spine and 1 at the fore edge.

const W = 110; // the cover, across
const END = 90; // half its height
const BLOCK_END = 89; // half the height of the page block
const FUS = [0, 0.16, 0.4, 0.64, 0.84, 1];
const ZS = [-90, -60, -30, 0, 30, 60, 90];
const GAP = 0.8; // the least a cover stands off the pages
const LINES = 0.8; // how much of the page texture is edge lines

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = (t) => t * t * (3 - 2 * t);
const at = (p, uv) => ({ p, uv });

function soup() {
  const pos = [[], []]; // 0 card, 1 paper
  const uvs = [[], []];
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  // Each triangle is turned to face along `hint`; slivers are left out.
  const tri = (g, a, b, c, hint) => {
    ab.subVectors(b.p, a.p);
    ac.subVectors(c.p, a.p);
    const n = ab.cross(ac);
    if (n.length() < 0.05) return;
    if (n.dot(hint) < 0) [b, c] = [c, b];
    for (const k of [a, b, c]) {
      pos[g].push(k.p.x, k.p.y, k.p.z);
      uvs[g].push(...k.uv);
    }
  };
  const quad = (g, a, b, c, d, hint) => {
    tri(g, a, b, c, hint);
    tri(g, a, c, d, hint);
  };
  return { pos, uvs, tri, quad };
}

// How far the cover stands off the pages: curled up toward the fore edge, most
// at its corners, and bent up beyond a crease that runs across it.
function coverGap(c, fu, z) {
  const zf = z / END;
  let gap = GAP + c.curl * fu * fu * (1 + c.corner * zf * zf);
  if (c.creaseK) {
    const d = (z - creaseZ(c, fu)) * c.creaseDir;
    if (d > 0) gap += c.creaseK * d * smooth(Math.min(1, fu / 0.5));
  }
  return gap;
}
const creaseZ = (c, fu) => ZS[c.creaseRow] + c.skew * (fu - 0.5) * W;
const zAt = (c, j, fu) => (c.creaseK && j === c.creaseRow ? creaseZ(c, fu) : ZS[j]);

// The torn corner: grid points on the far side of the tear are pulled back onto
// it, a little ragged.
function tear(t, fu, z, k) {
  if (!t) return [fu, z];
  const ax = t.a * W;
  const az = t.end * END;
  const dx = W - ax;
  const dz = -t.end * t.b;
  const side = (px, pz) => (px - ax) * dz - (pz - az) * dx;
  const corner = side(W, az);
  const here = side(fu * W, z);
  if (here * corner <= 1e-6 * Math.abs(corner)) return [fu, z];
  const len2 = dx * dx + dz * dz;
  const s = THREE.MathUtils.clamp(((fu * W - ax) * dx + (z - az) * dz) / len2, 0, 1);
  // Back toward the cover that is left, by a ragged amount.
  const len = Math.sqrt(len2);
  const inward = -Math.sign(corner);
  const rag = [2.4, 0.5, 1.6, 0.9][k % 4];
  const nx = (dz / len) * inward;
  const nz = (-dx / len) * inward;
  return [(ax + dx * s + nx * rag) / W, az + dz * s + nz * rag];
}

// One half of a book: a block of pages between the curve `I` (its underside, or
// the open pages) and `C` (under the cover), with the cover over C. A shut book
// is one half with a back cover under I and a spine; an open book is two.
function half(s, h) {
  const m = (p) => v3(p.x * h.mirror, p.y, p.z);
  const n = h.n;
  const hint = (x, y, z) => m(v3(x, y, z));

  const block = (fu, v, z) => {
    const p = h.I(fu, z).lerp(h.C(fu, z), v);
    if (v === 0.5) {
      if (fu === 1) p.addScaledVector(h.udir, h.bulge);
      if (Math.abs(z) >= BLOCK_END) p.z += Math.sign(z) * 1.5 * (0.3 + 0.7 * fu);
    }
    return m(p);
  };
  const bz = (z) => (z * BLOCK_END) / END;
  const paperFace = [0.5, 0.97]; // a plain spot of the page texture

  // ---- the cover over C: printed outside, plain inside
  const c = h.cover;
  const node = (i, j) => {
    const [fu, z] = tear(c.tear, FUS[i], zAt(c, j, FUS[i]), i + j * 3);
    const p = h.C(fu, z).addScaledVector(n, coverGap(c, fu, z));
    const u = h.mirror > 0 ? fu : 1 - fu;
    return { p: m(p), uv: uvOn(h.panel, u, (z + END) / (2 * END)) };
  };
  const inside = uvOn('inside', 0.5, 0.5);
  for (let j = 0; j < ZS.length - 1; j++) {
    for (let i = 0; i < FUS.length - 1; i++) {
      const q = [node(i, j), node(i + 1, j), node(i + 1, j + 1), node(i, j + 1)];
      s.quad(0, ...q, hint(n.x, n.y, 0));
      s.quad(0, ...q.map((k) => at(k.p, inside)), hint(-n.x, -n.y, 0));
    }
  }

  // ---- the page block: the top page under the cover, the fore edge, head and tail
  const face = (fu, v, z) => at(block(fu, v, z), paperFace);
  for (let j = 0; j < ZS.length - 1; j++) {
    for (let i = 0; i < FUS.length - 1; i++) {
      const g = (a, b) => face(FUS[a], 1, bz(zAt(c, b, FUS[a])));
      s.quad(1, g(i, j), g(i + 1, j), g(i + 1, j + 1), g(i, j + 1), hint(n.x, n.y, 0));
      if (h.back) {
        const u = (a, b) => face(FUS[a], 0, bz(zAt(h.back, b, FUS[a])));
        s.quad(1, u(i, j), u(i + 1, j), u(i + 1, j + 1), u(i, j + 1), hint(-n.x, -n.y, 0));
      }
    }
  }
  const VS = [0, 0.5, 1];
  const edgeUV = (along, v) => [along, 0.02 + v * LINES];
  for (let j = 0; j < ZS.length - 1; j++) {
    for (let r = 0; r < 2; r++) {
      const e = (jj, rr) => at(block(1, VS[rr], bz(ZS[jj])), edgeUV((ZS[jj] + END) / (2 * END), VS[rr]));
      s.quad(1, e(j, r), e(j + 1, r), e(j + 1, r + 1), e(j, r + 1), hint(h.udir.x, h.udir.y, 0));
    }
  }
  for (const end of [-1, 1]) {
    for (let i = 0; i < FUS.length - 1; i++) {
      for (let r = 0; r < 2; r++) {
        const e = (ii, rr) => at(block(FUS[ii], VS[rr], end * BLOCK_END), edgeUV(FUS[ii], VS[rr]));
        s.quad(1, e(i, r), e(i + 1, r), e(i + 1, r + 1), e(i, r + 1), hint(0, 0, end));
      }
    }
  }

  // ---- shut: the back cover under I, and the flat spine
  if (h.back) {
    const b = h.back;
    const under = (i, j) => {
      const fu = FUS[i];
      const z = zAt(b, j, fu);
      const p = h.I(fu, z).addScaledVector(n, -coverGap(b, fu, z));
      return { p: m(p), uv: uvOn('back', 1 - fu, (z + END) / (2 * END)) };
    };
    for (let j = 0; j < ZS.length - 1; j++) {
      for (let i = 0; i < FUS.length - 1; i++) {
        const q = [under(i, j), under(i + 1, j), under(i + 1, j + 1), under(i, j + 1)];
        s.quad(0, ...q, hint(-n.x, -n.y, 0));
        s.quad(0, ...q.map((k) => at(k.p, inside)), hint(n.x, n.y, 0));
      }
    }
    const spine = (z, v) => {
      const p = v ? h.C(0, z).addScaledVector(n, GAP) : h.I(0, z).addScaledVector(n, -GAP);
      return at(m(p), uvOn('spine', v, (z + END) / (2 * END)));
    };
    for (let j = 0; j < ZS.length - 1; j++) {
      s.quad(0, spine(ZS[j], 0), spine(ZS[j + 1], 0), spine(ZS[j + 1], 1), spine(ZS[j], 1), hint(-1, 0, 0));
    }
  }
}

// Shut, cover up, lying on its back cover. The page block bows up toward the
// fore edge, more than the back cover does, and swells into a wavy wedge.
function shut(s, b) {
  const lift = (fu, z) => b.bow * fu * fu * (1 + 0.3 * (z / END) ** 2);
  const I = (fu, z) => v3(fu * W, GAP + lift(fu, z), z);
  const thick = (fu, z) => b.spine + b.swell * fu ** 1.5 + b.wave * Math.sin((z / END) * Math.PI * 1.3 + b.phase) * fu * fu;
  half(s, {
    mirror: 1,
    I,
    C: (fu, z) => I(fu, z).add(v3(0, thick(fu, z), 0)),
    n: v3(0, 1, 0),
    udir: v3(1, 0, 0),
    bulge: 2.5,
    panel: 'front',
    cover: b.front,
    // The back cover keeps nearer the ground than the pages bowing up off it.
    back: { curl: b.bow * 0.75, corner: 0.3, creaseK: 0 },
  });
}

// Splayed open, face down, spine up: two halves sloping from the spine to the
// ground, the front cover on the right as seen from above.
function open(s, b) {
  const a = THREE.MathUtils.degToRad(b.slope);
  const dir = v3(Math.cos(a), -Math.sin(a), 0);
  const n = v3(Math.sin(a), Math.cos(a), 0);
  const top = W * Math.sin(a) + b.fore * Math.cos(a); // the spine edge, above the ground
  const c0 = v3(b.spine / 2, top, 0);
  const foreFoot = c0.clone().addScaledVector(dir, W).addScaledVector(n, -b.fore);
  for (const [mirror, cover, panel, phase] of [[1, b.front, 'front', b.phase], [-1, b.backCover, 'back', b.phase + 2]]) {
    const C = (fu, z) =>
      c0.clone().addScaledVector(dir, fu * W).addScaledVector(n, b.wave * Math.sin((z / END) * Math.PI * 1.4 + phase) * fu * fu).setZ(z);
    // The open pages lie on the ground, the swollen block wedged up under the cover.
    const I = (fu, z) => v3(fu * foreFoot.x, 0, z);
    half(s, { mirror, I, C, n, udir: dir, bulge: 2.5, panel, cover });
  }
  // The spine across the top, a little arched, and the glued back of the block
  // under it at each end.
  const edge = c0.clone().addScaledVector(n, GAP);
  const rib = (x, y, z, u) => at(v3(x, y, z), uvOn('spine', u, (z + END) / (2 * END)));
  for (let j = 0; j < ZS.length - 1; j++) {
    const row = (z) => [rib(-edge.x, edge.y, z, 0), rib(0, edge.y + 1.6, z, 0.5), rib(edge.x, edge.y, z, 1)];
    const [a0, b0] = [row(ZS[j]), row(ZS[j + 1])];
    for (let k = 0; k < 2; k++) s.quad(0, a0[k], a0[k + 1], b0[k + 1], b0[k], v3(0, 1, 0));
  }
  for (const end of [-1, 1]) {
    const z = end * BLOCK_END;
    const plain = [0.5, 0.97];
    s.tri(1, at(v3(-c0.x, c0.y, z), plain), at(v3(c0.x, c0.y, z), plain), at(v3(0, 0, z), plain), v3(0, 0, end));
  }
}

function bookGeometry(shape) {
  const s = soup();
  if (shape.open) open(s, shape);
  else shut(s, shape);
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([...s.pos[0], ...s.pos[1]], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([...s.uvs[0], ...s.uvs[1]], 2));
  const cards = s.pos[0].length / 3;
  geo.addGroup(0, cards, 0);
  geo.addGroup(cards, s.pos[1].length / 3, 1);
  geo = toCreasedNormals(geo, THREE.MathUtils.degToRad(30));
  geo.computeBoundingBox();
  const centre = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-centre.x, -centre.y, -centre.z).scale(0.001, 0.001, 0.001);
  geo.computeBoundingBox();
  return { geo, groundY: geo.boundingBox.max.y };
}

// ---------------------------------------------------------------- shared shapes

const SHAPES = [
  {
    spine: 22, swell: 12, wave: 4.5, phase: 0.7, bow: 6,
    front: { curl: 15, corner: 0.6, creaseK: 0.24, creaseRow: 5, creaseDir: 1, skew: 0.28, tear: { end: -1, a: 0.62, b: 50 } },
  },
  {
    spine: 24, swell: 10, wave: 5, phase: 2.4, bow: 8,
    front: { curl: 22, corner: 0.3, creaseK: 0.17, creaseRow: 1, creaseDir: -1, skew: -0.3, tear: { end: 1, a: 0.7, b: 42 } },
  },
  {
    open: true, slope: 12, fore: 18, spine: 26, wave: 5.5, phase: 1.3,
    front: { curl: 17, corner: 0.5, creaseK: 0.2, creaseRow: 4, creaseDir: 1, skew: 0.3, tear: { end: -1, a: 0.66, b: 46 } },
    backCover: { curl: 13, corner: 0.8, creaseK: 0 },
  },
  {
    open: true, slope: 15, fore: 19, spine: 25, wave: 6, phase: 3.1,
    front: { curl: 13, corner: 0.9, creaseK: 0, tear: { end: 1, a: 0.6, b: 52 } },
    backCover: { curl: 19, corner: 0.4, creaseK: 0.18, creaseRow: 2, creaseDir: -1, skew: -0.25 },
  },
].map(bookGeometry);

// ---------------------------------------------------------------- the print

function words(ctx, text, x, y, size, fill, { max = 120, align = 'center', weight = 'bold', font = 'sans-serif' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y, max);
}

// Big lettering with an inked edge.
function title(ctx, text, x, y, size, fill, edge, { font = 'Georgia, serif', weight = 'bold', max = 112, line = 3 } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = line;
    ctx.strokeText(text, x, y, max);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y, max);
}

function poly(ctx, fill, points) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.closePath();
  ctx.fill();
}

function oval(ctx, x, y, rx, ry, fill, turn = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
  ctx.fill();
}

// The publisher's kestrel: a little bird in a roundel.
function kestrel(ctx, x, y, r, ink, ground) {
  oval(ctx, x, y, r, r, ink);
  oval(ctx, x, y, r * 0.8, r * 0.8, ground);
  poly(ctx, ink, [
    [x - r * 0.62, y - r * 0.1], [x - r * 0.1, y + r * 0.05], [x + r * 0.15, y - r * 0.4],
    [x + r * 0.35, y - r * 0.35], [x + r * 0.2, y + r * 0.1], [x + r * 0.55, y + r * 0.45],
    [x - r * 0.05, y + r * 0.3],
  ]);
}

// A block of blurb: bars of type, ragged on the right, in paragraphs.
function blurb(ctx, x, y, w, rows, ink, seed) {
  ctx.fillStyle = ink;
  for (let i = 0; i < rows; i++) {
    const s = Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453;
    const r = s - Math.floor(s);
    const last = i % 6 === 5;
    if (i % 6 === 0 && i) y += 2.5;
    const len = last ? w * (0.3 + r * 0.3) : w * (0.86 + r * 0.14);
    ctx.fillRect(x + (i % 6 === 0 ? 4 : 0), y + i * 4.6, len - (i % 6 === 0 ? 4 : 0), 1.7);
  }
}

function barcode(ctx, x, y, ink, paper) {
  ctx.fillStyle = paper;
  ctx.fillRect(x, y, 34, 22);
  ctx.fillStyle = ink;
  for (let i = 0, bx = x + 3; bx < x + 31; i++) {
    const bar = [0.8, 1.5, 0.8, 0.8, 2, 0.8, 1.2][i % 7];
    ctx.fillRect(bx, y + 3, bar, 13);
    bx += bar + [0.8, 0.8, 1.5, 0.8][i % 4];
  }
  words(ctx, '0 41729 06318 4', x + 17, y + 20.5, 4, ink, { max: 30, weight: 'normal' });
}

function inPanel(ctx, panel, draw) {
  const [x, y, w, h] = PANEL[panel];
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  draw(w, h);
  ctx.restore();
}

// Type up the spine: reads head to tail, its top toward the front cover.
function spineWords(ctx, text, along, size, fill, { font = 'sans-serif', weight = 'bold', max = 120, align = 'left' } = {}) {
  ctx.save();
  ctx.translate(12, along);
  ctx.rotate(Math.PI / 2);
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fill;
  ctx.fillText(text, 0, 0, max);
  ctx.restore();
}

const BOOKS = {
  western: {
    front(ctx, w, h) {
      const dark = '#2b1d17';
      // A sunset sky in four flat bands, the sun low in it.
      [['#bf5a35', 14], ['#cc7440', 64], ['#d8924d', 96], ['#e2b067', 120]].forEach(([fill, top]) => {
        ctx.fillStyle = fill;
        ctx.fillRect(0, top, w, h - top);
      });
      oval(ctx, 86, 130, 25, 25, '#eed6a0');
      // Far mesas, then the near ridge with the rider on it.
      poly(ctx, '#a05a3b', [[0, 142], [8, 129], [33, 129], [40, 139], [66, 141], [74, 133], [99, 133], [106, 142], [124, 144], [124, 156], [0, 156]]);
      poly(ctx, '#4e2e21', [[0, 152], [30, 143], [58, 147], [92, 161], [124, 168], [124, 203], [0, 203]]);
      const ink = '#22150f';
      oval(ctx, 37, 133, 9.5, 4.2, ink); // horse
      poly(ctx, ink, [[42, 131], [47, 122], [50.5, 123], [47, 133]]);
      poly(ctx, ink, [[46.5, 121.5], [54, 124.5], [53, 127], [46, 125]]);
      for (const lx of [29, 32.5, 40.5, 44]) ctx.fillRect(lx, 134, 1.7, 9.5);
      poly(ctx, ink, [[28, 131], [24, 139], [26.5, 139], [29.5, 133]]);
      poly(ctx, ink, [[34, 130], [35.5, 119], [39.5, 119], [40, 130]]); // rider
      oval(ctx, 37.6, 116.4, 2.1, 2.3, ink);
      ctx.fillRect(33.6, 114.2, 8, 1.3); // hat
      ctx.fillRect(35.4, 111.6, 4.4, 3);
      ctx.fillRect(37, 128, 2.2, 7);
      ctx.save();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(33, 125);
      ctx.lineTo(46, 117);
      ctx.stroke();
      ctx.restore();
      // A saguaro down the slope.
      ctx.fillStyle = '#3a2219';
      ctx.fillRect(101, 138, 4.5, 26);
      ctx.fillRect(95, 146, 3.5, 9);
      ctx.fillRect(95, 153, 8, 3);
      ctx.fillRect(108, 142, 3.5, 10);
      ctx.fillRect(103, 150, 7, 3);
      // Masthead, title, tag line, author.
      ctx.fillStyle = dark;
      ctx.fillRect(0, 0, w, 14);
      kestrel(ctx, 9, 7, 5, '#e2b25e', dark);
      words(ctx, 'KESTREL WESTERN', 17, 10, 6.5, '#e9d9b6', { align: 'left', max: 70 });
      words(ctx, '$4.99', w - 4, 10, 7, '#e2b25e', { align: 'right', max: 30 });
      title(ctx, 'THE DRY', w / 2, 38, 19, '#f2e4c4', dark);
      title(ctx, 'MESA', w / 2, 70, 34, '#f2e4c4', dark, { line: 4 });
      words(ctx, 'He rode in with nothing left to lose.', w / 2, 84, 6, dark, { font: 'Georgia, serif', weight: 'italic', max: 110 });
      ctx.fillStyle = dark;
      ctx.fillRect(0, 182, w, 21);
      words(ctx, 'WADE HOLLISTER', w / 2, 197, 11, '#e2b25e', { max: 112 });
    },
    back(ctx, w, h) {
      const dark = '#2b1d17';
      ctx.fillStyle = '#c4633a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = dark;
      ctx.fillRect(0, 0, w, 12);
      words(ctx, 'KESTREL WESTERN', w / 2, 8.5, 5.5, '#e9d9b6');
      words(ctx, 'THE LAW WAS', w / 2, 27, 9, dark, { font: 'Georgia, serif' });
      words(ctx, "A DAY'S RIDE AWAY", w / 2, 38, 9, dark, { font: 'Georgia, serif' });
      blurb(ctx, 10, 48, 84, 17, dark, 1);
      words(ctx, '"Hard as a horseshoe nail."', w / 2, 133, 5.5, '#f2e4c4', { weight: 'italic bold', font: 'Georgia, serif' });
      barcode(ctx, 62, 140, dark, '#f2ead8');
      words(ctx, '$4.99', 12, 152, 9, dark, { align: 'left' });
      words(ctx, 'U.S.A.', 12, 160, 5, dark, { align: 'left', weight: 'normal' });
    },
    spine(ctx, w, h) {
      ctx.fillStyle = '#2b1d17';
      ctx.fillRect(0, 0, w, h);
      kestrel(ctx, 12, 10, 6, '#e2b25e', '#2b1d17');
      spineWords(ctx, 'THE DRY MESA', 22, 11, '#f2e4c4', { font: 'Georgia, serif', max: 112 });
      spineWords(ctx, 'HOLLISTER', 142, 8, '#e2b25e', { max: 52 });
    },
  },
  romance: {
    front(ctx, w, h) {
      const wine = '#7a3546';
      ctx.fillStyle = '#dfb5a4';
      ctx.fillRect(0, 0, w, h);
      // The picture: a house at dusk, a woman in its lit doorway, willow over it.
      ctx.fillStyle = '#56648a';
      ctx.fillRect(11, 34, 102, 108);
      oval(ctx, 93, 48, 6, 6, '#e8dfc2');
      poly(ctx, '#3e3a4e', [[11, 70], [62, 50], [113, 70], [113, 76], [11, 76]]); // roof
      ctx.fillStyle = '#b48868';
      ctx.fillRect(11, 76, 102, 66);
      ctx.fillStyle = '#e4c983';
      ctx.fillRect(86, 88, 16, 18); // window
      ctx.fillStyle = '#8d6650';
      ctx.fillRect(93, 88, 2, 18);
      ctx.fillRect(86, 96, 16, 2);
      ctx.fillStyle = '#5a3a2e';
      ctx.fillRect(43, 84, 34, 58); // door frame
      ctx.fillStyle = '#efd08a';
      ctx.fillRect(47, 88, 26, 54); // light through the door
      const her = '#6b2b3d';
      oval(ctx, 60, 101, 3.6, 4.2, her); // head
      poly(ctx, her, [[56, 99], [57, 112], [60, 104]]); // hair
      poly(ctx, her, [[57.5, 105], [62.5, 105], [64, 116], [69, 142], [51, 142], [56, 116]]); // dress
      poly(ctx, her, [[62.5, 106], [68, 96], [69.5, 97], [64, 109]]); // arm on the frame
      ctx.fillStyle = '#8e6a58';
      ctx.fillRect(35, 138, 50, 4); // step
      ctx.strokeStyle = '#5c7350';
      ctx.lineWidth = 1.4;
      for (let k = 0; k < 9; k++) {
        const x = 12 + k * 4.2;
        ctx.beginPath();
        ctx.moveTo(x, 34);
        ctx.quadraticCurveTo(x + 6, 60 + k * 3, x + 2, 82 + (k % 3) * 14 - k * 1.5);
        ctx.stroke();
      }
      ctx.strokeStyle = wine;
      ctx.lineWidth = 2;
      ctx.strokeRect(10, 33, 104, 110);
      // Masthead, author, title, tag line.
      ctx.fillStyle = wine;
      ctx.fillRect(0, 0, w, 13);
      kestrel(ctx, 8, 6.5, 4.6, '#efd9cc', wine);
      words(ctx, 'KESTREL ROMANCE', 16, 9.5, 6, '#efd9cc', { align: 'left', max: 70 });
      words(ctx, '$4.99', w - 4, 9.5, 7, '#efd9cc', { align: 'right', max: 30 });
      words(ctx, 'CELESTE MARLOWE', w / 2, 27, 10, wine, { max: 110 });
      title(ctx, 'Summer at', w / 2, 161, 15, '#f6eadf', wine, { weight: 'italic bold', line: 3 });
      title(ctx, 'Willow Bend', w / 2, 183, 20, '#f6eadf', wine, { weight: 'italic bold', line: 3.5 });
      words(ctx, 'Some doors open only once.', w / 2, 197, 6, '#5a2434', { font: 'Georgia, serif', weight: 'italic' });
    },
    back(ctx, w, h) {
      const wine = '#7a3546';
      ctx.fillStyle = '#dfb5a4';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = wine;
      ctx.fillRect(0, 0, w, 12);
      words(ctx, 'KESTREL ROMANCE', w / 2, 8.5, 5.5, '#efd9cc');
      words(ctx, 'She came home', w / 2, 27, 9, wine, { font: 'Georgia, serif', weight: 'italic bold' });
      words(ctx, 'for one summer...', w / 2, 38, 9, wine, { font: 'Georgia, serif', weight: 'italic bold' });
      blurb(ctx, 10, 48, 84, 17, '#5a2434', 2);
      words(ctx, '"I wept, then I read it again."', w / 2, 133, 5.5, wine, { weight: 'italic bold', font: 'Georgia, serif' });
      barcode(ctx, 62, 140, '#2a1a1e', '#f6eee6');
      words(ctx, '$4.99', 12, 152, 9, wine, { align: 'left' });
      words(ctx, 'U.S.A.', 12, 160, 5, wine, { align: 'left', weight: 'normal' });
    },
    spine(ctx, w, h) {
      ctx.fillStyle = '#7a3546';
      ctx.fillRect(0, 0, w, h);
      kestrel(ctx, 12, 10, 6, '#efd9cc', '#7a3546');
      spineWords(ctx, 'Summer at Willow Bend', 22, 10, '#f6eadf', { font: 'Georgia, serif', weight: 'italic bold', max: 116 });
      spineWords(ctx, 'MARLOWE', 146, 8, '#efd9cc', { max: 50 });
    },
  },
  thriller: {
    front(ctx, w, h) {
      const night = '#1f2229';
      const red = '#b23a2f';
      const bone = '#ddd6c4';
      ctx.fillStyle = night;
      ctx.fillRect(0, 0, w, h);
      // A street lamp, its pool of light, a man in a hat and his long shadow.
      poly(ctx, '#3f4249', [[27, 96], [31, 96], [70, 176], [-12, 176]]);
      ctx.fillStyle = '#2c3038';
      ctx.fillRect(0, 172, w, 12); // wet street
      oval(ctx, 29, 176, 42, 6, '#4b4c4c');
      ctx.fillStyle = '#50545c';
      ctx.fillRect(18, 98, 3, 80); // post
      ctx.fillRect(18, 98, 12, 2);
      poly(ctx, '#e3d295', [[24, 96], [34, 96], [32, 102], [26, 102]]);
      const coat = '#0b0c0f';
      poly(ctx, '#121418', [[63, 177], [72, 177], [124, 188], [124, 196]]); // shadow
      poly(ctx, coat, [[60, 132], [72, 132], [76, 160], [73, 177], [69, 177], [67, 162], [65, 177], [61, 177], [58, 160]]);
      oval(ctx, 66, 126, 4, 4.6, coat);
      poly(ctx, coat, [[58.5, 123], [73.5, 123], [70, 121], [69, 116], [63, 116], [62, 121]]); // hat
      // Author big, title in red, tag line.
      words(ctx, 'THE NATIONAL BESTSELLER', w / 2, 10, 5.5, red, { max: 110 });
      words(ctx, 'R. K. BRANNIGAN', w / 2, 27, 13, bone, { max: 114 });
      title(ctx, 'NINE DAYS', w / 2, 55, 19, red, null, { font: 'Impact, "Arial Black", sans-serif', weight: '900' });
      title(ctx, 'DARK', w / 2, 88, 35, red, null, { font: 'Impact, "Arial Black", sans-serif', weight: '900' });
      words(ctx, '$4.99', w - 4, 108, 7, bone, { align: 'right', max: 30 });
      kestrel(ctx, 112, 116, 5, bone, night);
      words(ctx, 'The city never forgets.', w / 2, 197, 7, bone, { font: 'Georgia, serif', weight: 'italic' });
    },
    back(ctx, w, h) {
      const red = '#b23a2f';
      ctx.fillStyle = '#1f2229';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = red;
      ctx.fillRect(0, 0, w, 12);
      words(ctx, 'KESTREL THRILLER', w / 2, 8.5, 5.5, '#ddd6c4');
      words(ctx, 'NINE DAYS.', w / 2, 28, 10, red, { font: 'Impact, "Arial Black", sans-serif', weight: '900' });
      words(ctx, 'ONE WITNESS.', w / 2, 40, 10, red, { font: 'Impact, "Arial Black", sans-serif', weight: '900' });
      blurb(ctx, 10, 50, 84, 16, '#b9b2a2', 3);
      words(ctx, '"You will not sleep."', w / 2, 132, 6, '#ddd6c4', { weight: 'italic bold', font: 'Georgia, serif' });
      barcode(ctx, 62, 140, '#15171b', '#eeeae0');
      words(ctx, '$4.99', 12, 152, 9, '#ddd6c4', { align: 'left' });
      words(ctx, 'U.S.A.', 12, 160, 5, '#ddd6c4', { align: 'left', weight: 'normal' });
    },
    spine(ctx, w, h) {
      ctx.fillStyle = '#1f2229';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#b23a2f';
      ctx.fillRect(0, 0, w, 20);
      kestrel(ctx, 12, 10, 6, '#ddd6c4', '#b23a2f');
      spineWords(ctx, 'BRANNIGAN', 26, 10, '#ddd6c4', { max: 60 });
      spineWords(ctx, 'NINE DAYS DARK', 92, 11, '#b23a2f', { font: 'Impact, "Arial Black", sans-serif', weight: '900', max: 104 });
    },
  },
};

function drawBook(ctx, book) {
  inPanel(ctx, 'front', (w, h) => book.front(ctx, w, h));
  inPanel(ctx, 'back', (w, h) => book.back(ctx, w, h));
  inPanel(ctx, 'spine', (w, h) => book.spine(ctx, w, h));
  inPanel(ctx, 'inside', (w, h) => {
    ctx.fillStyle = '#ece6d6';
    ctx.fillRect(0, 0, w, h);
  });
}

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

const COVERS = Object.values(BOOKS).map((book) =>
  kind('card', { map: canvasTexture(ATLAS, ATLAS, (ctx) => drawBook(ctx, book)), roughness: 0.5 }),
);

// Cheap pulp paper. The edges show the sheets stacked; the top of the texture is
// plain, for the faces of the pages.
const PAGES = kind('paper', {
  roughness: 0.95,
  map: canvasTexture(
    64,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#e3d8bb';
      ctx.fillRect(0, 0, w, h);
      const lined = h * LINES;
      for (let y = h - lined; y < h; y += 1.6) {
        const s = Math.sin(y * 91.7) * 43758.5453;
        const r = s - Math.floor(s);
        ctx.fillStyle = r > 0.5 ? 'rgba(150, 134, 100, 0.35)' : 'rgba(250, 244, 226, 0.4)';
        ctx.fillRect(0, y, w, 0.5 + r * 0.6);
      }
    },
    2,
  ),
});

export default function makePaperbackBook() {
  const { geo, groundY } = pick(SHAPES);
  const obj = new THREE.Mesh(geo, [pick(COVERS), PAGES]);
  return { obj, groundY, lie: meta.lie };
}
