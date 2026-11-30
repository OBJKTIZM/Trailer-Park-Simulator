import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture, pick, rand, regroup, TAU } from '../util.js';
import { madeOf, PAINT_WEAR, stains } from './wear.js';

// Delivery boxes that stack up beside the mailbox. Each "style" is one box design:
// a board colour, a kind of tape, and a random mix of labels, stickers and print.

const SIZES = [
  { w: 0.24, h: 0.14, d: 0.18 }, // small
  { w: 0.24, h: 0.14, d: 0.18 },
  { w: 0.28, h: 0.2, d: 0.22 },
  { w: 0.28, h: 0.2, d: 0.22 },
  { w: 0.3, h: 0.3, d: 0.3 }, // cube
  { w: 0.36, h: 0.11, d: 0.27 }, // flat
  { w: 0.5, h: 0.13, d: 0.15 }, // long
  { w: 0.42, h: 0.3, d: 0.32 }, // large
  { w: 0.42, h: 0.3, d: 0.32 },
  { w: 0.52, h: 0.38, d: 0.4 },
// Corners and edges are rounded off a little, as creased board is, and the faces are
// subdivided so the board can dent as it ages. Both ends share a material.
].map((size) => ({
  ...size,
  geo: regroup(new RoundedBoxGeometry(size.w, size.h, size.d, 3, Math.min(0.014, size.h * 0.09)), [0, 0, 1, 2, 3, 4]),
}));

const DARK_INK = 'rgba(40, 28, 16, 0.78)';
const LIGHT_INK = 'rgba(240, 236, 226, 0.85)';

const BOARDS = [
  { color: '#b98c58' }, { color: '#a97c4b' }, { color: '#c49a66' }, { color: '#b08352' },
  { color: '#9c7446' }, { color: '#cdb083' }, { color: '#bf9460' },
  { color: '#d6cfc0' }, // white mailer
  { color: '#e2ddd0' },
  { color: '#2c2d30', ink: LIGHT_INK }, // black gift box
  { color: '#3d6f78', ink: LIGHT_INK }, // teal mailer
  { color: '#b0552f', ink: LIGHT_INK }, // terracotta
];

const TAPES = [
  { color: 'rgba(214, 190, 138, 0.9)' },
  { color: 'rgba(214, 190, 138, 0.9)' },
  { color: 'rgba(122, 90, 50, 0.92)' },
  { color: 'rgba(236, 232, 220, 0.9)' },
  { color: '#b58a4e', threads: true }, // reinforced paper tape
  { color: '#1f5fa8', text: 'EXPRESS', ink: '#ffffff' },
  { color: '#c0301f', text: 'FRAGILE', ink: '#ffffff' },
  { color: '#f2f0e8', text: 'PRIORITY', ink: '#1f5fa8' },
  { color: '#1c1c1e', text: 'SECURITY SEAL', ink: '#e8c62e' },
  { hazard: true },
];

const SERVICES = ['PRIORITY', 'EXPRESS', 'GROUND', 'ECONOMY', 'OVERNIGHT'];
const BRANDS = ['ACME SUPPLY CO.', 'NORTHWIND', 'KITE & KEY', 'OAK + IRON', 'PAPERBIRD', 'TINKER GOODS', 'SUNDIAL', 'FERN'];
const digits = (n) => Array.from({ length: n }, () => (Math.random() * 10) | 0).join('');
const letters = (n) => Array.from({ length: n }, () => 'ABCDEFGHJKLMNPRSTUVWXYZ'[(Math.random() * 23) | 0]).join('');

// All drawing below assumes a 256 x 256 canvas.
const S = 256;

export function cardboard(ctx, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  // Corrugation showing through, fibres, scuffs.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.035)';
  for (let y = 0; y < h; y += 5) ctx.fillRect(0, y, w, 2);
  for (let i = 0; i < (w * h) / 130; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? 'rgba(60, 40, 20, 0.12)' : 'rgba(255, 240, 215, 0.12)';
    ctx.fillRect(Math.random() * w, Math.random() * h, rand(2, 9), 1);
  }
  for (let i = 0; i < 10; i++) {
    ctx.strokeStyle = 'rgba(255, 244, 226, 0.25)';
    ctx.lineWidth = rand(1, 3);
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rand(-40, 40), y + rand(-14, 14));
    ctx.stroke();
  }
}

// Dust, damp and crushed edges go on last, over the tape and labels.
export function wear(ctx, w, h) {
  if (!PAINT_WEAR) return;
  stains(ctx, w, h, { count: 5, size: w / 6, color: [86, 60, 36], alpha: 0.28 });
  stains(ctx, w, h, { count: 6, size: w / 8, color: [206, 178, 134], alpha: 0.4 });
  const edge = ctx.createLinearGradient(0, h * 0.8, 0, h);
  edge.addColorStop(0, 'rgba(70, 48, 28, 0)');
  edge.addColorStop(1, 'rgba(70, 48, 28, 0.3)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(60, 40, 22, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, w, h);
}

// ---------------------------------------------------------------- tape

function tapeStrip(ctx, x, y, w, h, tape) {
  const along = w >= h;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  if (tape.hazard) {
    ctx.fillStyle = '#e8c62e';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#1c1c1e';
    for (let o = -h - w; o < w + h; o += 26) {
      ctx.beginPath();
      ctx.moveTo(x + o, y);
      ctx.lineTo(x + o + 13, y);
      ctx.lineTo(x + o + 13 + (along ? h : w), y + (along ? h : w));
      ctx.lineTo(x + o + (along ? h : w), y + (along ? h : w));
      ctx.fill();
    }
  } else {
    ctx.fillStyle = tape.color;
    ctx.fillRect(x, y, w, h);
    if (tape.threads) {
      ctx.strokeStyle = 'rgba(255, 244, 220, 0.35)';
      ctx.lineWidth = 1;
      for (let o = 4; o < (along ? h : w); o += 6) {
        ctx.beginPath();
        if (along) (ctx.moveTo(x, y + o), ctx.lineTo(x + w, y + o));
        else (ctx.moveTo(x + o, y), ctx.lineTo(x + o, y + h));
        ctx.stroke();
      }
    }
    if (tape.text) {
      ctx.fillStyle = tape.ink;
      ctx.font = 'bold 15px sans-serif';
      ctx.textBaseline = 'middle';
      ctx.translate(x + w / 2, y + h / 2);
      if (!along) ctx.rotate(Math.PI / 2);
      const run = `${tape.text}   `;
      const step = ctx.measureText(run).width;
      for (let o = -S; o < S; o += step) ctx.fillText(run, o, 1);
    }
  }
  ctx.restore();
  // Sheen along one edge.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  if (along) ctx.fillRect(x, y, w, 4);
  else ctx.fillRect(x, y, 4, h);
}

// ---------------------------------------------------------------- labels and stickers

function barcode(ctx, x, y, w, h) {
  for (let bx = x; bx < x + w; ) {
    const bw = rand(1, 4);
    ctx.fillRect(bx, y, Math.min(bw, x + w - bx), h);
    bx += bw + rand(1, 3);
  }
}

function matrixCode(ctx, x, y, size, cells = 11) {
  const c = size / cells;
  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < cells; j++) {
      const frame = i === 0 || j === 0 || i === cells - 1 || j === cells - 1;
      if (frame ? (i + j) % 2 === 0 || i === 0 || j === cells - 1 : Math.random() < 0.5) {
        ctx.fillRect(x + i * c, y + j * c, c + 0.5, c + 0.5);
      }
    }
  }
}

function scribble(ctx, x, y, w, rows) {
  ctx.strokeStyle = '#1d2a55';
  ctx.lineWidth = 1.6;
  for (let r = 0; r < rows; r++) {
    ctx.beginPath();
    ctx.moveTo(x, y + r * 11);
    for (let px = x; px < x + w * rand(0.6, 1); px += 5) ctx.lineTo(px, y + r * 11 + rand(-3, 3));
    ctx.stroke();
  }
}

function paperPatch(ctx, w, h, fn) {
  ctx.fillStyle = '#f4f2ea';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#242424';
  fn();
}

// Each label draws itself with its top-left corner at the origin and returns nothing;
// `w`/`h` are used to place it clear of the tape.
const LABELS = [
  {
    // Standard courier label.
    w: 104,
    h: 70,
    draw(ctx) {
      paperPatch(ctx, 104, 70, () => {
        ctx.fillRect(6, 6, 40, 5);
        ctx.fillRect(6, 15, 58, 3);
        ctx.fillRect(6, 22, 50, 3);
        ctx.fillRect(6, 29, 62, 3);
        barcode(ctx, 6, 40, 92, 24);
      });
    },
  },
  {
    // Tall service label with routing code and 2D code.
    w: 96,
    h: 104,
    draw(ctx) {
      paperPatch(ctx, 96, 104, () => {
        ctx.fillRect(0, 0, 96, 18);
        ctx.fillStyle = '#f4f2ea';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(pick(SERVICES), 5, 13);
        ctx.fillStyle = '#242424';
        ctx.fillRect(5, 24, 44, 3);
        ctx.fillRect(5, 31, 36, 3);
        ctx.fillRect(5, 38, 40, 3);
        ctx.font = 'bold 22px sans-serif';
        ctx.fillText(`${letters(2)} ${digits(3)}`, 5, 66);
        matrixCode(ctx, 60, 24, 30);
        ctx.fillRect(0, 72, 96, 2);
        barcode(ctx, 5, 78, 86, 20);
      });
    },
  },
  {
    // Hand-addressed sticker.
    w: 84,
    h: 52,
    draw(ctx) {
      paperPatch(ctx, 84, 52, () => {
        ctx.strokeStyle = '#b8322a';
        ctx.lineWidth = 2;
        ctx.strokeRect(2, 2, 80, 48);
        scribble(ctx, 9, 14, 64, 3);
      });
    },
  },
  {
    // Returns label.
    w: 110,
    h: 46,
    draw(ctx) {
      paperPatch(ctx, 110, 46, () => {
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText('RETURNS', 6, 14);
        ctx.fillRect(6, 19, 50, 3);
        ctx.fillRect(6, 26, 42, 3);
        barcode(ctx, 62, 6, 42, 34);
        ctx.font = '8px sans-serif';
        ctx.fillText(digits(12), 6, 40);
      });
    },
  },
];

function banner(ctx, text, bg, ink, w = 92, h = 28) {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = ink;
  ctx.font = `bold ${Math.min(17, (w / text.length) * 1.5)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 1);
}

const STICKERS = [
  (ctx) => banner(ctx, 'FRAGILE', '#c0301f', '#fff'),
  (ctx) => banner(ctx, `HEAVY ${12 + ((Math.random() * 30) | 0)} kg`, '#e07b1f', '#1c1c1e', 100),
  (ctx) => banner(ctx, 'PERISHABLE', '#2f8a4c', '#fff', 104),
  (ctx) => banner(ctx, 'DO NOT BEND', '#f2f0e8', '#c0301f', 104),
  (ctx) => banner(ctx, 'PRIORITY', '#1f5fa8', '#fff'),
  (ctx) => {
    // Round inspection dot.
    ctx.fillStyle = pick(['#e8c62e', '#2f8a4c', '#e07b1f', '#d94f8a']);
    ctx.beginPath();
    ctx.arc(18, 18, 18, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#1c1c1e';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`QC ${digits(2)}`, 18, 22);
  },
  (ctx) => {
    // "This way up" arrow.
    ctx.fillStyle = '#f4f2ea';
    ctx.fillRect(0, 0, 44, 60);
    ctx.fillStyle = '#c0301f';
    ctx.beginPath();
    ctx.moveTo(22, 5);
    ctx.lineTo(40, 28);
    ctx.lineTo(29, 28);
    ctx.lineTo(29, 46);
    ctx.lineTo(15, 46);
    ctx.lineTo(15, 28);
    ctx.lineTo(4, 28);
    ctx.fill();
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('UP', 22, 57);
  },
];

function placed(ctx, x, y, draw, tilt = 0.07) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rand(-tilt, tilt));
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  draw(ctx);
  ctx.restore();
}

// ---------------------------------------------------------------- printed marks

function arrowsUp(ctx, x, y) {
  ctx.lineWidth = 6;
  for (const ax of [x, x + 44]) {
    ctx.beginPath();
    ctx.moveTo(ax, y + 74);
    ctx.lineTo(ax, y + 20);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ax - 16, y + 24);
    ctx.lineTo(ax, y);
    ctx.lineTo(ax + 16, y + 24);
    ctx.fill();
  }
  ctx.fillRect(x - 20, y + 80, 84, 6);
}

function glass(ctx, x, y) {
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - 18, y);
  ctx.lineTo(x + 18, y);
  ctx.quadraticCurveTo(x + 16, y + 34, x, y + 38);
  ctx.quadraticCurveTo(x - 16, y + 34, x - 18, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y + 38);
  ctx.lineTo(x, y + 70);
  ctx.moveTo(x - 16, y + 72);
  ctx.lineTo(x + 16, y + 72);
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x + 4, y + 2);
  ctx.lineTo(x - 3, y + 12);
  ctx.lineTo(x + 5, y + 18);
  ctx.lineTo(x - 2, y + 30);
  ctx.stroke();
}

function umbrella(ctx, x, y) {
  ctx.beginPath();
  ctx.arc(x, y + 30, 30, Math.PI, 0);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x, y + 30);
  ctx.lineTo(x, y + 66);
  ctx.arc(x - 8, y + 66, 8, 0, Math.PI);
  ctx.stroke();
  for (const [dx, dy] of [[-22, -12], [0, -18], [22, -12]]) {
    ctx.beginPath();
    ctx.ellipse(x + dx, y + dy + 6, 3, 6, 0, 0, TAU);
    ctx.fill();
  }
}

// The round maker's certificate printed on the underside of most cartons.
function certificate(ctx, x, y) {
  ctx.lineWidth = 2.5;
  for (const r of [44, 36]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.font = 'bold 9px sans-serif';
  ctx.fillText('BOX CERTIFICATE', x, y - 16);
  ctx.font = '8px sans-serif';
  ctx.fillText(`BURST ${150 + ((Math.random() * 10) | 0) * 25} PSI`, x, y - 3);
  ctx.fillText(`MAX ${20 + ((Math.random() * 6) | 0) * 5} KG`, x, y + 9);
  ctx.fillText(`SIZE ${digits(2)} x ${digits(2)}`, x, y + 21);
  ctx.textAlign = 'left';
}

function brandMark(ctx, ink) {
  const name = pick(BRANDS);
  const kind = (Math.random() * 4) | 0;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (kind === 0) {
    // Boxed wordmark.
    ctx.lineWidth = 4;
    ctx.strokeRect(34, 92, 188, 60);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(name, S / 2, 123);
  } else if (kind === 1) {
    // Roundel with initial.
    ctx.beginPath();
    ctx.arc(S / 2, 112, 46, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.font = 'bold 54px serif';
    ctx.fillText(name[0], S / 2, 116);
    ctx.globalCompositeOperation = 'source-over';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(name, S / 2, 182);
  } else if (kind === 2) {
    // Coloured band right across the box.
    ctx.fillStyle = pick(['#1f5fa8', '#c0301f', '#2f8a4c', '#e07b1f', '#1c1c1e']);
    ctx.fillRect(0, 96, S, 52);
    ctx.fillStyle = '#f4f2ea';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(name, S / 2, 123);
    ctx.fillStyle = ink;
  } else {
    // Chevrons.
    ctx.lineWidth = 12;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(70 + i * 34, 84);
      ctx.lineTo(104 + i * 34, 120);
      ctx.lineTo(70 + i * 34, 156);
      ctx.stroke();
    }
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(name, S / 2, 186);
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

const HANDLING = ['THIS SIDE UP', 'HANDLE WITH CARE', 'KEEP DRY', 'DO NOT STACK', 'FRAGILE', 'OPEN OTHER END'];

function sidePrint(ctx, ink) {
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  const kind = (Math.random() * 6) | 0;
  if (kind === 0) {
    arrowsUp(ctx, 60, 76);
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(pick(HANDLING), 140, 124);
    ctx.fillText(pick(HANDLING), 34, 196);
  } else if (kind === 1) {
    glass(ctx, 70, 80);
    umbrella(ctx, 132, 84);
    arrowsUp(ctx, 186, 76);
  } else if (kind === 2) {
    brandMark(ctx, ink);
  } else if (kind === 3) {
    brandMark(ctx, ink);
    ctx.font = '10px monospace';
    ctx.fillText(`LOT ${digits(5)}   QTY ${1 + ((Math.random() * 24) | 0)}   ${letters(3)}-${digits(4)}`, 20, 236);
  } else if (kind === 4) {
    certificate(ctx, 190, 190);
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(pick(HANDLING), 22, 40);
  } else {
    // Stock code block.
    ctx.font = 'bold 30px monospace';
    ctx.fillText(`${letters(2)}-${digits(4)}`, 26, 120);
    ctx.font = '11px monospace';
    ctx.fillText(`ITEM ${digits(8)}`, 26, 142);
    barcode(ctx, 26, 152, 130, 26);
  }
}

// ---------------------------------------------------------------- styles

function makeStyle() {
  const board = pick(BOARDS);
  const ink = board.ink ?? DARK_INK;
  const tape = pick(TAPES);
  const hTape = Math.random() < 0.3; // extra strips across both ends
  const tapeW = pick([30, 36, 44]);

  // The lid and long sides carry the lettering, so they get the detail.
  const tex = (draw, detail = 2) =>
    new THREE.MeshStandardMaterial({
      ...madeOf('card'),
      roughness: 0.93,
      map: canvasTexture(
        S,
        S,
        (ctx) => {
          cardboard(ctx, S, S, board.color);
          draw(ctx);
          wear(ctx, S, S);
        },
        detail,
      ),
    });

  // Top: flap seam under the tape, then whatever has been stuck on.
  const top = tex((ctx) => {
    ctx.fillStyle = 'rgba(40, 26, 14, 0.5)';
    ctx.fillRect(0, S / 2 - 1, S, 2);
    tapeStrip(ctx, 0, S / 2 - tapeW / 2, S, tapeW, tape);
    if (hTape) {
      tapeStrip(ctx, 0, 0, tapeW * 0.6, S, tape);
      tapeStrip(ctx, S - tapeW * 0.6, 0, tapeW * 0.6, S, tape);
    }
    // One half of the lid for the label, the other for stickers.
    const labelBelow = Math.random() < 0.5;
    const half = (below, h) => (below ? S / 2 + tapeW / 2 + 6 + rand(0, 8) : Math.max(4, S / 2 - tapeW / 2 - h - 6 - rand(0, 8)));
    if (Math.random() < 0.9) {
      const label = pick(LABELS);
      placed(ctx, rand(22, S - label.w - 22), half(labelBelow, Math.min(label.h, 96)), label.draw);
    }
    const stickers = (Math.random() * 3) | 0;
    for (let i = 0; i < stickers; i++) {
      placed(ctx, 22 + i * 110 + rand(0, 16), half(!labelBelow, 40) + rand(0, 20), pick(STICKERS), 0.2);
    }
  });

  // Ends: the tape folds over from the top.
  const end = tex((ctx) => {
    tapeStrip(ctx, S / 2 - tapeW / 2, 0, tapeW, rand(48, 76), tape);
    if (hTape) tapeStrip(ctx, 0, 0, S, tapeW * 0.5, tape);
    if (Math.random() < 0.4) {
      ctx.strokeStyle = ink;
      ctx.fillStyle = ink;
      certificate(ctx, pick([64, 192]), 180);
    }
  }, 1);

  const sideA = tex((ctx) => sidePrint(ctx, ink));
  const sideB = tex((ctx) => {
    if (Math.random() < 0.7) sidePrint(ctx, ink);
    if (Math.random() < 0.35) placed(ctx, rand(20, 130), rand(150, 190), pick(STICKERS), 0.15);
  });
  const bottom = tex((ctx) => {
    ctx.fillStyle = 'rgba(40, 26, 14, 0.5)';
    ctx.fillRect(0, S / 2 - 1, S, 2);
    tapeStrip(ctx, 0, S / 2 - tapeW / 2, S, tapeW, tape);
  }, 1);

  // Matches the geometry's groups: ends, top, bottom, the two long sides.
  return [end, top, bottom, sideA, sideB];
}

const STYLES = Array.from({ length: 12 }, makeStyle);

// On some boxes an end of tape has come unstuck and hangs from the top edge, free to flap.
const TAPE_END_GEO = new THREE.PlaneGeometry(0.045, 0.1, 1, 3).translate(0, -0.05, 0);
const TAPE_END_MATS = ['#d6be8a', '#7a5a32', '#ece8dc'].map(
  (color) => new THREE.MeshStandardMaterial({ ...madeOf('bag'), color, roughness: 0.35, side: THREE.DoubleSide }),
);

export function makePackage() {
  const size = pick(SIZES);
  const obj = new THREE.Mesh(size.geo, pick(STYLES));
  obj.castShadow = true;
  obj.receiveShadow = true;
  let parts;
  if (Math.random() < 0.35) {
    const tape = new THREE.Mesh(TAPE_END_GEO, pick(TAPE_END_MATS));
    const front = Math.random() < 0.5;
    tape.position.set(rand(-0.3, 0.3) * size.w, size.h / 2 - 0.006, (front ? 1 : -1) * (size.d / 2 + 0.003));
    if (!front) tape.rotation.y = Math.PI;
    obj.add(tape);
    parts = { tape, speed: rand(4, 8), phase: rand(0, TAU), side: front ? 1 : -1 };
  }
  return { obj, groundY: size.h / 2, lie: 'flat', size, hoverScale: 1.05, sinkDepth: size.h + 0.01, parts };
}
