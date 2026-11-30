import * as THREE from 'three';
import { NO_WARP } from '../aging.js';
import { canvasTexture, pick, regroup } from '../util.js';
import { madeOf } from './wear.js';

// A flat sheet: its four edges share one material, then front and back.
const SHEET = [0, 0, 1, 2, 0, 0];
const sheetGeo = (...args) => regroup(new THREE.BoxGeometry(...args), SHEET);

// Every factory returns { obj, groundY, lie }:
//   groundY - height of the object's origin when it rests on the ground
//   lie     - how it comes to rest: 'flat' (yaw only), 'side' (tipped over), 'any'

const ENVELOPES = [
  { paper: '#f7f5ee', ink: '#4a5568', stamp: '#c0392b' },
  { paper: '#f2e7c9', ink: '#5b4a32', stamp: '#2c5f8a' },
  { paper: '#c9a26b', ink: '#4a3520', stamp: '#3d7a4a' },
  { paper: '#fbfbf8', ink: '#39424e', stamp: '#2c5f8a', airmail: true },
  { paper: '#d3e4f4', ink: '#34495e', stamp: '#8e44ad' },
  { paper: '#f5d0d8', ink: '#6b3a48', stamp: '#c0392b' },
  { paper: '#ffffff', ink: '#3a3a3a', stamp: '#666666', notice: true },
];

function lines(ctx, x, y, widths, gap = 11) {
  widths.forEach((w, i) => ctx.fillRect(x, y + i * gap, w, 4));
}

function drawFront(ctx, w, h, v) {
  ctx.fillStyle = v.paper;
  ctx.fillRect(0, 0, w, h);

  if (v.airmail) {
    for (let i = 0, n = 0; i < w + h; i += 22, n++) {
      ctx.fillStyle = n % 2 ? '#2c5f8a' : '#c0392b';
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 11, 0);
      ctx.lineTo(i + 11 - h, h);
      ctx.lineTo(i - h, h);
      ctx.fill();
    }
    ctx.fillStyle = v.paper;
    ctx.fillRect(10, 10, w - 20, h - 20);
  }

  ctx.fillStyle = v.ink;
  if (v.notice) {
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(16, 16, 128, 26);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('FINAL NOTICE', 22, 35);
    // Address window.
    ctx.fillStyle = '#dfe9ee';
    ctx.fillRect(26, 78, 120, 56);
    ctx.strokeStyle = '#b8c4cb';
    ctx.strokeRect(26.5, 78.5, 120, 56);
    ctx.fillStyle = v.ink;
    lines(ctx, 36, 90, [84, 96, 60]);
  } else {
    ctx.globalAlpha = 0.6;
    lines(ctx, 18, 18, [54, 66, 40], 8);
    ctx.globalAlpha = 1;
    lines(ctx, 92, 78, [96, 110, 72]);
  }

  // Stamp and postmark.
  ctx.fillStyle = '#fdfdfb';
  ctx.fillRect(w - 52, 14, 38, 44);
  ctx.fillStyle = v.stamp;
  ctx.fillRect(w - 48, 18, 30, 36);
  ctx.strokeStyle = v.ink;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w - 74, 38, 17, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(w - 58, 28 + i * 9);
    ctx.bezierCurveTo(w - 46, 22 + i * 9, w - 34, 34 + i * 9, w - 20, 28 + i * 9);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawBack(ctx, w, h, v) {
  ctx.fillStyle = v.paper;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(w / 2, h * 0.45);
  ctx.lineTo(w, h);
  ctx.stroke();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w / 2, h * 0.58);
  ctx.lineTo(w, 0);
  ctx.fill();
  ctx.stroke();
}

const ENVELOPE_SIZES = [
  // Subdivided so the paper can curl as it ages.
  sheetGeo(0.23, 0.01, 0.13, 6, 1, 4),
  sheetGeo(0.23, 0.01, 0.13, 6, 1, 4),
  sheetGeo(0.19, 0.01, 0.125, 6, 1, 4),
];

function envelopeMaterials(v) {
  if (!v.materials) {
    const edge = new THREE.MeshStandardMaterial({ ...madeOf('paper'), color: v.paper, roughness: 0.9 });
    const front = new THREE.MeshStandardMaterial({
      ...madeOf('paper'),
      map: canvasTexture(256, 144, (ctx, w, h) => drawFront(ctx, w, h, v)),
      roughness: 0.9,
    });
    const back = new THREE.MeshStandardMaterial({
      ...madeOf('paper'),
      map: canvasTexture(256, 144, (ctx, w, h) => drawBack(ctx, w, h, v)),
      roughness: 0.9,
    });
    v.materials = [edge, front, back];
  }
  return v.materials;
}

// `thick` is how much room the item takes in the mailbox stack, `wide` its width across the mailbox.
function makeEnvelope() {
  const obj = new THREE.Mesh(pick(ENVELOPE_SIZES), envelopeMaterials(pick(ENVELOPES)));
  return { obj, groundY: 0.006, thick: 0.0135, wide: 0.13 };
}

const paper = (map) => new THREE.MeshStandardMaterial({ ...madeOf('paper'), map, roughness: 0.85 });
const plainPaper = (color) => new THREE.MeshStandardMaterial({ ...madeOf('paper'), color, roughness: 0.9 });
const sheet = (edge, front, back) => [edge, front, back];

// ---------------------------------------------------------------- postcard

const POSTCARD_GEO = sheetGeo(0.15, 0.003, 0.105, 4, 1, 3);
const POSTCARD_BACK = paper(
  canvasTexture(192, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f3efe2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#7a8088';
    ctx.fillRect(w / 2, 14, 1.5, h - 28);
    lines(ctx, w / 2 + 14, 58, [62, 70, 48], 14);
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(w - 36, 12, 24, 30);
    ctx.strokeStyle = '#2c3e6b';
    ctx.lineWidth = 1.4;
    for (let r = 0; r < 6; r++) {
      ctx.beginPath();
      ctx.moveTo(12, 26 + r * 14);
      for (let x = 12; x < w / 2 - 12; x += 5) ctx.lineTo(x, 26 + r * 14 + (Math.random() - 0.5) * 5);
      ctx.stroke();
    }
  }),
);
const POSTCARDS = [
  { sky: ['#f6c56b', '#e9794a'], land: '#7b4a2d', sun: '#fff1c2', text: 'WISH YOU WERE HERE' },
  { sky: ['#7fc4ea', '#c9ecf7'], land: '#2f8a6c', sun: '#ffe680', text: 'GREETINGS' },
  { sky: ['#2b2d6b', '#d9567b'], land: '#1c1c33', sun: '#ffd0a6', text: 'HELLO FROM AFAR' },
].map((card) =>
  sheet(
    plainPaper('#f3efe2'),
    paper(
      canvasTexture(192, 128, (ctx, w, h) => {
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, card.sky[0]);
        sky.addColorStop(1, card.sky[1]);
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = card.sun;
        ctx.beginPath();
        ctx.arc(w * 0.68, h * 0.5, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = card.land;
        ctx.beginPath();
        ctx.moveTo(0, h);
        ctx.lineTo(0, h * 0.7);
        ctx.bezierCurveTo(w * 0.3, h * 0.45, w * 0.5, h * 0.9, w, h * 0.62);
        ctx.lineTo(w, h);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 15px sans-serif';
        ctx.fillText(card.text, 10, 24);
        ctx.strokeStyle = '#f3efe2';
        ctx.lineWidth = 8;
        ctx.strokeRect(0, 0, w, h);
      }),
    ),
    POSTCARD_BACK,
  ),
);

function makePostcard() {
  return { obj: new THREE.Mesh(POSTCARD_GEO, pick(POSTCARDS)), groundY: 0.003, thick: 0.006, wide: 0.105 };
}

// ---------------------------------------------------------------- magazine

const MAGAZINE_GEO = sheetGeo(0.26, 0.008, 0.19, 6, 1, 4);
const MAGAZINES = [
  { title: 'HOME', bg: '#d9432f', block: '#f2d7a0' },
  { title: 'GEAR', bg: '#1f2a44', block: '#e8c62e' },
  { title: 'WEEKLY', bg: '#f2f0e8', block: '#2f8a6c' },
  { title: 'TRAVEL', bg: '#2d8fb3', block: '#f4f2ea' },
  { title: 'SALE!', bg: '#e8c62e', block: '#c0301f' }, // junk-mail catalogue
].map((mag) => {
  const ink = mag.bg === '#f2f0e8' || mag.bg === '#e8c62e' ? '#1c1c1e' : '#ffffff';
  // Drawn portrait, then the canvas is turned so the spine sits along the long edge.
  const cover = canvasTexture(256, 188, (ctx, w, h) => {
    ctx.translate(w, 0);
    ctx.rotate(Math.PI / 2);
    const pw = h;
    const ph = w;
    ctx.fillStyle = mag.bg;
    ctx.fillRect(0, 0, pw, ph);
    ctx.fillStyle = mag.block;
    ctx.fillRect(16, 70, pw - 32, 120);
    ctx.fillStyle = mag.bg;
    ctx.beginPath();
    ctx.arc(pw / 2, 130, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.font = 'bold 40px serif';
    ctx.textAlign = 'center';
    ctx.fillText(mag.title, pw / 2, 52);
    ctx.textAlign = 'left';
    ctx.fillRect(16, 204, 90, 5);
    ctx.fillRect(16, 216, 120, 4);
    ctx.fillRect(16, 226, 70, 4);
    // Address sticker.
    ctx.fillStyle = '#f7f5ee';
    ctx.fillRect(pw - 78, ph - 44, 66, 32);
    ctx.fillStyle = '#39424e';
    lines(ctx, pw - 72, ph - 37, [46, 54, 38], 8);
  });
  const back = canvasTexture(128, 96, (ctx, w, h) => {
    ctx.fillStyle = mag.block;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = mag.bg;
    ctx.fillRect(14, 14, w - 28, h - 28);
  });
  return sheet(plainPaper('#ecebe6'), new THREE.MeshStandardMaterial({ ...madeOf('paper'), map: cover, roughness: 0.45 }), paper(back));
});

function makeMagazine() {
  return { obj: new THREE.Mesh(MAGAZINE_GEO, pick(MAGAZINES)), groundY: 0.005, thick: 0.011, wide: 0.19 };
}

// ---------------------------------------------------------------- padded mailer

// A bubble envelope: a box swollen in the middle and pressed flat at the rim.
const MAILER_GEO = (() => {
  const geo = new THREE.BoxGeometry(0.24, 0.032, 0.16, 8, 1, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const fx = Math.cos((pos.getX(i) / 0.12) * 1.45);
    const fz = Math.cos((pos.getZ(i) / 0.08) * 1.45);
    pos.setY(i, pos.getY(i) * Math.max(0.08, Math.sqrt(Math.max(0, fx * fz))));
  }
  geo.computeVertexNormals();
  return regroup(geo, SHEET);
})();
const MAILERS = ['#d9a84e', '#e9e6dc', '#8d99a6'].map((color) => {
  const face = (withLabel) =>
    paper(
      canvasTexture(256, 170, (ctx, w, h) => {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, w, h);
        // Bubble wrap pressing through.
        ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
        for (let y = 6; y < h; y += 11) {
          for (let x = 6 + ((y / 11) % 2) * 5.5; x < w; x += 11) {
            ctx.beginPath();
            ctx.arc(x, y, 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        if (!withLabel) return;
        ctx.fillStyle = '#f7f5ee';
        ctx.fillRect(70, 52, 120, 70);
        ctx.fillStyle = '#39424e';
        lines(ctx, 80, 64, [70, 86, 60], 10);
        for (let x = 80; x < 180; x += 2 + Math.random() * 5) ctx.fillRect(x, 98, 1 + Math.random() * 2.5, 16);
      }),
    );
  return sheet(plainPaper(color), face(true), face(false));
});

function makeMailer() {
  return { obj: new THREE.Mesh(MAILER_GEO, pick(MAILERS)), groundY: 0.016, thick: 0.03, wide: 0.16, ageWarp: NO_WARP };
}

// ---------------------------------------------------------------- rolled newspaper

const ROLL_R = 0.024;
// Axis along x, like every other mail item's long side.
const ROLL_GEO = new THREE.CylinderGeometry(ROLL_R, ROLL_R, 0.3, 18).rotateZ(Math.PI / 2);
const ROLL_BAND_GEO = new THREE.TorusGeometry(ROLL_R + 0.0015, 0.0022, 6, 18).rotateY(Math.PI / 2);
const ROLL_SIDE = paper(
  canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#ddd6c2';
    ctx.fillRect(0, 0, w, h);
    // The cylinder's texture runs around the roll, so columns of print become bands.
    ctx.fillStyle = '#26251f';
    ctx.font = 'bold 30px serif';
    ctx.save();
    ctx.translate(40, h - 10);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('THE DAILY NEWS', 0, 0);
    ctx.restore();
    ctx.fillRect(48, 0, 2, h);
    ctx.fillStyle = 'rgba(38, 37, 31, 0.55)';
    for (let x = 58; x < w - 4; x += 6) {
      for (let y = 6; y < h - 6; y += 62) ctx.fillRect(x, y, 2, 50 - Math.random() * 14);
    }
    ctx.fillStyle = '#8f8a7c';
    ctx.fillRect(120, 70, 70, 110);
  }),
);
const ROLL_END = paper(
  canvasTexture(64, 64, (ctx, w) => {
    ctx.fillStyle = '#d6cfba';
    ctx.fillRect(0, 0, w, w);
    ctx.strokeStyle = 'rgba(60, 54, 44, 0.6)';
    ctx.lineWidth = 1;
    for (let r = 3; r < w / 2; r += 2.6) {
      ctx.beginPath();
      ctx.arc(w / 2, w / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }),
);
const ROLL_BANDS = ['#b8322a', '#2f6fb5', '#b08a52'].map((c) => new THREE.MeshStandardMaterial({ ...madeOf('rubber'), color: c, roughness: 0.6 }));

function makeRolledNewspaper() {
  const obj = new THREE.Group();
  const band = new THREE.Mesh(ROLL_BAND_GEO, pick(ROLL_BANDS));
  band.position.x = (Math.random() - 0.5) * 0.08;
  obj.add(new THREE.Mesh(ROLL_GEO, [ROLL_SIDE, ROLL_END, ROLL_END]), band);
  return { obj, groundY: ROLL_R, thick: ROLL_R * 2, wide: ROLL_R * 2, ageWarp: NO_WARP };
}

// ---------------------------------------------------------------- mix

// Each kind once, by name, for the asset library (/library.html).
export const MAIL_KINDS = {
  envelope: makeEnvelope,
  postcard: makePostcard,
  magazine: makeMagazine,
  mailer: makeMailer,
  'rolled newspaper': makeRolledNewspaper,
};

// Listed more than once = more common.
const MAIL = [
  ...Array(13).fill(makeEnvelope),
  makePostcard, makePostcard,
  makeMagazine, makeMagazine,
  makeMailer,
  makeRolledNewspaper, makeRolledNewspaper,
];

export function makeMail() {
  const made = pick(MAIL)();
  made.obj.traverse((o) => {
    // Paper lying flat throws no shadow worth drawing; the contact shading grounds it.
    if (o.isMesh) o.receiveShadow = true;
  });
  return { lie: 'flat', sinkDepth: made.groundY * 2 + 0.01, ...made };
}
