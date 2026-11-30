import * as THREE from 'three';
import { stains } from './textures.js';
import { canvasTexture, rand } from './util.js';

// The heap under the mailbox. The letters you can see are only the top of it:
// underneath is a mound of old, sodden paper that swells as more mail lands, and
// carries the loose letters up with it. Same trick as the mass inside the trash can.

const MAX_HEIGHT = 0.42;
const PAPERS = ['#f4f1e8', '#ece5cf', '#e6dcc0', '#c9a36c', '#d6e3ef', '#f1d3d9', '#fbfaf5', '#ddd6c4'];

// Cross-section of the mound: 1 at the middle, 0 at radius 1. Part rounded bell,
// part straight cone, so the top is a soft crown and the sides slope evenly down to
// the ground the way a heap of loose things does.
const profile = (d) => (d >= 1 ? 0 : 0.55 * (0.5 + 0.5 * Math.cos(Math.PI * d)) + 0.45 * (1 - d));
// How wide a heap of a given height spreads: about 35 degrees at its steepest.
const spreadOf = (height) => 0.28 + 1.05 * height;
// How far the mound reaches once it is as big as it gets.
export const MOUND_MAX_RADIUS = spreadOf(MAX_HEIGHT);

// Looking down on a heap of post: envelopes at every angle, pressed together and stained.
function paperTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#cfc6b0';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 380; i++) {
      ctx.save();
      ctx.translate(Math.random() * w, Math.random() * h);
      ctx.rotate(rand(0, Math.PI * 2));
      const ew = rand(26, 44);
      const eh = ew * rand(0.5, 0.62);
      // The shadow of the one above, then the envelope.
      ctx.fillStyle = 'rgba(40, 30, 20, 0.28)';
      ctx.fillRect(-ew / 2 + 1.5, -eh / 2 + 1.5, ew, eh);
      ctx.fillStyle = PAPERS[(Math.random() * PAPERS.length) | 0];
      ctx.fillRect(-ew / 2, -eh / 2, ew, eh);
      const kind = Math.random();
      if (kind < 0.45) {
        // Address lines and a stamp.
        ctx.fillStyle = 'rgba(50, 58, 70, 0.6)';
        for (let l = 0; l < 3; l++) ctx.fillRect(-ew * 0.1, -eh * 0.05 + l * 4, ew * rand(0.25, 0.4), 1.3);
        ctx.fillStyle = ['#c0392b', '#2c5f8a', '#3d7a4a', '#8e44ad'][(Math.random() * 4) | 0];
        ctx.fillRect(ew * 0.28, -eh * 0.38, ew * 0.14, eh * 0.3);
      } else if (kind < 0.75) {
        // The back: flap lines.
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(-ew / 2, -eh / 2);
        ctx.lineTo(0, eh * 0.1);
        ctx.lineTo(ew / 2, -eh / 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    // Damp, and dirtier toward the edge where it meets the ground.
    stains(ctx, w, h, { count: 26, size: 34, color: [120, 96, 60], alpha: 0.3 });
    stains(ctx, w, h, { count: 10, size: 26, color: [60, 50, 38], alpha: 0.3 });
    const edge = ctx.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w * 0.5);
    edge.addColorStop(0, 'rgba(90, 70, 46, 0)');
    edge.addColorStop(1, 'rgba(90, 70, 46, 0.6)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, w, h);
  });
}

export function createMailPile({ x, z }) {
  // A disc of rings, raised into a lumpy dome one unit high and one unit in radius.
  const geo = new THREE.RingGeometry(0.0001, 1, 48, 12).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const pz = pos.getZ(i);
    const d = Math.hypot(px, pz);
    const lumps = 0.5 * Math.sin(px * 8 + 1.1) * Math.cos(pz * 7 + 0.3) + 0.3 * Math.sin(px * 15 - pz * 12) + rand(-0.25, 0.25);
    pos.setY(i, profile(d) * (1 + 0.1 * lumps));
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: paperTexture(), roughness: 0.95 }));
  mesh.position.set(x, 0, z);
  mesh.rotation.y = rand(0, Math.PI * 2);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.visible = false;

  let height = 0;
  let radius = spreadOf(0);

  return {
    mesh,
    get radius() {
      return radius;
    },
    // Height of the mound's surface at a point on the ground.
    heightAt(px, pz) {
      return height * profile(Math.hypot(px - x, pz - z) / radius);
    },
    // Grow or shrink toward what `count` loose items call for.
    update(count, dt) {
      const wantHeight = Math.min(MAX_HEIGHT, 0.0052 * count);
      height += (wantHeight - height) * Math.min(1, dt * 1.5);
      radius = spreadOf(height);
      mesh.visible = height > 0.01;
      mesh.scale.set(radius, Math.max(height, 0.001), radius);
    },
    reset() {
      height = 0;
      radius = spreadOf(0);
      mesh.visible = false;
    },
  };
}
