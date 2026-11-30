import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, pick, rand, TAU } from '../../util.js';
import { group } from '../common.js';

// CLEAN PRINT, for trying out shared weathering (reports/Shared weathering layer
// plan.md): dents are in the shape, but nothing here is faded, scratched, rusty or
// dirty. Each material says what it is made of in `userData.weather`.

export const meta = {
  name: 'aerosol can',
  ready: true,
  size: [0.2, 0.065, 0.065],
  lie: 'side',
  notes: 'Spray paint or deodorant, cap gone. Clean print: needs weathering on top. Three draws, one per kind of material.',
};

// Half the can from the base up to the valve cup, as [radius, height]. The
// nozzle on top of it brings the whole thing to 200 mm.
const PROFILE = [
  [0, -0.092], [0.028, -0.097], // hollow base
  [0.0315, -0.1], [0.0325, -0.095], [0.0308, -0.09], // bottom rim
  [0.0312, -0.062], [0.0312, -0.032], [0.0312, -0.002], [0.0312, 0.028], [0.0312, 0.054], // printed side
  [0.0325, 0.056], [0.0325, 0.06], // top seam
  [0.0285, 0.063], [0.024, 0.075], [0.014, 0.081], // domed top
  [0.0135, 0.086], [0, 0.085], // valve cup
];
const SEGMENTS = 12;

const kind = (weather, options) => {
  const material = new THREE.MeshStandardMaterial(options);
  material.userData.weather = weather;
  return material;
};

// How far along the profile each point is, 0..1: the texture's v, so that the
// print is not squashed where the profile turns in at the ends.
const ALONG = PROFILE.reduce((sum, [r, y], i) => {
  if (i === 0) return [0];
  const [pr, py] = PROFILE[i - 1];
  return [...sum, sum[i - 1] + Math.hypot(r - pr, y - py)];
}, []).map((d, _, all) => d / all[all.length - 1]);

// A dent is a shallow dish pressed into the side. The rims are stiff and stay round.
function canGeometry(dents) {
  const geo = new THREE.LatheGeometry(PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), SEGMENTS);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const j = i % PROFILE.length;
    uv.setY(i, ALONG[j]);
    if (j < 5 || j > 9) continue;
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const angle = Math.atan2(x, z);
    let depth = 0;
    for (const d of dents) {
      const around = Math.atan2(Math.sin(angle - d.angle), Math.cos(angle - d.angle)) * 0.0312;
      const off = Math.hypot(around / d.wide, (y - d.y) / d.tall);
      depth = Math.max(depth, d.depth * Math.max(0, 1 - off * off));
    }
    const s = 1 - depth / Math.hypot(x, z);
    pos.setXYZ(i, x * s, y, z * s);
  }
  // Rims and seams stay crisp, the round of the can stays smooth.
  return splitEnds(toCreasedNormals(geo, 0.7));
}

// Sort the triangles into two groups: 0 the printed side, 1 the bare tinplate ends.
function splitEnds(geo) {
  const bands = PROFILE.length - 1; // each is two triangles, six corners
  const runs = [[], []];
  for (let i = 0; i < geo.attributes.position.count; i++) {
    const band = Math.floor(i / 6) % bands;
    runs[band >= 4 && band < 9 ? 0 : 1].push(i);
  }
  geo.setIndex(runs.flat());
  geo.clearGroups();
  geo.addGroup(0, runs[0].length, 0);
  geo.addGroup(runs[0].length, runs[1].length, 1);
  return geo;
}

const dent = (angle, y, depth, wide = 0.024, tall = 0.034) => ({ angle: angle * TAU, y, depth, wide, tall });
const CAN_GEOS = [
  [dent(0.2, -0.03, 0.009)],
  [dent(0.7, 0.028, 0.008), dent(0.12, -0.06, 0.005)],
  [dent(0.45, -0.002, 0.013, 0.03, 0.045)],
  [dent(0.9, -0.032, 0.007, 0.02, 0.05), dent(0.35, 0.028, 0.007)],
].map(canGeometry);

const NOZZLE_GEO = mergeGeometries([
  new THREE.CylinderGeometry(0.0035, 0.0035, 0.007, 6, 1, true).translate(0, 0.0875, 0), // stem
  new THREE.CylinderGeometry(0.0078, 0.0092, 0.01, 8).translate(0, 0.095, 0), // button
  new THREE.BoxGeometry(0.006, 0.0042, 0.0042).translate(0.0095, 0.0955, 0), // spout
]);
const NOZZLE_MATS = ['#d9d4c6', '#34312e', '#a8463a'].map((color) => kind('plastic', { color, roughness: 0.55 }));

// ---------------------------------------------------------------- the printed tin

const W = 256;
const H = 256;
// Canvas row for a height on the can's side.
function row(y) {
  let i = 4;
  while (i < 9 && y > PROFILE[i + 1][1]) i++;
  const t = (y - PROFILE[i][1]) / (PROFILE[i + 1][1] - PROFILE[i][1]);
  return (1 - (ALONG[i] + (ALONG[i + 1] - ALONG[i]) * t)) * H;
}

const TINPLATE = kind('tinplate', { color: '#a9aaa4', roughness: 0.38, metalness: 0.75 });

const SKINS = [
  { base: '#b04a38', band: '#ded5bd', mark: '#2f2a28', brand: 'TINTRO', what: 'SPRAY PAINT', kindOf: 'GLOSS RED' },
  { base: '#4f8583', band: '#dcd8c8', mark: '#2c4660', brand: 'MORNA', what: 'DEODORANT', kindOf: 'SEA MIST' },
  { base: '#d0a23f', band: '#3a3733', mark: '#d9d0b6', brand: 'TINTRO', what: 'SPRAY PAINT', kindOf: 'MATT YELLOW' },
  { base: '#46618a', band: '#d6cfbb', mark: '#b5523c', brand: 'MORNA', what: 'DEODORANT', kindOf: 'COOL PINE' },
  { base: '#cfc9b8', band: '#6f8a58', mark: '#8c3f35', brand: 'TINTRO', what: 'SPRAY PAINT', kindOf: 'SATIN WHITE' },
].map(({ base, band, mark, brand, what, kindOf }) => {
  const map = canvasTexture(W, H, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const top = row(0.026);
    const bottom = row(-0.042);
    ctx.fillStyle = band;
    ctx.fillRect(0, top, w, bottom - top);
    ctx.fillStyle = mark;
    ctx.fillRect(0, top - 5, w, 3);
    ctx.fillRect(0, bottom + 2, w, 3);
    ctx.textAlign = 'center';
    // The same front on both faces, so one always shows.
    for (const x of [w * 0.25, w * 0.75]) {
      const text = (words, y, size, fill) => {
        ctx.font = `bold ${size}px sans-serif`;
        ctx.fillStyle = fill;
        ctx.fillText(words, x, y, 100);
      };
      // A burst of spray behind the brand.
      const mid = (top + bottom) / 2;
      ctx.fillStyle = base;
      ctx.beginPath();
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * TAU;
        const r = k % 2 ? 1 : 0.8;
        ctx.lineTo(x + Math.cos(a) * 54 * r, mid + Math.sin(a) * 30 * r);
      }
      ctx.fill();
      text(brand, mid + 9, 25, band);
      text(what, row(0.04), 11, band);
      text(kindOf, row(-0.06), 11, band);
      text('400 ml', row(-0.076), 9, band);
    }
    // Back seams: a warning diamond and a bar code.
    const seam = w * 0.5;
    const low = row(-0.068);
    ctx.fillStyle = '#e8e2d0';
    ctx.fillRect(seam - 11, low - 9, 22, 18);
    ctx.fillStyle = '#2a2724';
    for (let k = 0; k < 9; k++) ctx.fillRect(seam - 9 + k * 2, low - 7, k % 3 ? 1 : 1.5, 14);
    ctx.save();
    ctx.translate(seam, row(0.04));
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#e8e2d0';
    ctx.fillRect(-7, -7, 14, 14);
    ctx.strokeStyle = '#b8372a';
    ctx.lineWidth = 2;
    ctx.strokeRect(-6, -6, 12, 12);
    ctx.restore();
  });
  map.wrapS = THREE.RepeatWrapping; // the print wraps right round
  return kind('paintedSteel', { map, roughness: 0.45, metalness: 0.15 });
});

export default function makeAerosolCan() {
  const nozzle = new THREE.Mesh(NOZZLE_GEO, pick(NOZZLE_MATS));
  nozzle.rotation.y = rand(0, TAU);
  const obj = group(new THREE.Mesh(pick(CAN_GEOS), [pick(SKINS), TINPLATE]), nozzle);
  return { obj, groundY: 0.0325, lie: meta.lie };
}
