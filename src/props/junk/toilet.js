import * as THREE from 'three';
import { canvasTexture, rand } from '../../util.js';
import { madeOf, stains } from '../wear.js';
import { bar, finish, fitUV, loft, merge, place, roundedBox, settle, tint } from './kit.js';

export const meta = {
  name: 'toilet',
  ready: true,
  size: [0.9, 0.46, 0.7],
  leanDepth: 0,
  notes:
    'Tipped over on its side and part buried, the bowl opening turned toward +z and to the left, the cracked cistern lying behind it. No seat or lid.',
};

// Built standing: the bowl toward +z, the cistern behind it.
const CISTERN = { w: 0.4, d: 0.17, y0: 0.405, y1: 0.77, z: -0.25 };
const CRACK_X = 0.07; // where the cistern split, on its front

// --- the outlines the two halves are skinned over

// The pan, seen from above: an egg, longer toward the front.
const egg = (y, a, front, back, z = 0) =>
  Array.from({ length: 28 }, (_, i) => {
    const t = (i / 28) * Math.PI * 2;
    const s = Math.sin(t);
    return [a * Math.cos(t), y, z + (s > 0 ? front : back) * s];
  });

// The cistern, seen from above: a rectangle with eased corners. Returns the ring
// and the index of the point nearest the crack.
const CORNER = 0.03;
function oblong(y, grow = 0) {
  const { w, d, z } = CISTERN;
  const hx = w / 2 + grow;
  const hz = d / 2 + grow;
  const r = Math.max(0.006, CORNER + grow);
  const ring = [];
  // Round from the middle of the right side, by way of the front.
  const corner = (cx, cz, from) => {
    for (let k = 0; k <= 3; k++) {
      const t = from + (k / 3) * (Math.PI / 2);
      ring.push([cx + r * Math.cos(t), y, z + cz + r * Math.sin(t)]);
    }
  };
  const edge = (x0, z0, x1, z1, n) => {
    for (let k = 1; k < n; k++) ring.push([x0 + ((x1 - x0) * k) / n, y, z + z0 + ((z1 - z0) * k) / n]);
  };
  corner(hx - r, hz - r, 0);
  edge(hx - r, hz, -hx + r, hz, 9); // the front
  corner(-hx + r, hz - r, Math.PI / 2);
  edge(-hx, hz - r, -hx, -hz + r, 2);
  corner(-hx + r, -hz + r, Math.PI);
  edge(-hx + r, -hz, hx - r, -hz, 5);
  corner(hx - r, -hz + r, Math.PI * 1.5);
  edge(hx, -hz + r, hx, hz - r, 2);
  return ring;
}
const onFront = (p) => p[2] > CISTERN.z + CISTERN.d / 2 - 0.02;
const CRACK_AT = oblong(0).reduce((best, p, i, ring) => (onFront(p) && Math.abs(p[0] - CRACK_X) < Math.abs(ring[best][0] - CRACK_X) ? i : best), 4);
const CRACK_U = CRACK_AT / oblong(0).length;

// --- glaze

// One sheet for all of it. Top half: the cistern unrolled, outside below and
// inside above. Bottom half: the pan, from its foot at the bottom of the sheet
// up over the rim and down into the bowl. A clean strip between them.
const GLAZE = new THREE.MeshStandardMaterial({
  ...madeOf('ceramic'),
  roughness: 0.2,
  map: canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#eceae1';
    ctx.fillRect(0, 0, w, h);
    stains(ctx, w, h, { count: 9, size: 46, color: [170, 150, 112], alpha: 0.16 });
    const wash = (y0, y1, c0, c1) => {
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, c0);
      g.addColorStop(1, c1);
      ctx.fillStyle = g;
      ctx.fillRect(0, Math.min(y0, y1), w, Math.abs(y1 - y0));
    };
    const runs = (count, y0, y1, color) => {
      for (let i = 0; i < count; i++) {
        const x = Math.random() * w;
        const len = (y1 - y0) * rand(0.4, 1);
        const g = ctx.createLinearGradient(0, y0, 0, y0 + len);
        g.addColorStop(0, color);
        g.addColorStop(1, 'rgba(120, 80, 40, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(x, Math.min(y0, y0 + len), rand(2, 26), Math.abs(len));
      }
    };

    // Inside the cistern: years of hard water, and a tide line where it stood.
    wash(0, h * 0.1, 'rgba(96, 66, 36, 0.92)', 'rgba(150, 110, 62, 0.5)');
    ctx.fillStyle = 'rgba(70, 48, 28, 0.6)';
    ctx.fillRect(0, h * 0.07, w, 3);
    runs(30, h * 0.1, h * 0.02, 'rgba(82, 50, 24, 0.6)');
    // The crack: from the broken top edge down the front, weeping rust.
    const cx = CRACK_U * w;
    const bleed = ctx.createLinearGradient(cx - 14, 0, cx + 14, 0);
    bleed.addColorStop(0, 'rgba(150, 100, 50, 0)');
    bleed.addColorStop(0.5, 'rgba(150, 100, 50, 0.4)');
    bleed.addColorStop(1, 'rgba(150, 100, 50, 0)');
    ctx.fillStyle = bleed;
    ctx.fillRect(cx - 14, h * 0.24, 28, h * 0.25);
    for (const [width, color] of [[1.3, 'rgba(60, 50, 42, 0.8)'], [0.5, '#17130f']]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      let x = cx;
      ctx.moveTo(x, h * 0.1);
      for (let y = h * 0.12; y < h * 0.5; y += 9) {
        x += rand(-5, 5) + (cx - x) * 0.3;
        ctx.lineTo(x, y);
        // A branch now and then.
        if (width > 1 && Math.random() < 0.14) {
          const side = Math.random() < 0.5 ? -1 : 1;
          ctx.lineTo(x + side * rand(6, 16), y + rand(8, 22));
          ctx.moveTo(x, y);
        }
      }
      ctx.stroke();
    }
    // Rust from the handle and the fixings.
    runs(5, h * 0.25, h * 0.42, 'rgba(140, 84, 36, 0.4)');

    // The bowl: stained deeper the further down, streaked under the rim.
    wash(h * 0.72, h * 0.56, 'rgba(150, 112, 60, 0.05)', 'rgba(74, 48, 26, 0.95)');
    runs(16, h * 0.71, h * 0.57, 'rgba(120, 76, 34, 0.28)');
    ctx.fillStyle = '#1c1612';
    ctx.fillRect(0, h * 0.555, w, h * 0.012);
    // The foot: unglazed underneath, dirty where it met the floor.
    wash(h * 0.94, h, 'rgba(120, 100, 76, 0)', 'rgba(104, 88, 68, 0.9)');
    // The strip between is left clean.
    ctx.fillStyle = '#eceae1';
    ctx.fillRect(0, h * 0.505, w, h * 0.04);
  }),
});
const FITTINGS = new THREE.MeshStandardMaterial({ ...madeOf('steel'), roughness: 0.4, metalness: 0.55, vertexColors: true });

// --- porcelain

const TOILET = (() => {
  // The pan: foot, waist, bowl, over the rim and down inside to the trap.
  const pan = loft(
    [
      egg(0, 0.115, 0.2, 0.27, -0.03),
      egg(0.035, 0.118, 0.2, 0.27, -0.03),
      egg(0.13, 0.1, 0.165, 0.25, -0.02),
      egg(0.23, 0.128, 0.215, 0.22),
      egg(0.32, 0.168, 0.275, 0.2),
      egg(0.38, 0.182, 0.3, 0.2),
      egg(0.4, 0.182, 0.3, 0.2),
      egg(0.408, 0.17, 0.288, 0.19),
      egg(0.408, 0.136, 0.25, 0.135),
      egg(0.385, 0.125, 0.235, 0.12),
      egg(0.3, 0.113, 0.205, 0.1),
      egg(0.21, 0.078, 0.135, 0.07),
      egg(0.16, 0.04, 0.06, 0.04, 0.01),
    ],
    { capStart: true, capEnd: true },
  );
  fitUV(pan, 0, 0, 1, 0.44);

  // The cistern, open at the top now its lid is gone, with a wedge broken out of
  // the front edge where the crack starts.
  const { y0, y1 } = CISTERN;
  const broken = (ring, depth) =>
    ring.map((p) => (onFront(p) ? [p[0], p[1] - Math.max(0, depth - Math.abs(p[0] - CRACK_X) * 1.7), p[2]] : p));
  const cistern = loft([oblong(y0, -0.012), oblong(y0 + 0.014, -0.004), oblong((y0 + y1) / 2, 0), broken(oblong(y1, 0.004), 0.1), broken(oblong(y1, -0.01), 0.1), oblong(y0 + 0.03, -0.016)], {
    capStart: true,
    capEnd: true,
  });
  fitUV(cistern, 0, 0.5, 1, 1);

  // The shelf the cistern stands on, and the spigot at the back.
  const plain = (geo) => fitUV(geo, 0.05, 0.465, 0.95, 0.49);
  const shelf = plain(roundedBox(0.37, 0.075, 0.22, 0.025, 2).translate(0, 0.37, -0.25));
  const spigot = plain(new THREE.CylinderGeometry(0.052, 0.052, 0.09, 14).rotateX(Math.PI / 2).translate(0, 0.19, -0.31));

  const fittings = [
    // The flush handle, still on.
    tint(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 10).rotateX(Math.PI / 2).translate(-0.135, 0.705, CISTERN.z + CISTERN.d / 2 + 0.006), '#b4b8bc'),
    tint(bar([-0.135, 0.705, CISTERN.z + CISTERN.d / 2 + 0.014], [-0.06, 0.688, CISTERN.z + CISTERN.d / 2 + 0.02], 0.006, 6), '#b4b8bc'),
    // Holes where the seat was bolted on, rust round each.
    ...[-0.075, 0.075].flatMap((x) => [
      tint(place(new THREE.CircleGeometry(0.02, 10), [x, 0.4085, -0.165], [-Math.PI / 2, 0, 0]), '#7a4a26'),
      tint(place(new THREE.CircleGeometry(0.009, 8), [x, 0.4095, -0.165], [-Math.PI / 2, 0, 0]), '#14110f'),
    ]),
    // The dark of the waste pipe.
    tint(place(new THREE.CircleGeometry(0.04, 12), [0, 0.19, -0.3555], [0, Math.PI, 0]), '#14110f'),
  ];
  return { porcelain: merge(pan, cistern, shelf, spigot), fittings: merge(fittings) };
})();

export default function makeToilet() {
  const obj = new THREE.Group();
  const pose = new THREE.Group();
  pose.add(new THREE.Mesh(TOILET.porcelain, GLAZE), new THREE.Mesh(TOILET.fittings, FITTINGS));
  // Over on its side, the bowl turned to the front, well down in the sand.
  pose.rotation.set(0, rand(0.75, 1.05), rand(1.18, 1.3));
  obj.add(settle(pose, 0.07));
  return finish(obj, { sinkDepth: 0.4, footprint: 0.58 });
}
