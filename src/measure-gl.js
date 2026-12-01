// Put into the yard's page ahead of everything else when it is loaded with ?measure (see
// vite.config.js): keeps count of what is held in graphics memory, and of what is asked
// of the graphics card while counting is on. The yard also waits, undrawn and unplayed,
// until it is told to go.

const G = WebGL2RenderingContext;
const proto = G.prototype;

// Bytes a pixel (or a block of four by four, for the compressed ones: none are used).
const BYTES = {
  [G.RGBA8]: 4, [G.SRGB8_ALPHA8]: 4, [G.RGB8]: 4, [G.RGBA]: 4, [G.RGB]: 4, [G.RGBA16F]: 8, [G.RGBA32F]: 16, [G.R8]: 1, [G.RG8]: 2,
  [G.R16F]: 2, [G.RG16F]: 4, [G.R32F]: 4, [G.RG32F]: 8, [G.R11F_G11F_B10F]: 4, [G.RGB9_E5]: 4, [G.RGB10_A2]: 4, [G.R32UI]: 4, [G.RGBA32UI]: 16,
  [G.DEPTH_COMPONENT16]: 2, [G.DEPTH_COMPONENT24]: 4, [G.DEPTH_COMPONENT32F]: 4, [G.DEPTH24_STENCIL8]: 4, [G.DEPTH32F_STENCIL8]: 8,
};
const unknown = new Set();
const pixelBytes = (format) => {
  if (!(format in BYTES)) unknown.add(format);
  return BYTES[format] ?? 4;
};

const textures = new Map(); // texture -> { bytes, target }
const renderbuffers = new Map(); // renderbuffer -> bytes
const buffers = new Map(); // buffer -> bytes

const BINDING = { [G.TEXTURE_2D]: G.TEXTURE_BINDING_2D, [G.TEXTURE_3D]: G.TEXTURE_BINDING_3D, [G.TEXTURE_2D_ARRAY]: G.TEXTURE_BINDING_2D_ARRAY };
const textureOn = (gl, target) => gl.getParameter(BINDING[target] ?? G.TEXTURE_BINDING_CUBE_MAP);
const BUFFER_BINDING = { [G.ARRAY_BUFFER]: G.ARRAY_BUFFER_BINDING, [G.ELEMENT_ARRAY_BUFFER]: G.ELEMENT_ARRAY_BUFFER_BINDING, [G.UNIFORM_BUFFER]: G.UNIFORM_BUFFER_BINDING, [G.PIXEL_PACK_BUFFER]: G.PIXEL_PACK_BUFFER_BINDING };

function wrap(name, after) {
  const own = proto[name];
  proto[name] = function (...args) {
    const out = own.apply(this, args);
    after(this, args);
    return out;
  };
}

function storage(gl, target, levels, format, w, h, d, faces = 1) {
  let bytes = 0;
  for (let l = 0; l < levels; l++) bytes += Math.max(1, w >> l) * Math.max(1, h >> l) * d * faces * pixelBytes(format);
  const texture = textureOn(gl, target);
  textures.set(texture, { ...textures.get(texture), bytes, levels, w, h, d });
}
wrap('texStorage2D', (gl, [target, levels, format, w, h]) => storage(gl, target, levels, format, w, h, 1, target === G.TEXTURE_CUBE_MAP ? 6 : 1));
wrap('texStorage3D', (gl, [target, levels, format, w, h, d]) => storage(gl, target, levels, format, w, h, d));
// One level at a time: the others are worked out if they are asked for.
wrap('texImage2D', (gl, args) => {
  const [target, level, format] = args;
  const [w, h] = args.length >= 8 ? [args[3], args[4]] : [args[5].videoWidth ?? args[5].width, args[5].videoHeight ?? args[5].height];
  if (level === 0) storage(gl, target, 1, format, w, h, 1, target === G.TEXTURE_2D ? 1 : 6);
});
wrap('texImage3D', (gl, [target, level, format, w, h, d]) => level === 0 && storage(gl, target, 1, format, w, h, d));
wrap('generateMipmap', (gl, [target]) => {
  const kept = textures.get(textureOn(gl, target));
  if (kept?.levels === 1) Object.assign(kept, { bytes: (kept.bytes * 4) / 3, levels: 2 });
});
wrap('framebufferTexture2D', (gl, [, , , texture]) => texture && textures.set(texture, { bytes: 0, ...textures.get(texture), target: true }));
wrap('renderbufferStorage', (gl, [, format, w, h]) => renderbuffers.set(gl.getParameter(G.RENDERBUFFER_BINDING), w * h * pixelBytes(format)));
wrap('renderbufferStorageMultisample', (gl, [, samples, format, w, h]) => renderbuffers.set(gl.getParameter(G.RENDERBUFFER_BINDING), w * h * Math.max(1, samples) * pixelBytes(format)));
wrap('bufferData', (gl, [target, data]) => buffers.set(gl.getParameter(BUFFER_BINDING[target] ?? G.ARRAY_BUFFER_BINDING), typeof data === 'number' ? data : data.byteLength));
wrap('deleteTexture', (gl, [t]) => textures.delete(t));
wrap('deleteRenderbuffer', (gl, [r]) => renderbuffers.delete(r));
wrap('deleteBuffer', (gl, [b]) => buffers.delete(b));

// ---------------------------------------------------------------- counting

let counts = null;
let phase = 'other';
const COUNTED = {
  drawElements: (c, [mode, n]) => draw(c, mode, n, 1),
  drawArrays: (c, [mode, , n]) => draw(c, mode, n, 1),
  drawElementsInstanced: (c, [mode, n, , , copies]) => draw(c, mode, n, copies),
  drawArraysInstanced: (c, [mode, , n, copies]) => draw(c, mode, n, copies),
  useProgram: (c) => c.programChanges++,
  bindTexture: (c) => c.textureBinds++,
  bindVertexArray: (c) => c.shapeChanges++,
  bufferSubData: (c, [, , data]) => (c.uploaded += data.byteLength ?? 0),
};
for (const name of Object.getOwnPropertyNames(proto)) if (/^uniform(Matrix)?\d/.test(name)) COUNTED[name] = (c) => c.uniforms++;

function draw(c, mode, n, copies) {
  c.draws++;
  if (mode === G.TRIANGLES) c.triangles += (n / 3) * copies;
}

// Nothing is counted outside this, so that counting does not slow down what is timed.
function count(gl, fn) {
  counts = {};
  for (const [name, add] of Object.entries(COUNTED)) {
    const own = proto[name];
    gl[name] = function (...args) {
      counts[phase] ??= { draws: 0, triangles: 0, programChanges: 0, textureBinds: 0, shapeChanges: 0, uniforms: 0, uploaded: 0 };
      add(counts[phase], args);
      return own.apply(gl, args);
    };
  }
  try {
    fn();
  } finally {
    for (const name of Object.keys(COUNTED)) delete gl[name];
  }
  return counts;
}

const sum = (list) => list.reduce((a, b) => a + b, 0);

window.tally = {
  count,
  set phase(name) {
    phase = name;
  },
  get phase() {
    return phase;
  },
  memory() {
    const all = [...textures.values()];
    return {
      pictures: sum(all.filter((t) => !t.target).map((t) => t.bytes)),
      pictureCount: all.filter((t) => !t.target).length,
      drawnTo: sum(all.filter((t) => t.target).map((t) => t.bytes)) + sum([...renderbuffers.values()]),
      drawnToCount: all.filter((t) => t.target).length + renderbuffers.size,
      shapes: sum([...buffers.values()]),
      shapeCount: buffers.size,
      unknown: [...unknown],
      biggest: all.sort((a, b) => b.bytes - a.bytes).slice(0, 12).map((t) => `${t.w}x${t.h}x${t.d}${t.target ? ' drawn to' : ''} ${(t.bytes / 1e6).toFixed(1)} MB`),
    };
  },
};

// The yard's frames, held back until they are wanted.
const real = window.requestAnimationFrame.bind(window);
let held = null;
let going = false;
window.requestAnimationFrame = (fn) => {
  if (going) return real(fn);
  held = fn;
  return 0;
};
window.tally.go = () => {
  going = true;
  if (held) real(held);
};
// One frame of the yard's own loop, as if it came at `now`.
window.tally.frame = (now) => held(now);
window.tally.stop = () => (going = false);
