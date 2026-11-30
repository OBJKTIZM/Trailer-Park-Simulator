import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { madeOf, softDotTexture, stains, weatheredMaterial } from './props/wear.js';
import { canvasTexture, rand, smoothstep, TAU } from './util.js';
import { weatherLayer } from './weather-layer.js';
import { NEW_WEATHER } from './weather-mode.js';

// The house's water main, where it comes up through a small concrete pad: a loop of
// pipe with a meter, a shut-off valve and a garden tap. It starts to leak. First the tap drips, then it runs, then the valve joint lets go as well.
// Everything is driven by one number, the leak level (0 dry .. 1 pouring).

const SPOUT = new THREE.Vector3(0.15, 0.255, 0.19); // tip of the tap, out beyond the pad's front edge
const JOINT = new THREE.Vector3(0.045, 0.43, 0.02); // the valve's weeping joint
const SCALE = 1.3; // the pipework is modelled a little under size; this brings it up
const PAD_TOP = 0.05;
const PAD = { w: 0.62, d: 0.5, x: 0, z: -0.1 }; // the slab, in metres; the pipes stand near its front edge

const castsShadow = (mesh) => {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
};

export function createWaterMain({ x, z }) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const tube = (r, len) => new THREE.CylinderGeometry(r, r, len, 10);
  // Old galvanised pipe: more rust than zinc by now, stained where joints have
  // wept for years, and grimy toward the ground.
  const steel = weatheredMaterial(
    {
      w: 256,
      h: 256,
      base: [128, 132, 130],
      rough: 0.55,
      metal: 0.7,
      stain: [120, 84, 52],
      density: 6,
      size: 1.5,
      lo: 0.36,
      hi: 0.6,
      streaks: 0.9,
      grime: 0.7,
      haze: 0.12,
      scratches: 40,
    },
    madeOf('steel'),
  );
  // The hand wheels were red once; most of the paint has gone.
  const red = weatheredMaterial({ w: 128, h: 128, base: [150, 44, 34], rough: 0.6, metal: 0.35, density: 4, size: 1.4, lo: 0.4, hi: 0.62, haze: 0.1, scratches: 16 }, madeOf('paintedSteel'));
  const concrete = new THREE.MeshStandardMaterial({
    ...madeOf('concrete'),
    roughness: 1,
    map: canvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#a19c92';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2500; i++) {
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(60, 56, 50, 0.18)' : 'rgba(230, 226, 216, 0.18)';
        ctx.fillRect(Math.random() * w, Math.random() * h, rand(1, 3), rand(1, 3));
      }
      stains(ctx, w, h, { count: 8, size: 30, color: [70, 64, 54], alpha: 0.35 });
      stains(ctx, w, h, { count: 4, size: 26, color: [80, 96, 60], alpha: 0.3 }); // a little algae
      // Cracks.
      ctx.strokeStyle = 'rgba(40, 36, 32, 0.7)';
      for (let i = 0; i < 4; i++) {
        ctx.lineWidth = rand(0.6, 1.6);
        ctx.beginPath();
        let cx = rand(0, w);
        let cy = rand(0, h);
        ctx.moveTo(cx, cy);
        for (let k = 0; k < 7; k++) ctx.lineTo((cx += rand(-16, 16)), (cy += rand(6, 20)));
        ctx.stroke();
      }
    }),
  });

  // --- The pad: a slab that has settled a little out of level.
  const pad = castsShadow(new THREE.Mesh(new RoundedBoxGeometry(PAD.w, 0.36, PAD.d, 2, 0.025), concrete));
  pad.position.set(PAD.x, PAD_TOP - 0.18, PAD.z);
  pad.rotation.set(0.012, 0.03, -0.01);
  group.add(pad);

  // Everything but the pad hangs off this, so it can be scaled as one.
  const rig = new THREE.Group();
  rig.scale.setScalar(SCALE);
  group.add(rig);

  // --- The pipe loop: up, across, and back down, going well below the surface so
  // it still reaches the ground when the ground washes away.
  const pipes = [
    tube(0.021, 0.66).translate(-0.15, 0.09, 0),
    tube(0.021, 0.66).translate(0.15, 0.09, 0),
    tube(0.021, 0.3).rotateZ(Math.PI / 2).translate(0, 0.42, 0),
    new THREE.SphereGeometry(0.028, 10, 8).translate(-0.15, 0.42, 0),
    new THREE.SphereGeometry(0.028, 10, 8).translate(0.15, 0.42, 0),
    // Couplings.
    tube(0.028, 0.04).translate(-0.15, 0.1, 0),
    tube(0.028, 0.04).translate(0.15, 0.14, 0),
    tube(0.028, 0.035).rotateZ(Math.PI / 2).translate(-0.07, 0.42, 0),
    tube(0.028, 0.035).rotateZ(Math.PI / 2).translate(0.07, 0.42, 0),
    // Shut-off valve body and stem.
    new THREE.BoxGeometry(0.075, 0.062, 0.062).translate(0, 0.42, 0),
    tube(0.014, 0.085).translate(0, 0.49, 0),
    // Meter body, lying across the left-hand riser.
    tube(0.058, 0.075).rotateX(Math.PI / 2).translate(-0.15, 0.24, 0.02),
    // Garden tap on the right-hand riser: a stub forward, then the spout down.
    tube(0.014, SPOUT.z).rotateX(Math.PI / 2).translate(0.15, 0.3, SPOUT.z / 2),
    tube(0.013, 0.05).translate(SPOUT.x, SPOUT.y + 0.025, SPOUT.z),
    tube(0.006, 0.03).translate(0.15, 0.325, 0.06),
  ];
  rig.add(castsShadow(new THREE.Mesh(mergeGeometries(pipes), steel)));

  // Hand wheels: a big one on the valve, a small one on the tap.
  const wheel = (r) =>
    mergeGeometries([
      new THREE.TorusGeometry(r, r * 0.16, 6, 18).rotateX(Math.PI / 2),
      new THREE.BoxGeometry(r * 2, r * 0.16, r * 0.2),
      new THREE.BoxGeometry(r * 0.2, r * 0.16, r * 2),
    ]);
  rig.add(
    castsShadow(new THREE.Mesh(mergeGeometries([wheel(0.048).translate(0, 0.535, 0), wheel(0.024).translate(0.15, 0.342, 0.06)]), red)),
  );

  // The meter's dial.
  const dial = new THREE.Mesh(
    new THREE.CircleGeometry(0.05, 20),
    new THREE.MeshStandardMaterial({
      ...madeOf('glass'),
      roughness: 0.2,
      map: canvasTexture(96, 96, (ctx, w) => {
        const c = w / 2;
        ctx.fillStyle = '#e9e6da';
        ctx.fillRect(0, 0, w, w);
        ctx.fillStyle = '#1e1e1e';
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('0048217', c, c - 8);
        ctx.font = '8px sans-serif';
        ctx.fillText('m³', c, c + 4);
        ctx.strokeStyle = '#c0301f';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(c, c + 20);
        ctx.lineTo(c + 13, c + 9);
        ctx.stroke();
        ctx.strokeStyle = '#1e1e1e';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(c, c + 20, 14, 0, TAU);
        ctx.stroke();
        stains(ctx, w, w, { count: 5, size: 18, color: [120, 100, 60], alpha: 0.4 });
      }),
    }),
  );
  dial.position.set(-0.15, 0.24, 0.0585);
  rig.add(dial);

  // Old when it started leaking, and the leak makes it worse (see update).
  const layer = NEW_WEATHER ? weatherLayer(group, { seed: 31, span: 0.6 }) : null;
  layer?.rest(0, true); // most of each riser is underground

  // --- Water in motion.
  const water = new THREE.MeshStandardMaterial({ color: '#bcd6e0', roughness: 0.05, transparent: true, opacity: 0.7 });
  const drops = Array.from({ length: 4 }, (_, i) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), water);
    mesh.visible = false;
    rig.add(mesh);
    return { mesh, t: i / 4 };
  });
  // Once it is past dripping: a thin, wavering thread from the tap to the ground.
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1, 1, 8, 6, true).translate(0, -0.5, 0), water);
  stream.position.copy(SPOUT);
  stream.visible = false;
  rig.add(stream);
  // Where it lands.
  const splash = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: softDotTexture(32), color: '#e4f0f4', transparent: true, opacity: 0, depthWrite: false }),
  );
  splash.position.set(SPOUT.x, 0.03, SPOUT.z);
  rig.add(splash);
  // And, late on, a fine spray from the valve joint.
  const SPRAY = 36;
  const sprayPos = new Float32Array(SPRAY * 3);
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
  const spray = new THREE.Points(
    sprayGeo,
    new THREE.PointsMaterial({ color: '#dcecf2', size: 0.014, map: softDotTexture(16, 0.4), transparent: true, opacity: 0.8, depthWrite: false }),
  );
  spray.frustumCulled = false;
  spray.visible = false;
  rig.add(spray);
  const mist = Array.from({ length: SPRAY }, (_, i) => ({
    t: i / SPRAY,
    // Out and up toward the camera side, fanned.
    v: new THREE.Vector3(rand(-0.25, 0.45), rand(0.5, 1.1), rand(0.35, 0.9)),
  }));

  let clock = 0;

  return {
    group,
    // World position of the spot the tap's water falls on: open ground, clear of the pad.
    landing: new THREE.Vector3(x + SPOUT.x * SCALE, 0, z + SPOUT.z * SCALE),
    // Centre and reach of the pad, for planting round it.
    pad: { x: x + PAD.x, z: z + PAD.z, radius: Math.hypot(PAD.w, PAD.d) / 2 },

    // `surface` is the height of whatever is under the tap right now: ground, or the pool.
    update(level, dt, surface = 0) {
      clock += dt;
      if (layer) {
        layer.age.value = 0.45 + 0.15 * level;
        layer.place.set(0.35 + 0.35 * level, 0.5, 0);
      }
      const GROUND = surface / SCALE;
      const fall = SPOUT.y - GROUND;
      splash.position.y = GROUND + 0.02;

      // Drips come faster and faster until they join up.
      const dripping = level > 0.01 && level < 0.5;
      const period = THREE.MathUtils.lerp(1.8, 0.22, smoothstep(0, 0.5, level));
      for (const drop of drops) {
        drop.mesh.visible = false;
        if (!dripping) continue;
        drop.t = (drop.t + dt / (period * drops.length)) % 1;
        // Each drop hangs on the spout for most of its turn, then falls.
        const falling = (drop.t * drops.length) % drops.length;
        if (falling > 1) continue;
        const time = falling * period;
        const y = SPOUT.y - 4.9 * time * time;
        if (y < GROUND) continue;
        drop.mesh.visible = true;
        drop.mesh.position.set(SPOUT.x, y, SPOUT.z);
        drop.mesh.scale.set(1, 1.6, 1);
      }

      const running = smoothstep(0.42, 0.75, level);
      stream.visible = running > 0;
      if (stream.visible) {
        const width = 0.004 + 0.009 * running;
        stream.scale.set(width * (1 + 0.15 * Math.sin(clock * 31)), fall, width * (1 + 0.15 * Math.cos(clock * 27)));
      }
      splash.material.opacity = running * (0.35 + 0.15 * Math.sin(clock * 40));
      splash.scale.setScalar(0.05 + 0.07 * running);

      const spraying = smoothstep(0.68, 0.95, level);
      spray.visible = spraying > 0;
      if (spray.visible) {
        const shown = Math.round(SPRAY * spraying);
        for (let i = 0; i < shown; i++) {
          const p = mist[i];
          p.t = (p.t + dt / 0.5) % 1;
          const time = p.t * 0.5;
          sprayPos[i * 3] = JOINT.x + p.v.x * time;
          sprayPos[i * 3 + 1] = JOINT.y + p.v.y * time - 4.9 * time * time;
          sprayPos[i * 3 + 2] = JOINT.z + p.v.z * time;
        }
        sprayGeo.setDrawRange(0, shown);
        sprayGeo.attributes.position.needsUpdate = true;
      }
    },
  };
}
