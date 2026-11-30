import * as THREE from 'three';
import { softDotTexture } from './textures.js';
import { WIND } from './terrain.js';
import { easeOut, pick, rand, smoothstep, TAU } from './util.js';

// Signs of rot around the rubbish: flies and a faint haze of gas. Plus the puff of
// sand when something heavy lands. (What leaks out soaks into the sand: terrain.js.)

const MAX_FLIES = 110;
const GAS_PUFFS = 18;
const GAS_COLOR = new THREE.Color('#a3a66a');
const DUST_COLOR = new THREE.Color('#d9bf93');

export function createEffects(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const soft = softDotTexture(64);

  // ---------------------------------------------------------------- flies

  const flyPositions = new Float32Array(MAX_FLIES * 3);
  const flyGeo = new THREE.BufferGeometry();
  flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPositions, 3));
  flyGeo.setDrawRange(0, 0);
  const flyPoints = new THREE.Points(
    flyGeo,
    new THREE.PointsMaterial({ color: 0x15150f, size: 0.022, map: softDotTexture(32, 0.5), alphaTest: 0.35, transparent: true }),
  );
  flyPoints.frustumCulled = false;
  group.add(flyPoints);

  const flies = Array.from({ length: MAX_FLIES }, () => ({
    center: new THREE.Vector3(),
    placed: false,
    which: Math.random(), // which anchor it hangs around
    reach: rand(0.15, 0.5),
    hover: rand(0.35, 0.95),
    f: Array.from({ length: 5 }, () => rand(2.2, 6.5)),
    p: Array.from({ length: 5 }, () => rand(0, TAU)),
  }));
  let flyTime = 0;
  let flyCount = 0;

  function updateFlies(dt, anchors, wanted) {
    flyTime += dt;
    if (!anchors.length) wanted = 0;
    flyCount += (Math.min(MAX_FLIES, wanted) - flyCount) * Math.min(1, dt * 0.4);
    const shown = Math.round(flyCount);
    for (let i = 0; i < shown; i++) {
      const fly = flies[i];
      const anchor = anchors[Math.min(anchors.length - 1, (fly.which * anchors.length) | 0)];
      if (fly.placed) fly.center.lerp(anchor, Math.min(1, dt * 1.2));
      else fly.center.copy(anchor);
      fly.placed = true;
      const t = flyTime;
      const { f, p, reach } = fly;
      flyPositions[i * 3] = fly.center.x + Math.sin(t * f[0] + p[0]) * reach + Math.sin(t * f[3] * 2.3 + p[3]) * reach * 0.3;
      flyPositions[i * 3 + 1] = fly.center.y + fly.hover + Math.sin(t * f[1] + p[1]) * 0.14 + Math.sin(t * f[4] * 2.1 + p[4]) * 0.05;
      flyPositions[i * 3 + 2] = fly.center.z + Math.cos(t * f[2] + p[2]) * reach + Math.cos(t * f[4] * 1.9 + p[0]) * reach * 0.3;
    }
    for (let i = shown; i < MAX_FLIES; i++) flies[i].placed = false;
    flyGeo.setDrawRange(0, shown);
    flyGeo.attributes.position.needsUpdate = true;
  }

  // ---------------------------------------------------------------- gas

  const gas = Array.from({ length: GAS_PUFFS }, () => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: soft, color: GAS_COLOR, transparent: true, opacity: 0, depthWrite: false }),
    );
    sprite.visible = false;
    sprite.renderOrder = 2;
    group.add(sprite);
    return { sprite, age: rand(0, 10), life: rand(1, 10), size: 1, alive: false };
  });

  function updateGas(dt, anchors, strength, dayness) {
    for (const g of gas) {
      g.age += dt;
      if (g.age > g.life) {
        // Start again over a different bag.
        g.alive = anchors.length > 0 && strength > 0.01;
        g.age = 0;
        g.life = rand(7, 12);
        g.size = rand(0.7, 1.15);
        if (g.alive) {
          g.sprite.position.copy(pick(anchors)).add(new THREE.Vector3(rand(-0.35, 0.35), rand(0.12, 0.4), rand(-0.35, 0.35)));
        }
      }
      g.sprite.visible = g.alive;
      if (!g.alive) continue;
      const k = g.age / g.life;
      g.sprite.position.y += dt * 0.025;
      g.sprite.position.x += dt * 0.05; // a breath of wind
      // Wide and low: it hangs over the heap rather than rising off it.
      const w = g.size * (1.2 + 0.9 * k);
      g.sprite.scale.set(w, w * 0.5, 1);
      g.sprite.material.opacity = Math.sin(Math.PI * k) * 0.07 * strength;
      g.sprite.material.color.copy(GAS_COLOR).multiplyScalar(0.06 + 0.94 * dayness);
    }
  }

  // ---------------------------------------------------------------- dust

  const dust = Array.from({ length: 16 }, () => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: soft, color: DUST_COLOR, transparent: true, opacity: 0, depthWrite: false }),
    );
    sprite.visible = false;
    sprite.renderOrder = 2;
    group.add(sprite);
    return { sprite, age: 1, life: 1, from: new THREE.Vector3(), dir: new THREE.Vector3(), size: 1 };
  });

  // A ring of sand kicked outward from an impact at `at`.
  function puff(at, size = 1) {
    dust.forEach((d, i) => {
      const a = (i / dust.length) * TAU + rand(-0.2, 0.2);
      d.age = 0;
      d.life = rand(0.9, 1.5);
      d.size = size * rand(0.5, 0.9);
      d.from.copy(at).setY(0.1);
      d.dir.set(Math.cos(a), 0, Math.sin(a)).multiplyScalar(size * rand(0.7, 1.2));
    });
  }

  function updateDust(dt, dayness) {
    for (const d of dust) {
      if (d.age >= d.life) {
        d.sprite.visible = false;
        continue;
      }
      d.age += dt;
      const k = Math.min(1, d.age / d.life);
      d.sprite.visible = true;
      d.sprite.position.copy(d.from).addScaledVector(d.dir, easeOut(k));
      d.sprite.position.y += 0.4 * k * d.size;
      d.sprite.scale.setScalar(d.size * (0.5 + 1.1 * k));
      d.sprite.material.opacity = (1 - k) * 0.5;
      d.sprite.material.color.copy(DUST_COLOR).multiplyScalar(0.3 + 0.7 * dayness);
    }
  }

  // ---------------------------------------------------------------- wind

  // Sand in the air: soft motes streaming low over the ground, thick in a gust.
  const MOTES = 170;
  const AREA = { x0: -7.5, x1: 6.5, z0: -4.5, z1: 5 };
  const motePos = new Float32Array(MOTES * 3);
  const motes = Array.from({ length: MOTES }, () => ({
    x: rand(AREA.x0, AREA.x1),
    z: rand(AREA.z0, AREA.z1),
    y: rand(0.02, 0.06) + Math.random() ** 3 * 0.5, // mostly skimming, a few higher
    speed: rand(1.4, 3.6),
    phase: rand(0, TAU),
  }));
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({ color: DUST_COLOR, size: 0.075, map: soft, transparent: true, opacity: 0, depthWrite: false });
  const moteCloud = new THREE.Points(moteGeo, moteMat);
  moteCloud.frustumCulled = false;
  group.add(moteCloud);
  let moteTime = 0;

  function updateWind(dt, gust, dayness) {
    moteTime += dt;
    const width = AREA.x1 - AREA.x0;
    motes.forEach((m, i) => {
      const run = m.speed * (0.35 + 1.1 * gust) * dt;
      m.x += WIND.x * run;
      m.z += WIND.y * run;
      if (m.x > AREA.x1) {
        m.x -= width;
        m.z = rand(AREA.z0, AREA.z1);
      }
      if (m.z > AREA.z1) m.z = AREA.z0;
      if (m.z < AREA.z0) m.z = AREA.z1;
      motePos[i * 3] = m.x;
      motePos[i * 3 + 1] = m.y * (1 + 0.5 * Math.sin(moteTime * 2.3 + m.phase));
      motePos[i * 3 + 2] = m.z + 0.12 * Math.sin(moteTime * 1.1 + m.phase);
    });
    moteGeo.attributes.position.needsUpdate = true;
    moteMat.opacity = 0.5 * smoothstep(0.25, 0.9, gust);
    moteMat.color.copy(DUST_COLOR).multiplyScalar(0.3 + 0.7 * dayness);
  }

  // ---------------------------------------------------------------- frame

  const canTop = new THREE.Vector3();
  const anchors = [];

  // `bags`: bag items. `can`: the can's position. `fill`: how full the can is (0..1).
  // `loose`: trash on the ground. `gust`: how hard the wind is blowing (0..1).
  function update({ animDt, bags, can, fill, loose, dayness, gust = 0 }) {
    updateWind(animDt, gust, dayness);
    anchors.length = 0;
    for (const bag of bags) if (bag.state === 'resting') anchors.push(bag.obj.position);
    const resting = anchors.length;
    updateGas(animDt, anchors, smoothstep(3, 22, resting), dayness);

    // Flies also work the open can once there is something in it.
    if (fill > 0.25) anchors.push(canTop.set(can.x, 0.75, can.z));
    updateFlies(animDt, anchors, resting * 3.5 + fill * 10 + loose * 0.12);
    updateDust(animDt, dayness);
  }

  function reset() {
    flyCount = 0;
    for (const g of gas) {
      g.alive = false;
      g.sprite.visible = false;
    }
  }

  return { update, puff, reset };
}
