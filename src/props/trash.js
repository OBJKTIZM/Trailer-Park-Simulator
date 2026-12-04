import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { madeOf, PAINT_WEAR, stains, weatheredMaterial } from './wear.js';
import { canvasTexture, pick, rand, regroup, shadows, TAU } from '../util.js';
import { crumple, grimy, group } from './common.js';
import { MORE_TRASH, MORE_TRASH_KINDS } from './trashExtra.js';
import makeAerosolCan from './trash/aerosol-can.js';
import makeBrokenMug from './trash/broken-mug.js';
import makeCarrierBag from './trash/carrier-bag.js';
import makeCerealBox from './trash/cereal-box.js';
import makeCigarettePacket from './trash/cigarette-packet.js';
import makeEggCarton from './trash/egg-carton.js';
import makeEnamelPlate from './trash/enamel-plate.js';
import makeFlatFootball from './trash/flat-football.js';
import makeFoilTray from './trash/foil-tray.js';
import makeJamJar from './trash/jam-jar.js';
import makeJuiceBox from './trash/juice-box.js';
import makeOldShoe from './trash/old-shoe.js';
import makePaintTin from './trash/paint-tin.js';
import makePaintbrush from './trash/paintbrush.js';
import makeSprayBottle from './trash/spray-bottle.js';
import makeTeddyBear from './trash/teddy-bear.js';
import makeVideoCassette from './trash/video-cassette.js';
import makeYoghurtPot from './trash/yoghurt-pot.js';
import makeBaseballCap from './trash/baseball-cap.js';
import makeBeerBox from './trash/beer-box.js';
import makeDetergentJug from './trash/detergent-jug.js';
import makeFlipFlop from './trash/flip-flop.js';
import makeMilkJug from './trash/milk-jug.js';
import makeMotorOilJug from './trash/motor-oil-jug.js';
import makeNoodleCup from './trash/noodle-cup.js';
import makePaperbackBook from './trash/paperback-book.js';
import makePillBottle from './trash/pill-bottle.js';
import makeSqueezeBottle from './trash/squeeze-bottle.js';
import makeTvRemote from './trash/tv-remote.js';
import makeWorkGlove from './trash/work-glove.js';
import makeChristmasLights from './trash/christmas-lights.js';
import makeClawHammer from './trash/claw-hammer.js';
import makeDogFoodBag from './trash/dog-food-bag.js';
import makeFoamCooler from './trash/foam-cooler.js';
import makeFryingPan from './trash/frying-pan.js';
import makeGasCanister from './trash/gas-canister.js';
import makeHubcap from './trash/hubcap.js';
import makeJerryCan from './trash/jerry-can.js';
import makeLicencePlate from './trash/licence-plate.js';
import makeToyDinosaur from './trash/toy-dinosaur.js';
import makeTrafficCone from './trash/traffic-cone.js';
import makeWhiskeyFlask from './trash/whiskey-flask.js';

// Loose rubbish that gets tossed into the can. Every factory returns
// { obj, groundY, lie } - see props/mail.js.

// ---------------------------------------------------------------- paper ball

// A screwed-up sheet: big dents, then folds, then fine creases, each a few waves
// running in random directions over the ball. Flat shading turns them into facets.
function paperBall() {
  const geo = new THREE.IcosahedronGeometry(0.066, 7);
  const waves = [
    { count: 4, freq: 2.2, amp: 0.2 },
    { count: 6, freq: 5.5, amp: 0.1 },
    { count: 8, freq: 12, amp: 0.045 },
  ].flatMap(({ count, freq, amp }) =>
    Array.from({ length: count }, () => ({
      dir: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(),
      freq,
      amp: amp / count,
      phase: rand(0, TAU),
    })),
  );
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let r = 1;
    // Folded-over sine waves: sharp ridges, rounded valleys.
    for (const w of waves) r += w.amp * (1 - 2 * Math.abs(Math.sin(v.dot(w.dir) * w.freq + w.phase))) * 2;
    v.multiplyScalar(0.066 * r);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

const PAPER_GEOS = [0, 1, 2, 3].map(paperBall);
const PAPER_MATS = ['#efece2', '#e2ddcf', '#eadc86', '#cfd3d6', '#e6bd9c', '#d8cdb4'].map((c) =>
  grimy(c, { ...madeOf('paper'), flatShading: true, roughness: 0.95 }),
);

function makePaperBall() {
  return { obj: new THREE.Mesh(pick(PAPER_GEOS), pick(PAPER_MATS)), groundY: 0.055, lie: 'any' };
}

// ---------------------------------------------------------------- drinks can

const CAN_GEO = new THREE.CylinderGeometry(0.033, 0.033, 0.118, 20);
const CAN_CRUSHED_GEOS = [0, 1, 2].map(() =>
  crumple(new THREE.CylinderGeometry(0.035, 0.035, 0.118, 16, 5), 0.4).scale(1, rand(0.35, 0.6), 1),
);
const CAN_TOP = grimy('#b9bec3', { ...madeOf('aluminium'), metalness: 0.8, roughness: 0.4 });
const CAN_SIDES = ['#c93a30', '#2e7d4f', '#2757a8', '#e0862e', '#1d1d22', '#d8d8d2'].map((color) => {
  const map = canvasTexture(128, 64, (ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.moveTo(0, 38);
    ctx.bezierCurveTo(w * 0.3, 14, w * 0.6, 52, w, 30);
    ctx.lineTo(w, 38);
    ctx.bezierCurveTo(w * 0.6, 60, w * 0.3, 22, 0, 46);
    ctx.fill();
    ctx.fillStyle = '#b9bec3';
    ctx.fillRect(0, 0, w, 5);
    ctx.fillRect(0, h - 5, w, 5);
    // Faded, scuffed and starting to rust.
    ctx.fillStyle = 'rgba(214, 196, 160, 0.22)';
    if (PAINT_WEAR) ctx.fillRect(0, 0, w, h);
    stains(ctx, w, h, { count: 5, size: 12, color: [110, 52, 20], alpha: 0.7 });
    stains(ctx, w, h, { count: 4, size: 16, color: [60, 44, 30], alpha: 0.35 });
  });
  return new THREE.MeshStandardMaterial({ ...madeOf('aluminium'), map, metalness: 0.55, roughness: 0.45 });
});

function makeCan() {
  const crushed = Math.random() < 0.45;
  const obj = new THREE.Mesh(crushed ? pick(CAN_CRUSHED_GEOS) : CAN_GEO, [pick(CAN_SIDES), CAN_TOP, CAN_TOP]);
  return crushed ? { obj, groundY: 0.03, lie: 'any' } : { obj, groundY: 0.033, lie: 'side' };
}

// ---------------------------------------------------------------- plastic bottle

const BOTTLE_PROFILE = [
  [0, 0], [0.034, 0], [0.037, 0.012], [0.037, 0.13], [0.031, 0.16],
  [0.014, 0.19], [0.014, 0.215], [0, 0.215],
].map(([x, y]) => new THREE.Vector2(x, y - 0.11));
const BOTTLE_GEO = new THREE.LatheGeometry(BOTTLE_PROFILE, 20);
const BOTTLE_CAP_GEO = new THREE.CylinderGeometry(0.016, 0.016, 0.018, 14).translate(0, 0.113, 0);
const BOTTLE_LABEL_GEO = new THREE.CylinderGeometry(0.0378, 0.0378, 0.05, 20, 1, true).translate(0, -0.03, 0);
const BOTTLE_MATS = ['#3f8f5a', '#7a4a22', '#8fc7dd', '#d3dbde'].map((c) => grimy(c, { ...madeOf('plastic'), roughness: 0.22 }));
const CAP_MATS = ['#f0f0f0', '#c93a30', '#2757a8'].map((c) => grimy(c, { ...madeOf('plastic'), roughness: 0.5 }));
const LABEL_MATS = ['#ece8da', '#dcbf3c', '#c93a30'].map((c) => grimy(c, { ...madeOf('paper'), roughness: 0.8 }));

function makeBottle() {
  const obj = group(
    new THREE.Mesh(BOTTLE_GEO, pick(BOTTLE_MATS)),
    new THREE.Mesh(BOTTLE_LABEL_GEO, pick(LABEL_MATS)),
  );
  if (Math.random() < 0.6) obj.add(new THREE.Mesh(BOTTLE_CAP_GEO, pick(CAP_MATS)));
  return { obj, groundY: 0.037, lie: 'side' };
}

// ---------------------------------------------------------------- coffee cup

const CUP_GEO = new THREE.CylinderGeometry(0.04, 0.029, 0.11, 20);
const CUP_SLEEVE_GEO = new THREE.CylinderGeometry(0.0385, 0.0335, 0.045, 20, 1, true);
const CUP_LID_GEO = new THREE.CylinderGeometry(0.036, 0.043, 0.014, 20).translate(0, 0.06, 0);
const CUP_MAT = grimy('#f0ece2', madeOf('paper'));
const CUP_SLEEVE_MAT = grimy('#a8763f', { ...madeOf('card'), roughness: 0.95 });
const CUP_LID_MATS = [grimy('#f2f2f2', { ...madeOf('plastic'), roughness: 0.4 }), grimy('#2a2623', { ...madeOf('plastic'), roughness: 0.4 })];

function makeCup() {
  const obj = group(new THREE.Mesh(CUP_GEO, CUP_MAT), new THREE.Mesh(CUP_SLEEVE_GEO, CUP_SLEEVE_MAT));
  if (Math.random() < 0.7) obj.add(new THREE.Mesh(CUP_LID_GEO, pick(CUP_LID_MATS)));
  return { obj, groundY: 0.04, lie: 'side' };
}

// ---------------------------------------------------------------- small carton

const CARTON_GEO = new THREE.BoxGeometry(0.15, 0.055, 0.11);
const CARTON_TAPE_GEO = new THREE.BoxGeometry(0.152, 0.057, 0.025);
const CARTON_MAT = grimy('#b98b56', { ...madeOf('card'), roughness: 0.95 });
const CARTON_TAPE_MAT = grimy('#d9c7a0', { ...madeOf('bag'), roughness: 0.5 });

function makeCarton() {
  const obj = group(new THREE.Mesh(CARTON_GEO, CARTON_MAT), new THREE.Mesh(CARTON_TAPE_GEO, CARTON_TAPE_MAT));
  return { obj, groundY: 0.028, lie: 'flat' };
}

// ---------------------------------------------------------------- banana peel

// One strip of peel: a thin tapered strap bent over into an arc.
function peelStrip(len, bend) {
  const geo = new THREE.BoxGeometry(0.036, 0.004, len, 2, 1, 10).translate(0, 0, len / 2);
  const pos = geo.attributes.position;
  const R = len / bend;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getZ(i) / len;
    const a = t * bend;
    const rr = R + pos.getY(i);
    pos.setXYZ(i, pos.getX(i) * (1 - 0.75 * t * t), rr * Math.cos(a) - R, rr * Math.sin(a));
  }
  return geo;
}

const PEEL_GEOS = [3, 4, 4].map((strips) => {
  const parts = [new THREE.CylinderGeometry(0.007, 0.012, 0.034, 6).translate(0, 0.012, 0)];
  for (let i = 0; i < strips; i++) {
    parts.push(peelStrip(rand(0.11, 0.14), rand(1.3, 1.6)).rotateY((i / strips) * TAU + rand(-0.25, 0.25)));
  }
  const geo = mergeGeometries(parts);
  geo.computeVertexNormals();
  return geo;
});
const PEEL_MATS = [0.5, 1.4].map((rot) => {
  const map = canvasTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = rot > 1 ? '#b99a34' : '#dfb93c';
    ctx.fillRect(0, 0, w, h);
    stains(ctx, w, h, { count: 12 * rot, size: 6, color: [70, 44, 18], alpha: 0.85 });
    stains(ctx, w, h, { count: 4 * rot, size: 16, color: [96, 66, 26], alpha: 0.4 });
  });
  return new THREE.MeshStandardMaterial({ ...madeOf('food'), map, roughness: 0.75 });
});

function makeBananaPeel() {
  return { obj: new THREE.Mesh(pick(PEEL_GEOS), pick(PEEL_MATS)), groundY: 0.084, lie: 'flat' };
}

// ---------------------------------------------------------------- apple core

const CORE_PROFILE = [
  [0, -0.042], [0.02, -0.042], [0.027, -0.03], [0.013, -0.014], [0.01, 0.006],
  [0.024, 0.028], [0.021, 0.04], [0, 0.036],
].map(([x, y]) => new THREE.Vector2(x, y));
const CORE_GEO = new THREE.LatheGeometry(CORE_PROFILE, 12);
const CORE_STEM_GEO = new THREE.CylinderGeometry(0.0025, 0.002, 0.022, 5).translate(0.002, 0.046, 0);
const CORE_MATS = ['#a5261e', '#7e9a2c'].map((skin) => {
  const map = canvasTexture(32, 64, (ctx, w, h) => {
    ctx.fillStyle = '#d9c58c'; // browning flesh
    ctx.fillRect(0, 0, w, h);
    stains(ctx, w, h, { count: 8, size: 8, color: [128, 84, 36], alpha: 0.6 });
    ctx.fillStyle = skin;
    ctx.fillRect(0, 0, w, h * 0.2);
    ctx.fillRect(0, h * 0.74, w, h * 0.26);
  });
  return new THREE.MeshStandardMaterial({ ...madeOf('food'), map, roughness: 0.7 });
});
const CORE_STEM_MAT = new THREE.MeshStandardMaterial({ ...madeOf('food'), color: '#4a3320', roughness: 0.9 });

function makeAppleCore() {
  const obj = group(new THREE.Mesh(CORE_GEO, pick(CORE_MATS)), new THREE.Mesh(CORE_STEM_GEO, CORE_STEM_MAT));
  return { obj, groundY: 0.024, lie: 'side' };
}

// ---------------------------------------------------------------- tin can

const TIN_GEO = new THREE.CylinderGeometry(0.037, 0.037, 0.1, 20, 1, true);
const TIN_BASE_GEO = new THREE.CircleGeometry(0.037, 20).rotateX(Math.PI / 2).translate(0, -0.05, 0);
// Lid still hanging on by a tab, bent back.
const TIN_LID_GEO = new THREE.CircleGeometry(0.035, 20)
  .rotateX(-Math.PI / 2)
  .translate(0.035, 0, 0)
  .rotateZ(1.1)
  .translate(-0.036, 0.05, 0);
const TIN_METAL = weatheredMaterial(
  { w: 128, h: 128, base: [170, 174, 176], rough: 0.4, metal: 0.8, density: 2.6, size: 1.6, scratches: 8 },
  { ...madeOf('steel'), side: THREE.DoubleSide },
);
const TIN_SIDES = ['#b8322a', '#3d7a4a', '#d9a62e', '#31588f'].map((color) => {
  const map = canvasTexture(256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#9da2a5';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
    for (let y = 10; y < h; y += 9) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // Paper label, torn away along one side.
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(w * 0.62, 8);
    for (let y = 8; y <= h - 8; y += 8) ctx.lineTo(w * rand(0.5, 0.72), y);
    ctx.lineTo(0, h - 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.ellipse(w * 0.25, h / 2, 44, 24, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('BEANS', w * 0.25 - 34, h / 2 + 7);
    stains(ctx, w, h, { count: 14, size: 16, color: [112, 52, 20], alpha: 0.8 });
    stains(ctx, w, h, { count: 6, size: 24, color: [58, 40, 26], alpha: 0.4 });
  });
  return new THREE.MeshStandardMaterial({ ...madeOf('tinplate'), map, metalness: 0.45, roughness: 0.6, side: THREE.DoubleSide });
});

function makeTin() {
  const obj = group(new THREE.Mesh(TIN_GEO, pick(TIN_SIDES)), new THREE.Mesh(TIN_BASE_GEO, TIN_METAL));
  if (Math.random() < 0.7) obj.add(new THREE.Mesh(TIN_LID_GEO, TIN_METAL));
  return { obj, groundY: 0.037, lie: 'side' };
}

// ---------------------------------------------------------------- pizza box

const PIZZA_GEO = regroup(new THREE.BoxGeometry(0.27, 0.035, 0.27), [0, 0, 1, 0, 0, 0]); // sides, top
const PIZZA_SIDE = grimy('#c9b28a', { ...madeOf('card'), roughness: 0.95 });
const PIZZA_TOP = new THREE.MeshStandardMaterial({
  ...madeOf('card'),
  roughness: 0.95,
  map: canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d8c7a3';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b3322a';
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = '#b3322a';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PIZZA', w / 2, 82);
    ctx.beginPath();
    ctx.arc(w / 2, 160, 50, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#d8c7a3';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(w / 2 + Math.cos(i) * 26, 160 + Math.sin(i * 2.3) * 26, 8, 0, TAU);
      ctx.fill();
    }
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#b3322a';
    ctx.fillText('HOT & FRESH', w / 2, 236);
    // Grease soaking through.
    stains(ctx, w, h, { count: 7, size: 34, color: [120, 86, 40], alpha: 0.5 });
    stains(ctx, w, h, { count: 5, size: 20, color: [60, 44, 30], alpha: 0.3 });
  }),
});

function makePizzaBox() {
  return { obj: new THREE.Mesh(PIZZA_GEO, [PIZZA_SIDE, PIZZA_TOP]), groundY: 0.018, lie: 'flat' };
}

// ---------------------------------------------------------------- milk carton

const MILK_BODY_GEO = regroup(new THREE.BoxGeometry(0.07, 0.13, 0.07), [0, 0, 1, 1, 0, 0]); // sides, top and bottom
// Gable top: a triangular prism squashed flat, plus the crimped fin along the ridge.
const MILK_GABLE_GEO = new THREE.CylinderGeometry(0.0404, 0.0404, 0.07, 3)
  .rotateX(-Math.PI / 2)
  .scale(1, 0.6, 1)
  .translate(0, 0.0771, 0);
const MILK_FIN_GEO = new THREE.BoxGeometry(0.005, 0.014, 0.07).translate(0, 0.106, 0);
const MILK_WHITE = grimy('#ecebe4', { ...madeOf('card'), roughness: 0.6 });
const MILK_SIDES = ['#2f6fb5', '#c2452d', '#3f8f5a'].map((color) => {
  const map = canvasTexture(64, 128, (ctx, w, h) => {
    ctx.fillStyle = '#ecebe4';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, 34);
    ctx.fillRect(0, h - 14, w, 14);
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MILK', w / 2, 66);
    ctx.fillRect(14, 78, w - 28, 3);
    ctx.fillRect(20, 88, w - 40, 3);
    stains(ctx, w, h, { count: 5, size: 18, color: [84, 62, 40], alpha: 0.4 });
  });
  return new THREE.MeshStandardMaterial({ ...madeOf('card'), map, roughness: 0.6 });
});

function makeMilkCarton() {
  const side = pick(MILK_SIDES);
  const body = new THREE.Mesh(MILK_BODY_GEO, [side, MILK_WHITE]);
  const obj = group(body, new THREE.Mesh(MILK_GABLE_GEO, MILK_WHITE), new THREE.Mesh(MILK_FIN_GEO, MILK_WHITE));
  return { obj, groundY: 0.035, lie: 'side' };
}

// ---------------------------------------------------------------- newspaper

const NEWS_GEO = regroup(new THREE.BoxGeometry(0.2, 0.018, 0.14), [0, 0, 1, 1, 0, 0]); // edges, top and bottom
const NEWS_EDGE = grimy('#cfc6ae', { ...madeOf('paper'), roughness: 1 });
const NEWS_TOP = new THREE.MeshStandardMaterial({
  ...madeOf('paper'),
  roughness: 1,
  map: canvasTexture(256, 180, (ctx, w, h) => {
    ctx.fillStyle = '#d9d0b6';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2b2a27';
    ctx.font = 'bold 26px serif';
    ctx.fillText('THE DAILY NEWS', 12, 32);
    ctx.fillRect(10, 40, w - 20, 2);
    ctx.fillStyle = '#8f8a7c';
    ctx.fillRect(12, 52, 96, 62);
    ctx.fillStyle = 'rgba(43, 42, 39, 0.6)';
    for (let col = 0; col < 3; col++) {
      for (let y = col === 0 ? 122 : 52; y < h - 10; y += 6) {
        ctx.fillRect(12 + col * 82 + (col === 0 ? 0 : 36), y, 70 - (col === 0 ? -26 : 0) - Math.random() * 14, 2);
      }
    }
    stains(ctx, w, h, { count: 6, size: 40, color: [130, 100, 50], alpha: 0.35 });
  }),
});

function makeNewspaper() {
  return { obj: new THREE.Mesh(NEWS_GEO, [NEWS_EDGE, NEWS_TOP]), groundY: 0.009, lie: 'flat' };
}

// ---------------------------------------------------------------- crisp packet

// A pillow pinched shut at both ends, then scrunched.
const CRISP_GEOS = [0, 1, 2].map(() => {
  const geo = new THREE.BoxGeometry(0.13, 0.04, 0.18, 6, 1, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getZ(i) / 0.18 + 0.5;
    const across = Math.cos((pos.getX(i) / 0.065) * 1.2);
    pos.setY(i, pos.getY(i) * Math.sqrt(Math.max(0, Math.sin(Math.PI * t))) * across);
  }
  // The long edges show the packet's colour, not the front squashed into them.
  const { uv } = geo.attributes;
  const sides = [0, 1].map((g) => geo.groups[g]);
  for (const { start, count } of sides) {
    for (let k = start; k < start + count; k++) uv.setXY(geo.index.getX(k), 0.03, 0.3);
  }
  return crumple(geo, 0.22);
});
const CRISP_FLAVOURS = [
  ['#c8372d', '#8f1f1b', 'READY', 'SALTED'],
  ['#e0b62e', '#b3701c', 'ROAST', 'CHICKEN'],
  ['#2f6fb5', '#1d4379', 'SALT &', 'VINEGAR'],
  ['#3f8f5a', '#235a38', 'CHEESE &', 'ONION'],
  ['#7c3f98', '#4d2463', 'SMOKY', 'BACON'],
];
const CRISP_MATS = CRISP_FLAVOURS.map(([color, dark, ...flavour]) => {
  const map = canvasTexture(184, 256, (ctx, w, h) => {
    const text = (words, y, size, fill, max) => {
      ctx.font = `bold ${size}px sans-serif`;
      ctx.fillStyle = fill;
      ctx.fillText(words, w / 2, y, max);
    };
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    // A darker sweep across the bottom, for the picture to sit on.
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(0, 168);
    ctx.bezierCurveTo(w * 0.35, 138, w * 0.65, 186, w, 150);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();
    // Brand.
    for (const [rx, ry, fill] of [[80, 36, dark], [76, 32, '#f1ead8']]) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(w / 2, 70, rx, ry, -0.08, 0, TAU);
      ctx.fill();
    }
    text('SPUDLOW', 80, 30, dark, 128);
    text('CRISPS', 95, 10, color, 60);
    // Flavour.
    text(flavour[0], 128, 17, '#f1ead8', 140);
    text(flavour[1], 146, 17, '#f1ead8', 140);
    // Crisps, overlapping.
    for (const [x, y, rx, turn] of [[56, 196, 30, -0.5], [128, 194, 31, 0.4], [92, 212, 35, -0.05]]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn);
      for (const [scale, fill] of [[1, '#a8701f'], [0.93, '#e6bf58'], [0.6, '#f0d27c']]) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * scale, rx * 0.62 * scale, 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    // Crimped foil at each end.
    for (const y of [0, h - 16]) {
      ctx.fillStyle = '#b9bcbc';
      ctx.fillRect(0, y, w, 16);
      ctx.fillStyle = 'rgba(70, 72, 74, 0.45)';
      for (let x = 0; x < w; x += 6) ctx.fillRect(x, y, 2.5, 16);
    }
    // Sun-faded, creased where the foil shows through, and dirty.
    ctx.fillStyle = 'rgba(214, 196, 160, 0.22)';
    if (PAINT_WEAR) ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(226, 224, 214, 0.5)';
    ctx.lineWidth = 1;
    for (let k = 0; k < 9; k++) {
      const x = rand(0, w);
      const y = rand(18, h - 18);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + rand(-34, 34), y + rand(-26, 26));
      ctx.stroke();
    }
    stains(ctx, w, h, { count: 8, size: 30, color: [70, 52, 34], alpha: 0.45 });
    stains(ctx, w, h, { count: 4, size: 14, color: [96, 58, 28], alpha: 0.4 });
  });
  return new THREE.MeshStandardMaterial({ ...madeOf('foil'), map, metalness: 0.45, roughness: 0.4 });
});

function makeCrispPacket() {
  return { obj: new THREE.Mesh(pick(CRISP_GEOS), pick(CRISP_MATS)), groundY: 0.014, lie: 'flat' };
}

// ---------------------------------------------------------------- fish bones

const FISH_GEO = (() => {
  const parts = [
    // Skull, pointing along +x.
    new THREE.ConeGeometry(0.026, 0.055, 8).rotateZ(-Math.PI / 2).scale(1, 0.35, 1).translate(0.085, 0, 0),
    // Spine.
    new THREE.CylinderGeometry(0.0035, 0.0035, 0.14, 6).rotateZ(Math.PI / 2),
    // Tail fin.
    new THREE.BoxGeometry(0.045, 0.004, 0.006).rotateY(0.7).translate(-0.085, 0, 0.014),
    new THREE.BoxGeometry(0.045, 0.004, 0.006).rotateY(-0.7).translate(-0.085, 0, -0.014),
  ];
  for (let i = 0; i < 6; i++) {
    const len = 0.062 - i * 0.007;
    parts.push(new THREE.BoxGeometry(0.004, 0.004, len).rotateY(0.25).translate(0.045 - i * 0.02, 0, 0));
  }
  return mergeGeometries(parts);
})();
const FISH_MAT = grimy('#e6dfca', { ...madeOf('food'), roughness: 0.7 });

function makeFishBones() {
  return { obj: new THREE.Mesh(FISH_GEO, FISH_MAT), groundY: 0.008, lie: 'flat' };
}

// ---------------------------------------------------------------- takeaway box

const CLAM_GEO = new THREE.BoxGeometry(0.16, 0.055, 0.14);
const CLAM_SEAM_GEO = new THREE.BoxGeometry(0.163, 0.005, 0.143).translate(0, 0.004, 0);
const CLAM_MAT = grimy('#ebe7dc', { ...madeOf('plastic'), roughness: 0.9 });
const CLAM_SEAM_MAT = new THREE.MeshStandardMaterial({ ...madeOf('plastic'), color: '#8f8a7c', roughness: 1 });

function makeTakeawayBox() {
  const obj = group(new THREE.Mesh(CLAM_GEO, CLAM_MAT), new THREE.Mesh(CLAM_SEAM_GEO, CLAM_SEAM_MAT));
  return { obj, groundY: 0.028, lie: 'flat' };
}

// ---------------------------------------------------------------- mix

// Listed more than once = more common.
const TRASH = [
  makePaperBall, makePaperBall, makePaperBall,
  makeCan, makeCan, makeCan,
  makeBottle, makeBottle,
  makeCup, makeCup,
  makeTin, makeTin,
  makeBananaPeel, makeBananaPeel,
  makeAppleCore, makeAppleCore,
  makeCrispPacket, makeCrispPacket,
  makeCarton,
  makeMilkCarton,
  makeNewspaper,
  makePizzaBox,
  makeFishBones,
  makeTakeawayBox,
  ...MORE_TRASH,
  // Pieces from trash/, one file each. The library finds those by itself.
  makeAerosolCan,
  makeBrokenMug,
  makeCarrierBag, makeCarrierBag,
  makeCerealBox,
  makeCigarettePacket, makeCigarettePacket,
  makeEggCarton,
  makeEnamelPlate,
  makeFlatFootball,
  makeFoilTray,
  makeJamJar,
  makeJuiceBox,
  makeOldShoe,
  makePaintbrush,
  makePaintTin,
  makeSprayBottle,
  makeTeddyBear,
  makeVideoCassette,
  makeYoghurtPot,
  // Batch 3 (research_notes/Asset Database/trash-batch-specs-2026-12-03.md). What
  // a yard like this throws out most: beer, oil, ready meals, sauce.
  makeBeerBox, makeBeerBox,
  makeMotorOilJug, makeMotorOilJug,
  makeNoodleCup, makeNoodleCup,
  makeSqueezeBottle, makeSqueezeBottle,
  makeMilkJug,
  makeDetergentJug,
  makePillBottle,
  makeFlipFlop,
  makeBaseballCap,
  makeWorkGlove,
  makeTvRemote,
  makePaperbackBook,
  // Batch 4 (research_notes/Asset Database/batch-4-specs-2026-12-04.md): the yard's own
  // leftovers, from the road, the garage and the kitchen.
  makeWhiskeyFlask, makeWhiskeyFlask,
  makeHubcap, makeHubcap,
  makeJerryCan,
  makeTrafficCone,
  makeFryingPan,
  makeClawHammer,
  makeLicencePlate,
  makeGasCanister,
  makeFoamCooler,
  makeToyDinosaur,
  makeChristmasLights,
  makeDogFoodBag,
];

// Each kind once, by name, for the asset library (/library.html).
export const TRASH_KINDS = {
  'paper ball': makePaperBall,
  'drinks can': makeCan,
  'plastic bottle': makeBottle,
  'coffee cup': makeCup,
  'tin can': makeTin,
  'banana peel': makeBananaPeel,
  'apple core': makeAppleCore,
  'crisp packet': makeCrispPacket,
  'small carton': makeCarton,
  'milk carton': makeMilkCarton,
  newspaper: makeNewspaper,
  'pizza box': makePizzaBox,
  'fish bones': makeFishBones,
  'takeaway box': makeTakeawayBox,
  ...MORE_TRASH_KINDS,
};

// What the wind can carry off.
const LIGHT = [
  makePaperBall, makePaperBall,
  makeCrispPacket, makeCrispPacket,
  makeCup, makeNewspaper, makeTakeawayBox, makeBottle, makeCan,
  makeCarrierBag, makeCigarettePacket,
  makeNoodleCup, makeMilkJug,
];

export function makeLightTrash() {
  const made = pick(LIGHT)();
  shadows(made.obj);
  return { sinkDepth: made.groundY * 2 + 0.03, ...made };
}

export function makeTrash() {
  const made = pick(TRASH)();
  shadows(made.obj);
  return { sinkDepth: made.groundY * 2 + 0.03, ...made };
}
